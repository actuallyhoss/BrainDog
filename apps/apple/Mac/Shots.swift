#if DEBUG
import AppKit
import BrainDogKit
import SwiftUI
import WebKit

/// A Debug build's pictures of itself, for the screenshot walk on a Mac whose screen this shell may not record
/// (`--press go:shot:<name>`, `tools/mac-shots.mjs`). Each is drawn by the app from what it draws: the window as the page
/// draws it (`takeSnapshot`) with the traffic lights at the places AppKit holds them; the menu bar's panel and the Tell
/// window by their own SwiftUI views. Saved in the app's own container (`tmp/shots/`), where the walk copies them from.
@MainActor
enum Shots {
    static var folder: URL {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("shots", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    /// The main window at 1512 wide, as it is drawn now.
    static func window(_ name: String) async {
        let model = MacModel.shared
        guard let window = model.desk.webView.window else { return }
        let size = NSSize(width: 1512, height: 945)
        if window.frame.size != size {
            window.setFrame(NSRect(origin: window.frame.origin, size: size), display: true)
            try? await Task.sleep(for: .seconds(1.5))
        }
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        guard let page = try? await model.desk.webView.takeSnapshot(configuration: config) else { return }
        let bounds = window.contentView?.bounds ?? NSRect(origin: .zero, size: size)
        let image = NSImage(size: bounds.size, flipped: false) { _ in
            page.draw(in: model.desk.webView.convert(model.desk.webView.bounds, to: nil))
            for kind in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton] {
                guard let light = window.standardWindowButton(kind), let rep = light.bitmapImageRepForCachingDisplay(in: light.bounds) else { continue }
                light.cacheDisplay(in: light.bounds, to: rep)
                rep.draw(in: light.convert(light.bounds, to: nil))
            }
            return true
        }
        save(image, scale: window.backingScaleFactor, name: name)
    }

    /// Another window of the app (Tell, Settings), as AppKit draws its views.
    static func other(titled title: String, name: String) {
        guard let window = NSApp.windows.first(where: { $0.title.contains(title) && $0.isVisible }), let view = window.contentView?.superview,
              let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { return }
        view.cacheDisplay(in: view.bounds, to: rep)
        write(rep, name: name)
    }

    /// A SwiftUI view drawn alone, at its own size, in the app's appearance.
    static func view<V: View>(_ content: V, name: String) {
        let dark = NSApp.effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        let renderer = ImageRenderer(content: content.environment(\.colorScheme, dark ? .dark : .light))
        renderer.scale = 2
        guard let cg = renderer.cgImage else { return }
        write(NSBitmapImageRep(cgImage: cg), name: name)
    }

    /// A menu of the menu bar (Go, View) as its items stand now, each its name and keys, in the system's own type: AppKit
    /// draws no menu that is not open, and opening one would take the Mac from the person at it.
    static func menu(titled title: String, name: String) {
        guard let menu = NSApp.mainMenu?.items.first(where: { $0.title == title })?.submenu else { return }
        /* AS IF IT OPENED: SwiftUI fills a menu's items when it is about to show. */
        menu.delegate?.menuNeedsUpdate?(menu)
        menu.update()
        let rows = menu.items.filter { !$0.isHidden }.map { item in
            item.isSeparatorItem ? MenuRow(title: nil, keys: "", on: false) : MenuRow(title: item.title, keys: keys(of: item), on: item.isEnabled)
        }
        view(MenuPicture(title: title, rows: rows), name: name)
    }

    private static func keys(of item: NSMenuItem) -> String {
        guard !item.keyEquivalent.isEmpty else { return "" }
        let mask = item.keyEquivalentModifierMask
        let held = [(NSEvent.ModifierFlags.control, "⌃"), (.option, "⌥"), (.shift, "⇧"), (.command, "⌘")].filter { mask.contains($0.0) }.map(\.1).joined()
        return held + item.keyEquivalent.uppercased()
    }

    private static func save(_ image: NSImage, scale: CGFloat, name: String) {
        let w = Int(image.size.width * scale), h = Int(image.size.height * scale)
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                                         isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return }
        rep.size = image.size
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        image.draw(in: NSRect(origin: .zero, size: image.size))
        NSGraphicsContext.restoreGraphicsState()
        write(rep, name: name)
    }

    private static func write(_ rep: NSBitmapImageRep, name: String) {
        guard let png = rep.representation(using: .png, properties: [:]) else { return }
        try? png.write(to: folder.appendingPathComponent("\(name).png"))
        /* `-braindogShotsOut YES`, the binary run from a shell that may not read the app's container: each picture on
           standard output too, one line, `braindog-shot <name> <base64>`. */
        if UserDefaults.standard.bool(forKey: "braindogShotsOut") {
            print("braindog-shot \(name) \(png.base64EncodedString())")
            fflush(stdout)
        }
    }
}

private struct MenuRow: Identifiable {
    let id = UUID()
    let title: String?
    let keys: String
    let on: Bool
}

/// A menu's items drawn as the system lists them: its name over them, a line for a separator, the keys at the end.
private struct MenuPicture: View {
    let title: String
    let rows: [MenuRow]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.system(size: 13, weight: .semibold)).padding(.horizontal, 14).frame(height: 26)
            ForEach(rows) { row in
                if let name = row.title {
                    HStack {
                        Text(name)
                        Spacer(minLength: 40)
                        Text(row.keys).foregroundStyle(.secondary)
                    }
                    .font(.system(size: 13))
                    .foregroundStyle(row.on ? .primary : .secondary)
                    .padding(.horizontal, 14)
                    .frame(height: 22)
                } else {
                    Divider().padding(.horizontal, 14).padding(.vertical, 5)
                }
            }
        }
        .padding(.vertical, 6)
        .frame(width: 320, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 10).fill(Color(nsColor: .windowBackgroundColor)))
        .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Color(nsColor: .separatorColor)))
        .padding(16)
    }
}
#endif

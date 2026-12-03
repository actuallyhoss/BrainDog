import AppKit
import BrainDogKit
import Observation
import ServiceManagement
import SwiftUI
import UserNotifications

/// The Mac app's one model (plan M6): the web desk in its window, the glance the menu bar and the Dock show, Tell, and
/// the few things the app itself keeps (text size, the menu bar, opening at login).
@Observable
final class MacModel: NSObject, UNUserNotificationCenterDelegate {
    static let shared = MacModel()

    /// The web desk: the whole app, in native mode (`kind: 'mac'`), its own rail and bar under the traffic lights.
    let desk = WebScreen(kind: .mac, path: "/")
    /// Tell, natively, in its own small window and from Siri and Shortcuts.
    let tell = TellModel()
    /// The first questions, and Today's key numbers: what the menu bar's panel lists.
    private(set) var glance: Glance? = GlanceStore.kept
    /// The record and who is reading it, for Settings.
    private(set) var boot: Boot? = Kept.load("boot", as: Boot.self)

    /// ONE COUNT, THE WEB'S (`setBadge`): what Work says needs you, worn by the Dock and the menu bar. Kept, so a launch
    /// shows the last number the web said until it says the next; nothing native counts on its own, so it never flips.
    private(set) var count: Int = max(0, UserDefaults.standard.integer(forKey: "mac.badge")) {
        didSet { UserDefaults.standard.set(count, forKey: "mac.badge") }
    }

    /// A file the page opened to be looked at (an attached PDF), in Quick Look over the window.
    var previewing: URL?

    /// The record whose Plan sheet is open over the window (`plans` from the page).
    var planFor: PlanSheet?

    struct PlanSheet: Identifiable, Hashable {
        let record: String
        var id: String { record }
    }

    /// One place in the app: the Go menu's and the quick panel's Search's.
    struct Place: Identifiable, Hashable {
        let href: String
        let label: String
        let icon: String
        var id: String { href }
    }

    /// Where the Go menu goes, ⌘1 onward: every place the web's sidebar lists, in its order (Today, Work, Agents, Pages,
    /// Projects, People, Money), and nothing the sidebar does not list. From a page that names no list, its tabs and the
    /// record's pages that sit in its navigation, each once. Today and Work until the page has said.
    var places: [Place] {
        var out: [Place] = []
        func add(_ place: Place) { if !out.contains(where: { $0.href == place.href }) { out.append(place) } }
        let all = desk.allPlaces?.array ?? []
        for tab in all.isEmpty ? (desk.places?.array ?? []) : all {
            if let href = tab["href"]?.string, href.hasPrefix("/"), href != Address.more, let label = tab["label"]?.string {
                add(Place(href: href, label: label, icon: tab["icon"]?.string ?? ""))
            }
        }
        if out.isEmpty {
            add(Place(href: "/", label: Words.today, icon: "today"))
            add(Place(href: Address.work, label: Words.work, icon: "work"))
        }
        if all.isEmpty {
            let pages = (boot?.pages ?? []).filter { $0.nav != nil }.sorted { ($0.nav?.order ?? 999) < ($1.nav?.order ?? 999) }
            for page in pages { add(Place(href: "/p/\(page.slug)", label: page.title, icon: page.icon ?? "")) }
        }
        return out
    }

    /// A list's name as the person named it, for a search result.
    func listName(_ register: String) -> String { boot?.registers.first { $0.id == register }?.name ?? register }
    func listGlyph(_ register: String) -> Glyph { Glyph.named(boot?.registers.first { $0.id == register }?.icon) }

    /// The page's zoom, ⌘+ and ⌘−, kept: 0.5 to 2.0 in the browser's own steps.
    var zoom: Double = UserDefaults.standard.object(forKey: "mac.zoom") as? Double ?? 1 {
        didSet {
            UserDefaults.standard.set(zoom, forKey: "mac.zoom")
            desk.webView.pageZoom = zoom
        }
    }
    static let zooms: [Double] = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]

    /// The count in the menu bar, on by default.
    var inMenuBar: Bool = UserDefaults.standard.object(forKey: "mac.menuBar") as? Bool ?? true {
        didSet { UserDefaults.standard.set(inMenuBar, forKey: "mac.menuBar") }
    }

    /// Opens a window by its id; set by the main window's view, which has the action.
    @ObservationIgnored var openWindow: ((String) -> Void)?
    /// Opens the Settings window; set by the main window's view too.
    @ObservationIgnored var openSettings: (() -> Void)?
    @ObservationIgnored private var started = false
    @ObservationIgnored private var askedToNotify = false

    private override init() {
        super.init()
    }

    /// Once, when the window first shows: hear the page, read the glance now and every two minutes, and again each time
    /// the app comes forward.
    func start() {
        guard !started else { return }
        started = true
        desk.webView.pageZoom = zoom
        desk.cover = LaunchPicture.kept
        HotKey.shared.onPress = { QuickPanel.shared.toggle() }
        HotKey.shared.start()
        NotificationCenter.default.addObserver(forName: NSApplication.willResignActiveNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.keepPicture() }
        }
        desk.onDrawn = { [weak self] in
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(1.5))
                self?.keepPicture()
            }
        }
        desk.onAsk = { [weak self] ask in self?.heard(ask) }
        desk.onFile = { [weak self] file in self?.keep(file) }
        desk.onPreview = { [weak self] file in self?.previewing = file }
        UNUserNotificationCenter.current().delegate = self
        AppDoor.tell = { [weak self] words in self?.openTell(prefill: words) }
        AppDoor.open = { [weak self] path in self?.go(path) }
        /* TELL AN AGENT ON THE MAC IS THE SESSION'S OWN CONVERSATION, its box at the foot. */
        AppDoor.agent = { [weak self] run in self?.go(run.map { "/agents/\($0)" } ?? "/p/agents") }
        NotificationCenter.default.addObserver(forName: NSApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { Task { await self?.read() } }
        }
        Task {
            while !Task.isCancelled {
                await read()
                try? await Task.sleep(for: .seconds(120))
            }
        }
    }

    /// The glance, `boot` and what Tell reads against, read again; the Dock badge follows the count.
    func read() async {
        guard Session.shared.signedIn else {
            glance = nil
            NSApp.dockTile.badgeLabel = nil
            return
        }
        if let (boot, raw) = try? await Calls.boot() {
            self.boot = boot
            Kept.save(boot, as: "boot")
            if !tell.ready || tell.text.isEmpty, boot.level.adds, let schemas = try? await Calls.schemas() {
                tell.learn(boot: raw, schemas: schemas)
                TellModel.keep(boot: raw, schemas: schemas)
            }
        }
        glance = await GlanceStore.refresh() ?? glance
        /* WHETHER THE SERVER SELLS PLANS NOW: no Plan tab, sheet or StoreKit call until it says it does. */
        await PlanStore.shared.check()
        badge(count)
    }

    /// The Dock's badge and the menu bar's number: the web's count, and nothing else.
    private func badge(_ n: Int) {
        count = max(0, n)
        NSApp.dockTile.badgeLabel = count > 0 ? count.formatted() : nil
    }

    /// Signed out: nothing of the last person stays in the Dock, the menu bar or Tell.
    func forget() {
        LaunchPicture.kept = nil
        desk.cover = nil
        QuickPanel.shared.close()
        glance = nil
        boot = nil
        badge(0)
        tell.text = ""
        planFor = nil
        PlanStore.shared.forget()
        GlanceStore.redraw()
    }

    /// Today as it was last drawn, for the next launch to show until the page draws (as the iPhone app does).
    private func keepPicture() {
        /* A QUIET WALK'S WINDOW IS NOT ON SCREEN, and WebKit never answers a snapshot of it. */
        guard !Self.quiet, Session.shared.signedIn, desk.ready, !desk.offline, desk.here == "/" else { return }
        Task {
            guard let picture = try? await desk.webView.takeSnapshot(configuration: nil) else { return }
            LaunchPicture.kept = picture
        }
    }

    // MARK: what the page asks

    private func heard(_ ask: ShellAsk) {
        switch ask {
        case .open(let url):
            NSWorkspace.shared.open(url)
        case .badge(let n):
            /* THE NUMBER MOVED: the menu bar's questions are read again to match it. */
            if n != count { Task { await read() } }
            badge(n)
        case .notify(let title, let body, let goto):
            notify(title: title, body: body, goto: goto)
        case .share(let url, _):
            share([url])
        case .tell(let prefill):
            openTell(prefill: prefill)
        case .ask(let prefill):
            desk.emit("slash", prefill.isEmpty ? nil : prefill)
        case .visit(let path, _):
            desk.go(path)
        case .plans(let record):
            if PlanStore.shared.selling { planFor = PlanSheet(record: record) }
        case .ready, .haptic, .signedOut, .title, .places, .pushAsk, .drag, .titleBarDoubleClick, .scheme, .modal, .settled, .actions, .told:
            /* A message sent is followed on the iPhone's Lock Screen; the Mac's page shows it where it was sent. */
            break
        }
    }

    /// An export or a backup the page made: saved where the person picks in a Save panel, said back to the page, and shown in Finder.
    /// THE PANEL, NOT DOWNLOADS: the store build holds only the user-selected file entitlement, so a place the person chose is the one it may write.
    private func keep(_ file: URL) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = file.lastPathComponent
        panel.directoryURL = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask).first
        panel.canCreateDirectories = true
        let done: (NSApplication.ModalResponse) -> Void = { [weak self] answer in
            guard let self else { return }
            guard answer == .OK, let target = panel.url else {
                try? FileManager.default.removeItem(at: file)
                return
            }
            do {
                if FileManager.default.fileExists(atPath: target.path) { try FileManager.default.removeItem(at: target) }
                try FileManager.default.moveItem(at: file, to: target)
                NSWorkspace.shared.activateFileViewerSelecting([target])
            } catch {
                self.desk.emit("unsaved", file.lastPathComponent)
            }
        }
        if let window = desk.webView.window { panel.beginSheetModal(for: window, completionHandler: done) } else { done(panel.runModal()) }
    }

    private func share(_ items: [Any]) {
        guard let view = desk.webView.window?.contentView else { return }
        let picker = NSSharingServicePicker(items: items)
        picker.show(relativeTo: NSRect(x: view.bounds.midX, y: view.bounds.maxY - 56, width: 1, height: 1), of: view, preferredEdge: .minY)
    }

    // MARK: notifications from the page

    /// The page's notification (a question arrived, a run finished), while the app runs: asked for once, the first time.
    private func notify(title: String, body: String, goto: String?) {
        let center = UNUserNotificationCenter.current()
        Task {
            if !askedToNotify {
                askedToNotify = true
                _ = try? await center.requestAuthorization(options: [.alert, .sound, .badge])
            }
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            if let goto { content.userInfo = ["goto": goto] }
            try? await center.add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil))
        }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let goto = response.notification.request.content.userInfo["goto"] as? String
        await MainActor.run {
            if !Self.quiet { NSApp.activate() }
            self.openWindow?("main")
            if let goto { self.desk.go(goto) }
        }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound]
    }

    // MARK: going places

    /// The window in front at an address in the app.
    func go(_ path: String) {
        front()
        desk.go(path)
    }

    /// The window in front, where it was.
    func front() {
        if !Self.quiet { NSApp.activate() }
        openWindow?("main")
    }

    /// A Debug walk launched in the background (`-braindogQuiet YES`): the app never takes the Mac from the person at it.
    static var quiet: Bool {
        #if DEBUG
        UserDefaults.standard.bool(forKey: "braindogQuiet")
        #else
        false
        #endif
    }

    func openTell(prefill: String = "", mode: TellModel.Mode = .tell) {
        tell.opened(prefill: prefill, mode: mode)
        if !Self.quiet { NSApp.activate() }
        openWindow?("tell")
    }

    /// View › Toggle Sidebar: the web folds its sidebar to the rail or opens it again, as its own button and `[` do
    /// (`side`), whether or not Character keys are on.
    func toggleRail() {
        desk.emit("side")
    }

    func back() { desk.webView.goBack() }
    func forward() { desk.webView.goForward() }

    func zoomIn() { zoom = Self.zooms.first { $0 > zoom + 0.001 } ?? zoom }
    func zoomOut() { zoom = Self.zooms.last { $0 < zoom - 0.001 } ?? zoom }

    // MARK: open at login

    var opensAtLogin: Bool { SMAppService.mainApp.status == .enabled }

    /// Open BrainDog when the Mac starts (`SMAppService`); says nothing if the system will not, and the switch reads it back.
    func setOpensAtLogin(_ on: Bool) {
        do {
            if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
        } catch {
            /* Refused (an app outside Applications, say): the switch reads the status again and shows what is true. */
        }
    }
}

#if DEBUG
import BrainDogKit
import SwiftUI

/// A Debug build's gallery, for the screenshot walk on a simulator nobody sits at (`-braindogPress go:widgets`,
/// `go:share:…`): the widgets drawn by the very views the widget extension draws, at the Home Screen's sizes, from the
/// glance the app just read; and the share sheet's own view with what a share would bring. A Release build has none.
enum Gallery: Identifiable, Hashable {
    case widgets
    /// The second page: Coming up, a picked Today number, and the Coming up Lock Screen line (M5, second pass).
    case widgets2
    /// The third page: Agents now and New to read, at every size they come in (audit 8 and 12).
    case widgets3
    /// The third page drawn from the widget gallery's own sample, as the system's widget picker previews them.
    case widgets3Sample
    case share(String)
    /// The share sheet on To an agent, with these words in it.
    case shareAgent(String)
    case attach
    var id: String {
        switch self {
        case .attach: "attach"
        case .share(let s): "share:\(s)"
        case .shareAgent(let s): "share-agent:\(s)"
        case .widgets: "widgets"
        case .widgets2: "widgets2"
        case .widgets3: "widgets3"
        case .widgets3Sample: "widgets3:sample"
        }
    }
}

struct GalleryView: View {
    let gallery: Gallery
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        switch gallery {
        case .widgets: WidgetsGallery(close: { dismiss() })
        case .widgets2: WidgetsGallery(close: { dismiss() }, page: 2)
        case .widgets3: WidgetsGallery(close: { dismiss() }, page: 3)
        case .widgets3Sample: WidgetsGallery(close: { dismiss() }, page: 3, sample: true)
        case .share(let what): ShareGallery(what: what, close: { dismiss() })
        case .shareAgent(let what): ShareGallery(what: what, agent: true, close: { dismiss() })
        case .attach: AttachGallery(close: { dismiss() })
        }
    }
}

/// The widgets as the Home Screen and Lock Screen hold them: small 170, medium 364 by 170, the Lock Screen's two.
private struct WidgetsGallery: View {
    let close: () -> Void
    var page = 1
    /// Drawn from the widget gallery's own sample, not read.
    var sample = false
    @State private var glance: Glance?

    init(close: @escaping () -> Void, page: Int = 1, sample: Bool = false) {
        self.close = close
        self.page = page
        self.sample = sample
        _glance = State(initialValue: sample ? .sample : GlanceStore.kept)
    }

    var body: some View {
        ScrollView {
            switch page {
            case 2: more
            case 3: third
            default: first
            }
        }
        .background(Palette.board)
        .onTapGesture(count: 2, perform: close)
        .task { if !sample { glance = await GlanceStore.refresh() ?? glance } }
    }

    private var more: some View {
        VStack(alignment: .leading, spacing: 22) {
            HStack(spacing: 22) {
                widget(170) { DueGlance(glance, size: .small) }
                widget(170) { FigureGlance(glance, metric: glance?.figures.dropFirst().first?.metric) }
            }
            widget(364) { DueGlance(glance, size: .medium) }
            HStack(spacing: 22) {
                widget(170) { FigureGlance(glance, metric: glance?.figures.first?.metric) }
                lock(170, 72) { DueGlance(glance, size: .rectangular) }
            }
        }
        .padding(.horizontal, 19)
        .padding(.top, 58)
    }

    private var third: some View {
        VStack(alignment: .leading, spacing: 22) {
            HStack(spacing: 22) {
                widget(170) { AgentsGlance(glance, size: .small) }
                widget(170) { ReadGlance(glance, size: .small) }
            }
            widget(364) { AgentsGlance(glance, size: .medium) }
            widget(364) { ReadGlance(glance, size: .medium) }
            HStack(spacing: 22) {
                lock(170, 72) { AgentsGlance(glance, size: .rectangular) }
                lock(170, 72) { ReadGlance(glance, size: .rectangular) }
            }
            lock(364, 26) { AgentsGlance(glance, size: .inline) }
        }
        .padding(.horizontal, 19)
        .padding(.top, 58)
    }

    private var first: some View {
            VStack(alignment: .leading, spacing: 22) {
                HStack(spacing: 22) {
                    widget(170) { NeedsGlance(glance, size: .small) }
                    widget(170) { NumbersGlance(glance, size: .small) }
                }
                widget(364) { NeedsGlance(glance, size: .medium) }
                widget(364) { NumbersGlance(glance, size: .medium) }
                HStack(spacing: 22) {
                    widget(170) { TellGlance(size: .small) }
                    VStack(spacing: 18) {
                        HStack(spacing: 18) {
                            lock(76, 76) { NeedsGlance(glance, size: .circular) }
                            lock(76, 76) { TellGlance(size: .circular) }
                        }
                        lock(170, 72) { NeedsGlance(glance, size: .rectangular) }
                    }
                }
            }
            .padding(.horizontal, 19)
            .padding(.top, 58)
    }

    private func widget<Content: View>(_ width: CGFloat, @ViewBuilder _ content: () -> Content) -> some View {
        content()
            .padding(16)
            .frame(width: width, height: 170)
            .background(Palette.tile, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).stroke(Palette.rule, lineWidth: 1))
    }

    /// A Lock Screen accessory: one ink on the system's own translucent ground, drawn here as ink on tile-2.
    private func lock<Content: View>(_ width: CGFloat, _ height: CGFloat, @ViewBuilder _ content: () -> Content) -> some View {
        content()
            .foregroundStyle(Palette.ink)
            .padding(width == height ? 0 : 8)
            .frame(width: width, height: height)
            .background(Palette.tile2, in: width == height ? AnyShape(Circle()) : AnyShape(RoundedRectangle(cornerRadius: 14, style: .continuous)))
    }
}

/// The share sheet's Attach over the app: a sample file on its way to a project or a task.
private struct AttachGallery: View {
    let close: () -> Void
    @State private var tell = TellModel(keepsDraft: false)
    @State private var model = AttachModel(files: [AttachModel.File(data: Data(count: 48_000), name: "Receipt for October.pdf")])

    var body: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 120)
            ShareView(model: tell, attach: model, startsAttaching: true, signedIn: Session.shared.signedIn, close: close)
                .clipShape(UnevenRoundedRectangle(topLeadingRadius: Radius.tile, topTrailingRadius: Radius.tile, style: .continuous))
        }
        .background(Palette.ink.opacity(0.3))
        .background(Palette.board)
        .ignoresSafeArea(edges: .bottom)
    }
}

/// The share sheet's view over the app: words (and `|photo` for a sample receipt picture) as a share brings them.
private struct ShareGallery: View {
    let what: String
    /// On To an agent: the words are in Tell before the sheet is drawn, so the agent's message starts with them.
    var agent = false
    let close: () -> Void
    @State private var model: TellModel

    init(what: String, agent: Bool = false, close: @escaping () -> Void) {
        self.what = what
        self.agent = agent
        self.close = close
        let model = TellModel(keepsDraft: false)
        if agent { model.opened(prefill: what) }
        _model = State(initialValue: model)
    }

    var body: some View {
        VStack(spacing: 0) {
            Spacer(minLength: 120)
            ShareView(model: model, startsOn: agent ? .agent : nil, signedIn: Session.shared.signedIn, close: close)
                .clipShape(UnevenRoundedRectangle(topLeadingRadius: Radius.tile, topTrailingRadius: Radius.tile, style: .continuous))
        }
        .background(Palette.ink.opacity(0.3))
        .background(Palette.board)
        .ignoresSafeArea(edges: .bottom)
        .task {
            guard !agent else { return }
            let parts = what.components(separatedBy: "|")
            model.opened(prefill: parts.filter { $0 != "photo" }.joined(separator: "\n"))
            if parts.contains("photo") { model.attachment = Self.samplePhoto() }
            await model.learnKeptThenFresh()
        }
    }

    /// A picture standing in for a photographed receipt.
    static func samplePhoto() -> Attachment? {
        let size = CGSize(width: 600, height: 800)
        let image = UIGraphicsImageRenderer(size: size).image { ctx in
            UIColor(white: 0.93, alpha: 1).setFill()
            ctx.fill(CGRect(origin: .zero, size: size))
            UIColor.white.setFill()
            ctx.fill(CGRect(x: 120, y: 80, width: 360, height: 640))
            let lines = ["CORNER CAFE", "", "Lunch x2      34.00", "", "TOTAL   GBP 34.00"]
            for (i, line) in lines.enumerated() {
                (line as NSString).draw(at: CGPoint(x: 150, y: 130 + i * 44), withAttributes: [.font: UIFont.monospacedSystemFont(ofSize: 22, weight: .regular), .foregroundColor: UIColor.darkGray])
            }
        }
        return image.jpegData(compressionQuality: 0.85).map { Attachment(data: $0, name: "Receipt.jpg", type: "image/jpeg") }
    }
}
#endif

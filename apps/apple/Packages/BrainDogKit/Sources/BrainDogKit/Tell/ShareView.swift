import SwiftUI

/// What the share sheet draws: **Attach** puts what was shared (a file, a PDF, a photo, a web page) on a project or a task
/// as it is (`AttachView`); **Tell** reads the words into entries as before (no Ask, Done closes the sheet); **To an
/// agent** hands the words to a session open now (`AgentTellView`, audit 9). Attach is first when a file or a page came;
/// Tell when only words did. Signed out it says to sign in in the app.
public struct ShareView: View {
    public enum Mode: Hashable { case attach, tell, agent }

    let model: TellModel
    let attach: AttachModel?
    let signedIn: Bool
    let close: () -> Void
    @State private var mode: Mode
    /// The message to an agent, made when that mode is first chosen, with the shared words in it.
    @State private var agent: AgentTellModel?

    /// `startsOn` opens it on a mode of its own choosing (To an agent), over what `startsAttaching` would pick.
    public init(model: TellModel, attach: AttachModel? = nil, startsAttaching: Bool = false, startsOn: Mode? = nil, signedIn: Bool, close: @escaping () -> Void) {
        self.model = model
        self.attach = attach
        self.signedIn = signedIn
        self.close = close
        let mode = startsOn.flatMap { $0 == .attach && attach == nil ? nil : $0 } ?? (attach != nil && startsAttaching ? .attach : .tell)
        _mode = State(initialValue: mode)
        _agent = State(initialValue: mode == .agent ? AgentTellModel(text: model.text) : nil)
    }

    public var body: some View {
        Group {
            if !signedIn {
                VStack(alignment: .leading, spacing: Space.s4) {
                    HStack {
                        Text(Words.tellTitle).font(Typeface.heading).foregroundStyle(Palette.ink)
                        Spacer()
                        Button(Words.done, action: close).buttonStyle(.bare)
                    }
                    Text(Words.shareSignIn).font(Typeface.body).foregroundStyle(Palette.ink2).leading(.body)
                    Spacer(minLength: 0)
                }
                .padding(Space.gutter)
            } else {
                switch mode {
                case .attach:
                    if let attach { AttachView(model: attach, lead: choice, done: close) }
                case .tell: TellSheet(model: model, asks: false, lead: choice, done: close)
                case .agent:
                    if let agent { AgentTellView(model: agent, lead: choice, done: close) }
                }
            }
        }
        .background(Palette.tile)
        .tint(Palette.ink)
        .onChange(of: mode) { _, now in
            if now == .agent, agent == nil { agent = AgentTellModel(text: model.text) }
        }
    }

    private var choice: AnyView {
        let modes: [(Mode, String)] = (attach == nil ? [] : [(Mode.attach, Words.attachTab)]) + [(.tell, Words.tell), (.agent, Words.toAgent)]
        return AnyView(Segmented(modes, chosen: $mode).frame(maxWidth: attach == nil ? 240 : 320))
    }
}

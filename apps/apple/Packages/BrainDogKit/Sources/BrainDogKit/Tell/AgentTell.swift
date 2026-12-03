import Observation
import SwiftUI

/// Tell an agent (audit 9): a message to one session open now, sent as the web's Agents sends it (`tellSession`), now or,
/// while the session is working, held for its next stop. The share sheet's "To an agent", Control Center's Tell an agent
/// and the app's own `braindog://agent?run=` open it, aimed at a session; the sessions are the agents board's.
@Observable
public final class AgentTellModel {
    public var agents: [Glance.Agent]
    /// The session aimed at, by its handle; the first open one when none is named.
    public var run: String?
    public var text: String
    /// Held for its next stop rather than sent now: offered only while the session is working.
    public var queue = false
    public private(set) var sending = false
    /// The one sentence about the last press, and whether it is a refusal.
    public private(set) var said: String?
    public private(set) var saidIsRefusal = false
    /// Sent: the field empties and this says where it went.
    public private(set) var sent: String?

    public init(run: String? = nil, text: String = "") {
        self.agents = GlanceStore.kept?.agents ?? []
        self.run = run
        self.text = text
    }

    public var chosen: Glance.Agent? { agents.first { $0.run == run } ?? (run == nil ? agents.first : nil) }

    /// The board read now, so the sessions are the ones open now; the kept ones stand offline.
    public func load() async {
        if let fresh = try? await Calls.agentsBoard() { agents = fresh }
        if run == nil || !agents.contains(where: { $0.run == run }) { run = agents.first?.run }
    }

    private func say(_ text: String?, refusal: Bool = true) {
        said = text
        saidIsRefusal = refusal
        if text != nil && refusal { Haptic.warning.play() }
    }

    public func send() async {
        guard !sending else { return }
        guard let agent = chosen else { return say(Words.noSessionOpen) }
        let words = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !words.isEmpty else { return say(Words.sayMissing) }
        sending = true
        say(nil)
        defer { sending = false }
        do {
            let held = Reads.held(agent, queued: queue)
            try await Calls.tell(agent, words, when: held ? .next : .now)
            Haptic.success.play()
            sent = Words.sent(agent.name, held: held)
            text = ""
        } catch {
            say(Words.failure(error))
        }
    }
}

/// The composer: which session, the words, now or at its next stop, and Send.
public struct AgentTellView: View {
    @Bindable var model: AgentTellModel
    /// What sits at the head in place of the title: the share sheet's Attach | Tell | To an agent.
    let lead: AnyView?
    let done: () -> Void
    @FocusState private var typing: Bool

    public init(model: AgentTellModel, lead: AnyView? = nil, done: @escaping () -> Void) {
        self.model = model
        self.lead = lead
        self.done = done
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: Space.s4) {
                HStack(spacing: Space.s3) {
                    if let lead {
                        lead
                    } else {
                        Text(model.chosen.map { Words.tellSession($0.name) } ?? Words.toAgent)
                            .font(Typeface.heading).foregroundStyle(Palette.ink).lineLimit(1)
                    }
                    Spacer(minLength: 0)
                    Button(Words.done, action: done).buttonStyle(.bare)
                }

                if model.agents.isEmpty {
                    Text(Words.noSessionOpen).font(Typeface.body).foregroundStyle(Palette.ink2).leading(.body)
                } else {
                    picker
                    TextField("", text: $model.text, prompt: Text(Words.tellSessionLike).foregroundStyle(Palette.ink3), axis: .vertical)
                        .font(Typeface.body)
                        .foregroundStyle(Palette.ink)
                        .leading(.body)
                        .lineLimit(3...8)
                        .textFieldStyle(.plain)
                        .focused($typing)
                        .padding(Space.s3)
                        .frame(minHeight: 96, alignment: .topLeading)
                        .fieldWell()
                        .accessibilityLabel(model.chosen.map { Words.tellSession($0.name) } ?? Words.toAgent)
                    if model.chosen?.tone == .info {
                        Segmented([(false, Words.sendNow), (true, Words.queueNext)], chosen: $model.queue)
                    }
                }

                if let sent = model.sent, model.text.isEmpty {
                    HStack(alignment: .top, spacing: Space.s3) {
                        IconWell(.check, size: .l, tone: .good)
                        Text(sent).font(Typeface.body).foregroundStyle(Palette.ink).leading(.body).fixedSize(horizontal: false, vertical: true)
                    }
                }
                if let said = model.said {
                    Text(said).font(Typeface.meta).foregroundStyle(model.saidIsRefusal ? Palette.red : Palette.ink2).leading(.meta)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(Space.gutter)
            .padding(.top, Space.s2)
        }
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !model.agents.isEmpty, model.sent == nil || !model.text.isEmpty {
                Button {
                    Haptic.press.play()
                    Task { await model.send() }
                } label: {
                    Text(model.sending ? Words.sending : Words.send)
                }
                .buttonStyle(.primary)
                #if os(macOS)
                .keyboardShortcut(.return, modifiers: .command)
                #endif
                .padding(.horizontal, Space.gutter)
                .padding(.top, Space.s2)
                .padding(.bottom, Space.s3)
                .background(Palette.tile)
            }
        }
        .task {
            await model.load()
            typing = model.text.isEmpty && !model.agents.isEmpty
        }
        .background(Palette.tile)
        .tint(Palette.ink)
    }

    /// Which session, as a menu of the open ones: each its name and state word.
    private var picker: some View {
        Menu {
            ForEach(model.agents) { agent in
                Button {
                    Haptic.select.play()
                    model.run = agent.run
                    if agent.tone != .info { model.queue = false }
                } label: {
                    Text("\(agent.name) · \(agent.word)")
                }
            }
        } label: {
            HStack(spacing: Space.s2) {
                if let agent = model.chosen {
                    Text(agent.name).font(Typeface.bodyMedium).foregroundStyle(Palette.ink).lineLimit(1)
                    StateWord(agent: agent)
                } else {
                    Text(Words.pickSession).font(Typeface.bodyMedium).foregroundStyle(Palette.ink3)
                }
                Spacer(minLength: 0)
                Glyph.chevronDown.image.resizable().scaledToFit().frame(width: 14, height: 14).foregroundStyle(Palette.ink3)
            }
            .padding(.horizontal, Space.s3)
            .frame(minHeight: Space.tap)
            .fieldWell()
        }
        .accessibilityLabel(Words.pickSession)
    }
}

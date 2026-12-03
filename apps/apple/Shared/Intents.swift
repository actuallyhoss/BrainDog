import AppIntents
import BrainDogKit
import Foundation

/// "Tell BrainDog" (plan 3.10): Siri asks what, and the words are read on the device by the web's own reader and added
/// as Tell adds them, in one `capture`. What the reader cannot place by itself, or an entry that needs more, is not
/// guessed at: BrainDog opens in Tell with the words in it, to finish there.
struct TellBrainDogIntent: AppIntent {
    static let title: LocalizedStringResource = "Tell BrainDog"
    static let description = IntentDescription("Say one thing, and BrainDog keeps it in the right place.")

    @Parameter(title: "What to tell it", requestValueDialog: "What do you want to tell BrainDog?")
    var words: String

    static var parameterSummary: some ParameterSummary { Summary("Tell BrainDog \(\.$words)") }

    /// Only with the phone unlocked: whoever holds a locked phone does not write in the record by talking to it.
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresAuthentication }

    #if os(iOS)
    /// Done without opening the app, unless the words need Tell to finish (`finish`).
    static var supportedModes: IntentModes { [.background, .foreground(.dynamic)] }
    #endif

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let said = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard Session.shared.signedIn else { return .result(dialog: IntentDialog(stringLiteral: Words.signInToSee)) }
        guard !said.isEmpty else { return .result(dialog: IntentDialog(stringLiteral: Words.tellMissing)) }
        let model = TellModel(keepsDraft: false)
        await model.learnKeptThenFresh()
        model.opened(prefill: said)
        /* ONLY WHAT IS PLACED WHOLE GOES BY ITSELF: a line that went nowhere, or an entry that still needs something, opens Tell. */
        let whole = !model.lines.isEmpty && model.lines.allSatisfy { !$0.told.rows.isEmpty && $0.told.rows.allSatisfy { $0.missing.isEmpty } }
        guard model.ready, whole else {
            try await finish(said)
            return .result(dialog: IntentDialog(stringLiteral: Words.openToFinish))
        }
        await model.press()
        if let receipt = model.receipt {
            await GlanceStore.refresh()
            return .result(dialog: IntentDialog(stringLiteral: receipt.said))
        }
        try await finish(said)
        return .result(dialog: IntentDialog(stringLiteral: model.said ?? Words.openToFinish))
    }

    /// BrainDog in front, in Tell with the words in it: what Siri could not add by itself is finished there.
    @MainActor
    private func finish(_ words: String) async throws {
        #if os(iOS)
        try await continueInForeground(IntentDialog(stringLiteral: Words.openToFinish), alwaysConfirm: false)
        #endif
        AppDoor.tell(words)
    }
}

/// "What needs me" (plan 3.10): how many questions wait, and the first in the record's own words.
struct WhatNeedsMeIntent: AppIntent {
    static let title: LocalizedStringResource = "What needs me"
    static let description = IntentDescription("How many things wait on you in BrainDog's Work, and the first of them.")

    /// Only with the phone unlocked: whoever holds a locked phone does not hear the record's words read out.
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresAuthentication }

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<Int> & ProvidesDialog {
        guard Session.shared.signedIn else { return .result(value: 0, dialog: IntentDialog(stringLiteral: Words.signInToSee)) }
        do {
            let glance = try await Calls.glance()
            Kept.save(glance, as: "glance")
            return .result(value: glance.waiting, dialog: IntentDialog(stringLiteral: Words.whatNeedsMe(glance.waiting, first: glance.firstNeed)))
        } catch {
            if let kept = GlanceStore.kept {
                let line = Words.whatNeedsMe(kept.waiting, first: kept.firstNeed)
                return .result(value: kept.waiting, dialog: IntentDialog(stringLiteral: "\(Words.offlineSince(Said.time(kept.readAt))) \(line)"))
            }
            return .result(value: 0, dialog: IntentDialog(stringLiteral: Words.failure(error as? CallFailure ?? .offline)))
        }
    }
}

/// Opens Needs you, which is Work's first part: the app opens on Work.
struct OpenNeedsIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Needs you"
    static let description = IntentDescription("Open BrainDog on Work, where what needs you waits.")
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        AppDoor.open(Address.work)
        return .result()
    }
}

/// "What are my agents doing" (audit 8): the sessions open now, the one that needs him first, each its state and minutes,
/// as Agents now on Today lists them.
struct WhatAreMyAgentsDoingIntent: AppIntent {
    static let title: LocalizedStringResource = "What are my agents doing"
    static let description = IntentDescription("The sessions open now in BrainDog, and what each is doing.")

    /// Only with the phone unlocked: whoever holds a locked phone does not hear what his sessions are on.
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresAuthentication }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        guard Session.shared.signedIn else { return .result(dialog: IntentDialog(stringLiteral: Words.signInToSee)) }
        do {
            let agents = try await Calls.agentsBoard()
            return .result(dialog: IntentDialog(stringLiteral: Reads.agentsSaid(agents, now: Date())))
        } catch .refused {
            return .result(dialog: IntentDialog(stringLiteral: Words.agentsOwner))
        } catch {
            if let kept = GlanceStore.kept, let agents = kept.agents {
                return .result(dialog: IntentDialog(stringLiteral: "\(Words.offlineSince(Said.time(kept.readAt))) \(Reads.agentsSaid(agents, now: Date()))"))
            }
            return .result(dialog: IntentDialog(stringLiteral: Words.failure(error)))
        }
    }
}

/// When a message to a session is read, as Siri and Shortcuts offer it.
enum TellWhen: String, AppEnum {
    case now, next
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "When"
    static let caseDisplayRepresentations: [TellWhen: DisplayRepresentation] = [.now: "Now", .next: "At its next stop"]
}

/// "Tell an agent" (audit 9): words to a session open now, sent as the web's Agents sends them (`tellSession`), now or,
/// while it is working, held for its next stop.
struct TellAgentIntent: AppIntent {
    static let title: LocalizedStringResource = "Tell an agent"
    static let description = IntentDescription("Send a message to a session open now in BrainDog.")

    @Parameter(title: "Session", requestValueDialog: "Which session?")
    var session: SessionEntity

    @Parameter(title: "Message", requestValueDialog: "What do you want to tell it?")
    var words: String

    @Parameter(title: "When", default: .now)
    var when: TellWhen

    static var parameterSummary: some ParameterSummary { Summary("Tell \(\.$session) \(\.$words)") { \.$when } }

    /// Only with the phone unlocked: whoever holds a locked phone does not set an agent to work by talking to it.
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresAuthentication }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let said = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard Session.shared.signedIn else { return .result(dialog: IntentDialog(stringLiteral: Words.signInToSee)) }
        guard !said.isEmpty else { return .result(dialog: IntentDialog(stringLiteral: Words.sayMissing)) }
        do {
            let open = try await Calls.agentsBoard()
            guard let agent = open.first(where: { $0.run == session.id }) else {
                return .result(dialog: IntentDialog(stringLiteral: Words.noSessionOpen))
            }
            let held = Reads.held(agent, queued: when == .next)
            try await Calls.tell(agent, said, when: held ? .next : .now)
            return .result(dialog: IntentDialog(stringLiteral: Words.sent(agent.name, held: held)))
        } catch {
            return .result(dialog: IntentDialog(stringLiteral: Words.failure(error)))
        }
    }
}

/// The phrases Siri and Spotlight know without setting anything up.
struct BrainDogShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: TellBrainDogIntent(),
            phrases: ["Tell \(.applicationName)", "Tell \(.applicationName) something", "Add to \(.applicationName)"],
            shortTitle: "Tell BrainDog",
            systemImageName: "plus.bubble"
        )
        AppShortcut(
            intent: WhatNeedsMeIntent(),
            phrases: ["What needs me in \(.applicationName)", "What does \(.applicationName) need from me", "Ask \(.applicationName) what needs me"],
            shortTitle: "What needs me",
            systemImageName: "tray"
        )
        AppShortcut(
            intent: WhatAreMyAgentsDoingIntent(),
            phrases: ["What are my agents doing in \(.applicationName)", "What are my \(.applicationName) agents doing", "Ask \(.applicationName) what my agents are doing"],
            shortTitle: "Agents now",
            systemImageName: "person.2.wave.2"
        )
        AppShortcut(
            intent: TellAgentIntent(),
            phrases: ["Tell an agent in \(.applicationName)", "Message an agent in \(.applicationName)", "Tell my \(.applicationName) agent"],
            shortTitle: "Tell an agent",
            systemImageName: "bubble.left.and.text.bubble.right"
        )
        AppShortcut(
            intent: OpenNeedsIntent(),
            phrases: ["Open Needs you in \(.applicationName)"],
            shortTitle: "Needs you",
            systemImageName: "tray.full"
        )
    }
}

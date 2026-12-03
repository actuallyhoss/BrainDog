#if os(iOS)
import Foundation
@preconcurrency import UserNotifications

/// A SESSION'S PUSH ON THE PHONE (3 Dec): a tool permission answered with Allow or Deny, a question answered with Reply or
/// one of the answers it offers, and a finished session named, all from the notification, without opening the app.
///
/// APPLE NEVER CARRIES THE QUESTION. It says one fixed line, the session's path, why it rang (`asks`, `done`, `permit`) and,
/// for a permission, the card a press answers (`apps/worker/src/apns.ts`). The service extension reads the rest here, with
/// the app's session over TLS: the session's name, its question or the tool and what it would run, and the answers a
/// question offers, as buttons under it. "Say what it is about" off, it reads nothing it would show.
///
/// EVERY PRESS IS THE WEB'S OWN CALL. Allow and Deny are `permitDecide` (`once`, `deny`), as the Agents screen's permission
/// card; Reply and an answer go where its question card sends them (`AskCard.svelte`): a thread's next word (`sendReply`),
/// a question in Decide (`decide`), or a message to the session now (`instruct`, as `tellSession`). A press that fails, and
/// one that comes after the card was answered somewhere else, says so in a quiet notification that opens the session.
public enum AgentPush {
    public enum Action {
        public static let allow = "allow"
        public static let deny = "deny"
        public static let reply = "reply"
        /// One of the answers a question offers, by its place: `option.0`.
        public static let option = "option."
    }

    /// Whether a press is one of these.
    public static func handles(_ action: String) -> Bool {
        action == Action.allow || action == Action.deny || action == Action.reply || action.hasPrefix(Action.option)
    }

    /// The most answers drawn as buttons, Reply beside them: iOS shows four actions under a notification.
    static let answersMost = 3

    // MARK: the categories

    /// Reply: text in, sent with the phone unlocked, without bringing the app forward.
    private static var reply: UNTextInputNotificationAction {
        UNTextInputNotificationAction(
            identifier: Action.reply,
            title: Words.pushReply,
            options: [.authenticationRequired],
            textInputButtonTitle: Words.pushSend,
            textInputPlaceholder: Words.pushReplyHint
        )
    }

    /// A session waiting on his answer: its answers as buttons, where the extension found some, then Reply.
    private static func asks(_ id: String, answers: [String]) -> UNNotificationCategory {
        let pressed = answers.enumerated().map { place, label in
            UNNotificationAction(identifier: Action.option + String(place), title: label, options: [.authenticationRequired])
        }
        return UNNotificationCategory(identifier: id, actions: pressed + [reply], intentIdentifiers: [], options: [])
    }

    /// ALLOW NEEDS THE PHONE UNLOCKED; DENY DOES NOT, since a no can only stop something.
    static var categories: Set<UNNotificationCategory> {
        let allow = UNNotificationAction(identifier: Action.allow, title: Words.pushAllow, options: [.authenticationRequired])
        let deny = UNNotificationAction(identifier: Action.deny, title: Words.pushDeny, options: [])
        var all: Set<UNNotificationCategory> = [
            UNNotificationCategory(identifier: Push.Category.permit, actions: [allow, deny], intentIdentifiers: [], options: []),
            asks(Push.Category.asks, answers: []),
        ]
        for kept in made where kept.count > 1 { all.insert(asks(kept[0], answers: Array(kept.dropFirst()))) }
        return all
    }

    /// The categories made for the answers a question offered, newest last, each `[id, answer, ...]`: kept, so the app
    /// registers them again at launch and a notification still on the Lock Screen keeps its buttons.
    private static var made: [[String]] {
        get { Push.shared.array(forKey: "push.asks") as? [[String]] ?? [] }
        set { Push.shared.set(newValue, forKey: "push.asks") }
    }

    /// The most kept: older questions' notifications lose their answers' buttons, and keep Reply.
    private static let madeMost = 12

    /// A category for these answers, registered before the notification is shown: the same answers, the same category.
    private static func offer(_ answers: [String]) async -> String {
        let id = Push.Category.asks + "." + fnv(answers.joined(separator: "\n"))
        var kept = made.filter { $0.first != id }
        kept.append([id] + answers)
        made = Array(kept.suffix(madeMost))
        UNUserNotificationCenter.current().setNotificationCategories(Push.categories)
        /* THE SYSTEM TAKES THE NEW SET IN A MOMENT LATER; a notification handed over at once showed no buttons. */
        try? await Task.sleep(for: .milliseconds(300))
        return id
    }

    /// A short name for some text that is the same in every process (Swift's own hash is not).
    private static func fnv(_ text: String) -> String {
        var hash: UInt64 = 0xcbf2_9ce4_8422_2325
        for byte in text.utf8 {
            hash ^= UInt64(byte)
            hash &*= 0x100_0000_01b3
        }
        return String(hash, radix: 16)
    }

    // MARK: what the record answers

    /// One card of `permitsOpen`: the ask a press answers, the tool, what it would do, and the sessions asking.
    nonisolated struct Card: Decodable, Sendable {
        nonisolated struct Asker: Decodable, Sendable {
            let run: String
            let name: String?
        }

        let key: String
        let tool: String
        let label: String
        let runs: [Asker]
    }

    /// One session of `agentsBoard`, as far as a notification reads it: its name and the question it waits on.
    nonisolated struct Seat: Decodable, Sendable {
        nonisolated struct Asking: Decodable, Sendable {
            nonisolated struct Answer: Decodable, Sendable {
                let label: String
                let value: String?
            }

            /// Where an answer goes: a thread (`IN4`), a question in Decide, or none, for one asked in its own window.
            let id: String?
            let q: String
            let options: [Answer]?
        }

        let run: String
        let name: String?
        let asking: Asking?
    }

    private static func permits() async throws(CallFailure) -> [Card] {
        let raw: JSONValue = try await Client.shared.call("permitsOpen")
        return raw["open"]?.array?.compactMap { $0.decoded(as: Card.self) } ?? []
    }

    private static func seats() async throws(CallFailure) -> [Seat] {
        let raw: JSONValue = try await Client.shared.call("agentsBoard")
        return raw["sessions"]?.array?.compactMap { $0.decoded(as: Seat.self) } ?? []
    }

    /// The session a push is about, from its path (`/<record>/agents/S12`), or nil.
    static func run(in info: [AnyHashable: Any]) -> String? {
        guard let place = Push.place(in: info), place.hasPrefix("/agents/") else { return nil }
        let run = String(place.dropFirst("/agents/".count))
        return run.wholeMatch(of: /S[1-9][0-9]{0,8}/) == nil ? nil : run
    }

    // MARK: the service extension

    /// The real words of a session's push, read on the phone. True when it was one; false leaves it to the questions.
    static func enrich(_ content: UNMutableNotificationContent) async -> Bool {
        guard let why = content.userInfo["why"] as? String, let run = run(in: content.userInfo) else { return false }
        switch why {
        case "permit": await permit(content, run: run)
        case "asks": await asks(content, run: run)
        case "done": await done(content, run: run)
        default: return false
        }
        return true
    }

    /// A tool permission: the session's name over the tool and what it would run. ANSWERED SOMEWHERE ELSE FIRST (the web,
    /// the terminal, another phone), it arrives with no buttons and no sound, saying so.
    private static func permit(_ content: UNMutableNotificationContent, run: String) async {
        guard let key = content.userInfo["permit"] as? String, let cards = try? await permits() else { return }
        guard let card = cards.first(where: { $0.key == key }) else { return gone(content, Words.pushPermitGone) }
        guard Push.saysWhat else { return }
        if let name = (card.runs.first { $0.run == run } ?? card.runs.first)?.name, !name.isEmpty { content.title = name }
        content.body = Words.pushPermit(card.tool, card.label)
    }

    /// A session waiting on his answer: its name over its question, and its answers as buttons where it offers one to
    /// three. Where its answer goes rides along in the notification (`asking`), on the phone only, for Reply to send it.
    private static func asks(_ content: UNMutableNotificationContent, run: String) async {
        guard let seats = try? await seats() else { return }
        let seat = seats.first { $0.run == run }
        guard let asking = seat?.asking else { return gone(content, Words.pushAskGone) }
        let answers = Array((asking.options ?? []).filter { !$0.label.isEmpty }.prefix(answersMost))
        var info = content.userInfo
        info["asking"] = ["id": asking.id ?? "", "values": answers.map { $0.value ?? $0.label }] as [String: Any]
        content.userInfo = info
        /* "SAY WHAT IT IS ABOUT" OFF: no name, no question, and no answers drawn as buttons, which would say it all. */
        guard Push.saysWhat else { return }
        if let name = seat?.name, !name.isEmpty { content.title = name }
        content.body = asking.q
        if !answers.isEmpty { content.categoryIdentifier = await offer(answers.map(\.label)) }
    }

    /// A finished session: its name, over the fixed line.
    private static func done(_ content: UNMutableNotificationContent, run: String) async {
        guard Push.saysWhat, let seats = try? await seats(), let name = seats.first(where: { $0.run == run })?.name, !name.isEmpty else { return }
        content.title = name
    }

    /// Nothing waits any more: no buttons, no sound, and a line that says why. A tap still opens the session.
    private static func gone(_ content: UNMutableNotificationContent, _ line: String) {
        content.body = line
        content.categoryIdentifier = Push.Category.open
        content.sound = nil
        content.interruptionLevel = .passive
    }

    // MARK: a press, from the Lock Screen or a banner

    /// Allow, Deny, Reply or an answer, given here with the web's own call. Said back in a quiet notification that opens
    /// the session when it could not be given, so nothing fails silently.
    public static func act(_ action: String, text: String?, on info: [AnyHashable: Any]) async {
        guard Session.shared.signedIn, let run = run(in: info) else { return }
        guard Push.isHere(info) else { return Push.say(Words.pushElsewhere, opening: info) }
        do throws(CallFailure) {
            switch action {
            case Action.allow, Action.deny:
                guard let key = info["permit"] as? String else { return Push.say(Words.pushNotSent, opening: info) }
                _ = try await Client.shared.call("permitDecide", ["key": .string(key), "answer": action == Action.allow ? "once" : "deny"], as: JSONValue.self)
            case Action.reply:
                let said = (text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                guard !said.isEmpty else { return }
                try await answer(said, pressed: false, run: run, info: info)
            default:
                let values = (info["asking"] as? [String: Any])?["values"] as? [String] ?? []
                guard action.hasPrefix(Action.option), let at = Int(action.dropFirst(Action.option.count)), values.indices.contains(at) else {
                    return Push.say(Words.pushNotSent, opening: info)
                }
                try await answer(values[at], pressed: true, run: run, info: info)
            }
        } catch let failure {
            /* ANSWERED SOMEWHERE ELSE FIRST: the record refuses the second answer, and that is no failure of his. */
            if case .refused(let refusal) = failure, refusal.code == "ROW_UNKNOWN", action == Action.allow || action == Action.deny {
                return Push.say(Words.pushPermitGone, opening: info)
            }
            Push.say(failure == .offline ? Words.pushNotSent : Words.failure(failure), opening: info)
        }
    }

    /// Where an answer goes, as the question card sends it: a thread's next word, a question in Decide (a pressed answer
    /// only), or a message to the session now.
    private static func answer(_ said: String, pressed: Bool, run: String, info: [AnyHashable: Any]) async throws(CallFailure) {
        let id = (info["asking"] as? [String: Any])?["id"] as? String ?? ""
        if id.wholeMatch(of: /IN[1-9][0-9]*/) != nil {
            _ = try await Client.shared.call("sendReply", ["id": .string(id), "note": .string(said)], as: JSONValue.self)
        } else if pressed, !id.isEmpty {
            if case .wantsReason = try await Calls.answer(id, option: said) { Push.say(Words.pushOpenToAnswer, opening: info) }
        } else {
            _ = try await Client.shared.call(
                "instruct",
                ["said": .string(said), "kind": "tell", "to": "run", "to_run": .string(run), "when": "now"],
                as: JSONValue.self
            )
        }
    }
}

#if DEBUG
extension AgentPush {
    /// A session's push as the service extension leaves it, for a simulator: there `simctl push` hands a notification
    /// straight to the screen and never wakes the extension. The payload is the Worker's (`pushPayload` in
    /// `apps/worker/src/apns.ts`), read by the extension's own code, then shown after `delay` seconds so the phone can be
    /// locked first. `permit:S4:<card>`, `asks:S4` or `done:S4`.
    public static func ringForShot(_ spec: String, record: String, after delay: TimeInterval = 5) async {
        let parts = spec.split(separator: ":").map(String.init)
        guard parts.count >= 2, ["permit", "asks", "done"].contains(parts[0]) else { return }
        let why = parts[0]
        let content = UNMutableNotificationContent()
        content.title = "BrainDog"
        content.body = switch why {
        case "permit": "A session is waiting on your OK"
        case "asks": "An agent needs your answer"
        default: "An agent finished what you gave it"
        }
        content.sound = .default
        content.threadIdentifier = record
        content.categoryIdentifier = why == "permit" ? Push.Category.permit : why == "asks" ? Push.Category.asks : Push.Category.open
        var info: [AnyHashable: Any] = ["open": "/\(record)/agents/\(parts[1])", "kind": "agents", "why": why, "record": record]
        if why == "permit", parts.count > 2 { info["permit"] = parts[2] }
        content.userInfo = info
        await Push.enrich(content)
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, delay), repeats: false)
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: trigger))
    }
}
#endif
#endif

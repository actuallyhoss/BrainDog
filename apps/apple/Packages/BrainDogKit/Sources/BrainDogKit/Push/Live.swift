#if os(iOS)
import ActivityKit
import Foundation

/// A MESSAGE ON ITS WAY, ON THE LOCK SCREEN AND IN THE DYNAMIC ISLAND (3 Dec): when he tells a session something from the
/// phone (the session's composer in the app, or Tell an agent), a Live Activity shows where it is, Sent, Delivered, Read
/// and Answered, each with its time, as the Agents screens do (`TrackLine.svelte`).
///
/// ONLY THE STEPS GO THROUGH APPLE. The activity's attributes, the session's name among them, are what the app kept when he
/// sent it, and stay on the phone; what Apple carries to move it is the session's handle, the step and the times
/// (`livePayload` in `apps/worker/src/apns.ts`), decoded straight into `Steps`. The record sends a step as the message
/// reaches it (`followLive` in `packages/record/src/push.ts`), and the app reads them again itself when it comes forward.
nonisolated public struct SessionActivity: ActivityAttributes {
    public typealias ContentState = Steps

    /// The steps a message moves through, in order, by the number the record sends (`LiveStep`): 0 Sent to 3 Answered.
    nonisolated public enum Step: Int, Codable, Hashable, Sendable, CaseIterable {
        case sent, delivered, read, answered

        @MainActor public var said: String {
            switch self {
            case .sent: Words.liveSent
            case .delivered: Words.liveDelivered
            case .read: Words.liveRead
            case .answered: Words.liveAnswered
            }
        }
    }

    /// Where the message is: the step it reached, and each step's time in seconds since 1970 once it happened. Exactly the
    /// `content-state` the Worker sends, so a push from Apple decodes into it as it is.
    nonisolated public struct Steps: Codable, Hashable, Sendable {
        public var run: String
        public var state: Step
        public var sent: Double
        public var delivered: Double?
        public var read: Double?
        public var answered: Double?

        public init(run: String, state: Step, sent: Double, delivered: Double? = nil, read: Double? = nil, answered: Double? = nil) {
            self.run = run
            self.state = state
            self.sent = sent
            self.delivered = delivered
            self.read = read
            self.answered = answered
        }

        /// A step's time, once it happened.
        public func at(_ step: Step) -> Date? {
            let seconds: Double? = switch step {
            case .sent: sent
            case .delivered: delivered
            case .read: read
            case .answered: answered
            }
            return seconds.map { Date(timeIntervalSince1970: $0) }
        }

        /// Whether a step is reached: the step itself, or one after it.
        public func reached(_ step: Step) -> Bool {
            state.rawValue >= step.rawValue
        }
    }

    /// The session it went to (`S12`) and the message (`IN34`): handles only.
    public let run: String
    public let instruction: String
    /// The session's name as the screen said it when he sent it: kept on the phone, never sent to Apple.
    public let name: String
    /// The BrainDog it is in, by its name in the app's address, so a tap opens the session there.
    public let record: String

    public init(run: String, instruction: String, name: String, record: String) {
        self.run = run
        self.instruction = instruction
        self.name = name
        self.record = record
    }

    /// Where a tap on it goes: the session's conversation, in its BrainDog.
    public var opens: URL {
        var at = URLComponents()
        at.scheme = "braindog"
        at.host = "open"
        at.queryItems = [URLQueryItem(name: "path", value: "/agents/\(run)"), URLQueryItem(name: "record", value: record)]
        return at.url ?? URL(string: "braindog://open")!
    }
}

/// Starts, follows and ends the Live Activities of messages he sent, and hands each one's token to the record.
@MainActor
public enum SessionLive {
    /// How long the app lets one run: Apple ends it at eight hours whatever happens.
    static let longest: TimeInterval = 8 * 3600
    /// How long an answered one stays on the Lock Screen: long enough to see it, then out of the way.
    static let answeredStays: TimeInterval = 3600

    /// Start one for a message he just sent a session: the session's handle and name, the message's handle and when it
    /// went. One a session: a newer message takes the older one's place. Nothing when Live Activities are off for
    /// BrainDog, or the handles are not handles; the message went all the same.
    public static func start(run: String, name: String, instruction: String, sent: Date, record: String) async {
        guard run.wholeMatch(of: /S[1-9][0-9]{0,8}/) != nil, instruction.wholeMatch(of: /IN[1-9][0-9]{0,8}/) != nil else { return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        for found in Activity<SessionActivity>.activities where found.attributes.run == run && found.attributes.record == record {
            nonisolated(unsafe) let old = found
            await old.end(nil, dismissalPolicy: .immediate)
        }
        let label = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let attributes = SessionActivity(run: run, instruction: instruction, name: label.isEmpty ? run : String(label.prefix(80)), record: record)
        let content = ActivityContent(state: SessionActivity.Steps(run: run, state: .sent, sent: sent.timeIntervalSince1970.rounded(.down)), staleDate: nil)
        if let activity = try? Activity.request(attributes: attributes, content: content, pushType: .token) {
            follow(activity)
        } else if let activity = try? Activity.request(attributes: attributes, content: content, pushType: nil) {
            /* A BUILD APPLE PUSHES NOTHING TO (no push environment, as a simulator's): it shows all the same, and moves
               when the app reads its steps as it comes forward. */
            follow(activity)
        }
        /* Neither: turned off in Settings, or too many at once. The message is on its way whether or not this shows it. */
    }

    /// At launch: every activity still running is followed again, its token handed over again, and any past Apple's
    /// limit ended.
    public static func resume() {
        for activity in Activity<SessionActivity>.activities { follow(activity) }
    }

    private static var following: Set<String> = []

    /// Hand each token Apple gives the activity to the record, and take it back when the activity ends.
    private static func follow(_ activity: Activity<SessionActivity>) {
        guard !following.contains(activity.id) else { return }
        following.insert(activity.id)
        Task {
            for await token in activity.pushTokenUpdates { await register(activity, token: token) }
        }
        Task {
            for await state in activity.activityStateUpdates where state == .ended || state == .dismissed {
                await unregister(activity.id)
                following.remove(activity.id)
                break
            }
        }
    }

    // MARK: the token, on the record

    /// What the record keeps for one activity (`LIVE_ENDPOINT` in `packages/record/src/push.ts`): Apple's host by the
    /// build, the bundle, the session and the message it follows, and the activity's token in hex.
    static func endpoint(_ attributes: SessionActivity, token: Data) -> String {
        #if DEBUG
        let host = "sandbox"
        #else
        let host = "production"
        #endif
        let hex = token.map { String(format: "%02x", $0) }.joined()
        let bundle = Bundle.main.bundleIdentifier ?? "dog.brain.app"
        return "apnslive://\(host)/\(bundle)/\(attributes.run)/\(attributes.instruction)/\(hex)"
    }

    /// The endpoint each activity registered, by its id, so its end takes it back.
    private static var registered: [String: String] {
        get { Push.shared.dictionary(forKey: "live.registered") as? [String: String] ?? [:] }
        set { Push.shared.set(newValue, forKey: "live.registered") }
    }

    private static func register(_ activity: Activity<SessionActivity>, token: Data) async {
        let endpoint = endpoint(activity.attributes, token: token)
        guard registered[activity.id] != endpoint, isHere(activity.attributes) else { return }
        do {
            _ = try await Client.shared.call("subscribePush", ["endpoint": .string(endpoint)], as: JSONValue.self)
            registered[activity.id] = endpoint
        } catch {
            /* Offline: the app reads its steps itself when it comes forward, and hands the token over at the next launch. */
        }
    }

    private static func unregister(_ id: String) async {
        guard let endpoint = registered[id] else { return }
        _ = try? await Client.shared.call("unsubscribePush", ["endpoint": .string(endpoint)], as: JSONValue.self)
        registered[id] = nil
    }

    /// Whether an activity is in the BrainDog this session has open: its token and its reads go to that one only.
    private static func isHere(_ attributes: SessionActivity) -> Bool {
        guard let open = Kept.load("boot", as: Boot.self)?.record?.slug else { return true }
        return attributes.record.isEmpty || attributes.record == open
    }

    // MARK: read again, in front

    /// Back in front: each activity's message read again from the record, in case a push did not come (no network, no key
    /// on this build), and moved or ended to match it.
    public static func refresh() async {
        for found in Activity<SessionActivity>.activities where found.activityState == .active && isHere(found.attributes) {
            /* ActivityKit's own calls run off the main actor; the activity is only ever touched here, one at a time. */
            nonisolated(unsafe) let activity = found
            let began = activity.content.state.sent
            if Date().timeIntervalSince1970 - began > longest {
                await activity.end(nil, dismissalPolicy: .immediate)
                continue
            }
            guard let (steps, over) = try? await read(activity.attributes) else { continue }
            let content = ActivityContent(state: steps, staleDate: nil)
            if over {
                let stays = steps.answered.map { Date(timeIntervalSince1970: $0).addingTimeInterval(answeredStays) } ?? Date()
                await activity.end(content, dismissalPolicy: stays > Date() ? .after(stays) : .immediate)
            } else if steps != activity.content.state {
                await activity.update(content)
            }
        }
    }

    /// The message's steps as the record has them now, read as the web reads them (`threadTrack`), and whether it is over:
    /// answered, taken back or never taken.
    private static func read(_ attributes: SessionActivity) async throws(CallFailure) -> (SessionActivity.Steps, Bool)? {
        let raw: JSONValue = try await Client.shared.call("instructionList", ["run": .string(attributes.run), "limit": .number(30)])
        guard let row = raw["rows"]?.array?.first(where: { $0["id"]?.string == attributes.instruction }) else { return nil }
        let seconds = { (key: String) -> Double? in instant(row[key]?.string) }
        let answered = instant(row["replies"]?.array?.last?["at"]?.string) ?? seconds("replied_at")
        let read = seconds("seen_at") ?? seconds("taken_at")
        let delivered = seconds("delivered_at") ?? read ?? answered
        let state: SessionActivity.Step = answered != nil ? .answered : read != nil ? .read : delivered != nil ? .delivered : .sent
        let steps = SessionActivity.Steps(run: attributes.run, state: state, sent: seconds("at") ?? Date().timeIntervalSince1970, delivered: delivered, read: read, answered: answered)
        let over = state == .answered || ["withdrawn", "expired", "declined", "done"].contains(row["state"]?.string ?? "")
        return (steps, over)
    }

    /// A time as the record writes it (`2026-12-03T09:41:00.000Z`), in whole seconds since 1970.
    private static func instant(_ text: String?) -> Double? {
        guard let text else { return nil }
        let date = (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))) ?? (try? Date(text, strategy: .iso8601))
        return date.map { $0.timeIntervalSince1970.rounded(.down) }
    }
}
#endif

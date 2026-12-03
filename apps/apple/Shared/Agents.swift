import AppIntents
import BrainDogKit
import Foundation

/// A session open now, as Siri, Shortcuts and Control Center offer it to pick (audit 9): the agents board's, by name.
/// Compiled into the app and the widgets both, so Control Center's Tell an agent is set up with the same list.
struct SessionEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Session"
    static let defaultQuery = SessionQuery()

    /// Its handle, `S12`: where a message goes, never said.
    let id: String
    let name: String
    let word: String

    init(_ agent: Glance.Agent) {
        id = agent.run
        name = agent.name
        word = agent.word
    }

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)", subtitle: "\(word)") }
}

/// The sessions to pick from: the board read now, the kept glance's offline. Asked by name too ("Tell Garden site…").
struct SessionQuery: EntityStringQuery {
    @MainActor
    static func open() async -> [Glance.Agent] {
        if Session.shared.signedIn, let fresh = try? await Calls.agentsBoard() { return fresh }
        return GlanceStore.kept?.agents ?? []
    }

    @MainActor
    func entities(for identifiers: [SessionEntity.ID]) async throws -> [SessionEntity] {
        let open = await Self.open()
        /* A SESSION PICKED EARLIER THAT HAS SINCE ENDED IS STILL ITSELF, by its handle, so a control set up on it says so. */
        return identifiers.map { id in open.first { $0.run == id }.map(SessionEntity.init) ?? SessionEntity(id: id) }
    }

    @MainActor
    func entities(matching string: String) async throws -> [SessionEntity] {
        let words = string.lowercased()
        return await Self.open().filter { $0.name.lowercased().contains(words) }.map(SessionEntity.init)
    }

    @MainActor
    func suggestedEntities() async throws -> [SessionEntity] {
        await Self.open().map(SessionEntity.init)
    }
}

extension SessionEntity {
    /// One no longer on the board: its handle, said as a session.
    init(id: String) {
        self.id = id
        name = "A session"
        word = "Ended"
    }
}

/// Opens BrainDog on Tell an agent, aimed at a session: what Control Center's Tell an agent runs.
struct OpenAgentTellIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Tell an agent"
    static let description = IntentDescription("Open BrainDog ready to tell a session something.")
    static let openAppWhenRun = true

    @Parameter(title: "Session")
    var session: SessionEntity?

    init() {}
    init(session: SessionEntity?) { self.session = session }

    @MainActor
    func perform() async throws -> some IntentResult {
        AppDoor.agent(session?.id)
        return .result()
    }
}

#if os(iOS)
/// Control Center's Tell an agent, set up with the session it aims at.
struct PickSession: ControlConfigurationIntent {
    static let title: LocalizedStringResource = "Tell an agent"
    static let description = IntentDescription("Pick the session this control tells.")

    @Parameter(title: "Session")
    var session: SessionEntity?
}
#endif

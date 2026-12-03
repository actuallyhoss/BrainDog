import AppIntents
import BrainDogKit
import SwiftUI
import WidgetKit

/// BrainDog's widgets (plan 3.10, M5, audit 7, 8 and 12), one extension for the iPhone and the Mac, each what Today's own
/// tile says: Needs you (Work's count and what waits first), Key numbers (Today's top row, each with its age), Coming up,
/// a Today number picked, Agents now, New to read, and Tell. All plain: the tile's colour, a Plus Jakarta Sans figure and
/// words, red only for what waits on him. Each reads the glance the app kept in the App Group, and reads it again from
/// the record itself when its timeline is asked for. THE KINDS NEVER CHANGE: a widget on a Home Screen is found by its kind.
@main
struct BrainDogWidgets: WidgetBundle {
    init() {
        Typeface.register()
    }

    var body: some Widget {
        NeedsWidget()
        NumbersWidget()
        DueWidget()
        TodayNumberWidget()
        AgentsWidget()
        ReadWidget()
        TellButton()
        #if os(iOS)
        TellControl()
        TellAgentControl()
        #endif
    }
}

// MARK: - the timeline

nonisolated struct GlanceEntry: TimelineEntry {
    let date: Date
    /// Nil signed out.
    let glance: Glance?
}

/// Every widget's timeline: the glance read now (or the one kept, offline), drawn until the next read in 15 minutes.
/// The app asks every widget to draw again whenever what it read has changed (`GlanceStore.refresh`).
nonisolated struct GlanceProvider: TimelineProvider {
    func placeholder(in context: Context) -> GlanceEntry { GlanceEntry(date: .now, glance: .sample) }

    func getSnapshot(in context: Context, completion: @escaping @Sendable (GlanceEntry) -> Void) {
        if context.isPreview {
            completion(GlanceEntry(date: .now, glance: .sample))
            return
        }
        Task { @MainActor in
            completion(GlanceEntry(date: .now, glance: Session.shared.signedIn ? (GlanceStore.kept ?? .empty) : nil))
        }
    }

    func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<GlanceEntry>) -> Void) {
        Task { @MainActor in
            let glance = Session.shared.signedIn ? ((await GlanceStore.refresh()) ?? .empty) : nil
            let next = Date().addingTimeInterval(15 * 60)
            completion(Timeline(entries: [GlanceEntry(date: .now, glance: glance)], policy: .after(next)))
        }
    }
}

/// The widget's ground: the tile, light or dark by itself.
private extension View {
    func onTile() -> some View {
        containerBackground(for: .widget) { Palette.tile }
    }
}

// MARK: - Needs you

struct NeedsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "needs", provider: GlanceProvider()) { entry in
            NeedsWidgetView(entry: entry)
        }
        .configurationDisplayName(Words.needsYou)
        .description("What waits on you in Work, and the first of it.")
        .supportedFamilies(Self.families)
    }

    static var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular]
        #else
        [.systemSmall, .systemMedium]
        #endif
    }
}

struct NeedsWidgetView: View {
    let entry: GlanceEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        NeedsGlance(entry.glance, size: family.glance)
            .onTile()
            .widgetURL(GlanceLink.needs)
    }
}

// MARK: - Today's key numbers

struct NumbersWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "numbers", provider: GlanceProvider()) { entry in
            NumbersWidgetView(entry: entry)
        }
        .configurationDisplayName(Words.keyNumbers)
        .description("The numbers Today leads with, and how old each is.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct NumbersWidgetView: View {
    let entry: GlanceEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        NumbersGlance(entry.glance, size: family.glance)
            .onTile()
            .widgetURL(GlanceLink.today)
    }
}

// MARK: - Tell

struct TellButton: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "tell", provider: GlanceProvider()) { _ in
            TellWidgetView()
        }
        .configurationDisplayName(Words.tellTitle)
        .description("Say one thing, and BrainDog keeps it in the right place.")
        .supportedFamilies(Self.families)
    }

    static var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .accessoryCircular]
        #else
        [.systemSmall]
        #endif
    }
}

struct TellWidgetView: View {
    @Environment(\.widgetFamily) private var family

    var body: some View {
        TellGlance(size: family.glance)
            .onTile()
            .widgetURL(GlanceLink.tell)
    }
}

private extension WidgetFamily {
    var glance: GlanceSize {
        switch self {
        case .systemMedium, .systemLarge, .systemExtraLarge: .medium
        #if os(iOS)
        case .accessoryCircular: .circular
        case .accessoryRectangular: .rectangular
        case .accessoryInline: .inline
        #endif
        default: .small
        }
    }
}

// MARK: - Coming up (M5)

struct DueWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "due", provider: GlanceProvider()) { entry in
            DueWidgetView(entry: entry)
        }
        .configurationDisplayName(Words.comingUp)
        .description("What falls due in the next 30 days, as Today lists it.")
        .supportedFamilies(Self.families)
    }

    static var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .systemMedium, .accessoryRectangular]
        #else
        [.systemSmall, .systemMedium]
        #endif
    }
}

struct DueWidgetView: View {
    let entry: GlanceEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        DueGlance(entry.glance, size: family.glance)
            .onTile()
            .widgetURL(GlanceLink.today)
    }
}

// MARK: - A number from Today, picked (M5)

/// One of Today's numbers, as the widget's settings offer them: the key numbers the record leads Today with.
struct FigureEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Number"
    static let defaultQuery = FigureQuery()

    let id: String
    let label: String

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(label)") }
}

/// The numbers to pick from: what the app last read of Today (the kept glance), so the list is there offline too.
struct FigureQuery: EntityQuery {
    @MainActor
    func entities(for identifiers: [FigureEntity.ID]) async throws -> [FigureEntity] {
        try await suggestedEntities().filter { identifiers.contains($0.id) }
    }

    @MainActor
    func suggestedEntities() async throws -> [FigureEntity] {
        var glance = GlanceStore.kept
        if glance == nil { glance = await GlanceStore.refresh() }
        return (glance?.figures ?? []).map { FigureEntity(id: $0.metric, label: $0.label) }
    }

    @MainActor
    func defaultResult() async -> FigureEntity? {
        try? await suggestedEntities().first
    }
}

/// The widget's settings: which number.
struct PickNumber: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Today number"
    static let description = IntentDescription("Pick one of the numbers Today leads with.")

    @Parameter(title: "Number")
    var figure: FigureEntity?
}

nonisolated struct FigureEntry: TimelineEntry {
    let date: Date
    let glance: Glance?
    let metric: String?
}

nonisolated struct FigureProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> FigureEntry { FigureEntry(date: .now, glance: .sample, metric: nil) }

    func snapshot(for configuration: PickNumber, in context: Context) async -> FigureEntry {
        if context.isPreview { return FigureEntry(date: .now, glance: .sample, metric: configuration.figure?.id) }
        return await MainActor.run { FigureEntry(date: .now, glance: Session.shared.signedIn ? (GlanceStore.kept ?? .empty) : nil, metric: configuration.figure?.id) }
    }

    func timeline(for configuration: PickNumber, in context: Context) async -> Timeline<FigureEntry> {
        let metric = configuration.figure?.id
        let signedIn = await MainActor.run { Session.shared.signedIn }
        var glance: Glance?
        if signedIn { glance = (await GlanceStore.refresh()) ?? .empty }
        return Timeline(entries: [FigureEntry(date: .now, glance: glance, metric: metric)], policy: .after(Date().addingTimeInterval(15 * 60)))
    }
}

struct TodayNumberWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "today-number", intent: PickNumber.self, provider: FigureProvider()) { entry in
            FigureGlance(entry.glance, metric: entry.metric)
                .onTile()
                .widgetURL(GlanceLink.today)
        }
        .configurationDisplayName(Words.todayNumber)
        .description("One number from Today, the one you pick.")
        .supportedFamilies([.systemSmall])
    }
}

// MARK: - Tell in Control Center (M5)

#if os(iOS)
/// "Tell BrainDog" in Control Center, on the Lock Screen and on the Action button: opens BrainDog in Tell. It runs the
/// app's own Open Tell intent (`Shared/Open.swift`), which is compiled into both so the press lands in the app.
struct TellControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "dog.brain.tell") {
            ControlWidgetButton(action: OpenTellIntent()) {
                Label(Words.tellTitle, systemImage: "plus.bubble")
            }
        }
        .displayName("Tell BrainDog")
        .description("Open BrainDog ready to tell it something.")
    }
}
#endif

// MARK: - Agents now (audit 8)

/// The sessions open now, as Today's Agents now lists them: the Home Screen's two sizes and the Lock Screen's two lines.
/// A row opens its conversation; the small one and the Lock Screen open the first, the one that needs him if any does.
struct AgentsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "agents", provider: GlanceProvider()) { entry in
            AgentsWidgetView(entry: entry)
        }
        .configurationDisplayName(Words.agentsNow)
        .description("The sessions open now, the one that needs you first.")
        .supportedFamilies(Self.families)
    }

    static var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline]
        #else
        [.systemSmall, .systemMedium]
        #endif
    }
}

struct AgentsWidgetView: View {
    let entry: GlanceEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        AgentsGlance(entry.glance, size: family.glance, now: entry.date)
            .onTile()
            .widgetURL(entry.glance?.agents?.first.map { GlanceLink.open($0.path) } ?? GlanceLink.agents)
    }
}

// MARK: - New to read (audit 12)

/// The pages new since he last read them, as Today's New to read lists them. A press opens the page.
struct ReadWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "read", provider: GlanceProvider()) { entry in
            ReadWidgetView(entry: entry)
        }
        .configurationDisplayName(Words.newToRead)
        .description("Recaps, plans and reports new since you last read them.")
        .supportedFamilies(Self.families)
    }

    static var families: [WidgetFamily] {
        #if os(iOS)
        [.systemSmall, .systemMedium, .accessoryRectangular]
        #else
        [.systemSmall, .systemMedium]
        #endif
    }
}

struct ReadWidgetView: View {
    let entry: GlanceEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        ReadGlance(entry.glance, size: family.glance)
            .onTile()
            .widgetURL((entry.glance?.reading?.first(where: \.fresh) ?? entry.glance?.reading?.first).map { GlanceLink.open($0.path) } ?? GlanceLink.pages)
    }
}

// MARK: - Tell an agent in Control Center (audit 9)

#if os(iOS)
/// "Tell an agent" in Control Center, on the Lock Screen and on the Action button, set up with the session it aims at:
/// opens BrainDog on Tell an agent, aimed there (`Shared/Agents.swift`, compiled into both).
struct TellAgentControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        AppIntentControlConfiguration(kind: "dog.brain.tell-agent", intent: PickSession.self) { config in
            ControlWidgetButton(action: OpenAgentTellIntent(session: config.session)) {
                Label(config.session?.name ?? Words.toAgent, systemImage: "bubble.left.and.text.bubble.right")
            }
        }
        .displayName("Tell an agent")
        .description("Open BrainDog ready to tell the session you pick.")
        .promptsForUserConfiguration()
    }
}
#endif

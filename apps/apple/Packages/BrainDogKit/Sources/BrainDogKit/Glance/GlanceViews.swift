import SwiftUI

/// The sizes a glance is drawn at: the Home Screen's small and medium, and the Lock Screen's three.
public enum GlanceSize: Sendable {
    case small, medium, circular, rectangular, inline
}

/// The address a glance's press opens, as the app reads it (`braindog://open?path=`, `braindog://tell`).
public enum GlanceLink {
    public static func open(_ path: String) -> URL {
        var c = URLComponents()
        c.scheme = "braindog"
        c.host = "open"
        c.queryItems = [URLQueryItem(name: "path", value: path)]
        return c.url ?? URL(string: "braindog://open")!
    }

    public static let tell = URL(string: "braindog://tell")!
    /// Needs you is Work's first part now: a press on the Needs you widget opens Work.
    public static let needs = open(Address.work)
    public static let today = open("/")
    /// The Agents place, where the agents widget goes when no session is open.
    public static let agents = open("/p/agents")
    /// Pages, where New to read goes when there is nothing new.
    public static let pages = open("/pages")
    /// Tell aimed at one session (`braindog://agent?run=S12`): the app opens it on that session's composer.
    public static func tellAgent(_ run: String?) -> URL {
        var c = URLComponents()
        c.scheme = "braindog"
        c.host = "agent"
        if let run { c.queryItems = [URLQueryItem(name: "run", value: run)] }
        return c.url ?? URL(string: "braindog://agent")!
    }
}

/// The small heading a glance starts with: its glyph and its name, quiet, with what it counts at the far end (red only
/// where what it counts waits on him).
struct GlanceHead: View {
    let glyph: Glyph
    let title: String
    var count: Int? = nil
    var red = true

    var body: some View {
        HStack(spacing: Space.s1 + 2) {
            glyph.image.resizable().scaledToFit().frame(width: 15, height: 15).foregroundStyle(Palette.ink3)
            Text(title).font(Typeface.caption).foregroundStyle(Palette.ink2).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
            if let count, count > 0 {
                Text(count.formatted()).font(Typeface.tileHeading).foregroundStyle(red ? Palette.red : Palette.ink2)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// What a glance says when it has nothing to show: its glyph in a well and one line, centred in what room there is, so an
/// empty widget reads as finished and not as one that failed to load.
struct GlanceEmpty: View {
    let glyph: Glyph
    let line: String

    var body: some View {
        VStack(spacing: Space.s2) {
            IconWell(glyph, size: .l)
            Text(line).font(Typeface.meta).foregroundStyle(Palette.ink3).multilineTextAlignment(.center).lineLimit(3)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// A Lock Screen line: a glyph and a heading, then what it says, in the system's one ink.
struct LockLines: View {
    let glyph: Glyph
    let title: String
    let lines: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            HStack(spacing: 4) {
                glyph.image.resizable().scaledToFit().frame(width: 13, height: 13)
                Text(title).font(Typeface.caption).lineLimit(1)
            }
            ForEach(Array(lines.prefix(2).enumerated()), id: \.offset) { _, line in
                Text(line).font(Typeface.meta).lineLimit(lines.count == 1 ? 2 : 1).privacySensitive()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Needs you

/// Needs you at a glance (plan 3.10): Work's count, the badge's number, red when above nought as the design system allows
/// for that count, and the first of what waits in Work's order: a permission a session waits on, a question, what an
/// agent asked back. WHAT THE RECORD SAYS IS `privacySensitive` in every glance: the system blanks it on a locked phone
/// (the Lock Screen, StandBy), where the count and the labels stay.
public struct NeedsGlance: View {
    let glance: Glance?
    let size: GlanceSize

    public init(_ glance: Glance?, size: GlanceSize) {
        self.glance = glance
        self.size = size
    }

    public var body: some View {
        switch size {
        case .small: small
        case .medium: medium
        case .circular: circular
        case .rectangular, .inline: rectangular
        }
    }

    private var count: Int { glance?.waiting ?? 0 }

    /// What waits, Work's order; a glance kept before it said so lists its questions.
    private var items: [Glance.Need] {
        glance?.needs ?? (glance?.questions ?? []).map { Glance.Need(key: $0.id, kind: .question, line: $0.question, who: nil, path: $0.path) }
    }

    private var countText: some View {
        /* NOT TABULAR: it stands alone, and Jakarta's tabular 1 carries a foot that reads as an l. */
        Text(count.formatted())
            .font(Typeface.hero)
            .tracking(Typeface.tight(30))
            .foregroundStyle(count > 0 ? Palette.red : Palette.ink)
            .contentTransition(.numericText())
            .accessibilityLabel(count > 0 ? Words.waitCount(count) : Words.nothingWaits)
    }

    private static func glyph(_ kind: Glance.Need.Kind) -> Glyph {
        switch kind {
        case .permit: .key
        case .question: .decide
        case .message: .session
        }
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: Space.s1) {
            GlanceHead(glyph: .inbox, title: Words.needsYou)
            if glance != nil {
                if count > 0 || !items.isEmpty {
                    Spacer(minLength: 0)
                    countText
                    if let first = items.first {
                        Text(first.line).font(Typeface.meta).foregroundStyle(Palette.ink2).lineLimit(2).leading(.meta).privacySensitive()
                    }
                } else {
                    GlanceEmpty(glyph: .check, line: Words.nothingWaits)
                }
            } else {
                GlanceEmpty(glyph: .lock, line: Words.signInToSee)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }

    private var medium: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            GlanceHead(glyph: .inbox, title: Words.needsYou, count: glance?.waiting)
            if glance != nil {
                if items.isEmpty {
                    GlanceEmpty(glyph: .check, line: count > 0 ? Words.waitCount(count) : Words.nothingWaits)
                } else {
                    let lines = Array(items.prefix(3))
                    let more = count - lines.count
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(Array(lines.enumerated()), id: \.element.id) { i, need in
                            Link(destination: GlanceLink.open(need.path)) { row(need, alone: lines.count == 1) }
                            if i < lines.count - 1 { Hairline(leading: 22) }
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    if more > 0 {
                        Text(Words.moreInWork(more)).font(Typeface.caption).foregroundStyle(Palette.ink3).lineLimit(1)
                    }
                }
            } else {
                GlanceEmpty(glyph: .lock, line: Words.signInToSee)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func row(_ need: Glance.Need, alone: Bool) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Space.s2) {
            Self.glyph(need.kind).image.resizable().scaledToFit().frame(width: 14, height: 14).foregroundStyle(Palette.ink3)
                .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + 4 }
            VStack(alignment: .leading, spacing: 1) {
                Text(need.line)
                    .font(alone ? Typeface.bodyMedium : Typeface.meta)
                    .foregroundStyle(Palette.ink)
                    .lineLimit(alone ? 3 : 1)
                    .leading(alone ? .row : .meta)
                    .multilineTextAlignment(.leading)
                    .privacySensitive()
                if alone, let who = need.who {
                    Text(who).font(Typeface.caption).foregroundStyle(Palette.ink3).lineLimit(1).privacySensitive()
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private var circular: some View {
        VStack(spacing: 0) {
            Glyph.inbox.image.resizable().scaledToFit().frame(width: 16, height: 16)
            Text(glance.map { $0.waiting.formatted() } ?? "–").font(Typeface.figure)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(glance.map { $0.waiting > 0 ? Words.waitCount($0.waiting) : Words.nothingWaits } ?? Words.signInToSee)
    }

    private var rectangular: some View {
        LockLines(
            glyph: .inbox,
            title: count > 0 ? "\(Words.needsYou) \(count)" : Words.needsYou,
            lines: [items.first?.line ?? (glance == nil ? Words.signInToSee : count > 0 ? Words.waitCount(count) : Words.nothingWaits)]
        )
    }
}

// MARK: - Key numbers

/// Today's key numbers at a glance: what Today's top row leads with (`kpis` for Today), each its name, its figure and
/// how old it is, the age in the warning ink when the feed went quiet or the reading is a week old.
public struct NumbersGlance: View {
    let glance: Glance?
    let size: GlanceSize

    public init(_ glance: Glance?, size: GlanceSize) {
        self.glance = glance
        self.size = size
    }

    private var most: Int { size == .medium ? 4 : 2 }

    public var body: some View {
        VStack(alignment: .leading, spacing: Space.s2) {
            GlanceHead(glyph: .observe, title: Words.keyNumbers)
            if let glance {
                if glance.figures.isEmpty {
                    GlanceEmpty(glyph: .observe, line: Words.noKeyNumbers)
                } else if size == .medium {
                    Spacer(minLength: 0)
                    LazyVGrid(columns: [GridItem(.flexible(), spacing: Space.s4, alignment: .topLeading), GridItem(.flexible(), alignment: .topLeading)],
                              alignment: .leading, spacing: Space.s3) {
                        ForEach(glance.figures.prefix(most)) { NumberLine(figure: $0) }
                    }
                } else {
                    Spacer(minLength: 0)
                    VStack(alignment: .leading, spacing: Space.s2) {
                        ForEach(glance.figures.prefix(most)) { NumberLine(figure: $0) }
                    }
                }
            } else {
                GlanceEmpty(glyph: .lock, line: Words.signInToSee)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// One key number: its name, its figure, and how old it is.
struct NumberLine: View {
    let figure: Glance.Figure

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(figure.label).font(Typeface.caption).foregroundStyle(Palette.ink3).lineLimit(1)
            Text(figure.said)
                .font(Typeface.figure)
                .foregroundStyle(figure.met == false ? Palette.red : Palette.ink)
                .tracking(Typeface.tight(22))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .privacySensitive()
            if let age = figure.age {
                Text(age).font(Typeface.caption).foregroundStyle(figure.old == true ? Palette.warn : Palette.ink3).lineLimit(1).minimumScaleFactor(0.85)
            }
        }
        .accessibilityElement(children: .combine)
    }
}

/// The Tell button: one press opens Tell with the keyboard up.
public struct TellGlance: View {
    let size: GlanceSize

    public init(size: GlanceSize) { self.size = size }

    public var body: some View {
        if size == .circular {
            Glyph.plus.image.resizable().scaledToFit().frame(width: 22, height: 22)
                .accessibilityLabel(Words.tellTitle)
        } else {
            VStack(alignment: .leading, spacing: Space.s2) {
                IconWell(.plus, size: .card)
                Spacer(minLength: 0)
                Text(Words.tellTitle).font(Typeface.tileHeading).foregroundStyle(Palette.ink)
                Text("Say one thing. It goes in the right place.").font(Typeface.meta).foregroundStyle(Palette.ink3).lineLimit(2)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}

// MARK: - Coming up

/// Coming up (Today's own tile): what falls due with money on it in the next 30 days, soonest first, in the record's words.
public struct DueGlance: View {
    let glance: Glance?
    let size: GlanceSize

    public init(_ glance: Glance?, size: GlanceSize) {
        self.glance = glance
        self.size = size
    }

    private var most: Int { size == .medium ? 3 : 2 }

    /// The Lock Screen's line: what falls due next and how much, or why there is none.
    private var dueLine: String {
        guard let glance else { return Words.signInToSee }
        guard let first = glance.due?.first else { return Words.nothingDue }
        return [first.day, first.text, first.figure].compactMap { $0 }.joined(separator: " · ")
    }

    public var body: some View {
        if size == .rectangular || size == .inline {
            LockLines(glyph: .calendar, title: Words.comingUp, lines: [dueLine])
        } else {
            VStack(alignment: .leading, spacing: Space.s2) {
                GlanceHead(glyph: .calendar, title: Words.comingUp)
                if let glance {
                    let due = glance.due ?? []
                    if due.isEmpty {
                        GlanceEmpty(glyph: .check, line: Words.nothingDue)
                    } else if size == .medium {
                        VStack(spacing: 0) {
                            ForEach(Array(due.prefix(most).enumerated()), id: \.element.id) { index, line in
                                DueLine(line: line)
                                    .frame(maxHeight: .infinity)
                                if index < min(due.count, most) - 1 { Hairline() }
                            }
                        }
                        .frame(maxHeight: .infinity, alignment: .top)
                    } else if let line = due.first {
                        Spacer(minLength: 0)
                        if let figure = line.figure {
                            Text(figure).font(Typeface.figure).tracking(Typeface.tight(22)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6).privacySensitive()
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(line.text).font(Typeface.meta).foregroundStyle(Palette.ink).lineLimit(2).leading(.meta).privacySensitive()
                            if let day = line.day { Text(day).font(Typeface.caption).foregroundStyle(Palette.ink3).lineLimit(1) }
                        }
                    }
                } else {
                    GlanceEmpty(glyph: .lock, line: Words.signInToSee)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

/// One line of Coming up on a wide card: the day, what falls due, and its amount at the far end.
private struct DueLine: View {
    let line: Glance.Due

    var body: some View {
        HStack(spacing: Space.s3) {
            if let day = line.day {
                Text(day).font(Typeface.caption).foregroundStyle(Palette.ink3).lineLimit(1).frame(width: 52, alignment: .leading)
            }
            Text(line.text).font(Typeface.meta).foregroundStyle(Palette.ink).lineLimit(1).privacySensitive()
            Spacer(minLength: Space.s2)
            if let figure = line.figure {
                Text(figure).font(Typeface.meta).monospacedDigit().foregroundStyle(figure.hasPrefix("+") ? Palette.good : Palette.ink).lineLimit(1).privacySensitive()
            }
        }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - A number from Today, picked

/// One of Today's numbers, the one he picked in the widget's settings, large: its name, its figure, how old it is.
public struct FigureGlance: View {
    let glance: Glance?
    let metric: String?

    public init(_ glance: Glance?, metric: String?) {
        self.glance = glance
        self.metric = metric
    }

    private var figure: Glance.Figure? {
        guard let figures = glance?.figures else { return nil }
        return figures.first { $0.metric == metric } ?? (metric == nil ? figures.first : nil)
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: Space.s1) {
            GlanceHead(glyph: .observe, title: Words.todayNumber)
            if let figure {
                Spacer(minLength: 0)
                Text(figure.said)
                    .font(Typeface.hero)
                    .tracking(Typeface.tight(30))
                    .foregroundStyle(figure.met == false ? Palette.red : Palette.ink)
                    .lineLimit(1)
                    .minimumScaleFactor(0.5)
                    .privacySensitive()
                Text(figure.label).font(Typeface.meta).foregroundStyle(Palette.ink2).lineLimit(2).leading(.meta)
                if let age = figure.age {
                    Text(age).font(Typeface.caption).foregroundStyle(figure.old == true ? Palette.warn : Palette.ink3).lineLimit(1)
                }
            } else {
                GlanceEmpty(glyph: glance == nil ? .lock : .observe, line: glance == nil ? Words.signInToSee : Words.pickNumber)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Agents now

/// A session's state word as the web draws it (`StateWord`): a dot and the word in its colour, red only for one that
/// asks him something.
struct StateWord: View {
    let agent: Glance.Agent
    var minutes: String? = nil

    static func ink(_ tone: Glance.Agent.Tone) -> Color {
        switch tone {
        case .bad: Palette.red
        case .info: Palette.info
        case .good: Palette.good
        case .warn: Palette.warn
        case .mute: Palette.ink3
        }
    }

    var body: some View {
        HStack(spacing: 5) {
            Circle().fill(Self.ink(agent.tone)).frame(width: 6, height: 6)
            Text(agent.word).foregroundStyle(Self.ink(agent.tone)).privacySensitive()
            if let minutes { Text("· \(minutes)").foregroundStyle(Palette.ink3) }
        }
        .font(Typeface.caption)
        .lineLimit(1)
    }
}

/// Agents now (Today's own tile): the sessions open now, the one that needs him first, then working, then ready; each its
/// name, its state word and its minutes. A press opens the session's conversation in Agents.
public struct AgentsGlance: View {
    let glance: Glance?
    let size: GlanceSize
    let now: Date

    public init(_ glance: Glance?, size: GlanceSize, now: Date = Date()) {
        self.glance = glance
        self.size = size
        self.now = now
    }

    private var agents: [Glance.Agent] { glance?.agents ?? [] }
    private var asking: Int { agents.filter(\.asks).count }
    private var working: Int { agents.filter { $0.tone == .info }.count }

    /// "1 needs you · 2 working", what the board's head says (`boardSub`), cut to what is there.
    private var counts: String {
        guard glance != nil else { return Words.signInToSee }
        guard glance?.agents != nil else { return Words.agentsOwner }
        guard !agents.isEmpty else { return Words.noAgents }
        var parts: [String] = []
        if asking > 0 { parts.append("\(asking) needs you") }
        if working > 0 { parts.append("\(working) working") }
        let rest = agents.count - asking - working
        if rest > 0 { parts.append("\(rest) ready") }
        return parts.joined(separator: " · ")
    }

    public var body: some View {
        switch size {
        case .inline:
            Label { Text(counts) } icon: { Glyph.session.image }
        case .rectangular, .circular:
            LockLines(glyph: .session, title: agents.isEmpty ? Words.agentsNow : counts,
                      lines: agents.isEmpty ? [counts] : agents.prefix(2).map { "\($0.name) · \($0.word.lowercased())\(Reads.minutesSaid($0, now: now).map { " · \($0)" } ?? "")" })
        case .small, .medium:
            VStack(alignment: .leading, spacing: Space.s2) {
                GlanceHead(glyph: .session, title: Words.agentsNow, count: asking, red: true)
                if glance == nil {
                    GlanceEmpty(glyph: .lock, line: Words.signInToSee)
                } else if agents.isEmpty {
                    GlanceEmpty(glyph: .session, line: counts)
                } else {
                    let rows = Array(agents.prefix(size == .medium ? 4 : 3))
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(Array(rows.enumerated()), id: \.element.id) { i, agent in
                            if size == .medium {
                                Link(destination: GlanceLink.open(agent.path)) { wide(agent) }
                            } else {
                                narrow(agent)
                            }
                            if i < rows.count - 1 { Hairline() }
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private func narrow(_ agent: Glance.Agent) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(agent.name).font(Typeface.meta).foregroundStyle(Palette.ink).lineLimit(1).privacySensitive()
            StateWord(agent: agent, minutes: Reads.minutesSaid(agent, now: now))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private func wide(_ agent: Glance.Agent) -> some View {
        HStack(spacing: Space.s3) {
            Text(agent.name).font(Typeface.meta).foregroundStyle(Palette.ink).lineLimit(1).privacySensitive()
            Spacer(minLength: Space.s2)
            StateWord(agent: agent, minutes: Reads.minutesSaid(agent, now: now))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - New to read

/// New to read (Today's own tile): the pages new since he last read them first, then the latest read, three; a press
/// opens the page.
public struct ReadGlance: View {
    let glance: Glance?
    let size: GlanceSize

    public init(_ glance: Glance?, size: GlanceSize) {
        self.glance = glance
        self.size = size
    }

    private var pages: [Glance.Page] { glance?.reading ?? [] }
    private var fresh: Int { pages.filter(\.fresh).count }

    public var body: some View {
        switch size {
        case .rectangular, .inline, .circular:
            LockLines(glyph: .doc, title: fresh > 0 ? "\(Words.newToRead) \(fresh)" : Words.newToRead,
                      lines: [pages.first(where: \.fresh)?.title ?? (glance == nil ? Words.signInToSee : Words.nothingNew)])
        case .small, .medium:
            VStack(alignment: .leading, spacing: Space.s2) {
                GlanceHead(glyph: .doc, title: Words.newToRead, count: fresh, red: false)
                if glance == nil {
                    GlanceEmpty(glyph: .lock, line: Words.signInToSee)
                } else if pages.isEmpty {
                    GlanceEmpty(glyph: .doc, line: Words.nothingNew)
                } else if size == .small, let page = pages.first {
                    Spacer(minLength: 0)
                    Text(page.title).font(Typeface.bodyMedium).foregroundStyle(Palette.ink).lineLimit(3).leading(.row).privacySensitive()
                    line(page)
                } else {
                    let rows = Array(pages.prefix(3))
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(Array(rows.enumerated()), id: \.element.id) { i, page in
                            Link(destination: GlanceLink.open(page.path)) {
                                VStack(alignment: .leading, spacing: 0) {
                                    Text(page.title).font(Typeface.meta).foregroundStyle(Palette.ink).lineLimit(1).privacySensitive()
                                    line(page)
                                }
                                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                            }
                            if i < rows.count - 1 { Hairline() }
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private func line(_ page: Glance.Page) -> some View {
        HStack(spacing: 5) {
            if page.fresh { Text(Words.new).foregroundStyle(Palette.info) }
            Text(page.sub).foregroundStyle(Palette.ink3)
        }
        .font(Typeface.caption)
        .lineLimit(1)
        .accessibilityElement(children: .combine)
    }
}

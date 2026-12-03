import Foundation

/// What the widgets, the menu bar and the intents show at a glance (plan 3.10), each part what Today's own tile says:
/// what needs you (Work's Needs you, the badge's count), the key numbers Today's top row leads with and how old each is,
/// what is coming up in the next 30 days, the agents open now, and the pages new to read.
///
/// READ BY `Calls.glance` (`GlanceRead.swift`), KEPT IN THE APP GROUP (`Kept`), so a widget draws at once and the last
/// answer stands in offline; it goes with everything else kept on sign-out, a 401 or access ending. What each part says
/// is worked out here (`Reads`), with no screen and no network, so `apple-glance.test.mjs` holds every line.
nonisolated public struct Glance: Codable, Sendable, Equatable {
    public struct Question: Codable, Sendable, Equatable, Identifiable, Hashable {
        public let id: String
        public let question: String
        public var path: String { "/decide/\(id)" }

        public init(id: String, question: String) {
            self.id = id
            self.question = question
        }
    }

    /// One key number, said as Today's tile says it.
    public struct Figure: Codable, Sendable, Equatable, Identifiable, Hashable {
        public let metric: String
        /// "Shop revenue": the project, then the number's own name.
        public let label: String
        /// "$3,138", "2,501", "No reading yet".
        public let said: String
        /// False when it misses its own target; nil when it has none. Today's tile draws no target, so key numbers say nil.
        public let met: Bool?
        /// How old it is: "Counted 3 days ago", or "No reading since 11 Nov" for a feed gone quiet.
        public var age: String? = nil
        /// The age in the warning ink: a feed gone quiet, or a reading a week old or more.
        public var old: Bool? = nil
        public var id: String { metric }

        public init(metric: String, label: String, said: String, met: Bool?, age: String? = nil, old: Bool? = nil) {
            self.metric = metric
            self.label = label
            self.said = said
            self.met = met
            self.age = age
            self.old = old
        }
    }

    /// One line of Coming up: what falls due, the day ("Today", "5 Dec"), and its amount with its way ("−$2,600").
    public struct Due: Codable, Sendable, Equatable, Identifiable, Hashable {
        public let text: String
        public let at: String
        public var day: String? = nil
        public var figure: String? = nil
        public var id: String { "\(at) \(text)" }

        public init(text: String, at: String, day: String? = nil, figure: String? = nil) {
            self.text = text
            self.at = at
            self.day = day
            self.figure = figure
        }
    }

    /// One thing in Needs you, as Work lists it: a tool permission a session waits on, a question, or an agent's message.
    public struct Need: Codable, Sendable, Equatable, Identifiable, Hashable {
        public enum Kind: String, Codable, Sendable { case permit, question, message }
        public let key: String
        public let kind: Kind
        /// The ask on one line, in its own words.
        public let line: String
        /// Who asks: "Claude", "2 sessions"; nil for a question the record asks.
        public let who: String?
        /// Where a press opens it.
        public let path: String
        public var id: String { "\(kind.rawValue):\(key)" }
    }

    /// One session open now, as Today's Agents now lists it.
    public struct Agent: Codable, Sendable, Equatable, Identifiable, Hashable {
        public enum Tone: String, Codable, Sendable { case bad, info, good, warn, mute }
        /// Its handle, `S12`: never drawn, only where a press goes.
        public let run: String
        public let name: String
        /// "Needs you", "Working", "Ready", or the record's own word for it.
        public let word: String
        public let tone: Tone
        /// What it is doing, in its own words.
        public let now: String
        /// Since when its minutes count: the ask it is working on, else its last move.
        public let since: Date?
        public var id: String { run }
        public var path: String { "/agents/\(run)" }
        public var asks: Bool { tone == .bad }
    }

    /// One page as Today's New to read lists it.
    public struct Page: Codable, Sendable, Equatable, Identifiable, Hashable {
        public let slug: String
        /// "Garden site: Week recap", with the project where the title does not say it.
        public let title: String
        /// "Recap · today 09:12 · 2 wait on you".
        public let sub: String
        /// New since he last read it.
        public let fresh: Bool
        public var id: String { slug }
        /// A document page's address is small letters, digits and dashes (`doc-seen.ts`), so it goes as it is.
        public var path: String { "/p/\(slug)" }
    }

    /// What needs you, Work's count: the number the app's badge says.
    public var waiting: Int
    public var questions: [Question]
    public var figures: [Figure]
    public var record: String?
    public var readAt: Date
    /// Coming up, the next 30 days; nil from a glance kept before it was read.
    public var due: [Due]? = nil
    /// Needs you's first few, Work's order; nil from a glance kept before it was read.
    public var needs: [Need]? = nil
    /// The sessions open now; nil where the record does not say (not his own, or an older host).
    public var agents: [Agent]? = nil
    /// New to read; nil where the record keeps no document pages.
    public var reading: [Page]? = nil

    public init(waiting: Int, questions: [Question], figures: [Figure], record: String?, readAt: Date, due: [Due]? = nil, needs: [Need]? = nil, agents: [Agent]? = nil, reading: [Page]? = nil) {
        self.waiting = waiting
        self.questions = questions
        self.figures = figures
        self.record = record
        self.readAt = readAt
        self.due = due
        self.needs = needs
        self.agents = agents
        self.reading = reading
    }

    public static let empty = Glance(waiting: 0, questions: [], figures: [], record: nil, readAt: .distantPast)

    /// The first thing that waits on him, in Work's order: a permission, a question, or what an agent asked back.
    public var firstNeed: String? { needs?.first?.line ?? questions.first?.question }

    /// A record that shows something, for a widget's gallery preview: never a person's real words.
    public static let sample = Glance(
        waiting: 4,
        questions: [
            Question(id: "SG1", question: "Which account pays the studio rent?"),
            Question(id: "SG2", question: "Send Acme a reminder about the invoice?"),
        ],
        figures: [
            Figure(metric: "cash-now", label: "Cash now", said: "£12,480", met: nil, age: "Counted today", old: false),
            Figure(metric: "shop-revenue", label: "Shop revenue", said: "£3,138", met: nil, age: "Counted yesterday", old: false),
            Figure(metric: "newsletter", label: "Newsletter readers", said: "2,501", met: nil, age: "No reading since 11 Nov", old: true),
        ],
        record: "The Studio",
        readAt: Date(),
        due: [
            Due(text: "Studio rent", at: "2026-11-06", day: "6 Nov", figure: "−£1,850"),
            Due(text: "Invoice to Acme", at: "2026-11-09", day: "9 Nov", figure: "+£4,800"),
        ],
        needs: [
            Need(key: "p1", kind: .permit, line: "Run the test suite", who: "Garden site", path: "/?work"),
            Need(key: "SG1", kind: .question, line: "Which account pays the studio rent?", who: nil, path: "/decide/SG1"),
            Need(key: "t1", kind: .message, line: "Two invoices are late. Should I send both a reminder today?", who: "Claude", path: "/?work"),
        ],
        agents: [
            Agent(run: "S1", name: "Garden site", word: "Needs you", tone: .bad, now: "Asks: which photo leads the page?", since: Date().addingTimeInterval(-4 * 60)),
            Agent(run: "S2", name: "Invoices", word: "Working", tone: .info, now: "Matching the October payments", since: Date().addingTimeInterval(-12 * 60)),
            Agent(run: "S3", name: "Newsletter", word: "Ready", tone: .good, now: "Wrote the draft for Friday", since: Date().addingTimeInterval(-50 * 60)),
        ],
        reading: [
            Page(slug: "week-recap", title: "Garden site: Week recap", sub: "Recap · today 09:12", fresh: true),
            Page(slug: "spring-plan", title: "Spring launch plan", sub: "Plan · 1 Dec · 2 wait on you", fresh: true),
            Page(slug: "october-report", title: "October report", sub: "Report · 2 Nov", fresh: false),
        ]
    )
}

/// What each part of a glance says, worked out from the record's answers as the web works it out for Today
/// (`today-top.ts`, `braindog-render` `kpis.ts`, `agents/board.ts`, `record/told-live.ts`). No screen, no network.
nonisolated public enum Reads {
    static let day = 86_400.0
    static let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    static let minus = "\u{2212}"

    // MARK: days

    /// The day an instant falls on in `zone`, as the record writes days: `2026-12-03`.
    public static func dayOf(_ date: Date, zone: TimeZone = .current) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 1970, c.month ?? 1, c.day ?? 1)
    }

    static func isDay(_ s: String) -> Bool { s.count == 10 && s.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil }

    /// A stored day or instant as a moment: a bare day is its midnight in UTC, as the web reads one.
    public static func instant(_ s: String?) -> Date? {
        guard let s, !s.isEmpty else { return nil }
        if isDay(s) { return midnight(s) }
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: s)
    }

    static func midnight(_ day: String) -> Date? {
        let p = day.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }

    /// Whole days from one day to another.
    static func daysFrom(_ from: String, _ to: String) -> Int? {
        guard let a = midnight(from), let b = midnight(to) else { return nil }
        return Int((b.timeIntervalSince(a) / day).rounded())
    }

    /// A day as a person says it, "2 Nov", with the year when it is not today's (`daySaid`).
    public static func daySaid(_ day: String, today: String) -> String {
        let p = day.split(separator: "-").map(String.init)
        guard p.count == 3, let m = Int(p[1]), let d = Int(p[2]), (1...12).contains(m) else { return day }
        return "\(d) \(months[m - 1])\(p[0] == String(today.prefix(4)) ? "" : " \(p[0])")"
    }

    // MARK: words

    /// Minutes as a person says them: "under a minute", "9 min", "3 h 20 min" (`dur`).
    public static func dur(_ minutes: Int) -> String {
        let m = max(0, minutes)
        if m < 1 { return "under a minute" }
        if m < 60 { return "\(m) min" }
        let h = m / 60
        let r = m % 60
        return r == 0 ? "\(h) h" : "\(h) h \(r) min"
    }

    /// Whole minutes from a moment to now, never below nought.
    public static func minutes(since: Date?, now: Date) -> Int {
        guard let since else { return 0 }
        return max(0, Int((now.timeIntervalSince(since) / 60).rounded()))
    }

    /// Words on one line, cut where they run long.
    static func oneLine(_ s: String, _ most: Int) -> String {
        let one = s.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        guard one.count > most else { return one }
        return String(one.prefix(most - 1)).trimmingCharacters(in: .whitespaces) + "…"
    }

    static func text(_ v: JSONValue?) -> String? {
        guard let s = v?.string?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return nil }
        return s
    }

    // MARK: key numbers

    /// The key numbers Today's top row leads with (`tilesOf`): the `kpis` block read `for: today`, in the record's
    /// order, six at most, each its figure, its name and how old it is.
    public static func numbers(_ kpis: [JSONValue], now: Date, zone: TimeZone = .current, most: Int = 6) -> [Glance.Figure] {
        kpis.prefix(most).compactMap { number($0, now: now, zone: zone) }
    }

    static func number(_ k: JSONValue, now: Date, zone: TimeZone) -> Glance.Figure? {
        guard let name = text(k["name"]) else { return nil }
        let project = text(k["project"])
        let unit = text(k["unit"])
        let money = unit.map(isMoney) ?? false
        let kind = text(k["kind"]) ?? (unit == "%" ? "share" : money ? "flow" : "level")
        let period = periodOf(text(k["every"]))
        let today = dayOf(now, zone: zone)
        var reads: [(t: Date, n: Double, day: String)] = []
        for p in k["points"]?.array ?? [] {
            guard let at = text(p["at"]), let t = instant(at) else { continue }
            let day = isDay(at) ? at : dayOf(t, zone: zone)
            if let amount = text(p["amount"]) {
                guard let a = amountOf(amount) else { continue }
                if money {
                    guard a.currency == unit else { continue }
                    reads.append((t, a.minor, day))
                } else {
                    reads.append((t, a.minor / pow(10, Double(Money.exponent[a.currency] ?? 2)), day))
                }
            } else if let v = p["value"]?.number, v.isFinite {
                reads.append((t, money ? (v * pow(10, Double(Money.exponent[unit ?? ""] ?? 2))).rounded() : v, day))
            }
        }
        reads.sort { $0.t < $1.t }
        /* A FLOW SAYS ITS LAST WHOLE PERIOD, the one still running where there is no whole one; anything else its newest. */
        var shown: Double?
        if kind == "flow", !reads.isEmpty {
            var sums: [Date: Double] = [:]
            for r in reads { sums[startOf(r.t, period), default: 0] += r.n }
            let running = startOf(now, period)
            let whole = sums.keys.filter { $0 != running }.sorted()
            shown = whole.last.flatMap { sums[$0] } ?? sums[running]
        } else {
            shown = reads.last?.n
        }
        let said = shown.map { figure($0, unit: unit) } ?? "No reading yet"
        /* HOW OLD IT IS, as Today says it: a feed the record says went quiet in the warning ink, else its newest day. */
        let quiet = k["stale"]?["stale"] == .bool(true)
        let last = reads.last
        let age: String?
        let old: Bool
        if quiet {
            age = last.map { "No reading since \(daySaid($0.day, today: today))" } ?? "No reading yet"
            old = true
        } else if let last, let days = daysFrom(last.day, today) {
            let d = max(0, days)
            age = "Counted \(d == 0 ? "today" : d == 1 ? "yesterday" : "\(d.formatted(.number.locale(Locale(identifier: "en_GB")))) days ago")"
            old = d >= 7
        } else {
            age = nil
            old = false
        }
        let key = text(k["kpi"]) ?? "\(project ?? ""):\(name)"
        return Glance.Figure(metric: key, label: label(name: name, project: project), said: said, met: nil, age: age, old: old)
    }

    /// The project's name, then the number's own without the stretch it is counted over: "Shop revenue" (`labelOf`).
    public static func label(name: String, project: String?) -> String {
        var n = name.trimmingCharacters(in: .whitespaces)
        if let r = n.range(of: #", ((?:last|past|this) [a-z0-9 ]+)$"#, options: [.regularExpression, .caseInsensitive]) { n.removeSubrange(r) }
        guard let project, !project.isEmpty else { return n }
        let plainFirst = n.range(of: #"^[A-Z][a-z]"#, options: .regularExpression) != nil && n.range(of: #"^[A-Z][a-z]+[A-Z]"#, options: .regularExpression) == nil
        return "\(project) \(plainFirst ? n.prefix(1).lowercased() + n.dropFirst() : n)"
    }

    static func isMoney(_ unit: String) -> Bool { unit.range(of: #"^[A-Z]{3}$"#, options: .regularExpression) != nil }

    /// "USD 12.50" as a currency and its minor units.
    static func amountOf(_ s: String) -> (currency: String, minor: Double)? {
        let parts = s.split(separator: " ")
        guard parts.count == 2, isMoney(String(parts[0])) else { return nil }
        let code = String(parts[0])
        let exp = Money.exponent[code] ?? 2
        let raw = parts[1].replacingOccurrences(of: ",", with: "")
        guard let n = Double(raw), n.isFinite else { return nil }
        return (code, (n * pow(10, Double(exp))).rounded())
    }

    enum Period { case day, week, month }

    static func periodOf(_ every: String?) -> Period { every == "1w" ? .week : every == "1d" || every == "1h" ? .day : .month }

    static func startOf(_ t: Date, _ p: Period) -> Date {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        let c = calendar.dateComponents([.year, .month, .day, .weekday], from: t)
        if p == .month { return calendar.date(from: DateComponents(year: c.year, month: c.month, day: 1)) ?? t }
        let d = calendar.date(from: DateComponents(year: c.year, month: c.month, day: c.day)) ?? t
        return p == .day ? d : d.addingTimeInterval(-Double(((c.weekday ?? 2) + 5) % 7) * day)
    }

    /// A number in its unit as every screen writes it (`kpiFigure`): money whole, by its sign; a count by its size.
    public static func figure(_ n: Double, unit: String?) -> String {
        if let unit, isMoney(unit) { return Money.said(minor: n, currency: unit, whole: true) }
        let a = abs(n)
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "en_GB")
        f.maximumFractionDigits = a >= 1000 ? 0 : a >= 10 ? 1 : 2
        let said = f.string(from: NSNumber(value: a)) ?? "\(a)"
        let main = "\(n < 0 && said != "0" ? minus : "")\(said)"
        /* THE UNIT WORD IS LEFT TO THE NAME, as Today's own tile leaves it (`today-top.ts`, the figure's main part):
           "Beta users 412", never "412 users" under it. A share keeps its sign. */
        return (unit ?? "").trimmingCharacters(in: .whitespaces) == "%" ? "\(main)%" : main
    }

    // MARK: coming up

    /// What falls due in the next 30 days, from the rows Today's own Coming up reads (`comingRows`): today first, soonest
    /// first, six at most; a day gone is not ahead.
    public static func coming(_ entries: [JSONValue], today: String, most: Int = 6, days: Int = 30) -> [Glance.Due] {
        guard let start = midnight(today) else { return [] }
        let last = dayOf(start.addingTimeInterval(Double(days) * day + 12 * 3600), zone: TimeZone(identifier: "UTC")!)
        let rows = entries.compactMap { e -> Glance.Due? in
            let fields = e["fields"]
            guard let on = text(fields?["day"]), let title = text(fields?["title"]), isDay(on), on >= today, on <= last else { return nil }
            var figure: String?
            if let minor = fields?["amount"]?["amount"]?.number, let code = text(fields?["amount"]?["currency"]) {
                figure = (fields?["direction"]?.string == "out" ? minus : "+") + Money.said(minor: abs(minor), currency: code)
            }
            return Glance.Due(text: title, at: on, day: on == today ? "Today" : daySaid(on, today: today), figure: figure)
        }
        return Array(rows.enumerated().sorted { $0.element.at == $1.element.at ? $0.offset < $1.offset : $0.element.at < $1.element.at }.map(\.element).prefix(most))
    }

    // MARK: needs you

    /// Needs you's items as Work orders its kinds: a permission a session waits on first, then the questions, then what
    /// agents asked back (`KIND_FIRST`). Tasks handed back are counted in the badge's number and listed in Work.
    public static func needs(permits: [JSONValue], questions: [JSONValue], told: [JSONValue], work: String = "/?work") -> [Glance.Need] {
        var out: [Glance.Need] = []
        for p in permits {
            guard let key = text(p["key"]), let label = text(p["label"]) else { continue }
            let names = (p["runs"]?.array ?? []).compactMap { text($0["name"]) }
            let who = names.count == 1 ? names[0] : names.isEmpty ? nil : "\(names.count) sessions"
            out.append(Glance.Need(key: key, kind: .permit, line: oneLine(label, 120), who: who, path: work))
        }
        for q in questions {
            guard let id = text(q["id"]), let line = text(q["question"]) else { continue }
            out.append(Glance.Need(key: id, kind: .question, line: oneLine(line, 120), who: nil, path: "/decide/\(id)"))
        }
        for t in told {
            guard let id = text(t["id"]) else { continue }
            let run = text(t["taken_by"]).flatMap { $0.range(of: #"^S[1-9][0-9]*$"#, options: .regularExpression) != nil ? $0 : nil }
            out.append(Glance.Need(key: id, kind: .message, line: askOf(t), who: agentName(text(t["to_agent"])), path: run.map { "/agents/\($0)" } ?? work))
        }
        return out
    }

    /// The newest question in a thread waiting on him, on one line (`askOf`): the agent's words, else what it is about.
    static func askOf(_ t: JSONValue) -> String {
        let asked = (t["replies"]?.array ?? []).last { $0["state"]?.string == "needs_you" }.flatMap { text($0["said"]) } ?? text(t["reply"]) ?? ""
        let words = asked.isEmpty ? "About \u{201C}\(oneLine(text(t["said"]) ?? "", 60))\u{201D}" : lastQuestion(asked)
        return oneLine(words, 120)
    }

    /// The sentence that asks, with what comes before it while it fits on the line (`lastQuestion`).
    public static func lastQuestion(_ said: String) -> String {
        let flat = said.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
        var parts: [String] = []
        var current = ""
        for ch in flat {
            current.append(ch)
            if ".!?".contains(ch) { parts.append(current); current = "" }
        }
        if !current.isEmpty { parts.append(current) }
        parts = parts.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        guard !parts.isEmpty else { return said }
        var at = parts.count - 1
        while at > 0 && !parts[at].hasSuffix("?") { at -= 1 }
        guard parts[at].hasSuffix("?") else { return parts[0] }
        var from = at
        while from > 0 && parts[(from - 1)...at].joined(separator: " ").count <= 120 { from -= 1 }
        return parts[from...at].joined(separator: " ")
    }

    static func agentName(_ kind: String?) -> String {
        let key = kind?.lowercased().replacingOccurrences(of: "agent:", with: "") ?? ""
        let names = ["claude": "Claude", "codex": "Codex", "cursor": "Cursor", "gemini": "Gemini", "chatgpt": "ChatGPT"]
        return names[key] ?? "An agent"
    }

    // MARK: agents now

    static let wordOfState = ["needs_you": "Needs you", "working": "Working", "ready": "Ready", "check": "To check", "silent": "Quiet", "stopped": "Stopped", "ended": "Ended"]
    static let states: Set<String> = Set(wordOfState.keys)

    /// The sessions open now as Today's Agents now lists them (`agentRows`): the one that needs him first, then working,
    /// then ready, the newest first in each; each its name, its state word and since when its minutes count.
    public static func agents(_ board: JSONValue) -> [Glance.Agent] {
        let rows = (board["sessions"]?.array ?? []).enumerated().compactMap { i, o -> (rank: Int, last: String, i: Int, agent: Glance.Agent)? in
            guard let run = text(o["run"]) else { return nil }
            let state = text(o["state"]).flatMap { states.contains($0) ? $0 : nil } ?? "ready"
            guard state != "ended", state != "stopped" else { return nil }
            let asking = text(o["asking"]?["q"]) != nil
            let group = asking || state == "needs_you" ? 0 : state == "working" ? 1 : 2
            let tone: Glance.Agent.Tone = group == 0 ? .bad : state == "working" ? .info : state == "ready" ? .good : state == "check" ? .warn : .mute
            let word = o["word"]?.string?.trimmingCharacters(in: .whitespacesAndNewlines).nilIfEmpty ?? (group == 0 ? "Needs you" : wordOfState[state] ?? "Ready")
            let name = text(o["project"]?["name"]).flatMap { text(o["project"]?["id"]) == nil ? nil : $0 } ?? runName(text(o["name"]), cwd: text(o["where"]?["cwd"]))
            let lastAt = text(o["lastAt"])
            let since = state == "working" ? (instant(text(o["lastAsk"]?["at"])) ?? instant(lastAt)) : instant(lastAt)
            let now = text(o["now"]) ?? text(o["lastAsk"]?["text"]) ?? ""
            return (group, lastAt ?? "", i, Glance.Agent(run: run, name: name, word: word, tone: tone, now: oneLine(now, 120), since: since))
        }
        return rows.sorted { a, b in a.rank != b.rank ? a.rank < b.rank : a.last != b.last ? a.last > b.last : a.i < b.i }.map(\.agent)
    }

    /// A run with no project by its own title while that is short, else the folder it runs in (not a home), else the title.
    public static func runName(_ title: String?, cwd: String?) -> String {
        if let title, title.count <= 28 { return title }
        let home = cwd.map { $0.range(of: #"^(?:~|/(?:Users|home)/[^/]+|/root|[A-Za-z]:[\\/]Users[\\/][^\\/]+)[\\/]?$"#, options: .regularExpression) != nil } ?? true
        let folder = home ? nil : cwd?.split(whereSeparator: { $0 == "/" || $0 == "\\" }).last.map(String.init)
        return folder ?? title ?? "A session"
    }

    /// The minutes a row says: "12 min", "3 h".
    public static func minutesSaid(_ a: Glance.Agent, now: Date) -> String? {
        a.since.map { dur(minutes(since: $0, now: now)) }
    }

    /// What "What are my agents doing" says: one sentence a session, the one that needs him first.
    public static func agentsSaid(_ agents: [Glance.Agent], now: Date) -> String {
        guard !agents.isEmpty else { return "No agent is open now." }
        return agents.prefix(5).map { a in
            let mins = minutesSaid(a, now: now).map { a.tone == .info ? ", \($0) in" : ", \($0) ago" } ?? ""
            return "\(a.name): \(a.word.lowercased())\(mins)."
        }.joined(separator: " ") + (agents.count > 5 ? " And \(agents.count - 5) more." : "")
    }

    /// The sessions Siri and Shortcuts offer for what he said ("Tell garden…"): each whose name holds his words, case
    /// and accents aside; all of them for no words.
    public static func sessions(_ open: [Glance.Agent], matching words: String) -> [Glance.Agent] {
        let said = words.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !said.isEmpty else { return open }
        return open.filter { $0.name.range(of: said, options: [.caseInsensitive, .diacriticInsensitive]) != nil }
    }

    /// Whether a message waits for the session's next stop (`when: next`): only when he asked for that and it is working;
    /// a session not at work reads it at once, as the web's `tellSession` sends it.
    public static func held(_ agent: Glance.Agent, queued: Bool) -> Bool {
        queued && agent.tone == .info
    }

    // MARK: new to read

    /// How long a page never opened counts as new (`NEW_FOR_MS`).
    static let newFor = 7 * day

    /// Whether a page is new for this reader (`isNew`): rewritten since he read it, or written this week and never opened.
    public static func isNew(version: Int, written: String?, seen: Int, now: Date) -> Bool {
        if seen > 0 { return version > seen }
        guard let at = instant(written) else { return false }
        return now.timeIntervalSince(at) <= newFor
    }

    /// The pages Today's New to read lists (`readRows`): the new ones first, newest first, then the latest read, three.
    /// `seen` is what this device read of each, by its address, as the web keeps it (`doc-seen.ts`).
    public static func reading(_ pages: [JSONValue], seen: [String: Int], now: Date, zone: TimeZone = .current, most: Int = 3) -> [Glance.Page] {
        let today = dayOf(now, zone: zone)
        let rows = pages.compactMap { p -> (fresh: Bool, written: String, page: Glance.Page)? in
            guard let slug = text(p["slug"]), let title = text(p["title"]) else { return nil }
            let kind = text(p["kind"]) ?? "report"
            let written = text(p["written"])
            let fresh = isNew(version: Int(p["version"]?.number ?? 0), written: written, seen: seen[slug] ?? 0, now: now)
            let project = text(p["project"])
            let titled = project.map { title.lowercased().contains($0.lowercased()) ? title : "\($0): \(title)" } ?? title
            let waits = Int(p["waits"]?.number ?? 0)
            let when = written.flatMap { w in instant(w).map { writtenSaid($0, raw: w, today: today, zone: zone) } }
            let sub = [kind == "recap" ? "Recap" : kind == "plan" ? "Plan" : "Report", when, waits > 0 ? "\(waits) \(waits == 1 ? "waits" : "wait") on you" : nil]
                .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
            return (fresh, written ?? "", Glance.Page(slug: slug, title: titled, sub: sub, fresh: fresh))
        }
        return Array(rows.sorted { a, b in a.fresh != b.fresh ? a.fresh : a.written > b.written }.map(\.page).prefix(most))
    }

    /// When a page was written: "today 09:12", "yesterday", "1 Dec".
    static func writtenSaid(_ at: Date, raw: String, today: String, zone: TimeZone) -> String {
        let on = isDay(raw) ? raw : dayOf(at, zone: zone)
        if on == today {
            if isDay(raw) { return "today" }
            let f = DateFormatter()
            f.locale = Locale(identifier: "en_GB")
            f.timeZone = zone
            f.dateFormat = "HH:mm"
            return "today \(f.string(from: at))"
        }
        if daysFrom(on, today) == 1 { return "yesterday" }
        return daySaid(on, today: today)
    }
}

nonisolated extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
}

/// Money as the record writes it, by its sign where it has one: "$48,210", "£1,850.50", "CHF 120" (`braindog-render`
/// `money`). At a glance a whole amount drops its `.00`, as Today's heroes do; `whole` rounds to the whole unit, as a key
/// number's tile says it.
nonisolated public enum Money {
    static let exponent: [String: Int] = [
        "CLF": 4, "UYW": 4, "BHD": 3, "IQD": 3, "JOD": 3, "KWD": 3, "LYD": 3, "OMR": 3, "TND": 3,
        "BIF": 0, "CLP": 0, "DJF": 0, "GNF": 0, "ISK": 0, "JPY": 0, "KMF": 0, "KRW": 0,
        "PYG": 0, "RWF": 0, "UGX": 0, "UYI": 0, "VND": 0, "VUV": 0, "XAF": 0, "XOF": 0, "XPF": 0,
    ]

    static let symbols: [String: String] = ["USD": "$", "GBP": "£", "EUR": "€", "JPY": "¥", "INR": "₹", "CAD": "CA$", "AUD": "A$"]

    public static func said(minor: Double, currency: String, whole: Bool = false) -> String {
        let code = currency.uppercased()
        let exp = exponent[code] ?? 2
        let negative = minor < 0
        let unit = pow(10, Double(exp))
        let rounded = whole ? (abs(minor) / unit).rounded() * unit : abs(minor).rounded()
        let digits = String(Int64(rounded))
        let padded = String(repeating: "0", count: max(0, exp + 1 - digits.count)) + digits
        let wholePart = String(padded.dropLast(exp))
        let part = String(padded.suffix(exp))
        var groups: [String] = []
        var rest = Substring(wholePart)
        while rest.count > 3 {
            groups.insert(String(rest.suffix(3)), at: 0)
            rest = rest.dropLast(3)
        }
        groups.insert(String(rest), at: 0)
        let grouped = groups.joined(separator: ",")
        let body = exp == 0 || part.allSatisfy({ $0 == "0" }) ? grouped : "\(grouped).\(part)"
        let zero = body.allSatisfy { $0 == "0" || $0 == "," || $0 == "." }
        /* THE SIGN THE PAGE DRAWS WHERE THERE IS ONE ("$48,210", as Today says it); a code that has none stays a code. */
        if let symbol = symbols[code] { return "\(negative && !zero ? "\u{2212}" : "")\(symbol)\(body)" }
        return "\(code) \(negative && !zero ? "\u{2212}" : "")\(body)"
    }
}

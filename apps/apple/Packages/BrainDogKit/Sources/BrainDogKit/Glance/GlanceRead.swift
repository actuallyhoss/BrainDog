import Foundation
#if canImport(WidgetKit)
import WidgetKit
#endif

public extension Calls {
    /// The glance, read now, each part from what Today's own tile reads (`TodayTop.svelte`), writing nothing: one
    /// `previewPage` for the questions, the key numbers (`kpis` for Today) and Coming up (`deadlines`, the next 30 days);
    /// the permissions sessions wait on and what agents asked back, for Needs you; the agents board; and the pages.
    ///
    /// NEEDS YOU'S COUNT IS THE BADGE'S, the web's own (`Push.kept`, on the iPhone), unless the record already shows more
    /// than it last counted. The board, the permissions and the agents' asks are his alone: refused, each reads as none, or not said.
    static func glance() async throws(CallFailure) -> Glance {
        let body: JSONValue = [
            "page": "glance",
            "title": "Glance",
            "blocks": .array([
                ["kind": "queue", "source": "governance.open", "limit": .number(3)],
                /* THE KEY NUMBERS TODAY'S TOP ROW LEADS WITH, ranked by the record (`numbersTile`). */
                ["kind": "kpis", "source": "kpis", "for": "today"],
                /* WHAT TODAY'S COMING UP READS: dates on the money in the next 30 days. */
                ["kind": "timeline", "source": "deadlines", "horizon": .number(30), "where": "amount is set, day after -1d", "limit": .number(6),
                 "columns": .array([["field": "day"], ["field": "title"], ["field": "amount"]])],
            ]),
        ]
        async let permits = try? Client.shared.call("permitsOpen", [:], as: JSONValue.self)
        async let told = try? Client.shared.call("instructionList", ["state": "needs_you", "limit": .number(20)], as: JSONValue.self)
        async let board = try? Client.shared.call("agentsBoard", [:], as: JSONValue.self)
        async let pages = try? Client.shared.call("docPages", [:], as: JSONValue.self)
        let raw: JSONValue = try await Client.shared.call("previewPage", ["body": body])
        let blocks = raw["blocks"]?.array ?? []
        let queue = blocks.first { $0["source"]?.string == "governance.open" }
        let kpis = blocks.first { $0["source"]?.string == "kpis" }
        let deadlines = blocks.first { $0["source"]?.string == "deadlines" }
        let questions = (queue?["queue"]?.array ?? []).compactMap { q -> Glance.Question? in
            guard let id = q["id"]?.string, let text = q["question"]?.string else { return nil }
            return Glance.Question(id: id, question: text)
        }
        let asked = max(Int(queue?["matched"]?.number ?? 0), questions.count)
        let now = Date()
        let opened = (await permits)?["open"]?.array ?? []
        let back = (await told)?["rows"]?.array ?? []
        let needs = Reads.needs(permits: opened, questions: queue?["queue"]?.array ?? [], told: back, work: Address.work)
        let agents = await board.map { Reads.agents($0) }
        let reading = await pages.map { Reads.reading($0["pages"]?.array ?? [], seen: Seen.kept, now: now) }
        #if os(iOS)
        let badge = Push.kept
        #else
        let badge = 0
        #endif
        return Glance(
            waiting: max(badge, asked + opened.count + back.count),
            questions: questions,
            figures: Reads.numbers(kpis?["kpis"]?.array ?? [], now: now),
            record: Kept.load("boot", as: Boot.self)?.record?.name,
            readAt: now,
            due: Reads.coming(deadlines?["entries"]?.array ?? deadlines?["rows"]?.array ?? [], today: Reads.dayOf(now)),
            needs: needs,
            agents: agents,
            reading: reading
        )
    }

    /// The agents board, as the web's Agents reads it (`readBoard`): his alone, refused to anyone else.
    static func agentsBoard() async throws(CallFailure) -> [Glance.Agent] {
        Reads.agents(try await Client.shared.call("agentsBoard", [:], as: JSONValue.self))
    }

    /// When a message to a session is read: at once, or held for its next stop (`when: next`, the record's own word).
    enum When: String, Sendable { case now, next }

    /// Tell a session something, as the web's `tellSession` does: an instruction to that run, now or held for its next
    /// stop. Held only while it is working; a session not at work reads it at once.
    static func tell(_ agent: Glance.Agent, _ said: String, when: When) async throws(CallFailure) {
        let held = Reads.held(agent, queued: when == .next)
        let _: JSONValue = try await Client.shared.call("instruct", [
            "said": .string(said), "kind": "tell", "to": "run", "to_run": .string(agent.run), "when": .string(held ? "next" : "now"),
        ])
    }
}

/// Which document pages this device has read, and at which version, as the web keeps it in the app's own page
/// (`doc-seen.ts`, `braindog.seen.doc.<slug>`): read off the page by the app and kept in the App Group, so New to read
/// says "new" as Today does, in a widget too.
public enum Seen {
    public static var kept: [String: Int] { Kept.load("seen.doc", as: [String: Int].self) ?? [:] }

    /// What the page's script answers (`script`), kept.
    public static func keep(_ answer: Any?) {
        guard let marks = answer as? [String: Any] else { return }
        var out: [String: Int] = [:]
        for (slug, v) in marks {
            if let n = v as? Int { out[slug] = n } else if let n = v as? Double { out[slug] = Int(n) }
        }
        Kept.save(out, as: "seen.doc")
    }

    /// The script that reads them off the page: each page's address and the version read.
    public static let script = """
    (() => { const out = {}; const p = 'braindog.seen.doc.'; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (!k || !k.startsWith(p)) continue; try { const v = JSON.parse(localStorage.getItem(k)); if (v && typeof v.version === 'number') out[k.slice(p.length)] = v.version; } catch {} } return out; })()
    """
}

/// The glance kept for the widgets, and read again on the app's say-so.
public enum GlanceStore {
    /// The last glance kept on this device, or nil before the first.
    public static var kept: Glance? { Kept.load("glance", as: Glance.self) }

    /// Read the glance, keep it, and tell the widgets to draw it. The kept one when the read fails; nil signed out.
    @discardableResult
    public static func refresh() async -> Glance? {
        guard Session.shared.signedIn else { return nil }
        do {
            let glance = try await Calls.glance()
            let was = kept
            let changed = glance.waiting != was?.waiting || glance.questions != was?.questions || glance.figures != was?.figures || glance.due != was?.due
                || glance.needs != was?.needs || glance.agents != was?.agents || glance.reading != was?.reading
            Kept.save(glance, as: "glance")
            #if canImport(WidgetKit)
            if changed && !Server.isExtension { WidgetCenter.shared.reloadAllTimelines() }
            #endif
            return glance
        } catch {
            return kept
        }
    }

    /// The widgets draw again from what is kept: after sign-out, so nothing of the last person stays on the Home Screen.
    public static func redraw() {
        #if canImport(WidgetKit)
        WidgetCenter.shared.reloadAllTimelines()
        #endif
    }
}

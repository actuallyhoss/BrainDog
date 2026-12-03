/**
 * What the widgets and the intents say (`Glance/Glance.swift` `Reads`), read as Today's own tiles read it
 * (`apps/web/src/lib/home/today-top.ts`, `braindog-render` `kpis.ts`, `agents/board.ts`, `record/told-live.ts`). Here
 * because `apps/apple` is not a workspace package, so `pnpm test` reaches it through this one, or alone:
 *
 *   node --test apps/desktop/test/apple-glance.test.mjs
 *
 * The glance and the JSON it reads are compiled on their own and asked every case (where `swiftc` is there, on a Mac).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const kit = join(import.meta.dirname, '..', '..', 'apple', 'Packages/BrainDogKit/Sources/BrainDogKit');
const swiftc = spawnSync('xcrun', ['--find', 'swiftc'], { encoding: 'utf8' }).status === 0;

const CASES = String.raw`
var bad = 0
@MainActor func check(_ ok: Bool, _ what: String, line: Int = #line) { if !ok { bad += 1; print("FAILED line \(line): \(what)") } }
func json(_ s: String) -> JSONValue { try! JSONDecoder().decode(JSONValue.self, from: Data(s.utf8)) }
func at(_ s: String) -> Date { Reads.instant(s)! }
let utc = TimeZone(identifier: "UTC")!
let now = at("2026-12-03T12:00:00Z")

// ── Key numbers, as Today's top row says them ──
let kpis = json("""
[
  {"kpi": "k1", "name": "Revenue, last 30 days", "project": "Shop", "unit": "USD", "kind": "flow",
   "points": [{"at": "2026-10-04", "amount": "USD 1000.00"}, {"at": "2026-11-02", "amount": "USD 2000.40"}, {"at": "2026-11-20", "amount": "USD 1138.00"}, {"at": "2026-12-01", "amount": "USD 50.00"}]},
  {"kpi": "k2", "name": "Players", "unit": "players", "points": [{"at": "2026-11-20T10:00:00Z", "value": 2400}, {"at": "2026-11-30T10:00:00Z", "value": 2501}]},
  {"kpi": "k3", "name": "Newsletter readers", "points": [{"at": "2026-11-11", "value": 900}], "stale": {"stale": true, "days": 22}},
  {"kpi": "k4", "name": "MRR", "project": "Shop", "unit": "GBP", "kind": "level", "points": []},
  {"kpi": "k5", "name": "Servers", "points": [{"at": "2026-12-03T08:00:00Z", "value": 1}]},
  {"kpi": "k6", "name": "Old one", "points": [{"at": "2026-11-20", "value": 12.345}]},
  {"kpi": "k7", "name": "Seventh is past the row", "points": []}
]
""").array!
let n = Reads.numbers(kpis, now: now, zone: utc)
check(n.count == 6, "six at most, as the row holds")
check(n[0].label == "Shop revenue", "the project, then the name lowered, its stretch cut: \(n[0].label)")
check(n[0].said == "$3,138", "a flow says its last whole month, money whole: \(n[0].said)")
check(n[0].age == "Counted 2 days ago" && n[0].old == false, "its newest reading's age: \(n[0].age ?? "-")")
check(n[1].said == "2,501", "a level says its newest reading, its unit left to its name: \(n[1].said)")
check(n[1].age == "Counted 3 days ago", "an instant read on its day")
check(n[2].age == "No reading since 11 Nov" && n[2].old == true, "a feed the record says went quiet, in the warning ink")
check(n[3].said == "No reading yet" && n[3].age == nil, "nothing read yet")
check(n[3].label == "Shop MRR", "a name that starts with capitals is kept: \(n[3].label)")
check(n[4].said == "1" && n[4].age == "Counted today", "one of no unit; read today")
check(n[5].said == "12.3" && n[5].old == true && n[5].age == "Counted 13 days ago", "a week old reads as old: \(n[5].said) \(n[5].age ?? "-")")
check(n[0].metric == "k1", "a number keeps the record's own key")
check(Reads.figure(412, unit: "users") == "412", "the unit word is the name's, as Today's tile says it")
check(Reads.figure(-1500, unit: nil) == "\u{2212}1,500", "a minus as the page writes it")
check(Reads.figure(0.256, unit: "%") == "0.26%", "a share")
check(Money.said(minor: 313_812, currency: "USD", whole: true) == "$3,138", "money whole drops its cents")
check(Money.said(minor: 185_050, currency: "GBP") == "£1,850.50", "money keeps its cents otherwise")
check(Money.said(minor: -12_000, currency: "CHF") == "CHF \u{2212}120", "a code with no sign stays a code")

// ── Coming up, the next 30 days ──
let entries = json("""
[
  {"fields": {"day": "2026-12-10", "title": "Studio rent", "amount": {"amount": 185000, "currency": "GBP"}, "direction": "out"}},
  {"fields": {"day": "2026-12-03", "title": "Invoice to Acme", "amount": {"amount": 480000, "currency": "GBP"}, "direction": "in"}},
  {"fields": {"day": "2026-12-02", "title": "Yesterday is not ahead"}},
  {"fields": {"day": "2027-01-02", "title": "Thirty days on"}},
  {"fields": {"day": "2027-01-03", "title": "Past the month"}},
  {"fields": {"title": "No day"}}
]
""").array!
let c = Reads.coming(entries, today: "2026-12-03")
check(c.map(\.text) == ["Invoice to Acme", "Studio rent", "Thirty days on"], "today first, soonest first, the month only: \(c.map(\.text))")
check(c[0].day == "Today" && c[1].day == "10 Dec" && c[2].day == "2 Jan 2027", "the day as Today says it")
check(c[0].figure == "+£4,800" && c[1].figure == "\u{2212}£1,850", "the amount with its way")
check(Reads.coming(entries, today: "2026-12-03", most: 1).count == 1, "the most it draws")

// ── Needs you, Work's order ──
let needs = Reads.needs(
    permits: json(#"[{"key": "p1", "label": "Run npm test", "runs": [{"run": "S4", "name": "Garden site"}]}, {"key": "p2", "label": "Edit a file", "runs": [{"run": "S4", "name": "A"}, {"run": "S5", "name": "B"}]}]"#).array!,
    questions: json(#"[{"id": "SG3", "question": "Which account pays the rent?"}]"#).array!,
    told: json(#"[{"id": "i9", "said": "Chase the late invoices", "to_agent": "claude", "taken_by": "S7", "replies": [{"said": "Done one.", "state": "done"}, {"said": "Two are late: Studio Nine and Harbor Press. Should I send both a reminder today?", "state": "needs_you"}]}, {"id": "i10", "said": "Tidy the notes folder", "reply": "", "taken_by": "R2"}]"#).array!
)
check(needs.map(\.kind) == [.permit, .permit, .question, .message, .message], "a permission first, then questions, then what agents asked back")
check(needs[0].who == "Garden site" && needs[1].who == "2 sessions", "who asks")
check(needs[2].path == "/decide/SG3", "a question opens its card")
check(needs[3].line == "Two are late: Studio Nine and Harbor Press. Should I send both a reminder today?", "the agent's question with what it is about: \(needs[3].line)")
check(needs[3].who == "Claude" && needs[3].path == "/agents/S7", "the agent by name, its session's conversation")
check(needs[4].line == "About \u{201C}Tidy the notes folder\u{201D}" && needs[4].path == "/?work", "no words back says what it is about; no session opens Work")
check(Reads.lastQuestion("It is built. Want me to ship it?") == "It is built. Want me to ship it?", "short sentences before the question come with it")
check(Reads.lastQuestion("No question here. Only words.") == "No question here.", "no question says its first sentence")

// ── Agents now ──
let board = json("""
{"sessions": [
  {"run": "S1", "name": "Claude in garden", "project": {"id": "projects#2", "name": "Garden site"}, "state": "ready", "word": "Recap ready", "now": "Wrote the recap", "lastAt": "2026-12-03T11:00:00Z"},
  {"run": "S2", "name": "Fix the login page so passkeys work on every phone", "state": "working", "word": "", "now": "", "lastAsk": {"at": "2026-12-03T11:48:00Z", "text": "Fix the login"}, "lastAt": "2026-12-03T11:59:00Z", "where": {"cwd": "/Users/sam/code/login-app"}},
  {"run": "S3", "name": "Invoices", "state": "working", "word": "", "now": "Matching", "asking": {"id": "q1", "q": "Which month?"}, "lastAt": "2026-12-03T10:00:00Z"},
  {"run": "S4", "name": "Old", "state": "ended", "lastAt": "2026-12-03T11:59:00Z"},
  {"run": "S5", "name": "Stopped", "state": "stopped"},
  {"run": "S6", "name": "Quiet one", "state": "silent", "lastAt": "2026-12-03T11:30:00Z"},
  {"run": "S7", "name": "Newer ready", "state": "check", "lastAt": "2026-12-03T11:40:00Z"}
]}
""")
let a = Reads.agents(board)
check(a.map(\.run) == ["S3", "S2", "S7", "S6", "S1"], "asks first, then working, then ready, newest first; ended and stopped are not open: \(a.map(\.run))")
check(a[0].word == "Needs you" && a[0].tone == .bad, "a question waiting puts it under Needs you, in red")
check(a[1].name == "login-app" && a[1].word == "Working" && a[1].tone == .info, "a long title gives way to its folder: \(a[1].name)")
check(a[1].now == "Fix the login", "what it is doing, else its last ask")
check(Reads.minutesSaid(a[1], now: now) == "12 min", "a working one counts from its ask")
check(a[2].word == "To check" && a[2].tone == .warn, "to check, in the warning ink")
check(a[3].word == "Quiet" && a[3].tone == .mute, "quiet")
check(a[4].name == "Garden site" && a[4].word == "Recap ready" && a[4].tone == .good, "the project's name and the record's own word")
check(a[4].path == "/agents/S1", "a row opens its conversation")
check(Reads.minutesSaid(a[4], now: now) == "1 h", "a ready one counts from its last move")
check(Reads.runName(nil, cwd: "/Users/sam") == "A session", "a home folder is no name")
check(Reads.dur(0) == "under a minute" && Reads.dur(200) == "3 h 20 min", "minutes as said")
check(Reads.agentsSaid(Array(a.prefix(2)), now: now) == "Invoices: needs you, 2 h ago. login-app: working, 12 min in.", "what Siri says: \(Reads.agentsSaid(Array(a.prefix(2)), now: now))")
check(Reads.agentsSaid([], now: now) == "No agent is open now.", "none open")
check(Reads.agents(json("{}")).isEmpty, "a board with no sessions")

// ── Tell an agent: which session he named, and when it reads it ──
check(Reads.sessions(a, matching: " GARDEN ").map(\.run) == ["S1"], "his words in its name, case aside")
check(Reads.sessions(a, matching: "invóices").map(\.run) == ["S3"], "accents aside")
check(Reads.sessions(a, matching: "").count == a.count && Reads.sessions(a, matching: "nobody").isEmpty, "no words offers all; no match offers none")
check(Reads.held(a[1], queued: true) && !Reads.held(a[1], queued: false), "a working session holds it for its next stop only when asked")
check(!Reads.held(a[4], queued: true) && !Reads.held(a[0], queued: true), "a session not at work reads it at once")

// ── New to read ──
let pages = json("""
[
  {"slug": "october-report", "title": "October report", "kind": "report", "version": 2, "written": "2026-11-02T09:00:00Z", "waits": 0},
  {"slug": "week-recap", "title": "Week recap", "kind": "recap", "project": "Garden site", "version": 3, "written": "2026-12-03T09:12:00Z", "waits": 0},
  {"slug": "spring-plan", "title": "Spring plan", "kind": "plan", "version": 4, "written": "2026-12-02T09:00:00Z", "waits": 2},
  {"slug": "read-plan", "title": "Garden site plan", "kind": "plan", "project": "Garden site", "version": 1, "written": "2026-12-01T09:00:00Z", "waits": 1}
]
""").array!
let r = Reads.reading(pages, seen: ["spring-plan": 3, "read-plan": 1], now: now, zone: utc)
check(r.map(\.slug) == ["week-recap", "spring-plan", "read-plan"], "the new first, newest first, then the latest read: \(r.map(\.slug))")
check(r[0].title == "Garden site: Week recap" && r[0].fresh, "the project where the title does not say it")
check(r[0].sub == "Recap · today 09:12", "kind and when: \(r[0].sub)")
check(r[1].fresh && r[1].sub == "Plan · yesterday · 2 wait on you", "rewritten since it was read is new again: \(r[1].sub)")
check(!r[2].fresh && r[2].title == "Garden site plan" && r[2].sub == "Plan · 1 Dec · 1 waits on you", "read at its version is not new: \(r[2].sub)")
check(!Reads.isNew(version: 2, written: "2026-11-02T09:00:00Z", seen: 0, now: now), "an old page never opened is not new")
check(r[0].path == "/p/week-recap", "a press opens the page")

// ── Days ──
check(Reads.daySaid("2026-11-02", today: "2026-12-03") == "2 Nov", "a day this year")
check(Reads.daySaid("2025-11-02", today: "2026-12-03") == "2 Nov 2025", "a day another year")
check(Reads.dayOf(at("2026-12-03T23:30:00Z"), zone: TimeZone(identifier: "Europe/Berlin")!) == "2026-12-04", "a day on the record's wall")

// ── A glance kept before these parts decodes ──
let old = try! JSONDecoder().decode(Glance.self, from: Data(#"{"waiting": 2, "questions": [], "figures": [{"metric": "m", "label": "Cash", "said": "$1", "met": null}], "readAt": 0}"#.utf8))
check(old.needs == nil && old.agents == nil && old.reading == nil && old.figures[0].age == nil, "an older kept glance still reads")
check(old.firstNeed == nil && Glance.sample.firstNeed == "Run the test suite", "what needs him first is Work's first, a permission before a question")
let round = try! JSONDecoder().decode(Glance.self, from: JSONEncoder().encode(Glance.sample))
check(round == Glance.sample, "a glance keeps and reads back whole")

if bad > 0 { print("\(bad) failed"); exit(1) }
print("ok")
`;

test('A GLANCE SAYS WHAT TODAY SAYS: key numbers and their age, Coming up, Needs you, Agents now, New to read', { skip: swiftc ? false : 'no swiftc here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'bd-glance-'));
  try {
    writeFileSync(join(dir, 'main.swift'), `import Foundation\n${CASES}`);
    const out = join(dir, 'cases');
    const built = spawnSync('xcrun', ['swiftc', '-swift-version', '6', join(kit, 'API/JSONValue.swift'), join(kit, 'Glance/Glance.swift'), join(dir, 'main.swift'), '-o', out], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
    const ran = spawnSync(out, { encoding: 'utf8' });
    assert.equal(ran.status, 0, ran.stdout + ran.stderr);
    assert.match(ran.stdout, /^ok$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

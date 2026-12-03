/**
 * Where an address is in the apps (`Address.swift`), read as the web reads it (`placeOf` in `apps/web/src/lib/nav.ts`).
 * Here because `apps/apple` is not a workspace package, so `pnpm test` reaches it through this one, or alone:
 *
 *   node --test apps/desktop/test/apple-address.test.mjs
 *
 * `Address.swift` is compiled on its own and asked every case (where `swiftc` is there, on a Mac).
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
func s(_ raw: String, _ slug: String? = "the-studio") -> Address.Spot { Address.spot(raw, slug: slug) }
func at(_ place: String, extra: Bool = false) -> Address.Spot { Address.Spot(place: place, extra: extra) }

// Work and More are Today's address with a word, never Today.
check(s("/") == at("/"), "Today")
check(s("/the-studio") == at("/"), "Today under the record's name")
check(s("/the-studio?work") == at("/?work"), "Work under the record's name")
check(s("/?work") == at("/?work"), "Work")
check(s("/?menu") == at("/?menu"), "More")
check(s("/?work&menu") == at("/?work", extra: true), "Work's word first, as the web reads it")
check(s("/?work&task=13") == at("/?work", extra: true), "a task open in Work asks for more than Work")
check(s("/?work&late") == at("/?work", extra: true), "Work's late band")
check(s("/?work#needs") == at("/?work", extra: true), "a part of Work")
check(s("/?overview") == at("/", extra: true), "a word that is no place stays Today's")
// A word is a place only on Today's address.
check(s("/p/money?work") == at("/p/money", extra: true), "Money with a stray word")
check(s("/the-studio/p/money") == at("/p/money"), "a page under the record's name")
check(s("/p/money?view=ledger") == at("/p/money", extra: true), "a view of a page")
check(s("/r/tasks/13") == at("/r/tasks/13"), "a row's page")
check(s("/other/p/money", "the-studio") == at("/other/p/money"), "another name is not taken off")
check(s("/the-studio-two/p/money") == at("/the-studio-two/p/money"), "a name that only starts the same")
check(s("/p/money", nil) == at("/p/money"), "no record named yet")

// The tab an address belongs to, as the web's tab bar lights it.
let tabs: [(href: String, near: [String])] = [
    (href: "/?work", near: ["/?work", "/decide", "/r/tasks"]),
    (href: "/p/agents", near: ["/p/agents", "/agents", "/automations"]),
    (href: "/p/pages", near: ["/p/pages"]),
    (href: "/?menu", near: ["/?menu"]),
]
check(Address.owner(of: s("/decide/SG3"), among: tabs) == 0, "a question is Work's")
check(Address.owner(of: s("/?work&task=4"), among: tabs) == 0, "a task in Work is Work's")
check(Address.owner(of: s("/r/tasks/9"), among: tabs) == 0, "a task's page is Work's")
check(Address.owner(of: s("/agents/R12"), among: tabs) == 1, "a session is Agents'")
check(Address.owner(of: s("/p/money"), among: tabs) == nil, "a place no tab holds")
check(Address.owner(of: s("/decidedly"), among: tabs) == nil, "a path that only starts the same")
check(Address.owner(of: s("/?menu"), among: tabs) == 3, "More")
check(Address.owner(of: s("/x"), among: [(href: "/y", near: ["/"])]) == nil, "Today's / owns nothing under it")

// A door from outside that no tab is lit on goes home by what it is.
check(Address.home(of: s("/decide/SG3")) == "work", "a question is Work's")
check(Address.home(of: s("/decide")) == "work", "the old Needs you is Work")
check(Address.home(of: s("/agents/S12")) == "agents", "a session's conversation is Agents'")
check(Address.home(of: s("/the-studio/agents/S12")) == "agents", "under the record's name too")
check(Address.home(of: s("/decidedly")) == nil, "a path that only starts the same")
check(Address.home(of: s("/p/money")) == nil, "anything else has no home")

// A push's path is read inside its record: the name the Worker puts before it comes off.
check(Address.inside("/the-studio/decide/SG4", record: "the-studio") == "/decide/SG4", "a question")
check(Address.inside("/the-studio/agents/S12", record: "the-studio") == "/agents/S12", "a session")
check(Address.inside("/the-studio", record: "the-studio") == "/", "the record itself is Today")
check(Address.inside("/the-studio?work", record: "the-studio") == "/?work", "Work under the name keeps its word")
check(Address.inside("/decide/SG4", record: "the-studio") == "/decide/SG4", "a path without the name is itself")
check(Address.inside("/the-studio-two/decide/SG4", record: "the-studio") == "/the-studio-two/decide/SG4", "a name that only starts the same")
check(Address.inside("/the-studio/decide/SG4", record: nil) == "/the-studio/decide/SG4", "no name to cut")

if bad > 0 { print("\(bad) failed"); exit(1) }
print("ok")
`;

test('AN ADDRESS IS READ AS ITS PLACE: Work and More by their word, the tab it belongs to by where the web lights it', { skip: swiftc ? false : 'no swiftc here' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'bd-address-'));
  try {
    writeFileSync(join(dir, 'main.swift'), `import Foundation\n${CASES}`);
    const out = join(dir, 'cases');
    const built = spawnSync('xcrun', ['swiftc', '-swift-version', '6', join(kit, 'Web/Address.swift'), join(dir, 'main.swift'), '-o', out], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
    const ran = spawnSync(out, { encoding: 'utf8' });
    assert.equal(ran.status, 0, ran.stdout + ran.stderr);
    assert.match(ran.stdout, /^ok$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

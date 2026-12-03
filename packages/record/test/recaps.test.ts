/**
 * Recaps that write themselves (`methods/recaps.ts`, `methods/recap-compose.ts`): when one is due, what it says, that it
 * is written once, and that it stops after two go unread.
 *
 * THE PURE HALF FIRST: the week in the record's zone, the Monday hour, the unread rule and the page's shape, each held
 * without a record. THEN THE SCHEDULE ON A REAL RECORD over `node:sqlite`, the seed's made-up projects and a clock the
 * test moves: a session that ends, the Monday after, two Mondays nobody read, his press that turns it back on, and the
 * places an agent is stopped. Every name here is the seed's or made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { recapFaults } from '@braindog/kernel';

import { createRecordApi, type CallContext } from '../src/index.ts';
import { addDays, composeRecap, nextWeekly, recapSlug, startOf, unreadRun, weekOf, weekTitle, weeklyDue, type RecapFacts } from '../src/methods/recap-compose.ts';
import { RECAPS_OFF_PREF, WRITE_RECAPS_PREF } from '../src/methods/recaps.ts';
import { RECORD_WRITER } from '../src/methods/page-write.ts';
import { tickBudget, type TickBudget } from '../src/tick-budget.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

const LONDON = 'Europe/London';
const at = (iso: string): number => Date.parse(iso);

/* ── the week ── */

test('THE WEEKLY RECAP IS DUE FROM MONDAY 08:00 IN THE RECORD’S ZONE, for the week before, once', () => {
  /* 7 Sep 2026 is a Monday; London is an hour ahead of UTC in September. */
  assert.equal(weeklyDue(at('2026-09-07T06:59:00Z'), LONDON, '2026-08-24'), null, 'not before eight, his time');
  assert.equal(weeklyDue(at('2026-09-07T07:00:00Z'), LONDON, '2026-08-24'), '2026-08-31', 'the week just ended, from eight');
  assert.equal(weeklyDue(at('2026-09-07T07:00:00Z'), 'UTC', '2026-08-24'), null, 'and by the record’s own zone, not the server’s');
  assert.equal(weeklyDue(at('2026-09-07T09:00:00Z'), LONDON, '2026-08-31'), null, 'written once');
  assert.equal(weeklyDue(at('2026-09-10T12:00:00Z'), LONDON, '2026-08-24'), '2026-08-31', 'a pass late in the week still writes it');
  assert.equal(weeklyDue(at('2026-09-21T09:00:00Z'), LONDON, '2026-08-31'), '2026-09-14', 'a week slept through is not written late');
  assert.equal(weekOf(at('2026-09-06T22:30:00Z'), LONDON), '2026-08-31', 'Sunday 23:30 in London is still that week');
  assert.equal(weekOf(at('2026-09-06T23:30:00Z'), LONDON), '2026-09-07', 'and Monday 00:30 the next');
  assert.equal(nextWeekly(at('2026-09-03T12:00:00Z'), LONDON), '2026-09-07');
  assert.equal(nextWeekly(at('2026-09-07T06:00:00Z'), LONDON), '2026-09-07', 'on Monday before eight, today');
  assert.equal(weekTitle('2026-08-31'), 'Week of 31 Aug');
  assert.equal(recapSlug('Marlow & Co', '2', '2026-08-31'), 'recap-marlow-co-2-week-2026-08-31');
});

test('A WEEK BEGINS MONDAY 00:00 IN THE RECORD\'S OWN ZONE, from UTC+14 to UTC-12, across a change of the clocks', () => {
  const iso = (ms: number) => new Date(ms).toISOString();
  for (const [zone, monday, begins] of [
    ['Pacific/Kiritimati', '2026-12-07', '2026-12-06T10:00:00.000Z'],
    ['Pacific/Auckland', '2026-12-07', '2026-12-06T11:00:00.000Z'],
    ['Pacific/Auckland', '2026-06-08', '2026-06-07T12:00:00.000Z'],
    ['Africa/Cairo', '2026-12-07', '2026-12-06T22:00:00.000Z'],
    ['Africa/Cairo', '2026-06-08', '2026-06-07T21:00:00.000Z'],
    ['UTC', '2026-12-07', '2026-12-07T00:00:00.000Z'],
    ['America/Los_Angeles', '2026-03-02', '2026-03-02T08:00:00.000Z'],
    ['America/Los_Angeles', '2026-03-09', '2026-03-09T07:00:00.000Z'],
    ['Pacific/Pago_Pago', '2026-12-07', '2026-12-07T11:00:00.000Z'],
    ['Etc/GMT+12', '2026-12-07', '2026-12-07T12:00:00.000Z'],
  ] as const) {
    assert.equal(iso(startOf(monday, zone)), begins, `${zone} ${monday}`);
    assert.equal(weekOf(startOf(monday, zone), zone), monday, `${zone}: its first moment is in its own week`);
    assert.equal(weekOf(startOf(monday, zone) - 1, zone), addDays(monday, -7), `${zone}: the moment before is the week before`);
  }
  /* A WEEK ACROSS A CHANGE OF THE CLOCKS IS AN HOUR SHORT OR LONG, and still Monday to Monday. */
  const hours = (monday: string, zone: string) => (startOf(addDays(monday, 7), zone) - startOf(monday, zone)) / 3_600_000;
  assert.equal(hours('2026-03-02', 'America/Los_Angeles'), 167);
  assert.equal(hours('2026-10-26', 'America/Los_Angeles'), 169);
  assert.equal(hours('2026-09-21', 'Pacific/Auckland'), 167);
  /* A DAY WHOSE MIDNIGHT THE CLOCK SKIPS BEGINS AT ITS FIRST HOUR: Cairo's last Friday of April. */
  assert.equal(iso(startOf('2026-04-24', 'Africa/Cairo')), '2026-04-23T22:00:00.000Z');
});

test('A RECAP ADDRESS IS ITS PROJECT, NOT ITS NAME: names alike, cut alike or in another script are pages apart', () => {
  const PAGE = /^[a-z][a-z0-9-]{0,62}$/u;
  const monday = '2026-08-31';
  const long = 'A very long project name that runs past forty letters';
  const cases: [string, string][] = [
    ['Марлоу', '5'],
    ['陶器工房', '6'],
    [`${long} one`, '7'],
    [`${long} two`, '8'],
    ['Marlow & Co', '9'],
    ['marlow co', '10'],
    ['Marlow-Co!', '11'],
    ['Kiln', '01m1kj7rg064kv5d9kbwah55gq'],
    ['Kiln', '12'],
  ];
  const slugs = cases.map(([name, mark]) => recapSlug(name, mark, monday));
  assert.equal(new Set(slugs).size, cases.length, slugs.join(' '));
  for (const s of slugs) assert.ok(PAGE.test(s), `${s} is an address a page may have`);
  assert.equal(recapSlug('Марлоу', '5', monday), 'recap-project-5-week-2026-08-31', 'a name with no letters to keep reads as the project');
  assert.equal(recapSlug('Kiln', '01m1kj7rg064kv5d9kbwah55gq', monday).length <= 63, true);
  assert.equal(recapSlug('x'.repeat(80), '01m1kj7rg064kv5d9kbwah55gq', monday).length, 63, 'a long name is cut to the room the mark leaves');
});

test('TWO WEEKLY RECAPS UNREAD, BY THE DAYS HE OPENED THEM, and one read is enough to go on', () => {
  const written = [
    { week: '2026-08-31', slug: 'a', at: '2026-09-07T07:00:00Z' },
    { week: '2026-09-07', slug: 'b', at: '2026-09-14T07:00:00Z' },
  ];
  assert.equal(unreadRun(written, () => []), true);
  assert.equal(unreadRun(written.slice(1), () => []), false, 'one written is not two');
  assert.equal(unreadRun(written, (s) => (s === 'a' ? ['2026-09-08'] : [])), false, 'one opened after it was written');
  assert.equal(unreadRun(written, (s) => (s === 'a' ? ['2026-09-01'] : [])), true, 'an open before it was written is not a read');
  assert.equal(unreadRun([...written, { week: '2026-08-24', slug: 'c', at: '2026-08-31T07:00:00Z' }], (s) => (s === 'c' ? ['2026-09-01'] : [])), true, 'only the last two count');
});

/* ── the page ── */

const facts = (over: Partial<RecapFacts> = {}): RecapFacts => ({
  project: { ref: 'projects#3', name: 'Portage' },
  week: '2026-08-31',
  upTo: '2026-09-06',
  nowIso: '2026-09-07T07:00:00.000Z',
  nextAt: '2026-09-14',
  sessions: [],
  shipped: [],
  asks: [],
  next: { agents: [], open: [] },
  numbers: [],
  theirs: [],
  ...over,
});

const shape = (blocks: Record<string, unknown>[]): string[] => blocks.filter((b) => b.kind !== 'shipped').map((b) => `${String(b.key ?? b.kind)}:${String(b.heading ?? '')}`);

test('THE SAME SHAPE EVERY WEEK: an empty week says its nothing under the same headings, and every block passes the kernel', () => {
  const empty = composeRecap(facts());
  const full = composeRecap(
    facts({
      sessions: [{ run: 'S6', name: 'Fixing the footer', asks: 2, steps: 14, builders: 1 }],
      shipped: [
        { kind: 'deploy', what: 'Put the new footer live', at: '2026-09-03T11:05:00Z', run: 'S6', session: 'Fixing the footer' },
        { kind: 'page', title: 'The footer plan', slug: 'plan-footer', at: '2026-09-02T10:00:00Z', run: 'S6' },
        { kind: 'task', title: 'Tidy the docs', at: '2026-09-04T10:00:00Z', link: null },
      ],
      asks: ['SG12'],
      next: { agents: ['tasks#4'], open: ['tasks#4', 'tasks#5'] },
      numbers: [{ label: 'Visitors', now: 420, then: 300, read_at: '2026-09-06', unit: null }],
      theirs: [{ slug: 'recap-portage-2026-09-03', title: 'Week of 31 Aug', by: 'S6' }],
    }),
  );
  assert.deepEqual(shape(empty.blocks), shape(full.blocks), 'the same parts in the same order');
  assert.equal(empty.title, 'Week of 31 Aug');
  assert.deepEqual(empty.period, { from: '2026-08-31', to: '2026-09-06' });
  for (const page of [empty, full]) {
    assert.equal(page.blocks[0]!.kind, 'lede');
    assert.equal(page.blocks.at(-1)!.kind, 'provenance');
    for (const b of page.blocks) if (b.kind !== 'section') assert.deepEqual(recapFaults(b), [], `${String(b.kind)} ${JSON.stringify(b).slice(0, 160)}`);
  }
  assert.match(String(empty.blocks[0]!.body), /^No session worked on Portage\. Nothing shipped\. Nothing waits on you\.$/u);
});

test('NO PROOF, IT SAYS SO: a release and a page carry theirs, a task with nothing behind it reads Not checked', () => {
  const page = composeRecap(
    facts({
      shipped: [
        { kind: 'deploy', what: 'Put the new footer live', at: '2026-09-03T11:05:00Z', run: 'S6', session: 'Fixing the footer' },
        { kind: 'task', title: 'Tidy the docs', at: '2026-09-04T10:00:00Z', link: null },
        { kind: 'task', title: 'Fix the login', at: '2026-09-04T11:00:00Z', link: 'https://example.com/pull/9' },
      ],
    }),
  );
  const shipped = page.blocks.filter((b) => b.kind === 'shipped');
  const released = shipped.find((b) => b.heading === 'Put the new footer live')!;
  assert.deepEqual(released.state, { word: 'Released', tone: 'good' });
  assert.equal((released.refs as { href: string }[])[0]!.href, '/agents/S6', 'linked to the session it ran in');
  assert.equal(shipped.find((b) => b.heading === 'Fix the login')!.at, 'https://example.com/pull/9', 'a task done with a link has it');
  const none = shipped.find((b) => b.key === 'no-proof')!;
  assert.deepEqual(none.lines, ['Tidy the docs']);
  assert.equal((none.proof as { ok: boolean }[])[0]!.ok, false, 'not checked, said as a check that was not made');
  const sources = page.blocks.at(-1)!;
  assert.deepEqual(sources.unchecked, ['Tidy the docs']);
  assert.match(String(page.blocks[0]!.body), /3 areas shipped, 1 not checked\./u);
  const numbers = page.blocks.find((b) => b.kind === 'numbers')!.parts as { label: string; source?: string; read_at?: string }[];
  for (const n of numbers) assert.ok(n.source && n.read_at, `${n.label} says where and when it was read`);
});

/* ── the schedule, on a real record ── */

type Out = { ok: boolean; value?: unknown; refusal?: { code: string; fix: string } };
const value = <T>(r: unknown): T => {
  const x = r as Out;
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value as T;
};

const OWNER: CallContext = { principal: { kind: 'person', id: 'p_seed', level: 'owner' }, credentialed: true };
const agent = (client: string, repo = 'portage'): CallContext => ({
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_seed', level: 'owner' },
  session: { host: 'kiln-mbp', repo, agent: 'claude', client_id: client },
});

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock });
  value(api.kernel.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAE', slug: 'the-studio', name: 'The Studio', tz: LONDON, locale: 'en-GB', owner: { id: 'p_seed' } }));
  value(await installSeed(api.kernel));
  sql.exec("INSERT OR REPLACE INTO person (id, email, name) VALUES ('p_seed', 'teo@vance-studio.example', 'Teodor')");
  let n = 0;
  const line = (ms: number, k: string, rest: Record<string, unknown> = {}) => ({ id: `ln_${String(++n).padStart(6, '0')}`, t: new Date(ms).toISOString(), k, ...rest });
  /** A made-up session in Portage that asks once and ships what it is handed, or nothing. */
  const session = async (client: string, doing: string, deploy: string | null): Promise<CallContext> => {
    const ctx = agent(client);
    value(await api.attach({ source: 'startup', doing }, ctx));
    const t = clock.now();
    value(
      await api.conversationAdd(
        {
          lines: [
            line(t, 'ask', { text: doing }),
            line(t + 1_000, 'step', { tool: 'Edit', g: 'edit', label: 'Edited a file', ok: true }),
            ...(deploy === null ? [] : [line(t + 2_000, 'step', { tool: 'Bash', g: 'dep', label: deploy, ok: true, card: { kind: 'deploy', what: deploy } })]),
          ],
        },
        ctx,
      ),
    );
    clock.advance(60_000);
    return ctx;
  };
  const tick = async (iso?: string, budget?: TickBudget): Promise<boolean> => {
    if (iso !== undefined) clock.set(at(iso));
    return (await api.slashTick(budget === undefined ? {} : { budget })).more === true;
  };
  const pages = (): Map<string, number> =>
    new Map(sql.all<{ id: string; version: number }>("SELECT id, version FROM declaration WHERE kind = 'page' AND id LIKE 'page.recap-portage-3-week-%' AND superseded_at IS NULL").map((r) => [r.id.slice(5), r.version]));
  return { api, sql, clock, session, tick, pages };
}

test('A SESSION THAT ENDS HAVING SHIPPED WRITES ITS WEEK ONCE; one that shipped nothing writes nothing; Monday writes the week again', async () => {
  const r = await record();
  await r.tick();
  assert.equal(r.pages().size, 0, 'the first pass only marks where the record stands');

  const quiet = await r.session('c-quiet', 'Reading the readme', null);
  value(await r.api.end({}, quiet));
  await r.tick();
  assert.equal(r.pages().size, 0, 'nothing shipped and nothing asked: no recap');

  const busy = await r.session('c-busy', 'Fixing the footer', 'Put the new footer live');
  /* ITS OWN RECAP, TOO, which the record's stands beside and links. */
  const own = value<{ page: string }>(
    await r.api.writePage({ title: 'The footer', doc: { kind: 'recap' }, blocks: [{ kind: 'lede', body: 'The footer is live.' }, { kind: 'provenance', read: ['The deploy log'], read_at: '2026-09-03T12:00:00Z' }] } as never, busy),
  );
  assert.equal(own.page, 'recap-portage-2026-09-03');
  value(await r.api.end({}, busy));
  await r.tick();
  assert.deepEqual([...r.pages()], [['recap-portage-3-week-2026-08-31', 1]]);
  await r.tick();
  await r.tick();
  assert.deepEqual([...r.pages()], [['recap-portage-3-week-2026-08-31', 1]], 'a retry writes nothing twice');

  const body = JSON.parse(r.sql.one<{ body: string }>("SELECT body FROM declaration WHERE id = 'page.recap-portage-3-week-2026-08-31' AND superseded_at IS NULL")!.body);
  assert.deepEqual(body.doc.made, { name: 'BrainDog', record: true }, 'signed by the record');
  assert.equal(body.doc.by, undefined, 'and by no run, so no session writes over it');
  assert.equal(body.doc.period.to, '2026-09-03', 'up to the day the session ended');
  const sources = body.blocks.at(-1) as { read: ({ text: string; href?: string } | string)[] };
  assert.ok(sources.read.some((x) => typeof x === 'object' && x.href === '/p/recap-portage-2026-09-03'), 'the session’s own recap, linked and not restated');

  await r.tick('2026-09-07T06:59:00Z');
  assert.equal(r.pages().get('recap-portage-3-week-2026-08-31'), 1, 'not before eight on Monday');
  await r.tick('2026-09-07T07:00:00Z');
  await r.tick('2026-09-07T07:30:00Z');
  assert.equal(r.pages().get('recap-portage-3-week-2026-08-31'), 2, 'the week whole, once');
  const week = JSON.parse(r.sql.one<{ body: string }>("SELECT body FROM declaration WHERE id = 'page.recap-portage-3-week-2026-08-31' AND superseded_at IS NULL")!.body);
  assert.equal(week.doc.period.to, '2026-09-06');

  /* NO SESSION MAY WRITE OVER IT. */
  const refused = (await r.api.writePage({ page: 'recap-portage-3-week-2026-08-31', title: 'Mine', doc: { kind: 'recap' }, blocks: week.blocks } as never, busy)) as Out;
  assert.equal(refused.ok, false);
  assert.match(refused.refusal!.fix, /does not write over it/u);
});

test('TWO WEEKS UNREAD AND THE THIRD IS NOT WRITTEN; his press turns it back on, and a week he reads keeps it going', async () => {
  const r = await record();
  await r.tick();
  /* THE SEED'S OWN WEEK, THEN A SESSION A WEEK, nobody opening a page. */
  await r.tick('2026-09-08T10:00:00Z');
  await r.session('c-w1', 'Moving the made-up schema', 'Release the schema');
  await r.tick('2026-09-14T07:30:00Z');
  assert.deepEqual([...r.pages().keys()].sort(), ['recap-portage-3-week-2026-08-31', 'recap-portage-3-week-2026-09-07']);
  await r.tick('2026-09-15T10:00:00Z');
  await r.session('c-w2', 'Tidying the made-up docs', 'Release the docs');
  await r.tick('2026-09-21T07:30:00Z');
  assert.equal(r.pages().has('recap-portage-3-week-2026-09-14'), false, 'two unread: the next is not written');
  const off = r.api.kernel.prefsOf('p_seed')[RECAPS_OFF_PREF] as Record<string, { at: string; name: string }>;
  assert.deepEqual(Object.values(off).map((o) => o.name), ['Portage'], 'and the project says so');

  /* AN AGENT MAY NOT TURN IT BACK ON; HE MAY. */
  const agentTried = (await r.api.setPref({ key: RECAPS_OFF_PREF, value: null }, agent('c-w3'))) as Out;
  assert.equal(agentTried.ok, false);
  value(await r.api.setPref({ key: RECAPS_OFF_PREF, value: null }, OWNER));

  await r.tick('2026-09-22T10:00:00Z');
  await r.session('c-w4', 'Fixing the made-up form', 'Release the form');
  await r.tick('2026-09-28T07:30:00Z');
  assert.equal(r.pages().get('recap-portage-3-week-2026-09-21'), 1, 'back on, counting from nothing');

  /* HE OPENS IT, SO THE NEXT TWO DO NOT TURN IT OFF. */
  value(await r.api.page({ slug: 'recap-portage-3-week-2026-09-21' }, OWNER));
  for (const [day, monday] of [
    ['2026-09-29T10:00:00Z', '2026-10-05T07:30:00Z'],
    ['2026-10-06T10:00:00Z', '2026-10-12T07:30:00Z'],
  ] as const) {
    await r.tick(day);
    await r.session(`c-${day.slice(0, 10)}`, 'Polishing the made-up page', `Release ${day.slice(0, 10)}`);
    await r.tick(monday);
  }
  assert.equal(r.pages().get('recap-portage-3-week-2026-09-28'), 1);
  assert.equal(r.pages().get('recap-portage-3-week-2026-10-05'), 1, 'the one after a read is written');
});

test('A SESSION THE RECORD CLOSED FOR GOING QUIET IS NO WORK: no recap for a week nothing happened in', async () => {
  const r = await record();
  await r.tick();
  await r.tick('2026-09-07T07:30:00Z');
  const kiln = () => r.sql.all<{ id: string }>("SELECT id FROM declaration WHERE kind = 'page' AND id LIKE 'page.recap-kiln-1-week-%' AND superseded_at IS NULL").map((x) => x.id.slice(5));
  assert.deepEqual(kiln(), ['recap-kiln-1-week-2026-08-31'], 'the seed’s week, from its own sessions');
  /* THE RECORD'S HOUSEKEEPING ENDS ONE OF KILN'S SEED SESSIONS ON MONDAY MORNING. */
  const quiet = r.sql.one<{ id: string }>("SELECT id FROM entry WHERE register = 'session' AND state = 'active' AND json_extract(fields, '$.project') = 'things#1' LIMIT 1")!.id;
  value(r.api.kernel.update('session', quiet, { state: 'done' } as never, { actor: 'system' }));
  await r.tick('2026-09-07T08:00:00Z');
  await r.tick('2026-09-14T07:30:00Z');
  assert.deepEqual(kiln(), ['recap-kiln-1-week-2026-08-31'], 'its close is not a session that week, nor a reason to write as it ends');
});

test('HIS SWITCH: off writes nothing, and only he turns it back on', async () => {
  const r = await record();
  await r.tick();
  value(await r.api.setPref({ key: WRITE_RECAPS_PREF, value: false }, OWNER));
  const ctx = await r.session('c-off', 'Fixing the footer', 'Put the new footer live');
  value(await r.api.end({}, ctx));
  await r.tick();
  await r.tick('2026-09-07T07:30:00Z');
  assert.equal(r.pages().size, 0);
  const tried = (await r.api.setPref({ key: WRITE_RECAPS_PREF, value: true }, agent('c-other'))) as Out;
  assert.equal(tried.ok, false, 'an agent may not turn it on');
  value(await r.api.setPref({ key: WRITE_RECAPS_PREF, value: null }, OWNER));
  await r.tick('2026-09-08T10:00:00Z');
  assert.equal(r.pages().size, 0, 'on again, nothing it missed is written late');
  await r.session('c-on', 'Fixing the made-up header', 'Put the new header live');
  await r.tick('2026-09-14T07:30:00Z');
  assert.equal(r.pages().get('recap-portage-3-week-2026-09-07'), 1, 'and the next Monday writes');
});

test("THE RECORD WRITES OVER ITS OWN PAGE OF THE SAME PROJECT ONLY: another project's at the address stays", async () => {
  const r = await record();
  await r.tick();
  const self: CallContext = { principal: { kind: 'system', id: RECORD_WRITER } };
  const blocks = [{ kind: 'lede', body: 'A made-up week.' }, { kind: 'provenance', read: ['Nothing'], read_at: '2026-09-03T12:00:00Z' }];
  /* KILN'S PAGE, AT THE ADDRESS PORTAGE'S WEEK WILL TAKE. */
  const at = 'recap-portage-3-week-2026-08-31';
  value(await r.api.writePage({ page: at, title: 'Kiln', doc: { kind: 'recap', project: 'things#1' }, blocks } as never, self));
  const over = (await r.api.writePage({ page: at, title: 'Portage', doc: { kind: 'recap', project: 'things#3' }, blocks } as never, self)) as Out;
  assert.equal(over.ok, false);
  assert.match(over.refusal!.fix, /another project/u);
  const busy = await r.session('c-busy', 'Fixing the footer', 'Put the new footer live');
  value(await r.api.end({}, busy));
  await r.tick();
  const body = JSON.parse(r.sql.one<{ body: string }>(`SELECT body FROM declaration WHERE id = 'page.${at}' AND superseded_at IS NULL`)!.body);
  assert.equal(body.doc.project.ref, 'things#1', "Kiln's page is still Kiln's");
  /* AND ITS OWN, OF THE SAME PROJECT, IT DOES. */
  value(await r.api.writePage({ page: at, title: 'Kiln again', doc: { kind: 'recap', project: 'things#1' }, blocks } as never, self));
});

test('A WEEK OF MANY PROJECTS IS WRITTEN OVER SEVERAL TICKS ON THE TICK\'S BUDGET, each going on from the last, none twice', async () => {
  const weekly = (r: Awaited<ReturnType<typeof record>>) =>
    r.sql
      .all<{ id: string; version: number }>("SELECT id, version FROM declaration WHERE kind = 'page' AND id LIKE 'page.recap-%-week-2026-08-31' AND superseded_at IS NULL ORDER BY id")
      .map((x) => `${x.id}@${x.version}`);
  const made = async () => {
    const r = await record();
    await r.tick();
    for (const repo of ['portage', 'kiln', 'tallow']) {
      const ctx = agent(`c-${repo}`, repo);
      value(await r.api.attach({ source: 'startup', doing: `Working in ${repo}` }, ctx));
    }
    return r;
  };
  const whole = await made();
  assert.equal(await whole.tick('2026-09-07T07:30:00Z'), false);
  const all = weekly(whole);
  assert.ok(all.length >= 2, `more than one project worked that week: ${all.join(' ')}`);

  const r = await made();
  const one = () => tickBudget(() => r.clock.now(), Number.MAX_SAFE_INTEGER, 1);
  assert.equal(await r.tick('2026-09-07T07:30:00Z', one()), true, 'a tick cut short asks for the next');
  assert.equal(weekly(r).length, 1, 'one recap a tick');
  assert.equal(await r.tick(undefined, one()), true);
  assert.equal(weekly(r).length, 2);
  for (let ticks = 0, more = true; more && ticks < 40; ticks++) more = await r.tick(undefined, one());
  assert.deepEqual(weekly(r), all, 'the same pages as one long tick, each written once');
  assert.equal(await r.tick(undefined, one()), false);
  assert.deepEqual(weekly(r), all, 'and a tick after writes nothing again');
});

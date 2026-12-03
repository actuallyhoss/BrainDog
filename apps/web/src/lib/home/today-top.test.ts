/**
 * The top of Today (`today-top.ts`): a number's tile says its figure, how it moved, where it came from and the day of
 * its last reading, and a feed gone quiet says so, dimmed and dashed to today; the open sessions are listed the one
 * that needs him first; the day's line counts only what the record counted; and pages new to read come first.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { learnZone } from '../record/zone.ts';
import { ageOf, agentRows, comingRows, dayLine, footSaid, iconOf, labelOf, readRows, sparklineOf, tileOf, todayKpiOf, whereFrom, windowOf } from './today-top.ts';

/* THE RECORD SAYS ITS ZONE (`zone.ts`); these say Greenwich's, so they read the same on any machine. */
learnZone('UTC');

const NOW = Date.parse('2026-03-20T10:00:00Z');
const day = (d: number): string => new Date(NOW - d * 86_400_000).toISOString();

test('a number says where it came from: the site it is fed from, else its script, else how it arrives', () => {
  assert.equal(whereFrom({ measures: 'Orders paid. Fed every day at 09:00 by the script shop-daily from api.example.com.' }).said, 'api.example.com');
  assert.equal(whereFrom({ measures: 'Fed every day by the script shop-daily.' }).said, 'shop-daily');
  assert.equal(whereFrom({ source: 'typed' }).said, 'typed in');
});

test('the label is the project and the number, the stretch it is counted over said under it', () => {
  assert.equal(labelOf({ name: 'Revenue, last 30 days', project: 'Kiln' }), 'Kiln revenue');
  assert.equal(windowOf('Revenue, last 30 days'), 'Last 30 days');
  assert.equal(labelOf({ name: 'Servers' }), 'Servers');
  assert.equal(windowOf('Gold, a gram'), null);
});

test('a glyph for what it counts', () => {
  assert.equal(iconOf({ name: 'Revenue', unit: 'USD' }), 'money');
  assert.equal(iconOf({ name: 'Servers', unit: 'servers' }), 'server');
  assert.equal(iconOf({ name: 'Sign-ups this week' }), 'user');
  assert.equal(iconOf({ name: 'Uptime', unit: '%' }), 'gauge');
});

test('a fresh number: its figure, its move since the chart starts, and where and when', () => {
  const k = todayKpiOf({
    name: 'Revenue, last 30 days',
    project: 'Kiln',
    unit: 'USD',
    every: '1d',
    measures: 'Fed every day by the script kiln-daily from api.example.com.',
    points: [
      { at: day(20), amount: 'USD 1,000.00' },
      { at: day(10), amount: 'USD 1,100.00' },
      { at: day(1), amount: 'USD 1,200.00' },
    ],
  })!;
  const t = tileOf(k, NOW, 'USD');
  assert.equal(t.label, 'Kiln revenue');
  assert.equal(t.figure, '$1,200');
  assert.deepEqual(t.moved, { said: '+20% since 28 Feb', tone: 'good' });
  assert.equal(t.from, 'Last 30 days · api.example.com · 19 Mar');
  assert.equal(t.stale, false);
  assert.equal(t.sparkline?.gap, null);
});

test('a count moves by how many, and down is bad where up is good', () => {
  const k = todayKpiOf({ name: 'Players', unit: 'players', points: [{ at: day(9), value: 50 }, { at: day(5), value: 45 }, { at: day(0), value: 40 }] })!;
  assert.deepEqual(tileOf(k, NOW, null).moved, { said: '−10 since 11 Mar', tone: 'bad' });
});

test('a feed gone quiet says when it last read, how long it has been silent, and dashes to today', () => {
  const k = todayKpiOf({
    name: 'Servers',
    project: 'Kiln',
    unit: 'servers',
    measures: 'Fed every day by the script kiln-numbers from api.example.com.',
    stale: { stale: true, days: 21, fix: 'set-up' },
    points: [{ at: day(40), value: 90 }, { at: day(30), value: 95 }, { at: day(21), value: 100 }],
  })!;
  const t = tileOf(k, NOW, null);
  assert.equal(t.stale, true);
  assert.deepEqual(t.moved, { said: 'No reading since 27 Feb', tone: 'warn' });
  assert.equal(t.from, 'kiln-numbers · silent 21 days');
  assert.match(t.sparkline?.gap ?? '', /H200$/u);
});

test('a chart needs three readings', () => {
  assert.equal(sparklineOf([{ t: 1, n: 1 }, { t: 2, n: 2 }], 0, 3), null);
  assert.ok(sparklineOf([{ t: 1, n: 1 }, { t: 2, n: 2 }, { t: 3, n: 3 }], 0, 3));
});

const session = (run: string, state: string, lastAt: string, asking = false) =>
  ({ run, name: `Session ${run}`, project: null, state, word: '', now: 'Doing a thing', lastAsk: null, model: null, asks: null, steps: null, builders: null, tokens: null, compactions: null, lastAt, where: { host: null, cwd: null }, asking: asking ? { id: 'q', q: 'Go?', effect: '', options: [] } : null }) as never;

test('agents now: the open sessions, the one that needs him first, each opening its conversation', () => {
  const rows = agentRows({ sessions: [session('S1', 'working', day(1)), session('S2', 'ended', day(0)), session('S3', 'needs_you', day(2), true), session('S4', 'ready', day(0))] }, (run) => `/agents/${run}`);
  assert.deepEqual(
    rows.map((r) => [r.run, r.href]),
    [
      ['S3', '/agents/S3'],
      ['S1', '/agents/S1'],
      ['S4', '/agents/S4'],
    ],
  );
});

test('the day line says only what the record counted', () => {
  assert.equal(dayLine({ asks: 77, steps: 12075 }), 'Today you sent 77 messages. They took 12,075 steps.');
  assert.equal(dayLine({ asks: 1, steps: 3 }), 'Today you sent 1 message. It took 3 steps.');
  assert.equal(dayLine({ asks: 4, steps: null }), 'Today you sent 4 messages.');
  assert.equal(dayLine({ asks: null, steps: 9 }), null);
  assert.equal(dayLine({ asks: 0, steps: 0 }), null);
});

test('new to read: the new pages first, with the project before a title that does not name it', () => {
  const pages = [
    { slug: 'a', title: 'Week 11', kind: 'recap', project: 'Kiln', written: day(3), waits: 0 },
    { slug: 'b', title: 'Launch plan', kind: 'plan', project: null, written: day(1), waits: 2 },
    { slug: 'c', title: 'Old report', kind: 'report', project: null, written: day(30), waits: 0 },
  ];
  const rows = readRows(pages, (p) => p.slug !== 'b', () => 'Mon', 2);
  assert.deepEqual(
    rows.map((r) => [r.slug, r.title, r.sub, r.fresh]),
    [
      ['a', 'Kiln: Week 11', 'Recap · Mon', true],
      ['c', 'Old report', 'Report · Mon', true],
    ],
  );
  assert.equal(readRows(pages, () => false, () => 'Mon', 1)[0]!.sub, 'Plan · Mon · 2 wait on you');
});

test('Agents now opens the agents place the record has, never the bare address that is no page', async () => {
  const { readFileSync } = await import('node:fs');
  const top = readFileSync(new URL('./TodayTop.svelte', import.meta.url), 'utf8');
  assert.doesNotMatch(top, /['"`]\/agents['"`]/u, '`/agents` alone answers Not found');
  assert.match(top, /agentsPlace\(/u);
});

test("a tile's days are the record's: its last reading and how long it has been silent, on the record's own wall", () => {
  /* HALF PAST TEN AT NIGHT IN GREENWICH IS HALF PAST MIDNIGHT IN CAIRO, the next day. */
  const night = Date.parse('2026-03-20T22:30:00Z');
  const quiet = (at: string) => todayKpiOf({ name: 'Servers', unit: 'servers', stale: { stale: true }, points: [{ at: '2026-03-10T09:00:00Z', value: 1 }, { at: '2026-03-15T09:00:00Z', value: 2 }, { at, value: 3 }] })!;
  const late = tileOf(quiet('2026-03-20T21:30:00Z'), night, null, 'Africa/Cairo');
  assert.equal(late.moved?.said, 'No reading since 20 Mar', 'read at 23:30 in Cairo, the day before');
  assert.match(late.from, /silent 1 day$/u, 'Cairo is a day on');
  assert.match(tileOf(quiet('2026-03-20T21:30:00Z'), night, null, 'UTC').from, /silent 0 days$/u, 'the same in Greenwich is today');
  const past = tileOf(quiet('2026-03-20T22:10:00Z'), night, null, 'Africa/Cairo');
  assert.equal(past.moved?.said, 'No reading since 21 Mar', 'ten past midnight in Cairo is the new day, where Greenwich said the old');
  /* A READING KEPT AS A DAY IS THAT DAY, west of Greenwich too. */
  const dayOnly = todayKpiOf({ name: 'Players', unit: 'players', points: [{ at: '2026-03-17', value: 5 }, { at: '2026-03-18', value: 6 }, { at: '2026-03-19', value: 7 }] })!;
  assert.match(tileOf(dayOnly, night, null, 'America/New_York').from, /19 Mar$/u);
});

test('Coming up is the next 30 days of what falls due, soonest first, with its money and the way it goes', () => {
  const due = (id: string, day: string, title: string, amount: number | null, direction: string, row: string | null) => ({
    id,
    fields: { list: row ? row.split('#')[0] : 'bills', ...(row ? { row } : {}), title, day, ...(amount === null ? {} : { amount: { amount, currency: 'GBP' } }), direction },
  });
  const rows = comingRows(
    [
      due('a', '2026-03-24', 'Studio rent', 120000, 'out', 'bills#4'),
      due('b', '2026-03-20', 'Invoice paid', 50000, 'in', 'invoices#2'),
      due('c', '2026-03-19', 'Gone by', 100, 'out', null),
      due('d', '2026-05-01', 'Too far', 100, 'out', null),
      due('e', '2026-04-19', 'Just inside', null, 'out', 'plans#1'),
    ],
    '2026-03-20',
  );
  assert.deepEqual(
    rows.map((r) => [r.day, r.title, r.amount?.minor ?? null, r.out, r.href, r.list]),
    [
      ['Today', 'Invoice paid', 50000, false, '/r/invoices/2', 'invoices'],
      ['24 Mar', 'Studio rent', 120000, true, '/r/bills/4', 'bills'],
      ['19 Apr', 'Just inside', null, true, '/r/plans/1', 'plans'],
    ],
  );
  assert.equal(comingRows([due('a', '2026-03-21', 'One', 1, 'out', null), due('b', '2026-03-22', 'Two', 1, 'out', null)], '2026-03-20', 1).length, 1, 'the most it draws');
  assert.deepEqual(comingRows([{ fields: { day: 'soon', title: 'No day' } }, null, 'x'], '2026-03-20'), [], 'a row with no day is not drawn');
});

test('the foot says only what the record says: the sessions read, and the last thing that landed', () => {
  assert.equal(footSaid(null, null), null, 'nothing to say, no line');
  assert.equal(footSaid(0, null), null);
  assert.equal(footSaid(1, null), 'Built from your record and 1 open session.');
  assert.equal(footSaid(4, { at: '12 min ago', who: 'Claude', n: 6, to: 'Tasks' }), 'Built from your record and 4 open sessions. Last change 12 min ago: Claude wrote 6 lines to Tasks.');
  assert.equal(footSaid(null, { at: '2h ago', who: 'Priya', n: 1, to: 'Notes' }), 'Built from your record. Last change 2h ago: Priya wrote 1 line to Notes.', 'the time first');
});

test("Money's cash says how old it is as an age, never a bare date, and from a week on it reads as old", () => {
  assert.deepEqual(ageOf('2026-03-20', '2026-03-20'), { said: 'Counted today', old: false });
  assert.deepEqual(ageOf('2026-03-19', '2026-03-20'), { said: 'Counted yesterday', old: false });
  assert.deepEqual(ageOf('2026-03-15', '2026-03-20'), { said: 'Counted 5 days ago', old: false });
  assert.deepEqual(ageOf('2026-03-13', '2026-03-20'), { said: 'Counted 7 days ago', old: true });
  /* TWO ACCOUNTS OR MORE: the age is the oldest one's, and says so, as Money says "the oldest from". */
  assert.deepEqual(ageOf('2026-01-23', '2026-03-30', 7), { said: 'Oldest count 66 days ago', old: true });
  assert.deepEqual(ageOf('2026-03-28', '2026-03-30', 7), { said: 'Oldest count 2 days ago', old: false });
  assert.deepEqual(ageOf('2026-03-30', '2026-03-30', 7), { said: 'Counted today', old: false });
  assert.deepEqual(ageOf('2026-01-23', '2026-03-30', 1), { said: 'Counted 66 days ago', old: true });
  assert.deepEqual(ageOf('2025-12-30', '2026-03-20'), { said: 'Counted 80 days ago', old: true });
  assert.deepEqual(ageOf('2026-03-21', '2026-03-20'), { said: 'Counted today', old: false }, 'a day ahead of the wall is today');
  assert.equal(ageOf(null, '2026-03-20'), null);
  assert.equal(ageOf('March', '2026-03-20'), null);
});

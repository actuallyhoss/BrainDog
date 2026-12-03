/**
 * One project's page as one sheet (`project-sheet.ts`): the status as written under its note's heading, with who wrote it
 * and how old it is; its feeds by where its numbers come from; its money one line a source; its files and feeds as one
 * list; its runs with the quiet ones folded; and the project blocks drawn as one (`sheeted`).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sheeted } from './project-parts.ts';
import { bylineOf, didOf, dueSaid, feedsOf, filesOf, healthInOf, healthLineOf, moneyRowsOf, needsHere, noteStands, numberIcon, questionsWhere, standsOf, standsParts, subOf, workHrefOf } from './project-sheet.ts';
import type { FactService, SessionLine } from './project-facts.ts';

const TODAY = '2026-03-20';
const format = (minor: number, currency: string): string => `${currency === 'USD' ? '$' : `${currency} `}${(minor / 100).toFixed(2)}`;
const service = (over: Partial<FactService>): FactService => ({ seq: 1, name: 'web', provider: '', kind: 'host', renews: null, cost: null, cycle: '', state: 'live', note: '', href: '', ...over });

test('THE STATUS IS THE PARAGRAPH UNDER ITS NOTE\'S HEADING, its lines kept, with the day the heading names', () => {
  const note = 'A kite shop.\n\n## Where it stands, 12 Mar\nThe new checkout is live.\nRefunds wait on the bank.\n\n## People\n- Ada';
  assert.deepEqual(noteStands(note, TODAY), { text: 'The new checkout is live.\nRefunds wait on the bank.', day: '2026-03-12' });
});

test('A HEADING\'S OWN WORDS AFTER ITS COLON ARE THE FIRST OF IT, and a list goes on past a blank line', () => {
  const note = 'Where it stands (2 Mar): nothing built yet\n- the name is picked\n\n- the domain is bought\n\nLater notes.';
  assert.deepEqual(noteStands(note, TODAY), { text: 'nothing built yet.\nthe name is picked.\nthe domain is bought.', day: '2026-03-02' });
});

test('A LINE LEFT ON A COMMA IS CLOSED WITH A STOP', () => {
  assert.equal(noteStands('## Status\nThe release is Tuesday (else Friday),\nthen the fair:', TODAY)?.text, 'The release is Tuesday (else Friday).\nthen the fair.');
});

test('WHERE IT STANDS DRAWS HIS COMMITS, PATHS, REPOS AND FILES AS CODE, and nothing else', () => {
  const text = 'Site kite-org/site: main 3fa9c1e (2 Mar), live.\nNotes in `_plans/next` and ~/Developer/kite/README.md; and/or 1/2 of it, decaf.';
  assert.deepEqual(standsParts(text), [
    { text: 'Site ', code: false },
    { text: 'kite-org/site', code: true },
    { text: ': main ', code: false },
    { text: '3fa9c1e', code: true },
    { text: ' (2 Mar), live.\nNotes in ', code: false },
    { text: '_plans/next', code: true },
    { text: ' and ', code: false },
    { text: '~/Developer/kite/README.md', code: true },
    { text: '; and/or 1/2 of it, decaf.', code: false },
  ]);
  assert.deepEqual(standsParts('See https://kite.example/a/b for it.'), [{ text: 'See https://kite.example/a/b for it.', code: false }]);
  assert.deepEqual(standsParts('A stray ` mark, and README.md.'), [
    { text: 'A stray  mark, and ', code: false },
    { text: 'README.md', code: true },
    { text: '.', code: false },
  ]);
});

test('A DAY LATER IN THE YEAR THAN TODAY IS LAST YEAR\'S', () => {
  assert.equal(noteStands('Live now (20 Nov)\n- the site', TODAY)?.day, '2025-11-20');
});

test('A RECORD\'S ID IS NEVER SAID, and a note with no status heading says nothing', () => {
  assert.equal(noteStands('Status:\nWaiting on the bank (tasks#12).', TODAY)?.text, 'Waiting on the bank.');
  assert.equal(noteStands('Status:\nShips Friday, (tasks#12). Then rest.', TODAY)?.text, 'Ships Friday. Then rest.');
  assert.equal(noteStands('Just some words about it.', TODAY), null);
  assert.equal(noteStands('Live on two app stores and the web since the spring, and growing.\nMore.', TODAY), null);
});

test('WHERE IT STANDS FALLS BACK to the model\'s line, then its next step, and else is nothing', () => {
  assert.equal(standsOf('No heading here.', 'Sales are flat.', 'Ship it.', TODAY)?.from, 'model');
  assert.deepEqual(standsOf(null, null, 'Ship the store.', TODAY), { text: 'Ship the store.', day: null, from: 'next' });
  assert.equal(standsOf(null, null, '', TODAY), null);
});

test('THE BYLINE SAYS WHO WROTE IT, WHEN, AND HOW OLD, old after two weeks', () => {
  const stands = { text: 'x', day: '2026-03-01', from: 'note' as const };
  assert.deepEqual(bylineOf(stands, { by: 'an agent', at: '2026-03-02T10:00:00Z' }, TODAY), { said: 'Written by an agent on 1 Mar', age: '19 days old', old: true });
  assert.deepEqual(bylineOf({ text: 'x', day: null, from: 'next' }, { by: '', at: '2026-03-19T08:00:00Z' }, TODAY), { said: 'Next step set on 19 Mar', age: '1 day old', old: false });
  assert.equal(bylineOf({ text: 'x', day: null, from: 'model' }, null, TODAY), null);
});

test('ITS FEEDS ARE WHERE ITS KEY NUMBERS SAY THEY COME FROM, the newest first, quiet after two days', () => {
  const feeds = feedsOf(
    [
      { measures: 'Orders, from shop.example.com', source: 'feed', every: '1d', latest: { at: '2026-03-20T09:00:00Z', value: 4 }, points: [] },
      { measures: 'Visits, sent by script kite-visits', source: 'feed', every: '1h', latest: null, points: [{ at: '2026-03-10', value: 9 }] },
      { measures: 'Typed in by hand', source: 'typed', every: null, latest: { at: '2026-03-20', value: 1 }, points: [] },
    ],
    TODAY,
  );
  assert.deepEqual(feeds, [
    { source: 'shop.example.com', label: 'shop.example.com', every: 'daily', at: '2026-03-20T09:00:00Z', quiet: false },
    { source: 'kite-visits', label: 'kite-visits', every: 'hourly', at: '2026-03-10', quiet: true },
  ]);
  /* A FEED IS NAMED BY THE SITE IT READS, else by the number it sends; its script's id only where nothing else names it. */
  const named = feedsOf(
    [
      { name: 'Orders', measures: 'Fed every day by the script kite-orders from api.kite.example.', source: 'numbers', every: '1d', latest: { at: '2026-03-20', value: 4 }, points: [] },
      { name: 'Visits', measures: 'Sent by script kite-visits', source: 'feed', every: '1d', latest: { at: '2026-03-19', value: 9 }, points: [] },
    ],
    TODAY,
  );
  assert.deepEqual(
    named.map((f) => [f.source, f.label]),
    [
      ['kite-orders', 'api.kite.example'],
      ['kite-visits', 'Visits'],
    ],
  );
});

test('A FEED IS QUIET BY ITS OWN CADENCE, as its number cells are: a weekly one heard five days ago is fine', () => {
  const feeds = feedsOf(
    [
      { measures: 'Sales, from shop.example.com', source: 'feed', every: '1w', latest: { at: '2026-03-15', value: 4 }, points: [] },
      { measures: 'Visits, sent by script kite-visits', source: 'feed', every: null, latest: null, points: [{ at: '2026-01-01', value: 9 }, { at: '2026-02-01', value: 9 }, { at: '2026-03-01', value: 9 }] },
      { measures: 'Orders, sent by script till-sync', source: 'feed', every: '1d', latest: { at: '2026-03-16', value: 2 }, points: [] },
    ],
    TODAY,
  );
  assert.deepEqual(
    feeds.map((f) => [f.source, f.quiet]),
    [
      ['till-sync', true],
      ['shop.example.com', false],
      ['kite-visits', false],
    ],
  );
  /* THE HERO NAMES THE FEED THAT STOPPED, never the newest one heard. */
  assert.equal(healthLineOf('Feed down', 'x.', { feeds, asks: 0, lead: null, today: TODAY }), 'till-sync has sent nothing since 16 Mar. x.');
});

test('ITS MONEY: the month\'s lines, what repeats, then what it runs on that costs, a service a repeat names said once', () => {
  const rows = moneyRowsOf(
    {
      today: TODAY,
      format,
      recurring: [
        { what: 'Domain kites.example', direction: 'out', amount: { minor: 1200, currency: 'USD' }, every: 'yearly', nextDue: '2026-09-01', state: 'active' },
        { what: 'Old plan', direction: 'out', amount: { minor: 500, currency: 'USD' }, every: 'monthly', nextDue: null, state: 'ended' },
      ],
      services: [service({ name: 'kites.example', renews: '2026-09-01' }), service({ name: 'Mail', cost: { minor: 300, currency: 'USD' }, cycle: 'monthly' })],
    },
    [{ key: 'in', value: 4500, currency: 'USD' }],
  );
  assert.deepEqual(rows, [
    { title: 'Came in this month', sub: null, amount: '+$45.00', tone: 'good' },
    { title: 'Domain kites.example', sub: 'next 1 Sep', amount: '−$12.00 a year', tone: 'plain' },
    { title: 'Mail', sub: null, amount: '−$3.00 a month', tone: 'plain' },
  ]);
});

test('ITS FILES AND FEEDS: pages newest first, feeds with a dot, what it runs on, then its keys and tools once each', () => {
  const lines = filesOf(
    [
      { slug: 'plan', title: 'The plan', written: '2026-03-01' },
      { slug: 'brief', title: 'Brief', written: '2026-03-15' },
    ],
    [{ source: 'shop.example.com', label: 'shop.example.com', every: 'daily', at: '2026-03-19', quiet: false }],
    [service({ name: 'web', provider: 'Fly' }), service({ name: 'Mail', cost: { minor: 300, currency: 'USD' } })],
    [
      { title: 'Deploy key', kind: 'keys', href: null },
      { title: 'Deploy key', kind: 'keys', href: null },
      { title: 'Kite CLI', kind: 'tools', href: '/r/tools/3' },
      { title: 'web', kind: 'services', href: null },
    ],
    { now: Date.parse('2026-03-20T12:00:00Z'), today: TODAY },
  );
  assert.deepEqual(
    lines.map((l) => [l.icon, l.name, l.right, l.dot]),
    [
      ['file', 'Brief', '15 Mar', null],
      ['file', 'The plan', '1 Mar', null],
      ['plug', 'shop.example.com, daily', 'yesterday', 'good'],
      ['server', 'web', 'Fly', null],
      ['key', 'Deploy key', 'key', null],
      ['plug', 'Kite CLI', 'tool', null],
    ],
  );
  assert.equal(lines[0]?.href, '/p/brief');
});

test('A TASK\'S DAY: due, red once gone by, today and tomorrow in words, "by" for one put off', () => {
  assert.deepEqual(dueSaid('2026-03-18', TODAY, false), { said: 'due 18 Mar', late: true });
  assert.deepEqual(dueSaid('2026-03-20', TODAY, false), { said: 'due today', late: false });
  assert.deepEqual(dueSaid('2026-03-21', TODAY, false), { said: 'due tomorrow', late: false });
  assert.deepEqual(dueSaid('2027-01-10', TODAY, true), { said: 'by 10 Jan 2027', late: false });
  assert.deepEqual(dueSaid('', TODAY, false), { said: '', late: false });
});

test('THE HERO\'S WORD IS WORKED OUT AS ITS ROW\'S: late work first, then numbers stopped, then questions', () => {
  const task = (by: string) => ({ seq: 1, title: 't', state: 'open', by, doneOn: null, agent: '', done: false, waits: false, href: '', updated: null, created: null });
  const cells = [{ sub: 'up 4%' }] as never;
  assert.deepEqual(healthInOf({ tasks: [task('2026-03-01')], today: TODAY, runs: [] }, { banner: null, cells }, 'on_track', 0, false).chip, { tone: 'late', text: 'late' });
  assert.deepEqual(healthInOf({ tasks: [], today: TODAY, runs: [] }, { banner: null, cells }, '', 2, false).chip, { tone: 'plain', text: '2 questions wait' });
  const quiet = healthInOf({ tasks: [], today: TODAY, runs: [{ at: '2026-03-18T10:00:00Z' }] }, { banner: null, cells: [] }, '', 0, true);
  assert.equal(quiet.moving, true);
  assert.deepEqual(quiet.number, { kind: 'none' });
});

test('RUNS THAT LEFT NO NOTE FOLD INTO ONE LINE once there are two, and each title leads as a sentence', () => {
  const line = (seq: number, said: string | null, title = 'Agent run'): SessionLine => ({ seq, agent: 'claude', title, when: '', said, ended: 'stopped without a note', open: false });
  const runs = [1, 2, 3, 4].map((seq) => ({ seq, at: `2026-03-1${seq}T10:00:00Z` }));
  const did = didOf([line(4, 'Shipped it.', 'Store…'), line(3, null), line(2, null), line(1, 'Fixed the login.', 'Login')], runs, TODAY);
  assert.deepEqual(
    did.map((d) => [d.day, d.lead, d.folded, d.ended]),
    [
      ['14 Mar', 'Store…', 0, 'stopped without a note'],
      ['11 Mar', 'Login.', 0, 'stopped without a note'],
      ['13 Mar', '', 2, '2 runs left no note'],
    ],
  );
  assert.equal(didOf([line(1, null)], runs, TODAY)[0]?.folded, 0);
});

test('THE LINE UNDER THE NAME: its first clause where its first sentence runs long, then its lane', () => {
  assert.equal(subOf('A kite shop. Since 2019.', 'Earning'), 'A kite shop · Earning');
  assert.equal(subOf('A small shop selling hand-made kites to collectors, with a newsletter and a yearly fair in the hills.', ''), 'A small shop selling hand-made kites to collectors');
});

test('A NUMBER\'S GLYPH IS READ OFF ITS WORDS', () => {
  assert.equal(numberIcon('Orders', '$1,200'), 'money');
  assert.equal(numberIcon('Servers', '310'), 'server');
  assert.equal(numberIcon('Daily active players', '2,000'), 'users');
  assert.equal(numberIcon('Club pass', '40'), 'repeat');
  assert.equal(numberIcon('Uptime', '99%'), 'activity');
});

test('THE PROJECT BLOCKS ARE DRAWN AS ONE: the first takes the sheet, the rest stand empty, the others are left as they are', () => {
  const blocks = [
    { kind: 'text', key: 'a' },
    { kind: 'project', key: 'b', parts: ['hero'], answer: { parts: ['hero'], row: 1 } },
    { kind: 'project', key: 'c', parts: ['numbers'] },
    { kind: 'project', key: 'd', drawn: false },
  ];
  const out = sheeted(blocks as never[]) as unknown as Record<string, unknown>[];
  assert.deepEqual(out[0], blocks[0]);
  assert.deepEqual(out[1], { kind: 'project', key: 'b', parts: ['sheet'], answer: { parts: ['sheet'], row: 1 } });
  assert.deepEqual(out[2], { kind: 'project', key: 'c', parts: ['numbers'], drawn: false, why: 'empty' });
  assert.deepEqual(out[3], blocks[3]);
});

test('ITS LEAD NUMBER GONE STALE IS ITS FEED DOWN, though the others still arrive', () => {
  const cells = [{ sub: 'up 4%', stale: true, tone: 'good' }, { sub: '', stale: false, tone: null }] as never;
  assert.deepEqual(healthInOf({ tasks: [], today: TODAY, runs: [] }, { banner: null, cells }, '', 0, false).number, { kind: 'kpi', stale: true, sub: 'up 4%', tone: 'good' });
});

test('THE SENTENCE AFTER THE WORD SAYS WHY: the feed and since when, the questions, the number', () => {
  const feeds = [{ source: 'kite-visits', label: 'kite-visits', every: 'daily', at: '2026-03-02', quiet: true }];
  const lead = { label: 'Orders', figure: '310', sub: 'up 4%' };
  assert.equal(healthLineOf('Feed down', 'An agent worked on it today.', { feeds, asks: 0, lead, today: TODAY }), 'kite-visits has sent nothing since 2 Mar. An agent worked on it today.');
  assert.equal(healthLineOf('Feed down', 'No numbers have come from Kites since 2 Mar.', { feeds, asks: 0, lead, today: TODAY }), 'No numbers have come from Kites since 2 Mar.');
  assert.equal(healthLineOf('Waits on you', 'x.', { feeds: [], asks: 1, lead, today: TODAY }), '1 question waits on you here. x.');
  assert.equal(healthLineOf('Growing', 'An agent worked on it this morning for three hours, and the session stopped without a note left for anyone to read.', { feeds: [], asks: 0, lead, today: TODAY }), 'Orders: 310, up 4%.');
  assert.equal(healthLineOf('Late', '2 tasks are late.', { feeds, asks: 0, lead, today: TODAY }), '2 tasks are late.');
});

test('ITS WORK OPENS NARROWED BY ITS NUMBER, so a name with a comma never opens every task', () => {
  assert.equal(workHrefOf('tasks', 'project', 12), '/r/tasks?f=project:is:12');
  const chip = new URLSearchParams(workHrefOf('tasks', 'project', 12).split('?')[1]).getAll('f')[0]!;
  assert.deepEqual(chip.split(':'), ['project', 'is', '12']);
});

test('A QUESTION ABOUT THE PROJECT ITSELF NEEDS YOU ON ITS PAGE, as its tasks\' and runs\' do; another\'s never', () => {
  const need = (key: string, project: number | null) => ({ key, project, item: { project, q: key } });
  const got = needsHere([need('q:SG1', null), need('q:SG2', null), need('t:4', 3), need('t:5', 7)], [{ id: 'SG1', about: 'things#3' }, { id: 'SG2', about: 'things#7' }], { seq: 3, spoken: 'things#3' });
  assert.deepEqual(got, [need('q:SG1', 3), need('t:4', 3)]);
});

test('ITS PAGE ASKS THE QUEUE ONLY FOR ITS OWN: about it or its tasks, and what its runs asked', () => {
  const at = { register: 'things', seq: 3, spoken: 'things#3' };
  assert.deepEqual(questionsWhere(at, 'tasks', [4, 9], ['S12']), ['about is things#3 or tasks#4 or tasks#9', 'who is S12']);
  assert.deepEqual(questionsWhere(at, 'tasks', [], []), ['about is things#3']);
});

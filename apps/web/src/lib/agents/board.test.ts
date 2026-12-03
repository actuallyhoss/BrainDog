/**
 * THE AGENTS BOARD, IN WORDS (`board.ts`): sessions fall into Needs you, Working and Ready with the stopped ones folded,
 * a size line says only what was counted, the route says when a message is read, a sent message passes four steps, and
 * today's lanes are positions on one line.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Left, Session } from './convo-shape.ts';
import type { MadePage } from './board.ts';
import { boardHeard, boardName, heardBoard, namedAs } from './board-names.ts';
import { CHECK_WORD, FOLLOW_FIRST_MS, FOLLOW_MOST_MS, axisOf, boardSub, checkLine, clock, dur, flowSaid, flowSub, followAfter, groupOf, grouped, isChecked, lanesOf, markedAs, modelSaid, newRouteLine, readWord, recapLine, recapOf, relayLine, routeLine, routeShort, sizeLine, targetOf, toCheck, tokensSaid, toneOf, toRow, trackOf, wordOf } from './board.ts';

const NOW = Date.parse('2026-09-03T12:00:00Z');
const Z = 'UTC';

const s = (over: Partial<Session> = {}): Session => ({
  run: 'S1',
  name: 'Kiln',
  project: null,
  state: 'ready',
  word: '',
  now: '',
  lastAsk: null,
  model: null,
  asks: null,
  steps: null,
  builders: null,
  tokens: null,
  compactions: null,
  lastAt: null,
  where: { host: 'Studio Mac', cwd: null },
  asking: null,
  ...over,
});

test('a question waiting puts a session under Needs you whatever it is doing; stopped and ended fold away', () => {
  assert.equal(groupOf(s({ state: 'working', asking: { id: 'IN1', q: 'Go?', effect: '', options: [] } })), 'asks');
  assert.equal(groupOf(s({ state: 'working' })), 'working');
  assert.equal(groupOf(s({ state: 'check' })), 'ready');
  assert.equal(groupOf(s({ state: 'silent' })), 'ready');
  assert.equal(groupOf(s({ state: 'stopped', asking: { id: 'IN1', q: 'Go?', effect: '', options: [] } })), 'earlier');
  assert.equal(groupOf(s({ state: 'ended' })), 'earlier');
});

test('each group is newest first, and the head line counts them', () => {
  const g = grouped([s({ run: 'S1', lastAt: '2026-09-03T10:00:00Z' }), s({ run: 'S2', lastAt: '2026-09-03T11:00:00Z' }), s({ run: 'S3', state: 'working' })]);
  assert.deepEqual(g.ready.map((x) => x.run), ['S2', 'S1']);
  assert.equal(boardSub(g), 'nothing needs you · 1 working · 2 ready');
  assert.equal(boardSub({ ...g, asks: [s()] }), '1 needs you · 1 working · 2 ready');
});

test('red is only for a question; the record’s own word wins over the state’s name', () => {
  assert.equal(toneOf(s({ state: 'needs_you', asking: { id: 'x', q: 'q', effect: '', options: [] } })), 'bad');
  assert.equal(toneOf(s({ state: 'working' })), 'info');
  assert.equal(toneOf(s({ state: 'ready' })), 'good');
  assert.equal(toneOf(s({ state: 'silent' })), 'mute');
  assert.equal(wordOf(s({ state: 'ready', word: 'Recap ready' })), 'Recap ready');
  assert.equal(wordOf(s({ state: 'check' })), 'To check');
});

test('the size line says only what the record counted', () => {
  assert.equal(sizeLine(s({ asks: 12, steps: 1204, builders: 3, tokens: 1_234_567, compactions: 2 })), '12 messages · 1,204 steps · 3 builders · 1.2M tokens · summarised twice');
  assert.equal(sizeLine(s({ asks: 1 })), '1 message');
  assert.equal(sizeLine(s()), '');
  /* NONE COUNTED IS NOT SAID: no "0 messages · 0 steps". */
  assert.equal(sizeLine(s({ asks: 0, steps: 0, builders: 0, tokens: 0 })), '');
  assert.equal(sizeLine(s({ asks: 0, steps: 40 })), '40 steps');
  assert.equal(tokensSaid(48_200), '48k tokens');
  assert.equal(tokensSaid(12_000_000), '12M tokens');
});

test('durations and clocks read the way he says them', () => {
  assert.equal(dur(0), 'under a minute');
  assert.equal(dur(9), '9 min');
  assert.equal(dur(200), '3 h 20 min');
  assert.equal(dur(120), '2 h');
  assert.equal(clock('2026-09-03T09:05:00Z', NOW, Z), '09:05');
  assert.equal(clock('2026-09-01T23:30:00Z', NOW, Z), 'Tue 23:30');
  assert.equal(clock('2026-08-01T08:00:00Z', NOW, Z), '1 Aug, 08:00');
  assert.equal(clock(null, NOW, Z), '');
});

test('a model id reads as its family and version', () => {
  assert.equal(modelSaid('claude-opus-4-5-20251101'), 'Opus 4.5');
  assert.equal(modelSaid('claude-sonnet-4'), 'Sonnet 4');
  assert.equal(modelSaid('Opus 4.5'), 'Opus 4.5');
  assert.equal(modelSaid(null), null);
});

test('the route says which machine and when it is read, honestly for each state', () => {
  assert.equal(routeLine(s()), 'The Kiln session on the Studio Mac. It is open and waiting, so it reads this at once.');
  /* A HOST NAME IS SAID AS ITS KIND, never as the name the machine gave itself. */
  assert.equal(routeLine(s({ where: { host: 'Maras-MacBook-Pro.local', cwd: null } })), 'The Kiln session on the MacBook Pro. It is open and waiting, so it reads this at once.');
  assert.match(routeLine(s({ where: { host: 'Maras-MacBook-Pro.local', cwd: null } }), ['Maras-MacBook-Pro.local', 'Kiln-MacBook-Pro.local']), /on the Maras MacBook Pro\./);
  assert.match(routeLine(s({ where: { host: 'Orchard', cwd: null } })), /^The Kiln session on Orchard\./);
  assert.match(routeLine(s({ state: 'working' })), /Send now and it reads this between two steps\.$/);
  assert.match(routeLine(s({ state: 'stopped' })), /when it starts again/);
  assert.match(routeLine(s({ state: 'silent', where: { host: null, cwd: null } })), /on its machine\. It has gone quiet/);
  assert.equal(routeShort(s({ state: 'working' })), 'To the Studio Mac. It is mid-task: send now, or queue.');
  assert.match(newRouteLine('Kiln', 'mac', 'Studio Mac'), /^A new session on Kiln, started on the Studio Mac/);
  assert.match(newRouteLine('Kiln', 'next', null), /next one that opens on Kiln reads this first/);
  assert.match(newRouteLine('Kiln', null, null, false), /finding where it can start/);
  assert.match(newRouteLine('Kiln', null, null), /next one that opens on Kiln reads this first/);
  assert.match(routeLine(s({ state: 'ended' })), /It has ended\. BrainDog starts it again where it can, else this waits until it runs again\.$/);
  assert.match(routeLine(s({ state: 'ended', resumes: true })), /This starts it again there, or waits until that machine wakes\.$/);
});

test('who the Tell box sends to is fixed once he picks or types, and never moves under him', () => {
  const kiln = s({ run: 'S1', name: 'Kiln', state: 'working', lastAt: '2026-09-03T11:00:00Z' });
  const loom = s({ run: 'S2', name: 'Loom', state: 'ready', lastAt: '2026-09-03T11:30:00Z' });
  const open = [kiln, loom];
  /* UNPICKED: the first open one, and a new session when none is open. */
  assert.equal(targetOf(null, open, open, null), kiln);
  assert.equal(targetOf(null, [], [], null), 'new');
  assert.equal(targetOf('new', open, open, null), 'new');
  /* PICKED Loom: a later read that reorders the open ones leaves it Loom. */
  assert.equal(targetOf('S2', [loom, kiln], [loom, kiln], loom), loom);
  /* Loom ENDS while he types: it leaves the open ones, and the message still goes to Loom, as the read now says it is. */
  const ended = { ...loom, state: 'ended' as const };
  const after = targetOf('S2', [kiln, ended], [kiln], loom);
  assert.equal(after !== 'new' && after.run, 'S2');
  assert.equal(after !== 'new' && after.state, 'ended');
  assert.match(routeLine(after as Session), /^The Loom session on the Studio Mac\. It has ended\./);
  /* AND GONE FROM THE READ ALTOGETHER: still Loom, as last seen. */
  assert.equal(targetOf('S2', [kiln], [kiln], loom), loom);
  /* NEVER SEEN: still that run, said as gone quiet, never the first open one. */
  const unknown = targetOf('S9', open, open, null);
  assert.equal(unknown !== 'new' && unknown.run, 'S9');
  assert.equal(unknown !== 'new' && unknown.state, 'silent');
  /* THE TO ROW keeps naming the one he writes to once it is no longer open. */
  assert.deepEqual(toRow([kiln], ended).map((x) => x.run), ['S1', 'S2']);
  assert.deepEqual(toRow(open, loom).map((x) => x.run), ['S1', 'S2']);
  assert.deepEqual(toRow(open, 'new').map((x) => x.run), ['S1', 'S2']);
});

test('a sent message passes Sent, Delivered, Replied, with Read only where the record says so, and one held says so', () => {
  const o = { now: NOW, zone: Z, fresh: false, busy: true, queued: false, host: 'Studio Mac' };
  const sent = trackOf({ sent: '2026-09-03T11:00:00Z', delivered: null, read: null, answered: null }, o);
  assert.deepEqual(sent.steps.map((x) => x.label), ['Sent', 'Delivered', 'Replied']);
  assert.deepEqual(sent.steps.map((x) => x.state), ['on', 'next', 'off']);
  assert.equal(sent.note, 'On its way to the Studio Mac.');
  const held = trackOf({ sent: '2026-09-03T11:00:00Z', delivered: '2026-09-03T11:00:02Z', read: null, answered: null }, { ...o, queued: true });
  assert.equal(held.held, true);
  assert.deepEqual(held.steps.map((x) => x.state), ['on', 'on', 'off']);
  assert.match(held.note, /^Held for its next stop/);
  const read = trackOf({ sent: '2026-09-03T11:00:00Z', delivered: '', read: '2026-09-03T11:01:00Z', answered: null }, o);
  assert.deepEqual(read.steps.map((x) => x.label), ['Sent', 'Delivered', 'Read', 'Replied']);
  assert.equal(read.steps[1]?.at, '');
  assert.equal(read.steps[2]?.at, '11:01');
  assert.equal(read.note, 'Read. Its reply lands here and on Today.');
  const replied = trackOf({ sent: '2026-09-03T11:00:00Z', delivered: '2026-09-03T11:00:02Z', read: null, answered: '2026-09-03T11:04:00Z' }, o);
  assert.deepEqual(replied.steps.map((x) => [x.state, x.at]), [['on', '11:00'], ['on', '11:00'], ['on', '11:04']]);
  assert.equal(replied.note, 'It replied.');
  assert.equal(trackOf({ sent: '2026-09-03T11:00:00Z', delivered: null, read: null, answered: null }, { ...o, fresh: true }).steps[1]?.label, 'Session started');
});

test('today’s flow says steps by sessions and builders, and the line under it only what was counted', () => {
  const f = flowSaid({ since: null, asks: 77, steps: 12075, sessions: 4, builders: 21, tokens: 8_400_000 });
  assert.equal(f.asks, '77');
  assert.equal(f.steps, '12,075');
  assert.equal(f.stepsWord, 'steps by 4 sessions and 21 builders');
  assert.equal(flowSub({ since: null, asks: 1, steps: null, sessions: 1, builders: null, tokens: 8_400_000 }, 3), 'About 8.4M tokens written. Context was summarised 3 times; nothing was lost here.');
  assert.equal(flowSub({ since: null, asks: 1, steps: null, sessions: 1, builders: null, tokens: null }, 0), null);
});

test('lanes are fractions of the day, the idle spans left out and lanes of unknown runs dropped', () => {
  const from = Date.parse('2026-09-03T00:00:00Z');
  const rows = lanesOf(
    [
      { run: 'S1', spans: [['2026-09-03T06:00:00Z', '2026-09-03T09:00:00Z', 'working'], ['2026-09-03T09:00:00Z', '2026-09-03T10:00:00Z', 'idle']], asks: ['2026-09-03T06:00:00Z'], compactions: ['2026-09-03T08:00:00Z'], handovers: [] },
      { run: 'S9', spans: [], asks: [], compactions: [], handovers: [] },
    ],
    [s({ run: 'S1' })],
    from,
    NOW,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.bars.length, 1);
  assert.equal(rows[0]?.bars[0]?.from, 0.5);
  assert.equal(rows[0]?.bars[0]?.width, 0.25);
  assert.deepEqual(rows[0]?.ticks, [0.5]);
  assert.equal(rows[0]?.sums[0]?.toFixed(3), '0.667');
});

test('the axis marks every four hours, or two on a short day, never on the edges', () => {
  const from = Date.parse('2026-09-02T23:30:00Z');
  assert.deepEqual(axisOf(from, Date.parse('2026-09-03T16:00:00Z'), Z).map((a) => a.label), ['04:00', '08:00', '12:00']);
  assert.deepEqual(axisOf(Date.parse('2026-09-03T08:00:00Z'), NOW, Z).map((a) => a.label), ['10:00']);
});

test('a relay says who to whom, when, and how far it got; a read says no delivery', () => {
  const r = relayLine({ id: 'R1', from: { run: 'S1', name: 'Kiln' }, to: { run: 'S2', name: 'Portage' }, kind: 'handover', at: '2026-09-03T10:00:00Z', text: 'Over to you', delivered: '2026-09-03T10:00:05Z', read: '2026-09-03T10:02:00Z', answered: null }, NOW, Z);
  assert.equal(r.status, 'Delivered 10:00 · read 10:02');
  assert.equal(r.to, 'Portage');
  assert.equal(r.run, 'S2');
  const n = relayLine({ id: 'R2', from: { run: 'S1', name: 'Kiln' }, to: null, kind: 'told', at: '2026-09-03T10:00:00Z', text: '', delivered: null, read: null, answered: null }, NOW, Z);
  assert.equal(n.status, 'Not delivered yet');
  assert.equal(n.to, 'whoever is next');
});

test('times and hour marks are said in the record zone handed in, not the device one', () => {
  /* 22:30 in Greenwich is half past midnight the next day in Cairo (UTC+2 in December). */
  const now = Date.parse('2026-12-03T22:30:00Z');
  assert.equal(clock('2026-12-03T22:00:00Z', now, 'UTC'), '22:00');
  assert.equal(clock('2026-12-03T22:00:00Z', now, 'Africa/Cairo'), '00:00');
  assert.equal(clock('2026-12-03T20:00:00Z', now, 'Africa/Cairo'), 'Thu 22:00');
  const from = Date.parse('2026-12-03T14:00:00Z');
  assert.deepEqual(axisOf(from, now, 'UTC').map((x) => x.label), ['16:00', '20:00']);
  assert.deepEqual(axisOf(from, now, 'Africa/Cairo').map((x) => x.label), ['20:00', '00:00']);
});

test('where his messages are is asked soon after one moved and less often while none does, a minute at most', () => {
  assert.equal(followAfter(FOLLOW_FIRST_MS, true), 5_000);
  assert.equal(followAfter(5_000, false), 10_000);
  assert.equal(followAfter(10_000, false), 20_000);
  assert.equal(followAfter(40_000, false), 60_000);
  assert.equal(followAfter(60_000, false), FOLLOW_MOST_MS);
  assert.equal(followAfter(60_000, true), 5_000);
});

test('a session done with its turn offers the page it wrote since his last ask, and never an older one or another run’s', () => {
  const page = (over: Partial<MadePage>): MadePage => ({ slug: 'kiln-week', title: 'Week of 30 Aug', kind: 'recap', by: 'S7', written: '2026-09-03T11:40:00Z', waits: 0, ...over });
  const ready = s({ run: 'S7', state: 'ready', lastAsk: { at: '2026-09-03T11:00:00Z', text: 'Sum up the week' } });
  const older = page({ slug: 'kiln-old', written: '2026-09-02T16:00:00Z' });
  const newer = page({ slug: 'kiln-new', written: '2026-09-03T11:50:00Z', kind: 'plan' });
  assert.equal(recapOf(ready, [older, page({}), newer, page({ slug: 'loom', by: 'S8', written: '2026-09-03T11:55:00Z' })])?.slug, 'kiln-new');
  assert.equal(recapOf(ready, [older]), null);
  assert.equal(recapOf({ ...ready, state: 'check' }, [page({})])?.slug, 'kiln-week');
  assert.equal(recapOf({ ...ready, state: 'working' }, [page({})]), null);
  assert.equal(recapOf({ ...ready, state: 'needs_you' }, [page({})]), null);
  assert.deepEqual(['recap', 'plan', 'report'].map(readWord), ['Read the recap', 'Read the plan', 'Read the page']);
  assert.equal(recapLine(page({ waits: 4 }), NOW, Z), 'Week of 30 Aug · written 11:40 · 4 things in it wait for you');
  assert.equal(recapLine(page({ waits: 1, written: null }), NOW, Z), 'Week of 30 Aug · 1 thing in it waits for you');
});

test('a session’s page wears the name the board gave it, and keeps its own where the board gave none', () => {
  assert.equal(boardHeard(), false);
  const kiln = s({ run: 'S7', name: 'Kiln' });
  heardBoard({ sessions: [{ ...kiln, name: 'Kiln (kiln-type)' }, s({ run: 'S8', name: 'Kiln (kiln-site)' })] });
  assert.equal(boardHeard(), true);
  const convo = { session: kiln, turns: [] };
  assert.equal(namedAs(convo, boardName('S7'))?.session.name, 'Kiln (kiln-type)');
  assert.equal(namedAs(convo, boardName('S9')), convo);
  assert.equal(namedAs(null, 'Kiln'), null);
});

/* ── Mark checked ───────────────────────────────────────────────────────── */

const shipped: Left = { kind: 'deploy', what: 'Ship the docs to staging.', ok: true, at: '2026-09-03T11:07:00Z' };
const drafted: Left = { kind: 'draft', where: 'Slack', to: '#launch', at: '2026-09-03T11:08:00Z' };
const recap: Left = { kind: 'page', title: 'Week one', slug: 'week-one', pageKind: 'Recap', at: '2026-09-03T11:09:00Z' };

test('what waits to be checked is what it left after his newest mark, and a session is checked only when it left something', () => {
  const done = s({ state: 'check', word: CHECK_WORD, left: [shipped, drafted] });
  assert.deepEqual(toCheck(done), [shipped, drafted]);
  assert.equal(isChecked(done), false);
  assert.deepEqual(toCheck({ ...done, checked: shipped.at }), [drafted], 'a mark covers what was left up to its time');
  assert.equal(isChecked({ ...done, checked: drafted.at }), true);
  assert.equal(isChecked(s({ checked: drafted.at })), false, 'nothing left is nothing checked');
  assert.deepEqual(toCheck(s()), [], 'a record that says nothing left leaves nothing to check');
});

test('the line beside Mark checked names each thing in plain words: a deploy by its words and time, a draft by where, a page by its title', () => {
  assert.equal(checkLine([shipped], NOW, Z), 'To check: the deploy “Ship the docs to staging” at 11:07.');
  assert.equal(checkLine([drafted], NOW, Z), 'To check: the draft in Slack to #launch.');
  assert.equal(checkLine([recap], NOW, Z), 'To check: the recap “Week one”.');
  assert.equal(checkLine([{ ...shipped, ok: false }], NOW, Z), 'To check: the deploy “Ship the docs to staging”, which did not finish.');
  assert.equal(checkLine([{ ...recap, pageKind: '' }, { ...drafted, where: '', to: '' }], NOW, Z), 'To check: the page “Week one” and a draft.');
  assert.equal(checkLine([shipped, drafted, recap, recap], NOW, Z), 'To check: the deploy “Ship the docs to staging” at 11:07, the draft in Slack to #launch and 2 more.');
  assert.equal(checkLine([], NOW, Z), '');
});

test('pressed, a session that waited on a check reads Ready at once, and Undo puts it back, before the record answers', () => {
  const done = s({ state: 'check', word: CHECK_WORD, now: 'Shipped the docs.', left: [shipped, drafted] });
  const marked = markedAs(done, true);
  assert.deepEqual([marked.state, marked.word, marked.checked, marked.now], ['ready', 'Ready', drafted.at, 'Shipped the docs.']);
  assert.equal(isChecked(marked), true);
  assert.equal(groupOf(marked), 'ready', 'it stays in Ready to read or check');
  assert.equal(toneOf(marked), 'good');
  assert.equal(markedAs(s({ state: 'check', left: [recap, shipped] }), true).word, 'Recap ready', 'a page it left names the word');
  const back = markedAs(marked, false);
  assert.deepEqual([back.state, back.word, back.checked], ['check', CHECK_WORD, null]);
  assert.equal(toneOf(back), 'warn');
  assert.equal(markedAs(s({ state: 'working', left: [shipped] }), true).state, 'working', 'a session at work stays at work');
  const none = s({ state: 'ready' });
  assert.equal(markedAs(none, true), none, 'nothing left, nothing to mark');
});

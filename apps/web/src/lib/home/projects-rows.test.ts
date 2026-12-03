/**
 * A project as a row (`projects-rows.ts`): its written status wins, then late work, a quiet feed and a question for him,
 * then which way its number moved; how old its numbers are is said under the word; the one line leads with its number,
 * then what waits, and its written next step only where nothing better says it.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ageOf, causeOf, healthOf, lineOf, rightOf } from './projects-rows.ts';
import type { BoardRow, RowFacts } from './projects-board.ts';

const facts = (o: Partial<RowFacts> = {}): RowFacts => ({
  open: 0,
  late: 0,
  lateDays: 0,
  asks: 0,
  ask: null,
  runsToday: 0,
  runsWeek: 0,
  due: null,
  quiet: false,
  quietDays: 0,
  feedSince: null,
  renews: null,
  fresh: false,
  called: { one: 'task', many: 'tasks' },
  ...o,
});

const row = (o: Partial<BoardRow> = {}): BoardRow => ({
  key: 'things#1',
  name: 'Kiln',
  mark: 'K',
  hue: null,
  picture: null,
  href: '/p/kiln',
  lane: 'building',
  laneWord: 'Building',
  health: '',
  next: '',
  chip: null,
  due: false,
  needs: false,
  moving: false,
  number: { kind: 'none', said: 'No key number' },
  work: { agent: null, said: 'No sessions', sub: null, none: true },
  facts: facts(),
  ...o,
});

const kpi = (sub: string, stale = false, o: Partial<Extract<BoardRow['number'], { kind: 'kpi' }>> = {}): BoardRow['number'] => ({
  kind: 'kpi',
  figure: '1,200',
  sub,
  stale,
  points: [1, 2, 3],
  label: 'Sign-ups',
  move: stale ? null : sub,
  tone: stale ? null : /^up\b/iu.test(sub) ? 'good' : /^down\b/iu.test(sub) ? 'warn' : null,
  when: '',
  since: null,
  ...o,
});

test('the written status wins over the numbers', () => {
  assert.deepEqual(healthOf(row({ health: 'at_risk', number: kpi('Up 4% since 1 Mar') })), { word: 'At risk', tone: 'bad' });
  assert.deepEqual(healthOf(row({ health: 'off_track' })), { word: 'Off track', tone: 'bad' });
});

test('late work, then a quiet feed, then a question for him', () => {
  assert.equal(healthOf(row({ chip: { tone: 'late', text: '2 late · 5 open' } })).word, 'Late');
  assert.equal(healthOf(row({ chip: { tone: 'warn', text: 'numbers 65 days old' } })).word, 'Feed down');
  assert.equal(healthOf(row({ number: kpi('70 days old', true) })).word, 'Feed down');
  assert.equal(healthOf(row({ chip: { tone: 'plain', text: '2 questions' } })).word, 'Waits on you');
});

test('then which way its number moved, a day due, and whether anything happened this week', () => {
  assert.deepEqual(healthOf(row({ number: kpi('Up 4% since 1 Mar') })), { word: 'Growing', tone: 'good' });
  assert.deepEqual(healthOf(row({ number: kpi('Down 9% since 1 Mar') })), { word: 'Dipping', tone: 'warn' });
  assert.equal(healthOf(row({ number: kpi('Up 4% since 1 Mar', false, { tone: null }) })).word, 'Quiet');
  assert.equal(healthOf(row({ chip: { tone: 'plain', text: 'Thu 5 Mar' }, due: true })).word, 'Due soon');
  assert.equal(healthOf(row({ moving: true, facts: facts({ fresh: true }) })).word, 'New');
  assert.equal(healthOf(row({ moving: true })).word, 'Busy');
  assert.deepEqual(healthOf(row({ health: 'on_track' })), { word: 'Steady', tone: 'good' });
  assert.deepEqual(healthOf(row()), { word: 'Quiet', tone: 'mute' });
});

test('the status that ages is how old its numbers are, once its feed went quiet', () => {
  assert.deepEqual(ageOf(row({ facts: facts({ quiet: true, quietDays: 65 }) })), { said: '65 days old', tone: 'warn' });
  assert.equal(ageOf(row({ facts: facts({ late: 2, open: 5 }) })), null);
});

test('one line: its number and how it moved, then the one thing that waits', () => {
  assert.equal(lineOf(row({ number: kpi('Up 24% since 2 Nov'), facts: facts({ asks: 1, ask: 'Release on Steam now?' }) })), '1,200 sign-ups, up 24% since 2 Nov. Waits on you: Release on Steam now?');
  assert.equal(lineOf(row({ number: kpi('up 4%', false, { label: 'Kiln revenue, last 30 days', figure: '$3,093' }) })), '$3,093 revenue in the last 30 days, up 4%.');
  assert.equal(lineOf(row({ number: kpi('', false, { label: 'Monthly pay', move: null, when: 'secured' }) })), '1,200 monthly pay, secured.');
  assert.equal(lineOf(row({ facts: facts({ late: 2, open: 5, lateDays: 3 }) })), '2 tasks late, 5 open.');
  assert.equal(lineOf(row({ facts: facts({ late: 1, open: 1, lateDays: 3 }) })), '1 task 3 days late.');
  assert.equal(lineOf(row({ facts: facts({ runsToday: 2, runsWeek: 4 }) })), '2 runs today.');
});

test('a feed gone quiet says since when, and never a figure it does not hold', () => {
  assert.equal(lineOf(row({ number: kpi('70 days old', true), facts: facts({ quiet: true, quietDays: 70, feedSince: '2026-09-20' }) })), 'No numbers since 20 Sep.');
  /* THE KEY NUMBER'S OWN LAST DAY, where another measure still came in after it. */
  assert.equal(lineOf(row({ number: kpi('40 days old', true, { since: '2026-10-20' }), facts: facts({ feedSince: '2026-11-30' }) })), 'No numbers since 20 Oct.');
  assert.equal(lineOf(row({ facts: facts({ quiet: true, quietDays: 70, feedSince: '2026-09-20' }) })), 'No numbers since 20 Sep.');
});

test('the written next step only where nothing better says it, one sentence and no ids', () => {
  assert.equal(lineOf(row({ next: 'Play it on the phone and say what to change. Then share plan v9.', facts: facts({ open: 3 }) })), 'Play it on the phone and say what to change.');
  assert.equal(lineOf(row({ next: 'Start tasks#586 (audits) once he answers', facts: facts() })), 'Start (audits) once he answers.');
  assert.equal(lineOf(row({ next: 'Send the numbers to the session (tasks#621).' })), 'Send the numbers to the session.');
  assert.equal(lineOf(row({ facts: facts({ open: 3 }) })), '3 open tasks.');
  assert.equal(lineOf(row()), '');
});

test('the short figure at the end: its runs today, then its open work', () => {
  assert.equal(rightOf(row({ facts: facts({ runsToday: 2, open: 9 }) })), '2 runs');
  assert.equal(rightOf(row({ facts: facts({ open: 91 }) })), '91 open');
  assert.equal(rightOf(row({ number: kpi('up', false, { points: [4] }) })), null);
  assert.equal(rightOf(row({ facts: facts({ asks: 2 }) })), '2 to answer');
  assert.equal(rightOf(row()), null);
});

test('WHICH WAY IS GOOD IS THE NUMBER\'S OWN: a cost that rises is slipping, one that falls is improving', () => {
  assert.deepEqual(healthOf(row({ number: kpi('Up 12% since 1 Mar', false, { tone: 'warn' }) })), { word: 'Slipping', tone: 'warn' });
  assert.deepEqual(healthOf(row({ number: kpi('Down 8% since 1 Mar', false, { tone: 'good' }) })), { word: 'Improving', tone: 'good' });
});

test('ONE ORDER OF WHAT WAITS for a row and its page: late, numbers stopped, a question, a day due, a renewal', () => {
  const none = { late: false, stopped: false, asks: 0, due: false, renews: false };
  assert.equal(causeOf(none), null);
  assert.equal(causeOf({ late: true, stopped: true, asks: 2, due: true, renews: true }), 'late');
  assert.equal(causeOf({ ...none, stopped: true, asks: 2, due: true, renews: true }), 'stopped');
  assert.equal(causeOf({ ...none, asks: 1, due: true, renews: true }), 'asks');
  assert.equal(causeOf({ ...none, due: true, renews: true }), 'due');
  assert.equal(causeOf({ ...none, renews: true }), 'renews');
});

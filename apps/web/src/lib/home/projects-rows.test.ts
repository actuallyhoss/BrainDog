/**
 * A project as a row (`projects-rows.ts`): its written status wins, then late work, a quiet feed and a question for him,
 * then which way its number moved; the status that ages is said under the word; what it needs leads with its number.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ageOf, healthOf, whyOf, workLine } from './projects-rows.ts';
import type { BoardRow } from './projects-board.ts';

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
  ...o,
});

const kpi = (sub: string, stale = false): BoardRow['number'] => ({ kind: 'kpi', figure: '$1,200', sub, stale, points: [1, 2, 3] });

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
  assert.equal(healthOf(row({ chip: { tone: 'plain', text: 'Thu 5 Mar' }, due: true })).word, 'Due soon');
  assert.equal(healthOf(row({ moving: true })).word, 'Busy');
  assert.deepEqual(healthOf(row()), { word: 'Quiet', tone: 'mute' });
});

test('the status that ages is said as the chip says it', () => {
  assert.deepEqual(ageOf(row({ chip: { tone: 'warn', text: 'numbers 65 days old' } })), { said: 'numbers 65 days old', tone: 'warn' });
  assert.deepEqual(ageOf(row({ chip: { tone: 'plain', text: 'Thu 5 Mar' }, due: true })), { said: 'Due Thu 5 Mar', tone: 'plain' });
  assert.equal(ageOf(row()), null);
});

test('what it needs leads with its number and how it moved, then its next step', () => {
  assert.equal(whyOf(row({ number: kpi('Up 4% since 1 Mar'), next: 'Ship the fix' })), '$1,200, up 4% since 1 Mar. Ship the fix.');
  assert.equal(whyOf(row({ number: kpi('70 days old', true) })), '$1,200, 70 days old.');
  assert.equal(whyOf(row({ next: 'Write the plan.' })), 'Write the plan.');
  assert.equal(whyOf(row()), '');
});

test('the last work on it, or nothing', () => {
  assert.equal(workLine(row({ work: { agent: 'claude', said: '1h ago', sub: '3 sessions this week', none: false } })), '1h ago · 3 sessions this week');
  assert.equal(workLine(row()), null);
});

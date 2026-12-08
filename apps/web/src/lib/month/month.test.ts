/** The month board's words and places (`month.ts`, `glance.ts`, `words.ts`): days, the lede, lanes, columns. Made-up boards. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { glanceOf } from './glance.ts';
import { barOf, boardPath, columnSaid, cut, dateSaid, daySaid, daysOf, laneOf, leadBlanks, ledeOf, monthMoved, monthSaid, needSaid, shipLabel } from './month.ts';
import { monthLine, undatedSaid } from './words.ts';

const counts = (live: number, check: number, building = 0, planned = 0) => ({ live, check, building, planned, blocked: 0 });

test('THE BAND HAS EVERY DAY OF THE MONTH, its weekends, today and the days gone', () => {
  const days = daysOf('2026-12', '2026-12-08');
  assert.equal(days.length, 31);
  assert.deepEqual(days[0], { day: '2026-12-01', date: 1, letter: 'T', weekday: 'Tue', weekend: false, today: false, past: true });
  assert.equal(days[4]!.weekend, true, 'Sat 5');
  assert.equal(days[7]!.today, true);
  assert.equal(days[8]!.past, false);
  assert.equal(daysOf('2028-02', '2028-02-01').length, 29, 'a leap year');
  assert.equal(leadBlanks('2026-12'), 1, 'the first is a Tuesday');
});

test('THE ONE SENTENCE: what shipped and waits to be checked, then the next ship day; a month gone says what shipped', () => {
  assert.equal(ledeOf({ counts: counts(4, 2), next_ship: '2026-12-11', today: '2026-12-08', current: true }), '4 shipped, 2 to check. Next ship day in 3 days, Fri 11.');
  assert.equal(ledeOf({ counts: counts(23, 0), next_ship: '2026-12-11', today: '2026-12-08', current: true }), '23 shipped. Next ship day in 3 days, Fri 11.', 'a part that is nothing is left out');
  assert.equal(ledeOf({ counts: counts(1, 0), next_ship: '2026-12-09', today: '2026-12-08', current: true }), '1 shipped. Next ship day tomorrow, Wed 9.');
  assert.equal(ledeOf({ counts: counts(0, 0), next_ship: '2026-12-09', today: '2026-12-08', current: true }), 'Next ship day tomorrow, Wed 9.');
  assert.equal(ledeOf({ counts: counts(0, 2), next_ship: null, today: '2026-12-08', current: true }), '2 to check.');
  assert.equal(ledeOf({ counts: counts(0, 0), next_ship: null, today: '2026-12-08', current: false }), '');
  assert.equal(ledeOf({ counts: counts(7, 0), next_ship: null, today: '2026-12-08', current: false }), '7 shipped.');
});

test('DAYS, MONTHS AND COLUMNS are said as the board says them', () => {
  assert.equal(daySaid('2026-12-11'), 'Fri 11');
  assert.equal(dateSaid('2026-12-03'), '3 Dec');
  assert.equal(monthSaid('2026-12', '2026-12-08'), 'December');
  assert.equal(monthSaid('2025-11', '2026-12-08'), 'November 2025');
  assert.equal(monthMoved('2026-01', -1), '2025-12');
  assert.equal(monthMoved('2026-12', 1), '2027-01');
  assert.equal(needSaid('2026-12-05', '2026-12-08'), 'late since 5 Dec');
  assert.equal(needSaid('2026-12-08', '2026-12-08'), 'due today');
  assert.equal(needSaid(null, '2026-12-08'), 'waiting on you');
  assert.equal(columnSaid('this', null), 'This week');
  assert.equal(columnSaid('next', '2026-12-14'), 'Next week');
  assert.equal(columnSaid('week', '2026-12-21'), 'Week of 21 Dec');
  assert.equal(columnSaid('later', '2026-12-28'), 'Later');
  assert.equal(boardPath(null), '/p/projects/month');
  assert.equal(boardPath('things#3', '2026-11'), '/p/things%233/month?m=2026-11');
});

test('A SHIP DAY SAYS WHERE IT WENT, or what is on its way', () => {
  assert.equal(shipLabel({ day: '2026-12-03', what: 'Shop', label: 'Ship the new checkout', n: 1, ahead: false, ref: null }), 'Ship the new checkout');
  assert.equal(shipLabel({ day: '2026-12-03', what: 'Shop', label: 'x', n: 3, ahead: false, ref: null }), '3 deploys');
  assert.equal(shipLabel({ day: '2026-12-11', what: 'Shop', label: 'check', n: 1, ahead: true, ref: 'tasks#2' }), 'To prod');
  assert.equal(shipLabel({ day: '2026-12-11', what: 'Shop', label: 'building', n: 1, ahead: true, ref: 'tasks#2' }), 'Due');
});

test('LABELS ALONG THE MONTH TAKE THE FIRST FREE LANE, and one with none is counted on its day', () => {
  const at = (day: string) => ({ day });
  const { placed, over } = laneOf([at('2026-12-01'), at('2026-12-02'), at('2026-12-03'), at('2026-12-06'), at('2026-11-30')], '2026-12', 2, 4);
  assert.deepEqual(
    placed.map((p) => [p.day, p.lane, p.col]),
    [
      ['2026-12-01', 0, 0],
      ['2026-12-02', 1, 1],
      ['2026-12-06', 0, 5],
    ],
  );
  assert.equal(placed.length, 3, 'the 30th of November is not on December');
  assert.deepEqual([...over], [['2026-12-03', 1]]);
  const late = laneOf([at('2026-12-30')], '2026-12', 1, 4).placed[0]!;
  assert.deepEqual([late.col, late.from, late.end], [29, 26, true], 'the 30th reaches back from its day');
});

test('WORDS ARE CUT AT A WORD, and the bar leaves out a step with none', () => {
  assert.equal(cut('Move the checkout to the new payment page', 20), 'Move the checkout…');
  assert.equal(cut('short', 20), 'short');
  assert.deepEqual(
    barOf(counts(2, 0, 2)).map((b) => [b.stage, b.share]),
    [
      ['live', 0.5],
      ['building', 0.5],
    ],
  );
});

test('THE TILE READS ITS GLANCE OFF THE PROJECT READ, and nothing where the record drew none', () => {
  assert.deepEqual(glanceOf({ month: '2026-12', today: '2026-12-08', counts: { live: 2, check: 1, building: 3, planned: 4, blocked: 1 }, next_ship: '2026-12-11' }), {
    month: '2026-12',
    today: '2026-12-08',
    counts: { live: 2, check: 1, building: 3, planned: 4, blocked: 1 },
    undated: 0,
    next: '2026-12-11',
  });
  assert.equal(glanceOf(null), null);
  assert.equal(glanceOf({ month: 'December', today: '2026-12-08', counts: {} }), null);
  assert.equal(glanceOf({ month: '2026-12', today: '2026-12-08', counts: { live: -1 }, next_ship: 3 })?.next, null);
  assert.equal(monthLine(counts(3, 2), 4), '3 shipped, 2 to check, 4 ship days');
  assert.equal(monthLine(counts(0, 0, 2, 5), 1), '2 building, 1 ship day, 5 planned', 'nothing shipped is not said');
  assert.equal(glanceOf({ month: '2026-12', today: '2026-12-08', counts: {}, undated: 120 })?.undated, 120);
  assert.equal(undatedSaid(1200), '1,200 more with no day this month');
});

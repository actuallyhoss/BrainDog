/** The Pages list (`pages.ts`): its filter, its projects, its words, and the recaps it says come next. Made-up pages. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PAGES_WORDS, dayOf, kindCounts, kindOf, madeBy, narrowed, nextRecaps, projectsOf, whenOf, type Listed } from './pages.ts';

const page = (over: Partial<Listed>): Listed => ({
  slug: 'p',
  title: 'Week of 30 Nov',
  kind: 'recap',
  project: 'Shop',
  project_ref: 'projects#1',
  by: 'S12',
  who: 'Shop',
  version: 1,
  written: '2026-12-02T16:06:00Z',
  period: null,
  lede: null,
  next_at: null,
  waits: 0,
  ...over,
});

const PAGES = [
  page({ slug: 'a', next_at: '2026-12-09' }),
  page({ slug: 'b', kind: 'plan', project: 'Garden', who: null }),
  page({ slug: 'c', kind: 'review', project: null, by: null, who: null }),
  page({ slug: 'd', project: 'Garden', next_at: '2026-12-04' }),
  page({ slug: 'e', next_at: '2026-12-16' }),
];

test('A KIND THAT IS NOT A RECAP OR A PLAN IS LISTED AS A REPORT, and each place of the filter counts its pages', () => {
  assert.equal(kindOf({ kind: 'review' }), 'report');
  assert.deepEqual(kindCounts(PAGES), { all: 5, recap: 3, plan: 1, report: 1 });
  assert.deepEqual(
    narrowed(PAGES, 'recap', 'Garden').map((p) => p.slug),
    ['d'],
  );
  assert.deepEqual(projectsOf(PAGES), ['Shop', 'Garden']);
});

test('WHO MADE IT is the session by its name, a session of the project, or you', () => {
  assert.equal(madeBy(PAGES[0]!), 'Shop session');
  assert.equal(madeBy(PAGES[1]!), 'A Garden session');
  assert.equal(madeBy(page({ who: null, project: 'Orchard' })), 'An Orchard session');
  assert.equal(madeBy(PAGES[2]!), 'You');
  assert.equal(madeBy(page({ by: null, who: 'BrainDog' })), 'BrainDog', 'a recap the record wrote itself is its own');
});

test('THE LINE UNDER THE TITLE, and what waits in each row', () => {
  assert.equal(PAGES_WORDS.head(5, 2, 4), '5 pages · 2 new for you · 4 things wait on you in them');
  assert.equal(PAGES_WORDS.head(1, 0, 1), '1 page · 0 new for you · 1 thing waits on you in them');
  assert.equal(PAGES_WORDS.waits(0), 'Nothing waits');
  assert.equal(PAGES_WORDS.waits(1), '1 waits on you');
  assert.equal(whenOf(PAGES[0]!, { now: Date.UTC(2026, 11, 2, 18), zone: 'UTC' }), 'today 16:06');
});

test('THE NEXT RECAPS ARE EACH PROJECT\'S NEWEST RECAP\'S PROMISE, soonest first, and none from the past', () => {
  assert.deepEqual(nextRecaps(PAGES, '2026-12-02', 'UTC'), ['Garden on Fri 4 Dec', 'Shop on Wed 9 Dec']);
  assert.deepEqual(nextRecaps(PAGES, '2026-12-10', 'UTC'), []);
});

test('A PHONE ROW SAYS THE DAY SHORT, so it is two lines: the time today, else the day alone', () => {
  const o = { now: Date.parse('2026-12-03T12:00:00Z'), zone: 'UTC' };
  assert.equal(dayOf({ written: '2026-12-03T09:12:00Z' }, o), 'today 09:12');
  assert.equal(dayOf({ written: '2026-12-02T09:12:00Z' }, o), 'yesterday');
  assert.equal(dayOf({ written: '2026-11-24T09:12:00Z' }, o), '24 Nov');
  assert.equal(dayOf({ written: null }, o), '');
});

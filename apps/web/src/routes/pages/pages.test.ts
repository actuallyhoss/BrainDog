/** The Pages list (`pages.ts`): its filter, its projects, its words, and the recaps it says come next. Made-up pages. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PAGES_WORDS, bylineOf, cleaned, dayOf, kindCounts, kindOf, madeBy, narrowed, nextRecaps, projectsOf, whenOf, type Listed } from './pages.ts';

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
  assert.equal(madeBy(page({ who: 'Tidy every list from the last few sessions. all of them', project: 'Garden' })), 'A Garden session', 'a session named by its first ask is not named by it');
});

test('A NEW PAGE\'S BYLINE IS SHORT: kind, the session by a short name only, the version once rewritten, and when', () => {
  const o = { now: Date.UTC(2026, 11, 2, 18), zone: 'UTC' };
  assert.equal(bylineOf(PAGES[0]!, o), 'Recap · Shop session · today 16:06');
  assert.equal(bylineOf(page({ who: 'Tidy every list from the last few sessions. all of them', version: 3 }), o), 'Recap · version 3 · today 16:06');
});

test('A PAGE WRITTEN WITH "none" FOR ITS PROJECT HAS NO PROJECT', () => {
  const [a, b] = cleaned([page({ project: 'none' }), page({ project: 'Shop' })]);
  assert.equal(a!.project, null);
  assert.equal(a!.project_ref, null);
  assert.equal(b!.project, 'Shop');
});

test('THE LINE UNDER THE TITLE, and what waits in each row', () => {
  assert.equal(PAGES_WORDS.head(5, 2, 4), '5 pages · 2 new for you · 4 wait on you');
  assert.equal(PAGES_WORDS.head(1, 0, 1), '1 page · 1 waits on you');
  assert.equal(PAGES_WORDS.head(3, 0, 0), '3 pages', 'nothing waiting is not a line');
  assert.equal(PAGES_WORDS.waits(0), '', 'nothing waiting is an absence');
  assert.equal(PAGES_WORDS.waits(1), '1 waits on you');
  assert.equal(whenOf(PAGES[0]!, { now: Date.UTC(2026, 11, 2, 18), zone: 'UTC' }), 'today 16:06');
});

test('THE NEXT RECAPS ARE EACH PROJECT\'S NEWEST RECAP\'S PROMISE, soonest first, and none from the past', () => {
  assert.deepEqual(nextRecaps(PAGES, '2026-12-02', 'UTC'), ['Fri 4 Dec: Garden', 'Wed 9 Dec: Shop']);
  const sameDay = [page({ slug: 'f', project: 'Shop', next_at: '2026-12-14' }), page({ slug: 'g', project: 'Garden', next_at: '2026-12-14' }), page({ slug: 'h', project: 'Orchard', next_at: '2026-12-14' })];
  assert.deepEqual(nextRecaps(sameDay, '2026-12-02', 'UTC'), ['Mon 14 Dec: Shop, Garden, Orchard'], 'one day, every project due on it');
  assert.deepEqual(nextRecaps(PAGES, '2026-12-10', 'UTC'), []);
});

test('A PHONE ROW SAYS THE DAY SHORT, so it is two lines: the time today, else the day alone', () => {
  const o = { now: Date.parse('2026-12-03T12:00:00Z'), zone: 'UTC' };
  assert.equal(dayOf({ written: '2026-12-03T09:12:00Z' }, o), 'today 09:12');
  assert.equal(dayOf({ written: '2026-12-02T09:12:00Z' }, o), 'yesterday');
  assert.equal(dayOf({ written: '2026-11-24T09:12:00Z' }, o), '24 Nov');
  assert.equal(dayOf({ written: null }, o), '');
});

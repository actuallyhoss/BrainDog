/**
 * Work's row in the sidebar says what Work's own Open says: every task taken on, neither done nor kept for later. It
 * once said every row the tasks list holds, the finished ones among them, and then every row not done, the ones kept
 * for later counted in, beside a smaller Open on the page. While the count is read it says the number last drawn.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { laterOf, openOf } from './side-read.ts';

test('Work’s row says the tasks taken on, never the done ones nor those kept for later', () => {
  /* A LIST OF 59: 17 done or dropped, 12 kept for later, 30 taken on. */
  const counted = { counts: [{ value: 'open', n: 22 }, { value: 'doing', n: 6 }, { value: 'blocked', n: 2 }, { value: 'done', n: 15 }, { value: 'backlog', n: 12 }, { value: 'dropped', n: 2 }], matched: 59 };
  assert.equal(openOf(counted, ['done', 'dropped', 'backlog']), 30);
  assert.equal(openOf(counted, ['done', 'dropped']), 42, 'a list that keeps nothing for later counts every row not done');
  assert.equal(openOf({ ...counted, capped: true }, ['done', 'dropped']), null, 'a capped count is no count');
});

test('the states kept for later are read off the declaration: the live ones listed before the one a new row starts in', () => {
  const field = { id: 'state', values: ['someday', 'next', 'open', 'doing', 'done', 'dropped'], default: 'open' };
  assert.deepEqual(laterOf({ state: 'state', done: ['done', 'dropped'], fields: [field] }), ['someday', 'next']);
  assert.deepEqual(laterOf({ state: 'state', done: ['done'], fields: [{ ...field, default: 'someday' }] }), [], 'a list that starts at its first state keeps nothing for later');
  assert.deepEqual(laterOf({ state: 'state', fields: [{ id: 'state', values: ['a', 'b'] }] }), [], 'no starting state, nothing kept for later');
});

test('the sidebar’s places carry what the rewrite of 2 Dec gives them: Work what needs you in the red, Agents who is at work, Pages what is new, Projects how many are live', () => {
  const bar = readFileSync(new URL('./SideBar.svelte', import.meta.url), 'utf8');
  const frame = readFileSync(new URL('./AppFrame.svelte', import.meta.url), 'utf8');
  /* BY ITS ADDRESS, NOT ITS KEY: a section that holds the Work page under its own name (a team's Tickets) is still Work. */
  assert.match(frame, /i\.href === WORK \? \{ \.\.\.i, needs: badge, near: \[\.\.\.i\.near, '\/decide'\] \}/u, 'Work says Needs you’s own count, once counted, and lights on /decide');
  assert.match(frame, /const badge = \$derived\(counted \?\? 0\);/u, 'and nothing before it is counted');
  assert.match(bar, /if \(r\.needs !== undefined\) return r\.needs > 0 \? \{ needs: r\.needs \} : \{\};/u);
  assert.match(bar, /const n = pagesNew\(\);/u);
  assert.match(bar, /if \(r\.projects\) return live !== null && live > 0/u, 'Projects says the Projects page’s live count, and nothing before it is counted');
  assert.doesNotMatch(bar, /readOpenWork|readFolk/u, 'no place reads a count of its own list');
});

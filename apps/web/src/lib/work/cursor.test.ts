/**
 * Work's row cursor (`cursor.ts`): `j` and `k` walk the rows drawn now, and with no row selected in view they start
 * from what is on screen, never from a row the reader cannot see.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { nextAfter, stepTo } from './cursor.ts';

test('j and k move from the selected row to its neighbour, and stop at the ends', () => {
  const order = [4, 9, 2, 7];
  assert.equal(stepTo(order, 9, true, order), 2);
  assert.equal(stepTo(order, 9, false, order), 4);
  assert.equal(stepTo(order, 7, true, order), 7);
  assert.equal(stepTo(order, 4, false, order), 4);
});

test('with no row selected, or one that is no longer drawn, j starts at the first row in view and k at the last', () => {
  const order = [4, 9, 2, 7, 5];
  assert.equal(stepTo(order, null, true, [2, 7]), 2);
  assert.equal(stepTo(order, null, false, [2, 7]), 7);
  assert.equal(stepTo(order, 11, true, [9, 2]), 9, 'a row filtered out by a project chip is not walked from');
  assert.equal(stepTo(order, null, true, []), 4, 'nothing in view: the first row');
  assert.equal(stepTo([], null, true, []), null);
});

test('a row ticked off the board or dropped hands the cursor to the next, else the one before', () => {
  assert.equal(nextAfter([4, 9, 2], 9), 2);
  assert.equal(nextAfter([4, 9, 2], 2), 9);
  assert.equal(nextAfter([4], 4), null);
  assert.equal(nextAfter([4, 9], 3), null);
});

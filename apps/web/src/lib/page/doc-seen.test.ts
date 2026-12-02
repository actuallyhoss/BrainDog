/** Which document pages are new for this reader (`doc-seen.ts`), against a store held in memory. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { NEW_FOR_MS, isNew, markSeen, seenVersion } from './doc-seen.ts';

const storeOf = () => {
  const held = new Map<string, string>();
  return { held, store: { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v) } };
};

const NOW = Date.UTC(2026, 11, 2, 12);

test('A PAGE OPENED IS KEPT AT ITS VERSION, under the prefix signing out clears, and never goes back', () => {
  const { held, store } = storeOf();
  assert.equal(seenVersion('recap-shop', store), 0);
  markSeen('recap-shop', 2, store);
  assert.equal(seenVersion('recap-shop', store), 2);
  markSeen('recap-shop', 1, store);
  assert.equal(seenVersion('recap-shop', store), 2);
  assert.deepEqual([...held.keys()], ['braindog.seen.doc.recap-shop']);
});

test('NEW IS WRITTEN THIS WEEK AND NOT OPENED, OR REWRITTEN SINCE IT WAS READ', () => {
  const { store } = storeOf();
  const fresh = { slug: 'a', version: 1, written: new Date(NOW - 3_600_000).toISOString() };
  const old = { slug: 'b', version: 1, written: new Date(NOW - NEW_FOR_MS - 1).toISOString() };
  assert.equal(isNew(fresh, store, NOW), true);
  assert.equal(isNew(old, store, NOW), false);
  markSeen('a', 1, store);
  assert.equal(isNew(fresh, store, NOW), false);
  assert.equal(isNew({ ...fresh, version: 2 }, store, NOW), true);
  markSeen('b', 1, store);
  assert.equal(isNew({ ...old, version: 3 }, store, NOW), true, 'an old page rewritten since it was read is new again');
});

test('A STORE THAT CANNOT BE READ HAS SEEN NOTHING, and one that refuses a write changes nothing', () => {
  const broken = { getItem: () => '{not json', setItem: () => { throw new Error('full'); } };
  assert.equal(seenVersion('a', broken), 0);
  assert.doesNotThrow(() => markSeen('a', 1, broken));
  assert.equal(isNew({ slug: 'a', version: 1, written: null }, null, NOW), false);
});

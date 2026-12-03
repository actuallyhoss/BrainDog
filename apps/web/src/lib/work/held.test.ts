/**
 * What was answered or ticked on screen is held only until a read can show it (`held.ts`): a task answered here and
 * handed back again by its agent is drawn again as soon as a read asked after the answer lands, and nothing still being
 * written, or written after the read was asked, is let go early.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { OUT, marksHeld, stillHeld } from './held.ts';

test('a read asked after the answer landed lets it go; one asked before keeps it', () => {
  const answered = { 't:12': 100 };
  assert.deepEqual(marksHeld(answered, 90), { 't:12': 100 }, 'asked before the answer landed: it may not show it');
  assert.deepEqual(marksHeld(answered, 100), { 't:12': 100 }, 'asked the same moment: kept, to be sure');
  assert.deepEqual(marksHeld(answered, 101), {}, 'asked after: the read says where the task is now');
});

test('a write still out is held whatever read lands', () => {
  assert.deepEqual(marksHeld({ 'q:a': OUT, 'q:b': 5 }, 1e12), { 'q:a': OUT });
});

test('the loop: sent back, handed back again, drawn again at once', () => {
  /* WORK'S OWN STEPS, as `Work.svelte` takes them: the answer lands at 200, a read asked at 150 lands with the task
     still to check, the next read is asked at 300 after the agent handed it back. */
  let answered: Record<string, number> = {};
  const skip = (key: string): boolean => answered[key] !== undefined;
  answered['t:12'] = 200;
  assert.equal(skip('t:12'), true, 'answered: not drawn while the record catches up');
  answered = marksHeld(answered, 150);
  assert.equal(skip('t:12'), true, 'a read asked before the answer does not bring it back');
  answered = marksHeld(answered, 300);
  assert.equal(skip('t:12'), false, 'handed back again: drawn again by the first read asked after the answer');
});

test('a tick is held by its own mark, with the state it had', () => {
  const ticked = { 7: { was: 'open', at: OUT }, 8: { was: 'doing', at: 40 } };
  assert.deepEqual(stillHeld(ticked, 50, (t) => t.at), { 7: { was: 'open', at: OUT } }, 'one still being written stays struck through; one written before the read is the read’s');
});

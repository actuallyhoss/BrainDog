/** A message he sent a session, as the iPhone app hears it for its Live Activity: handles, a name and a time, no words. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

/* THE NATIVE APP PUTS ITS SHELL ON THE WINDOW BEFORE ANY SCRIPT RUNS, so this one is there before `shell.ts` loads. */
const heard: unknown[] = [];
(globalThis as { __BRAINDOG_SHELL__?: unknown }).__BRAINDOG_SHELL__ = { kind: 'ios', told: (m: unknown) => void heard.push(m) };
const { shellTold } = await import('./shell.ts');

test('a message to a session goes to the iPhone as its handles, the session’s name and when it went', () => {
  shellTold({ run: 'S12', id: 'IN34', name: 'Quarry release notes', at: '2026-12-03T09:41:00.000Z' });
  assert.deepEqual(heard, [{ run: 'S12', id: 'IN34', name: 'Quarry release notes', at: '2026-12-03T09:41:00.000Z' }]);
  assert.deepEqual(Object.keys(heard[0] as object).sort(), ['at', 'id', 'name', 'run'], 'something beside the handles rode along');
});

test('a new session, a held id or anything that is not a handle is not followed', () => {
  heard.length = 0;
  shellTold({ run: null, id: 'IN34', name: 'A new session', at: '2026-12-03T09:41:00.000Z' });
  shellTold({ run: 'S12', id: 'sg_1', name: 'Quarry', at: '2026-12-03T09:41:00.000Z' });
  shellTold({ run: 'Quarry', id: 'IN34', name: 'Quarry', at: '2026-12-03T09:41:00.000Z' });
  assert.equal(heard.length, 0);
});

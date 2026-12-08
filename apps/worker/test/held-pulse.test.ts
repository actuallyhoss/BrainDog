/**
 * A pulse the record let wait for news writes no `bearer-time` line (`heldPulse`): only a slow pulse whose answer says
 * `held`, under either base. Any other slow call, a pulse that did not wait, and a refusal are written as before, and
 * the caller still reads the whole answer.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { heldPulse } from '../src/held-pulse.ts';

const answer = (value: Record<string, unknown>, status = 200) => new Response(JSON.stringify(status === 200 ? { ok: true, value } : { ok: false, refusal: { code: 'RECORD_UNAVAILABLE' } }), { status, headers: { 'content-type': 'application/json' } });

test('A PULSE LET WAIT WRITES NO bearer-time LINE; every other slow call does', async () => {
  const held = answer({ run: 'S1', stamp: 'v1', held: 'time' });
  assert.equal(await heldPulse('/api/pulse', held, 45_000, 500), true);
  assert.deepEqual(((await held.json()) as { value: { held: string } }).value.held, 'time', 'the caller lost the answer');
  assert.equal(await heldPulse('/kiln/api/pulse', answer({ run: 'S1', held: 'moved' }), 3_000, 500), true);

  assert.equal(await heldPulse('/api/pulse', answer({ run: 'S1', stamp: 'v1' }), 3_000, 500), false, 'a pulse that did not wait went unwritten');
  assert.equal(await heldPulse('/api/pulse', answer({}, 503), 3_000, 500), false, 'a refused pulse went unwritten');
  assert.equal(await heldPulse('/api/context', answer({ held: 'time' }), 3_000, 500), false, 'another call went unwritten');
  assert.equal(await heldPulse('/api/pulse', answer({ run: 'S1', held: 'over' }), 200, 500), false, 'a fast call was read');
});

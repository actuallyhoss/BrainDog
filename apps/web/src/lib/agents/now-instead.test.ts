/**
 * Send now instead (`now-instead.ts`): the new message goes first, the held one is taken back only once it landed, a
 * failed send loses nothing, and a second press while the first is out does nothing.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { nowInstead, type Step } from './now-instead.ts';

type Sent = { ok: true; value: string };

const calls = (send: Step<Sent>, back: { ok: boolean } | Error) => {
  const did: string[] = [];
  return {
    did,
    calls: {
      send: async () => (did.push('send'), send),
      takeBack: async () => {
        did.push('takeBack');
        if (back instanceof Error) throw back;
        return back;
      },
      drop: () => void did.push('drop'),
    },
  };
};

test('the new message is sent first, and the held one is taken back and dropped only once it landed', async () => {
  const c = calls({ ok: true, value: 'IN2' }, { ok: true });
  assert.deepEqual(await nowInstead('IN1', new Set<string>(), c.calls), { ok: true, value: 'IN2' });
  assert.deepEqual(c.did, ['send', 'takeBack', 'drop']);
});

test('a send that fails takes nothing back, so the held message and its words stay', async () => {
  const c = calls({ ok: false, fix: 'That could not be sent.' }, { ok: true });
  assert.deepEqual(await nowInstead('IN1', new Set<string>(), c.calls), { ok: false, fix: 'That could not be sent.' });
  assert.deepEqual(c.did, ['send']);
});

test('a take-back that fails or throws leaves the held one listed, and the send stands', async () => {
  for (const back of [{ ok: false }, new Error('offline')]) {
    const c = calls({ ok: true, value: 'IN2' }, back);
    assert.deepEqual(await nowInstead('IN1', new Set<string>(), c.calls), { ok: true, value: 'IN2' });
    assert.deepEqual(c.did, ['send', 'takeBack']);
  }
});

test('a second press while the first is out does nothing, and the press is free again after', async () => {
  const going = new Set<string>();
  let land!: (v: Step<Sent>) => void;
  const did: string[] = [];
  const slow = { send: () => (did.push('send'), new Promise<Step<Sent>>((r) => (land = r))), takeBack: async () => ({ ok: true }), drop: () => void did.push('drop') };
  const first = nowInstead('IN1', going, slow);
  assert.equal(await nowInstead('IN1', going, slow), null);
  land({ ok: true, value: 'IN2' });
  await first;
  assert.deepEqual(did, ['send', 'drop']);
  assert.equal(going.has('IN1'), false);
});

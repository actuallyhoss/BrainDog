/**
 * The agent claim on a call (`claimOf`, `duetCalling` in `src/rpc.ts`, Duet build of 12 Dec): `agent: "duet"` on any
 * tool's arguments says the call is Claude Duet's and is taken off before the tool reads them; a call with no claim
 * on a key Claude chat shares stays what its app says it is.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { claimOf, duetCalling } from '../src/rpc.ts';

test('THE CLAIM IS TAKEN OFF: the tool is handed its own arguments, and the call is Duet’s', () => {
  const claim = claimOf('context', { agent: 'duet', check: 'Morning brief' });
  assert.deepEqual(claim, { args: { check: 'Morning brief' }, agent: 'duet' });
  const act = claimOf('act', { call: 'since', args: {}, agent: 'duet' });
  assert.deepEqual(act, { args: { call: 'since', args: {} }, agent: 'duet' });
});

test('ONLY DUET IS CLAIMED: another word is left for the tool to refuse, and no claim is no claim', () => {
  assert.deepEqual(claimOf('context', { agent: 'claude' }), { args: { agent: 'claude' }, agent: null });
  assert.deepEqual(claimOf('search', { q: 'x' }), { args: { q: 'x' }, agent: null });
});

test('A CALL IS DUET’S BY ITS CLAIM OR ITS APP, never by the key it shares with Claude chat', () => {
  assert.equal(duetCalling({ session: { agent: 'duet' } }), true);
  assert.equal(duetCalling({ session: { client: 'Claude Duet' } }), true);
  assert.equal(duetCalling({ session: { client: 'claude-ai' } }), false);
  assert.equal(duetCalling({ session: {} }), false);
  assert.equal(duetCalling(null), false);
});

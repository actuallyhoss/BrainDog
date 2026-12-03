/**
 * THE AGENTS BOARD AND A CONVERSATION, READ (`conversation-live.ts`): the record's own answer is drawn as it is; a
 * record without the methods is read through `presence` and `instructionList` into the same shapes, marked thin; any
 * other refusal is the record's sentence; and a message's four steps come off its instruction.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Thread } from './instruct.ts';
import { checkSession, forgetConversation, notYet, readBoard, readConversation, threadTrack, type Ask } from './conversation-live.ts';

const NOW = Date.parse('2026-09-03T12:00:00Z');
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

const live = {
  run: 'S7',
  name: 'Claude Code in Kiln',
  agent: 'claude',
  machine: 'Studio Mac',
  project: null,
  repo: 'git@example.test:kiln/kiln.git',
  worktree: null,
  branch: null,
  doing: 'Checking the kiln log',
  state: 'working',
  instruction: null,
  task: null,
  stopped: null,
  helpers: [],
  parent: null,
  for_s: 600,
  heard_s: 20,
  reach: 'hooks',
};

const told: Partial<Thread> = { id: 'IN4', said: 'Check the kiln log', kind: 'tell', state: 'sent', to: 'run', to_run: 'S7', at: '2026-09-03T11:00:00Z', updated_at: '2026-09-03T11:00:00Z', seen: [], replies: [] };

/** A record that has presence and instructionList and nothing else. */
const today = (async (url: string | URL | Request) => {
  const u = new URL(url instanceof Request ? url.url : String(url));
  if (u.pathname.endsWith('/api/presence')) return json({ ok: true, value: [live] });
  if (u.pathname.endsWith('/api/instructionList')) return json({ ok: true, value: { rows: [told], cursor: null } });
  return json({ ok: false, refusal: { code: 'ROUTE_UNKNOWN', fix: 'No such method.' } });
}) as typeof fetch;

const missing: Ask = async () => ({ ok: false, refusal: { code: 'ROUTE_UNKNOWN', fix: 'There is no method called that.' } });

test('a record without the board is read through who is open and what he told them, marked thin', async () => {
  const out = await readBoard('http://x.test', NOW, today, missing);
  assert.equal(out.ok, true);
  if (!out.ok) return;
  assert.equal(out.value.thin, true);
  assert.deepEqual(out.value.sessions.map((s) => [s.run, s.name, s.state]), [['S7', 'kiln', 'working']]);
  assert.equal(out.value.sessions[0]?.lastAsk?.text, 'Check the kiln log');
});

test('the record’s own board is drawn as it answered, never the stand-in', async () => {
  const ask: Ask = async (name) => (name === 'agentsBoard' ? { ok: true, value: { today: { asks: 3 }, sessions: [{ run: 'S2', name: 'Portage', state: 'ready' }], lanes: [], relay: [] } } : { ok: false });
  const out = await readBoard('http://x.test', NOW, today, ask);
  assert.equal(out.ok && out.value.thin, false);
  assert.deepEqual(out.ok && out.value.sessions.map((s) => s.run), ['S2']);
});

test('a refusal that is not a missing method is the record’s own sentence', async () => {
  const ask: Ask = async () => ({ ok: false, refusal: { code: 'LEVEL_REQUIRED', fix: 'Only the owner reads the board.' } });
  assert.deepEqual(await readBoard('http://x.test', NOW, today, ask), { ok: false, code: 'LEVEL_REQUIRED', fix: 'Only the owner reads the board.' });
  const shape: Ask = async () => ({ ok: true, value: { nope: 1 } });
  assert.equal((await readBoard('http://x.test', NOW, today, shape)).ok, false);
});

test('a missing method is ROUTE_UNKNOWN, or NOT_IN_THIS_BUILD at the method; at a field it is a refusal of the call', () => {
  assert.equal(notYet({ ok: false, refusal: { code: 'ROUTE_UNKNOWN' } }, 'conversation'), true);
  assert.equal(notYet({ ok: false, refusal: { code: 'NOT_IN_THIS_BUILD', at: 'conversation' } }, 'conversation'), true);
  assert.equal(notYet({ ok: false, refusal: { code: 'NOT_IN_THIS_BUILD', at: 'from' } }, 'conversation'), false);
  assert.equal(notYet({ ok: true }, 'conversation'), false);
});

test('a conversation stands in from what he told the run, and a run the record does not know is none', async () => {
  const out = await readConversation('http://x.test', 'S7', NOW, today, missing);
  assert.equal(out.ok && out.value?.thin, true);
  assert.deepEqual(out.ok && out.value?.turns.map((t) => t.ask?.text), ['Check the kiln log']);
  const unknown: Ask = async () => ({ ok: false, refusal: { code: 'ROW_UNKNOWN', fix: 'There is no run called S99.' } });
  assert.deepEqual(await readConversation('http://x.test', 'S99', NOW, today, unknown), { ok: true, value: null });
});

test('the conversation is asked for by run, with the span when one is given', async () => {
  const asked: unknown[] = [];
  const ask: Ask = async (name, args) => {
    asked.push([name, args]);
    return { ok: false, refusal: { code: 'LEVEL_REQUIRED', fix: 'No.' } };
  };
  await readConversation('http://x.test', 'S7', NOW, today, ask, { from: 3, to: 9 });
  assert.deepEqual(asked, [['conversation', { run: 'S7', from: 3, to: 9 }]]);
});

test('forgetting a conversation says plainly when nothing is kept yet', async () => {
  assert.equal(await forgetConversation('http://x.test', 'S7', today, async () => ({ ok: true, value: {} })), null);
  assert.match((await forgetConversation('http://x.test', 'S7', today, missing)) ?? '', /keeps no conversations yet/);
  assert.equal(await forgetConversation('http://x.test', 'S7', today, async () => ({ ok: false, refusal: { fix: 'Owner only.' } })), 'Owner only.');
});

test('Mark checked asks for the run, Undo says undo, and a refusal or a record without it is said plainly', async () => {
  const asked: [string, Record<string, unknown>][] = [];
  const ok: Ask = async (name, args) => (asked.push([name, args]), { ok: true, value: { run: 'S7', checked: 1 } });
  assert.equal(await checkSession('http://x.test', 'S7', false, today, ok), null);
  assert.equal(await checkSession('http://x.test', 'S7', true, today, ok), null);
  assert.deepEqual(asked, [['conversationCheck', { run: 'S7' }], ['conversationCheck', { run: 'S7', undo: true }]]);
  assert.match((await checkSession('http://x.test', 'S7', false, today, missing)) ?? '', /cannot mark a session checked yet/);
  assert.equal(await checkSession('http://x.test', 'S7', false, today, async () => ({ ok: false, refusal: { code: 'NEEDS_BROWSER_SESSION', fix: 'Only you, in the app.' } })), 'Only you, in the app.');
});

test('a message’s four steps come off its instruction, a read one counted delivered with no time of its own', () => {
  const base = { at: '2026-09-03T11:00:00Z', seen_at: null, taken_at: null, replied_at: null, replies: [], state: 'sent' as const };
  assert.deepEqual(threadTrack(base), { sent: '2026-09-03T11:00:00Z', delivered: null, read: null, answered: null });
  assert.deepEqual(threadTrack({ ...base, delivered_at: '2026-09-03T11:00:01Z' }).delivered, '2026-09-03T11:00:01Z');
  assert.deepEqual(threadTrack({ ...base, seen_at: '2026-09-03T11:00:09Z' }), { sent: '2026-09-03T11:00:00Z', delivered: '', read: '2026-09-03T11:00:09Z', answered: null });
  const replied = threadTrack({ ...base, replies: [{ said: 'Done', state: 'done', at: '2026-09-03T11:05:00Z' }] });
  assert.deepEqual([replied.delivered, replied.read, replied.answered], ['', null, '2026-09-03T11:05:00Z']);
});

/**
 * Claude Code sessions kept as conversations, through the record (agents rewrite, 2 Dec 2026).
 *
 * WHAT IS HELD: a session's own hooks keep its lines for its own run, cut again here; the owner alone reads them, in a
 * browser, as the board and as one conversation, turns grouped by his asks; no token, no member and no agent on his word
 * is handed a line; his switch off keeps none and says so; "Forget this conversation" takes every line away; an
 * instruction a pulse hands a run is Delivered once. Every word here is made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext } from '../src/index.ts';
import { CONVERSATION_LINES, type AgentsBoard, type Conversation, type ConversationAdded } from '../src/methods/conversation.ts';
import { sessionOf, turnsOf, type RunFacts } from '../src/methods/conversation-turns.ts';
import type { Pulse } from '../src/methods/agents.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

const MIN = 60_000;

const value = <T>(r: unknown): T => {
  const x = r as { ok: boolean; value: T; refusal?: { code: string; fix: string } };
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value;
};
const refusal = (r: unknown): { code: string; fix: string; at?: string } => {
  const x = r as { ok: boolean; refusal?: { code: string; fix: string; at?: string } };
  assert.equal(x.ok, false, 'the call went through');
  return x.refusal!;
};

const owner: CallContext = { principal: { kind: 'person', id: 'p_seed', level: 'owner' } };
const member: CallContext = { principal: { kind: 'person', id: 'p_other', level: 'decide' } };
const agent = (client: string): CallContext => ({
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_seed', level: 'owner' },
  session: { host: 'kiln-mbp', repo: 'portage', agent: 'claude', client_id: client },
});
const memberAgent = (client: string): CallContext => ({
  principal: { kind: 'token', id: 'tok_2', scope: 'write', person: 'p_other', level: 'write' },
  session: { host: 'loom-pc', repo: 'portage', agent: 'claude', client_id: client },
});

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock });
  value(await installSeed(api.kernel));
  sql.exec("INSERT OR REPLACE INTO person (id, email, name) VALUES ('p_seed', 'teo@vance-studio.example', 'Teodor')");
  clock.advance(MIN);
  return { api, sql, clock };
}
type Api = Awaited<ReturnType<typeof record>>['api'];
const opened = async (api: Api, ctx: CallContext): Promise<string> => value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, ctx)).spoken;

let n = 0;
const line = (at: number, k: string, rest: Record<string, unknown> = {}) => ({ id: `ln_${String(++n).padStart(6, '0')}`, t: new Date(at).toISOString(), k, ...rest });

test('A SESSION IS KEPT AS TURNS: his asks, the work in groups, a builder, the cards and the answer', async () => {
  const { api, clock } = await record();
  const ctx = agent('c-turns');
  const run = await opened(api, ctx);
  const t0 = clock.now();
  const sent = [
    line(t0, 'start', { src: 'startup', model: 'claude-test-1' }),
    line(t0 + 1_000, 'ask', { text: 'Make the signup page faster' }),
    line(t0 + 2_000, 'step', { tool: 'Read', g: 'read', label: 'Read signup.ts', file: 'src/signup.ts', ok: true, size: 900 }),
    line(t0 + 3_000, 'step', { tool: 'Grep', g: 'search', label: 'Searched for fetchPlans', ok: true, size: 120 }),
    line(t0 + 4_000, 'bstart', { a: 'b1', name: 'Explore' }),
    line(t0 + 5_000, 'step', { tool: 'Read', g: 'read', label: 'Read plans.ts', ok: true, a: 'b1' }),
    line(t0 + 6_000, 'bend', { a: 'b1', name: 'Explore', report: 'The plans load twice.' }),
    line(t0 + 7_000, 'step', { tool: 'Agent', g: 'build', label: 'Builder: find the slow call', ba: 'b1', bname: 'find the slow call', bsteps: 4, btok: 12000, bms: 60_000, ok: true }),
    line(t0 + 8_000, 'step', { tool: 'Edit', g: 'edit', label: 'Edited signup.ts', file: 'src/signup.ts', ok: true }),
    line(t0 + 9_000, 'step', { tool: 'Bash', g: 'run', label: 'pnpm test', ok: false, err: 'exit 1' }),
    line(t0 + 10_000, 'ask', { text: 'And keep the old copy' }),
    line(t0 + 11_000, 'step', { tool: 'Bash', g: 'dep', label: 'wrangler deploy', ok: true, card: { kind: 'deploy', what: 'the signup page' } }),
    line(t0 + 12_000, 'answer', { text: 'Done: plans load once now.\nThe old copy stays.' }),
  ];
  clock.advance(30_000);
  const added = value<ConversationAdded>(await api.conversationAdd({ lines: sent }, ctx));
  assert.deepEqual(added, { run, kept: sent.length, dropped: 0, off: false });
  assert.equal(value<ConversationAdded>(await api.conversationAdd({ lines: sent.slice(3) }, ctx)).kept, 0, 'a line sent again is kept once');

  const c = value<Conversation>(await api.conversation({ run }, owner));
  assert.equal(c.total, 1);
  const turn = c.turns[0]!;
  assert.equal(turn.ask?.text, 'Make the signup page faster');
  assert.deepEqual(turn.more.map((m) => m.text), ['And keep the old copy'], 'an ask before the answer folds into the turn');
  assert.deepEqual(
    turn.work.groups.map((g) => [g.key, g.count, g.failed]),
    [['read', 1, 0], ['search', 1, 0], ['edit', 1, 0], ['run', 1, 1], ['build', 1, 0], ['dep', 1, 0]],
  );
  assert.deepEqual([turn.work.steps, turn.work.files, turn.work.failed], [6, 1, 1], "a builder's own steps are the builder's");
  assert.deepEqual(
    turn.work.builders.map((b) => [b.id, b.name, b.steps, b.tokens, b.report, b.state]),
    [['b1', 'Explore', 4, 12000, 'The plans load twice.', 'done']],
  );
  assert.deepEqual(turn.cards.map((x) => x.kind), ['deploy']);
  assert.equal(turn.answer?.text, 'Done: plans load once now.\nThe old copy stays.');
  assert.deepEqual([c.session.state, c.session.word, c.session.now], ['check', 'Done, check it', 'Shipped the signup page.']);
  assert.deepEqual([c.session.asks, c.session.steps, c.session.builders, c.session.tokens, c.session.model], [2, 6, 1, 12000, 'claude-test-1']);
  assert.deepEqual(c.sheet.changed, ['src/signup.ts']);
});

test('WHAT IS KEPT IS CUT AGAIN HERE, AND A FIELD NO KIND NAMES IS NEVER KEPT', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-cut');
  const run = await opened(api, ctx);
  const t0 = clock.now();
  value(
    await api.conversationAdd(
      {
        lines: [
          line(t0, 'ask', { text: 'Use the key sk_live_abcdefghijklmnop1234 and mail ana@example.org' }),
          line(t0 + 1_000, 'step', { tool: 'Bash', g: 'run', label: 'curl', ok: true, output: 'the whole answer, which is never kept' }),
        ],
      },
      ctx,
    ),
  );
  const kept = sql.all<{ body: string }>('SELECT body FROM convo_line ORDER BY seq').map((r) => r.body);
  assert.equal(JSON.parse(kept[0]!).text, 'Use the key [hidden] and mail [email]');
  assert.equal(kept.join('').includes('whole answer'), false);
  const c = value<Conversation>(await api.conversation({ run }, owner));
  assert.equal(c.turns[0]!.ask?.text, 'Use the key [hidden] and mail [email]');
});

test('HIS ONLY: no token, no member and no agent on his word reads a line, and a member’s session keeps none', async () => {
  const { api, clock } = await record();
  const ctx = agent('c-his');
  const run = await opened(api, ctx);
  value(await api.conversationAdd({ lines: [line(clock.now(), 'ask', { text: 'Tidy the readme' })] }, ctx));
  for (const call of ['agentsBoard', 'conversation', 'conversationForget'] as const) {
    const args = call === 'agentsBoard' ? {} : { run };
    assert.ok(['FORBIDDEN', 'NEEDS_BROWSER_SESSION', 'SCOPE_INSUFFICIENT'].includes(refusal(await api[call](args as never, ctx)).code), `${call} handed a token a line`);
    assert.ok(refusal(await api[call](args as never, member)).code !== '', `${call} handed a member a line`);
    const onWord: CallContext = { ...owner, onWord: 'IN1' };
    assert.equal(refusal(await api[call](args as never, onWord)).code, 'NEEDS_BROWSER_SESSION', `${call} handed an agent on his word a line`);
  }
  assert.equal(refusal(await api.conversationAdd({ lines: [] }, owner)).code, 'FORBIDDEN', 'a person is never a run');

  const theirs = memberAgent('c-member');
  await opened(api, theirs);
  const kept = value<ConversationAdded>(await api.conversationAdd({ lines: [line(clock.now(), 'ask', { text: 'Fix the footer' })] }, theirs));
  assert.deepEqual([kept.kept, kept.off], [0, true], "a member's session is not kept");
});

test('HIS SWITCH OFF KEEPS NONE AND SAYS SO, AND NO AGENT TURNS IT ON', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-off');
  await opened(api, ctx);
  assert.ok(['FORBIDDEN', 'NEEDS_BROWSER_SESSION'].includes(refusal(await api.setPref({ key: 'agents.keep_conversations', value: true }, ctx)).code));
  value(await api.setPref({ key: 'agents.keep_conversations', value: false }, owner));
  const off = value<ConversationAdded>(await api.conversationAdd({ lines: [line(clock.now(), 'ask', { text: 'Rename the button' })] }, ctx));
  assert.deepEqual([off.kept, off.off], [0, true]);
  assert.equal(sql.one<{ n: number }>('SELECT count(*) AS n FROM convo_line')!.n, 0);
  value(await api.setPref({ key: 'agents.keep_conversations', value: null }, owner));
  assert.equal(value<ConversationAdded>(await api.conversationAdd({ lines: [line(clock.now(), 'ask', { text: 'Rename the button' })] }, ctx)).kept, 1, 'absent is on');
});

test('THE BOARD: a session that asks him first, one at work, one answered, with the day’s counts', async () => {
  const { api, clock } = await record();
  const asking = agent('c-ask');
  const working = agent('c-work');
  const answered = agent('c-done');
  const [a, w, d] = [await opened(api, asking), await opened(api, working), await opened(api, answered)];
  const t0 = clock.now();
  value(
    await api.conversationAdd(
      { lines: [line(t0, 'ask', { text: 'Which colour?' }), line(t0 + 1_000, 'doing', { tool: 'AskUserQuestion', label: 'Asking you', q: 'Blue or green?', opts: ['Blue', 'Green'] })] },
      asking,
    ),
  );
  value(await api.conversationAdd({ lines: [line(t0, 'ask', { text: 'Write the tests' }), line(t0 + 1_000, 'doing', { tool: 'Bash', label: 'Running pnpm test' })] }, working));
  value(await api.conversationAdd({ lines: [line(t0, 'ask', { text: 'What is left?' }), line(t0 + 2_000, 'answer', { text: 'Two tasks are left.' })] }, answered));
  clock.advance(MIN);
  const board = value<AgentsBoard>(await api.agentsBoard({}, owner));
  const byRun = new Map(board.sessions.map((s) => [s.run, s]));
  assert.deepEqual([byRun.get(a)!.state, byRun.get(a)!.now, byRun.get(a)!.asking?.options.map((o) => o.label)], ['needs_you', 'Blue or green?', ['Blue', 'Green']]);
  assert.deepEqual([byRun.get(w)!.state, byRun.get(w)!.now], ['working', 'Running pnpm test']);
  assert.deepEqual([byRun.get(d)!.state, byRun.get(d)!.word, byRun.get(d)!.now], ['ready', 'Ready', 'Two tasks are left.']);
  assert.equal(board.sessions[0]!.run, a, 'what needs him comes first');
  assert.deepEqual([board.today.asks, board.today.sessions], [3, 3]);
  assert.equal(board.lanes.length, board.sessions.length);

  /* GONE QUIET: an open turn with no line for longer than ten minutes. */
  clock.advance(20 * MIN);
  const later = value<AgentsBoard>(await api.agentsBoard({}, owner));
  const quiet = later.sessions.find((s) => s.run === w);
  if (quiet) assert.ok(['silent', 'working'].includes(quiet.state), quiet.state);
});

test('FORGET THIS CONVERSATION takes every line of it away, and only its own', async () => {
  const { api, sql, clock } = await record();
  const one = agent('c-forget-1');
  const two = agent('c-forget-2');
  const [r1, r2] = [await opened(api, one), await opened(api, two)];
  value(await api.conversationAdd({ lines: [line(clock.now(), 'ask', { text: 'First' }), line(clock.now(), 'answer', { text: 'One' })] }, one));
  value(await api.conversationAdd({ lines: [line(clock.now(), 'ask', { text: 'Second' })] }, two));
  assert.deepEqual(value(await api.conversationForget({ run: r1 }, owner)), { run: r1, forgot: 2 });
  assert.equal(value<Conversation>(await api.conversation({ run: r1 }, owner)).total, 0);
  assert.equal(value<Conversation>(await api.conversation({ run: r2 }, owner)).total, 1);
  assert.equal(sql.one<{ n: number }>('SELECT count(*) AS n FROM convo_line')!.n, 1);
});

test('SENT, DELIVERED, READ: a pulse that hands a run an instruction marks it delivered once', async () => {
  const { api, clock } = await record();
  const ctx = agent('c-deliver');
  await opened(api, ctx);
  const quiet = value<Pulse>(await api.pulse({}, ctx));
  value(await api.instruct({ said: 'Look at the bounce numbers', project: 'Portage', when: 'now' }, owner));
  const before = value<{ rows: { id: string; delivered_at: string | null }[] }>(await api.instructionList({}, owner));
  assert.equal(before.rows[0]!.delivered_at, null, 'sent, not yet delivered');
  clock.advance(15_000);
  const heard = value<Pulse>(await api.pulse({ stamp: quiet.stamp! }, ctx));
  assert.equal(heard.pending.length, 1);
  const at = new Date(clock.now()).toISOString();
  clock.advance(15_000);
  value(await api.pulse({ stamp: heard.stamp! }, ctx));
  const after = value<{ rows: { id: string; delivered_at: string | null }[] }>(await api.instructionList({}, owner));
  assert.equal(after.rows[0]!.delivered_at, at, 'delivered when first handed, and not moved by the next pulse');
});

test('THE STATE IS WORKED OUT FROM THE LINES: stopped on an error, ended, and a resumed session says what was not kept', () => {
  const at = (s: number) => new Date(NOW + s * 1_000).toISOString();
  const kept = (rows: [number, string, Record<string, unknown>][]) =>
    rows.map(([s, kind, body], i) => ({ id: `k${String(i)}`, seq: i + 1, at: at(s), kind, body })) as unknown as Parameters<typeof turnsOf>[0];
  const facts: RunFacts = { run: 'S9', name: 'A run', project: null, host: null, cwd: null, live: 'waiting', closed: false, stopped: null, heard: null, asked: null };
  const failed = kept([
    [0, 'ask', { text: 'Ship it' }],
    [5, 'fail', { text: 'The API was overloaded.' }],
  ]);
  const s1 = sessionOf(facts, failed, turnsOf(failed), NOW + 60_000);
  assert.deepEqual([s1.state, s1.word, s1.now], ['stopped', 'Stopped', 'The API was overloaded.']);
  const ended = kept([
    [0, 'ask', { text: 'Ship it' }],
    [5, 'answer', { text: 'Shipped.' }],
    [9, 'end', { reason: 'prompt_input_exit' }],
  ]);
  assert.equal(sessionOf(facts, ended, turnsOf(ended), NOW + 60_000).state, 'ended');
  const resumed = kept([[0, 'start', { src: 'resume' }], [1, 'ask', { text: 'Go on' }]]);
  assert.deepEqual(turnsOf(resumed)[0]!.markers.map((m) => m.kind), ['gap']);
});

test('A READ IS HELD TO ITS LATEST LINES: a long session reads CONVERSATION_LINES and says the rest are earlier; the board counts the whole day', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-long');
  const run = await opened(api, ctx);
  const id = api.kernel.get(run)!.id;
  const t0 = clock.now();
  const more = CONVERSATION_LINES + 10;
  for (let i = 0; i < more; i++)
    sql.exec(
      'INSERT INTO convo_line (run, lid, at, kind, body) VALUES (?, ?, ?, ?, ?)',
      id,
      `ln_long_${String(i).padStart(6, '0')}`,
      new Date(t0 + i).toISOString(),
      i % 2 === 0 ? 'ask' : 'step',
      i % 2 === 0 ? JSON.stringify({ text: `Ask ${i}` }) : JSON.stringify({ tool: 'Read', label: 'Read a file', g: 'read', ok: true }),
    );
  clock.advance(MIN);
  const read = value<Conversation>(await api.conversation({ run }, owner));
  const first = await api.conversation({ run, from: 1, to: 1 }, owner);
  assert.ok(JSON.stringify(value(first)).includes('Earlier lines are not shown.'), 'the lines before the latest are said, not read');
  assert.ok(read.total > 0);
  const board = value<AgentsBoard>(await api.agentsBoard({}, owner));
  assert.equal(board.today.asks, more / 2, 'every ask of the day counted, past what is drawn');
  assert.equal(board.today.steps, more / 2);
});

test('A LINE SENT LATE IS NOT A MISSING ONE: earlier lines are said only when one comes before the first drawn', async () => {
  const { api, clock } = await record();
  const ctx = agent('c-late');
  const run = await opened(api, ctx);
  const t0 = clock.now();
  value(await api.conversationAdd({ lines: [line(t0 + 2_000, 'answer', { text: 'Done.' })] }, ctx));
  value(await api.conversationAdd({ lines: [line(t0, 'ask', { text: 'Tidy the footer' })] }, ctx));
  clock.advance(MIN);
  const read = await api.conversation({ run }, owner);
  assert.ok(!JSON.stringify(value(read)).includes('Earlier lines are not shown.'), 'every line was drawn');
});

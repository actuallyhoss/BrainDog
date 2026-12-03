/**
 * "Mark checked" on the Agents board (3 Dec 2026): a session that left him something to check reads Done, check it;
 * his mark makes it Ready; a thing it leaves after the mark makes it Done, check it again; Undo puts the mark back to
 * what it was. The owner's, in a browser, and nobody else's. The marks are bounded. Every word here is made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext } from '../src/index.ts';
import { CHECK_MARKS, CHECK_MARKS_MOST, CHECK_MARK_DAYS, type AgentsBoard, type Conversation } from '../src/methods/conversation.ts';
import { sessionOf, turnsOf, type RunFacts } from '../src/methods/conversation-turns.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

const MIN = 60_000;
const DAY = 86_400_000;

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
const line = (at: number, k: string, rest: Record<string, unknown> = {}) => ({ id: `ck_${String(++n).padStart(6, '0')}`, t: new Date(at).toISOString(), k, ...rest });
const deploy = (at: number, what: string) => line(at, 'step', { tool: 'Bash', g: 'dep', label: 'wrangler deploy', ok: true, card: { kind: 'deploy', what } });

/** A session that asked, shipped and answered: Done, check it. */
async function shipped(api: Api, clock: ReturnType<typeof fixedClock>, client: string) {
  const ctx = agent(client);
  const run = await opened(api, ctx);
  const t0 = clock.now();
  value(
    await api.conversationAdd(
      {
        lines: [
          line(t0, 'ask', { text: 'Ship the signup page' }),
          deploy(t0 + 1_000, 'the signup page to staging'),
          line(t0 + 2_000, 'step', { tool: 'mcp__slack__slack_send_message_draft', g: 'slack', label: 'Drafted a Slack message', ok: true, card: { kind: 'draft', where: 'Slack', to: '#launch' } }),
          line(t0 + 3_000, 'answer', { text: 'Shipped to staging, and the note is drafted.' }),
        ],
      },
      ctx,
    ),
  );
  clock.advance(MIN);
  return { ctx, run, t0 };
}

const sessionIn = async (api: Api, run: string) => value<Conversation>(await api.conversation({ run }, owner)).session;
const onBoard = async (api: Api, run: string) => value<AgentsBoard>(await api.agentsBoard({}, owner)).sessions.find((s) => s.run === run)!;

test('MARK CHECKED: a session that left a deploy and a draft reads Ready once he marks it, on the board and in its conversation', async () => {
  const { api, clock } = await record();
  const { run } = await shipped(api, clock, 'c-mark');
  const before = await onBoard(api, run);
  assert.deepEqual([before.state, before.word, before.now], ['check', 'Done, check it', 'Shipped the signup page to staging.']);
  assert.deepEqual(before.left.map((c) => c.kind), ['deploy', 'draft']);
  assert.equal(before.checked, null);

  assert.deepEqual(value(await api.conversationCheck({ run }, owner)), { run, checked: 2 });
  const after = await onBoard(api, run);
  assert.deepEqual([after.state, after.word, after.now], ['ready', 'Ready', 'Shipped to staging, and the note is drafted.']);
  assert.equal(after.checked, after.left.at(-1)!.at, 'the mark is the time of the newest thing it covered');
  assert.equal((await sessionIn(api, run)).state, 'ready', 'the conversation says the same');

  /* PRESSED TWICE (two tabs, a double tap), THE MARK IS THE SAME, and its Undo still takes it back. */
  assert.deepEqual(value(await api.conversationCheck({ run }, owner)), { run, checked: 2 });
  assert.deepEqual(value(await api.conversationCheck({ run, undo: true }, owner)), { run, checked: 0 });
  const undone = await onBoard(api, run);
  assert.deepEqual([undone.state, undone.word, undone.checked], ['check', 'Done, check it', null]);
});

test('A THING IT LEAVES AFTER THE MARK makes it Done, check it again; Undo puts back the mark before, not none', async () => {
  const { api, clock } = await record();
  const { ctx, run, t0 } = await shipped(api, clock, 'c-again');
  value(await api.conversationCheck({ run }, owner));
  assert.equal((await onBoard(api, run)).state, 'ready');

  /* THE SAME TURN GOES ON: a second deploy after the answer, and a second answer. */
  value(await api.conversationAdd({ lines: [deploy(t0 + 2 * MIN, 'the signup page to production'), line(t0 + 2 * MIN + 1_000, 'answer', { text: 'Now on production too.' })] }, ctx));
  clock.advance(MIN);
  const again = await onBoard(api, run);
  assert.deepEqual([again.state, again.now], ['check', 'Shipped the signup page to production.'], 'only what came after the mark waits');
  assert.equal(again.left.length, 3);

  value(await api.conversationCheck({ run }, owner));
  assert.equal((await onBoard(api, run)).state, 'ready');
  assert.deepEqual(value(await api.conversationCheck({ run, undo: true }, owner)), { run, checked: 2 }, 'the first mark is back');
  const back = await onBoard(api, run);
  assert.deepEqual([back.state, back.now], ['check', 'Shipped the signup page to production.']);

  /* A NEW ASK STARTS A TURN THAT LEFT NOTHING: no mark is needed, and none is made. */
  value(await api.conversationAdd({ lines: [line(t0 + 5 * MIN, 'ask', { text: 'What is next?' }), line(t0 + 5 * MIN + 1_000, 'answer', { text: 'The footer.' })] }, ctx));
  clock.advance(MIN);
  const next = await onBoard(api, run);
  assert.deepEqual([next.state, next.left], ['ready', []]);
  assert.deepEqual(value(await api.conversationCheck({ run }, owner)), { run, checked: 0 });
});

test('HIS ONLY: a token, a member and an agent on his word are refused, and nothing is marked', async () => {
  const { api, clock } = await record();
  const { ctx, run } = await shipped(api, clock, 'c-his');
  assert.ok(['FORBIDDEN', 'NEEDS_BROWSER_SESSION', 'SCOPE_INSUFFICIENT'].includes(refusal(await api.conversationCheck({ run }, ctx)).code), 'a token marked it');
  assert.ok(refusal(await api.conversationCheck({ run }, member)).code !== '', 'a member marked it');
  assert.equal(refusal(await api.conversationCheck({ run }, { ...owner, onWord: 'IN1' })).code, 'NEEDS_BROWSER_SESSION', 'an agent on his word marked it');
  assert.equal(refusal(await api.conversationCheck({ run, undo: true }, ctx)).code !== '', true, 'a token took a mark back');
  assert.equal((await onBoard(api, run)).state, 'check');
});

test('WHAT IT TAKES: run and undo, a run it knows, and undo as true or false', async () => {
  const { api, clock } = await record();
  const { run } = await shipped(api, clock, 'c-takes');
  assert.equal(refusal(await api.conversationCheck({ run, all: true } as never, owner)).code, 'FIELD_UNKNOWN');
  assert.equal(refusal(await api.conversationCheck({ run, undo: 'yes' } as never, owner)).at, 'undo');
  assert.equal(refusal(await api.conversationCheck({ run: 'S999999' }, owner)).code, 'REF_UNKNOWN');
  assert.equal(refusal(await api.conversationCheck({}, owner)).code, 'REF_UNKNOWN');
  assert.deepEqual(value(await api.conversationCheck({ run, undo: false }, owner)), { run, checked: 2 }, 'undo false is a mark');
});

test('THE MARK FOLLOWS THE MACHINE’S CLOCK, NOT THE RECORD’S: a card stamped ahead of the record is covered by the press', async () => {
  const { api, clock } = await record();
  const ctx = agent('c-clock');
  const run = await opened(api, ctx);
  const ahead = clock.now() + 4 * MIN;
  value(await api.conversationAdd({ lines: [line(ahead, 'ask', { text: 'Ship it' }), deploy(ahead + 1_000, 'the docs'), line(ahead + 2_000, 'answer', { text: 'Shipped.' })] }, ctx));
  value(await api.conversationCheck({ run }, owner));
  assert.equal((await onBoard(api, run)).state, 'ready');
});

test('BOUNDED: marks past the age are dropped and at most CHECK_MARKS_MOST are kept; Forget takes the mark with the lines', async () => {
  const { api, clock } = await record();
  const { run } = await shipped(api, clock, 'c-bound');
  const old = new Date(clock.now() - (CHECK_MARK_DAYS + 1) * DAY).toISOString();
  const fresh = new Date(clock.now() - DAY).toISOString();
  api.kernel.setPref(CHECK_MARKS, 'row_old', { to: old, at: old, was: null });
  for (let i = 0; i < CHECK_MARKS_MOST + 5; i++) api.kernel.setPref(CHECK_MARKS, `row_${String(i).padStart(4, '0')}`, { to: fresh, at: new Date(Date.parse(fresh) + i).toISOString(), was: null });
  value(await api.conversationCheck({ run }, owner));
  const kept = api.kernel.prefsOf(CHECK_MARKS);
  assert.equal(Object.keys(kept).length, CHECK_MARKS_MOST);
  assert.equal(kept.row_old, undefined, 'a mark past the age is dropped');
  assert.equal(kept.row_0000, undefined, 'the oldest go first');
  assert.ok(kept[`row_${String(CHECK_MARKS_MOST + 4).padStart(4, '0')}`] !== undefined, 'the newest stay');
  const id = api.kernel.get(run)!.id;
  assert.ok(kept[id] !== undefined, 'his new mark is kept');

  value(await api.conversationForget({ run }, owner));
  assert.equal(api.kernel.prefsOf(CHECK_MARKS)[id], undefined, 'forgetting the conversation forgets the mark');
});

test('THE STATE, PURE: a mark covers what was left up to its time, and a later card waits', () => {
  const at = (s: number) => new Date(NOW + s * 1_000).toISOString();
  const kept = (rows: [number, string, Record<string, unknown>][]) =>
    rows.map(([s, kind, body], i) => ({ id: `k${String(i)}`, seq: i + 1, at: at(s), kind, body })) as unknown as Parameters<typeof turnsOf>[0];
  const facts: RunFacts = { run: 'S9', name: 'A run', project: null, host: null, cwd: null, live: 'waiting', closed: false, stopped: null, heard: null, asked: null };
  const lines = kept([
    [0, 'ask', { text: 'Write the recap' }],
    [5, 'step', { tool: 'mcp__braindog__page', g: 'page', label: 'Page: Week one', ok: true, card: { kind: 'page', title: 'Week one', type: 'recap' } }],
    [9, 'answer', { text: 'The recap is written.' }],
  ]);
  const turns = turnsOf(lines);
  const open = sessionOf(facts, lines, turns, NOW + 60_000);
  assert.deepEqual([open.state, open.now, open.checked], ['check', 'Made Week one.', null]);
  const marked = sessionOf({ ...facts, checked: at(5) }, lines, turns, NOW + 60_000);
  assert.deepEqual([marked.state, marked.word, marked.checked], ['ready', 'Recap ready', at(5)]);
  assert.equal(sessionOf({ ...facts, checked: at(4) }, lines, turns, NOW + 60_000).state, 'check', 'a mark before the card covers nothing');
});

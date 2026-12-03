/**
 * Tool permissions a session asks for, answered by him in BrainDog (`methods/permits.ts`). Every word here is made up.
 *
 * WHAT IS HELD: a session's hook asks for its own run and polls its own ask; the same ask from two sessions is one card,
 * and one answer reaches both; only a person in a browser answers, never a token and never an agent on his word; an
 * ask the hook gave up on leaves Needs you; "always" is refused where the session offered no rule; a member's agent
 * asks nothing of him.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext } from '../src/index.ts';
import { ONCE_ONLY, type PermitAsked, type PermitHeard, type PermitOpen } from '../src/methods/permits.ts';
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

const KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const ask = { tool: 'Bash', label: 'Run pnpm test', key: KEY, always: true };

test('ONE ASK FROM TWO SESSIONS IS ONE CARD, and his one answer reaches both', async () => {
  const { api, clock } = await record();
  const a = agent('c-one');
  const b = agent('c-two');
  const runA = await opened(api, a);
  const runB = await opened(api, b);
  const first = value<PermitAsked>(await api.permitAsk(ask, a));
  clock.advance(5_000);
  const second = value<PermitAsked>(await api.permitAsk(ask, b));
  assert.equal(first.run, runA);
  assert.equal(second.run, runB);
  assert.deepEqual(value<PermitHeard>(await api.permitAnswer({ id: first.id }, a)), { answer: null, text: null, gone: false });

  const open = value<{ open: PermitOpen[] }>(await api.permitsOpen({}, owner)).open;
  assert.equal(open.length, 1);
  assert.equal(open[0]!.label, 'Run pnpm test');
  assert.equal(open[0]!.why, null);
  assert.deepEqual(
    open[0]!.runs.map((r) => r.run),
    [runA, runB],
  );

  assert.equal(value<{ answered: number }>(await api.permitDecide({ key: KEY, answer: 'once' }, owner)).answered, 2);
  for (const [id, ctx] of [
    [first.id, a],
    [second.id, b],
  ] as const)
    assert.equal(value<PermitHeard>(await api.permitAnswer({ id }, ctx)).answer, 'once');
  assert.equal(value<{ open: PermitOpen[] }>(await api.permitsOpen({}, owner)).open.length, 0, 'an answered card stays on Needs you');
  /* A NEW ASK AFTER IT IS ASKED AGAIN: the old answer is not this one's. */
  clock.advance(5_000);
  const again = value<PermitAsked>(await api.permitAsk(ask, a));
  assert.equal(value<PermitHeard>(await api.permitAnswer({ id: again.id }, a)).answer, null);
});

test('ONLY HE ANSWERS: no token, no agent on his word, and no session polls another’s ask', async () => {
  const { api } = await record();
  const a = agent('c-only');
  await opened(api, a);
  const asked = value<PermitAsked>(await api.permitAsk(ask, a));
  assert.equal(refusal(await api.permitDecide({ key: KEY, answer: 'once' }, a)).code, 'NEEDS_BROWSER_SESSION');
  refusal(await api.permitDecide({ key: KEY, answer: 'once' }, { ...owner, onWord: { said: 'yes' } } as unknown as CallContext));
  refusal(await api.permitsOpen({}, a));
  const other = agent('c-other');
  await opened(api, other);
  assert.equal(refusal(await api.permitAnswer({ id: asked.id }, other)).code, 'ROW_UNKNOWN');
  assert.equal(value<PermitHeard>(await api.permitAnswer({ id: asked.id }, a)).answer, null);
});

test('TELL IT WHAT TO DO carries his words back; always needs a rule; an empty reason is refused', async () => {
  const { api } = await record();
  const a = agent('c-say');
  await opened(api, a);
  const asked = value<PermitAsked>(await api.permitAsk({ ...ask, always: false }, a));
  /* THE CARD SAYS WHY IT HAS NO "ALWAYS", and the answer is refused all the same. */
  const card = value<{ open: PermitOpen[] }>(await api.permitsOpen({}, owner)).open[0]!;
  assert.equal(card.always, false);
  assert.equal(card.why, ONCE_ONLY);
  assert.equal(refusal(await api.permitDecide({ key: KEY, answer: 'always' }, owner)).fix, ONCE_ONLY);
  assert.equal(refusal(await api.permitDecide({ key: KEY, answer: 'say', text: '  ' }, owner)).at, 'text');
  value(await api.permitDecide({ key: KEY, answer: 'say', text: 'Run only the unit tests, not the whole suite.' }, owner));
  assert.deepEqual(value<PermitHeard>(await api.permitAnswer({ id: asked.id }, a)), { answer: 'say', text: 'Run only the unit tests, not the whole suite.', gone: false });
});

test('AN ASK THE HOOK GAVE UP ON LEAVES NEEDS YOU, and an answer to it is refused', async () => {
  const { api } = await record();
  const a = agent('c-gone');
  await opened(api, a);
  const asked = value<PermitAsked>(await api.permitAsk(ask, a));
  value(await api.permitGone({ id: asked.id }, a));
  assert.equal(value<{ open: PermitOpen[] }>(await api.permitsOpen({}, owner)).open.length, 0);
  assert.equal(refusal(await api.permitDecide({ key: KEY, answer: 'deny' }, owner)).code, 'ROW_UNKNOWN');
  assert.equal(value<PermitHeard>(await api.permitAnswer({ id: asked.id }, a)).gone, true);
});

test('A MEMBER’S AGENT ASKS NOTHING OF HIM, and an ask past its window is no card', async () => {
  const { api, clock } = await record();
  const m = memberAgent('c-member');
  await api.attach({ source: 'startup', doing: 'Working' }, m);
  assert.deepEqual(value<PermitAsked>(await api.permitAsk(ask, m)), { id: null, run: null });
  const a = agent('c-late');
  await opened(api, a);
  value(await api.permitAsk(ask, a));
  clock.advance(16 * MIN);
  assert.equal(value<{ open: PermitOpen[] }>(await api.permitsOpen({}, owner)).open.length, 0);
  assert.equal(refusal(await api.permitAsk({ ...ask, key: 'not hex' }, a)).at, 'key');
});

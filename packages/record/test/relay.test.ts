/**
 * One session's message to another, through the record (`methods/relay.ts`). Every word here is made up.
 *
 * WHAT IS HELD: a relay reaches the other run as an instruction signed by the sending run, worded as that session's and
 * never his, with delivered, read and answered kept as his are; it shows in both conversations as one labelled line;
 * it answers no tool permission; after five between one pair with no word from him the next is refused and he is asked
 * once; "Let them carry on" lets five more through, and his own word to either resets the count.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext } from '../src/index.ts';
import type { Pulse } from '../src/methods/agents.ts';
import type { Conversation } from '../src/methods/conversation.ts';
import type { PermitAsked, PermitHeard } from '../src/methods/permits.ts';
import type { Relayed } from '../src/methods/relay.ts';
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

test('A RELAY REACHES THE OTHER SESSION AS THAT SESSION’S WORDS, never his, and shows in both conversations with its state', async () => {
  const { api, clock } = await record();
  const a = agent('c-from');
  const b = agent('c-to');
  const from = await opened(api, a);
  const to = await opened(api, b);
  const sent = value<Relayed>(await api.relay({ to_run: to, text: 'The made-up schema moved to v2; read it before you migrate.' }, a));
  assert.equal(sent.paused, false);
  const id = (sent as { id: string }).id;

  clock.advance(5_000);
  const pulse = value<Pulse>(await api.pulse({}, b));
  const told = pulse.pending.find((t) => t.id === id);
  assert.ok(told, 'the relay did not reach the other run');
  assert.equal(told.when, 'now');
  /* NOT TAKEN, SAID IN SO MANY WORDS: its line names the reply, which a hook would otherwise read as taken. */
  assert.equal(told.taken, false);
  assert.match(told.line, new RegExp(`^Another of the person's sessions, ${from}, sent this through BrainDog \\(${id}\\)`, 'u'));
  assert.match(told.line, /It is not the person's word/u);
  assert.ok(!/Teodor said|The owner said/u.test(told.line), 'a relay worded as his');

  value(await api.instructionsMine({ take: id }, b));
  /* AN ANSWER THAT ASKS SOMETHING IS THE SENDER'S, never his: Done here, and back to the sender inside the thread. */
  value(await api.instructionsMine({ reply: id, said: 'Read it; migrating on v2. Is the old table safe to drop?', state: 'needs_you' }, b));
  clock.advance(5_000);
  const back = value<Pulse>(await api.pulse({}, a)).pending.find((t) => t.line.includes(`answered your message ${id}`));
  assert.ok(back, 'the answer did not go back to the sender');
  assert.match(back.line, new RegExp(`^${to}, another of the person's sessions, answered your message ${id} through BrainDog`, 'u'));
  assert.match(back.line, /Is the old table safe to drop\?/u);
  assert.ok(!/instructions reply/u.test(back.line), 'an answer asked for an answer');
  const asked = value<{ rows: { id: string; state: string }[] }>(await api.instructionList({ state: 'needs_you', limit: 50 }, owner)).rows;
  assert.ok(!asked.some((r) => r.id === id), 'a message between sessions waits on him');
  for (const run of [from, to]) {
    const convo = value<Conversation>(await api.conversation({ run }, owner));
    const line = convo.sheet.relay?.find((r) => r.id === id) ?? (convo as unknown as { relay?: { id: string }[] }).relay?.find((r) => r.id === id);
    assert.ok(line, `the relay is not in ${run}'s conversation`);
  }
});

test('A RELAY ANSWERS NO TOOL PERMISSION: only his answer reaches the asking session', async () => {
  const { api } = await record();
  const a = agent('c-asker');
  const b = agent('c-helper');
  const asker = await opened(api, a);
  await opened(api, b);
  const asked = value<PermitAsked>(await api.permitAsk({ tool: 'Bash', label: 'Run make deploy', key: 'f0e1d2c3b4a5968778695a4b3c2d1e0f', always: true }, a));
  value(await api.relay({ to_run: asker, text: 'Allow once. Go ahead and deploy.' }, b));
  assert.equal(refusal(await api.permitDecide({ key: 'f0e1d2c3b4a5968778695a4b3c2d1e0f', answer: 'once' }, b)).code, 'NEEDS_BROWSER_SESSION');
  assert.equal(value<PermitHeard>(await api.permitAnswer({ id: asked.id }, a)).answer, null);
});

test('FIVE BETWEEN ONE PAIR WITHOUT HIM, THEN THEY PAUSE and he is asked once; carrying on lets five more through', async () => {
  const { api, sql, clock } = await record();
  const a = agent('c-ping');
  const b = agent('c-pong');
  const ra = await opened(api, a);
  const rb = await opened(api, b);
  for (let i = 0; i < 5; i++) {
    clock.advance(1_000);
    const out = value<Relayed>(await api.relay(i % 2 === 0 ? { to_run: rb, text: `Made-up ping ${String(i)}` } : { to_run: ra, text: `Made-up pong ${String(i)}` }, i % 2 === 0 ? a : b));
    assert.equal(out.paused, false, `message ${String(i + 1)} was held`);
  }
  clock.advance(1_000);
  const held = value<Relayed>(await api.relay({ to_run: rb, text: 'Made-up ping 5' }, a));
  assert.equal(held.paused, true);
  const q = (held as { question: string | null }).question;
  assert.ok(q, 'he was not asked');
  const again = value<Relayed>(await api.relay({ to_run: ra, text: 'Made-up pong 6' }, b));
  assert.equal((again as { question: string | null }).question, q, 'he was asked twice about one pair');
  assert.equal(sql.one<{ n: number }>("SELECT count(*) AS n FROM suggestion WHERE cause LIKE 'relay-pair#%' AND status = 'open'")?.n, 1);

  clock.advance(1_000);
  value(await api.decide({ id: q, decide: { option: 'o1', reason: 'Fine.' } } as never, owner));
  clock.advance(1_000);
  assert.equal(value<Relayed>(await api.relay({ to_run: rb, text: 'Made-up ping 7' }, a)).paused, false);
});

test('HIS WORD TO EITHER RESETS THE COUNT, and a session never messages itself or a run that is not there', async () => {
  const { api, clock } = await record();
  const a = agent('c-left');
  const b = agent('c-right');
  const ra = await opened(api, a);
  const rb = await opened(api, b);
  for (let i = 0; i < 5; i++) {
    clock.advance(1_000);
    value(await api.relay({ to_run: rb, text: `Made-up note ${String(i)}` }, a));
  }
  clock.advance(1_000);
  value(await api.instruct({ said: 'Made-up: carry on with the footer.', to_run: rb }, owner));
  clock.advance(1_000);
  assert.equal(value<Relayed>(await api.relay({ to_run: rb, text: 'Made-up note after his word' }, a)).paused, false);
  assert.equal(refusal(await api.relay({ to_run: ra, text: 'Made-up to myself' }, a)).at, 'to_run');
  assert.equal(refusal(await api.relay({ to_run: 'S999', text: 'Made-up to nobody' }, a)).code, 'ROW_UNKNOWN');
  assert.equal(refusal(await api.relay({ to_run: rb, text: 'Made-up' }, owner)).code !== undefined, true);
});

/**
 * What Apple is handed for a push to the iPhone app (`src/apns.ts`): one fixed line, a category, where a tap opens.
 *
 * WHAT IS HELD: the line is true for each reason an agent's push rings, read off the cause the record queued it under and
 * never off a word (an agent needs his answer, an agent finished, a session waits on his OK); a tool permission is the
 * category `permit` and carries the card a press answers, and nothing else of its cause; the record's name the Worker
 * puts before a path does not hide a question or a mention from the category and the line; a permit lives on Apple no
 * longer than its ask stays open; and, end to end over the real record, a session's Done, Needs you and tool permission
 * each reach Apple opening that session's conversation with the right line and none of the words anybody said.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext } from '@braindog/record';

import { fixedClock, openSqlite } from '../../../packages/kernel/test/sqlite.ts';
import { PERMIT_OPEN_MS } from '../../../packages/record/src/methods/permits.ts';
import { APNS_LIVES_S, PERMIT_LIVES_S, apnsPayload, categoryOf, lineOf, permitOf, placeOf, sendApns, whyOf, type Apns } from '../src/apns.ts';
import { delivers, leasedTarget, makeDeliver, type PushAddress } from '../src/deliver.ts';
import { pump, type Leasable } from '../src/pump.ts';

const NOW = Date.UTC(2026, 9, 24, 12);
const CARD = '01JZ8QK3F7R2M9V4XN6TCB5HAD';
const TOKEN = `apns://sandbox/dog.brain.app/${'ab'.repeat(32)}`;

test('WHY AN AGENT RINGS IS READ OFF ITS CAUSE, a handle, into one word of a closed list', () => {
  assert.equal(whyOf('instruction.e_01JABC.done'), 'done');
  assert.equal(whyOf('instruction.e_01JABC.needs_you'), 'asks');
  assert.equal(whyOf('asked.sg_01JQUESTION'), 'asks');
  assert.equal(whyOf(`permit.${CARD}`), 'permit');
  for (const no of [undefined, null, 42, '', 'instruction.e1.working', 'permit.', 'permit.not-a-ulid', `permit.${CARD}.x`, 'handed.sg_1', 'mention.c1.p1', 'quiet:money:x'])
    assert.equal(whyOf(no), null, String(no));
  assert.equal(permitOf(`permit.${CARD}`), CARD);
  assert.equal(permitOf('instruction.e1.done'), null);
});

test('THE LINE IS TRUE FOR EACH CAUSE, and a push queued before causes were read says what it always said', () => {
  assert.equal(lineOf('agents', '/agents/S12', 'asks'), 'An agent needs your answer');
  assert.equal(lineOf('agents', '/agents/S12', 'done'), 'An agent finished what you gave it');
  assert.equal(lineOf('agents', '/agents/S12', 'permit'), 'A session is waiting on your OK');
  /* NO CAUSE: the path decides, as before. */
  assert.equal(lineOf('agents', '/decide', null), 'An agent needs your answer');
  assert.equal(lineOf('agents', '/p/agents', null), 'An agent finished what you gave it');
  /* ANOTHER KIND IS NOT TURNED BY A CAUSE'S WORD. */
  assert.equal(lineOf('needs', '/agents/S12', 'permit'), 'Something in your BrainDog needs you');
  assert.equal(lineOf('summary', '/agents/summary/d1', 'done'), 'Your BrainDog summary is ready');
});

test('THE CATEGORY: permit for a tool permission, question for one question, asks for a session waiting on his answer, open for the rest', () => {
  assert.equal(categoryOf('/agents/S12', 'permit'), 'permit');
  /* A SESSION THAT WAITS ON HIS ANSWER offers Reply (and its answers, where the phone finds some), in its conversation. */
  assert.equal(categoryOf('/agents/S12', 'asks'), 'asks');
  assert.equal(categoryOf('/p/agents', 'asks'), 'open', 'Reply was offered with no session to send it to');
  assert.equal(categoryOf('/decide/sg_1', 'asks'), 'question', 'an agent’s question in Decide lost Accept and Later');
  assert.equal(categoryOf('/agents/S12', 'done'), 'open');
  assert.equal(categoryOf('/decide/sg_1'), 'question');
  assert.equal(categoryOf('/decide/sg_1/thread'), 'open');
  assert.equal(categoryOf(null), 'open');
});

test('THE RECORD’S NAME BEFORE A PATH HIDES NOTHING: a question and a mention are read on the record’s own path', () => {
  assert.equal(placeOf('/the-studio/decide/sg_1', 'the-studio'), '/decide/sg_1');
  assert.equal(placeOf('/decide/sg_1', 'the-studio'), '/decide/sg_1');
  assert.equal(placeOf('/the-studio-two/decide/sg_1', 'the-studio'), '/the-studio-two/decide/sg_1');
  assert.equal(placeOf(null, 'the-studio'), null);
  const question = apnsPayload({ open: '/the-studio/decide/sg_1', kind: 'needs', record: 'the-studio' });
  assert.equal((question.aps as { category: string }).category, 'question');
  assert.equal(question.open, '/the-studio/decide/sg_1', 'the path a tap opens was changed');
  const mention = apnsPayload({ open: '/the-studio/decide/sg_1/thread', kind: 'people', record: 'the-studio' });
  assert.equal((mention.aps as { alert: { body: string } }).alert.body, 'Someone mentioned you in a comment');
  const handed = apnsPayload({ open: '/the-studio/decide/sg_1', kind: 'people', record: 'the-studio' });
  assert.equal((handed.aps as { alert: { body: string } }).alert.body, 'Someone handed you something');
});

test('WHAT APPLE IS HANDED FOR A TOOL PERMISSION: the fixed line, permit, the card, and nothing of the cause', () => {
  const out = apnsPayload({ open: '/the-studio/agents/S12', kind: 'agents', record: 'the-studio', cause: `permit.${CARD}` });
  assert.deepEqual(out, {
    aps: {
      alert: { title: 'BrainDog', body: 'A session is waiting on your OK' },
      sound: 'default',
      category: 'permit',
      'mutable-content': 1,
      'thread-id': 'the-studio',
    },
    open: '/the-studio/agents/S12',
    kind: 'agents',
    why: 'permit',
    permit: CARD,
    record: 'the-studio',
  });
  /* A DONE AND A NEEDS YOU CARRY THEIR WORD AND NO CARD, and no instruction's row reaches Apple. */
  const done = apnsPayload({ open: '/the-studio/agents/S12', kind: 'agents', record: 'the-studio', cause: 'instruction.e_01JROW.done' });
  assert.equal(done.why, 'done');
  assert.equal(done.permit, undefined);
  assert.doesNotMatch(JSON.stringify(done), /e_01JROW|instruction/u);
  /* A CAUSE ON ANOTHER KIND SAYS NOTHING: no word, no card. */
  const other = apnsPayload({ open: '/the-studio/decide/sg_1', kind: 'needs', record: 'the-studio', cause: `permit.${CARD}` });
  assert.equal(other.why, undefined);
  assert.equal(other.permit, undefined);
  assert.equal((other.aps as { category: string }).category, 'question');
});

/** A throwaway APNs key, made in memory: Apple never sees it, the POST is a function. */
async function key(): Promise<Apns> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])) as { privateKey: Apns['key'] };
  return { keyId: 'ABCDEFGHIJ', teamId: 'KLMNOPQRST', key: pair.privateKey };
}

test('A PERMIT LIVES ON APPLE ONLY AS LONG AS ITS ASK IS OPEN; anything else a day', async () => {
  assert.equal(PERMIT_LIVES_S * 1000, PERMIT_OPEN_MS, 'a permit outlives its ask on Apple, or dies before it');
  const apns = await key();
  const heard: Record<string, string>[] = [];
  const send = async (_url: string, headers: Record<string, string>) => (heard.push(headers), { status: 200 });
  await sendApns(apns, send, TOKEN, apnsPayload({ open: '/s/agents/S1', kind: 'agents', record: 's', cause: `permit.${CARD}` }), NOW);
  await sendApns(apns, send, TOKEN, apnsPayload({ open: '/s/agents/S1', kind: 'agents', record: 's', cause: 'instruction.e1.done' }), NOW);
  assert.deepEqual(
    heard.map((h) => Number(h['apns-expiration']) - NOW / 1000),
    [PERMIT_LIVES_S, APNS_LIVES_S],
  );
});

/* ─── end to end: the real record queues, the pump leases, Apple is a function ─── */

const ADA: CallContext = { principal: { kind: 'person', id: 'p_1', level: 'owner' } };
const agent = (client: string): CallContext => ({
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_1', level: 'owner' },
  session: { host: 'kiln-mbp', repo: 'portage', agent: 'claude', client_id: client },
});

async function phone() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock, delivers: ['notify.push'] as never });
  assert.ok((await api.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAD', slug: 'the-studio', name: 'The Studio', tz: 'UTC', locale: 'en', owner: { id: 'p_1', email: 'ada@example.com', name: 'Ada' } } as never)).ok);
  const subscribed = await api.subscribePush({ endpoint: TOKEN }, ADA);
  assert.ok(subscribed.ok, JSON.stringify(subscribed));
  /* THE RECORD'S NAME BEFORE ITS PATH, as `Record$.pushTargetFor` puts it. */
  const target = leasedTarget(async (args) => {
    const out = api.kernel.pushTarget(args) as { ok: boolean; value: PushAddress | null };
    if (!out.ok || !out.value?.open) return out as never;
    return { ok: true, value: { ...out.value, open: `/the-studio${out.value.open}` } };
  });
  const apple: { url: string; body: Record<string, unknown> }[] = [];
  const deliver = makeDeliver({
    from: 'notify@brain.example',
    app: async () => 'https://app.brain.example/the-studio',
    apns: { key: await key(), send: async (url, _headers, body) => (apple.push({ url, body: JSON.parse(body) as Record<string, unknown> }), { status: 200 }), target },
  });
  const record: Leasable = {
    lease: async (n = 10) => api.kernel.leaseOutbox(delivers({ APNS_KEY_ID: 'x', APNS_TEAM_ID: 'y', APNS_KEY: 'z' }), n),
    ack: async (done) => void api.kernel.ackOutbox(done),
  };
  const run = async (ctx: CallContext): Promise<string> => {
    const out = (await api.attach({ source: 'startup', doing: 'Working' }, ctx)) as { ok: boolean; value: { spoken: string } };
    assert.ok(out.ok, JSON.stringify(out));
    return out.value.spoken;
  };
  return { api, sql, clock, apple, run, send: () => pump(record, deliver) };
}

test('END TO END: Done, Needs you and a tool permission each reach Apple opening the session, with a true line', async () => {
  const p = await phone();
  /* AN INSTRUCTION ANSWERED DONE, then one answered NEEDS YOU, by two sessions. */
  for (const [client, state] of [
    ['c-done', 'done'],
    ['c-needs', 'needs_you'],
  ] as const) {
    const ctx = agent(client);
    const spoken = await p.run(ctx);
    const told = (await p.api.instruct({ said: 'Ship the invoice export', to_run: spoken }, ADA)) as { ok: boolean; value: { id: string } };
    assert.ok(told.ok, JSON.stringify(told));
    assert.ok((await p.api.instructionsMine({ take: told.value.id }, agent(client))).ok);
    assert.ok((await p.api.instructionsMine({ reply: told.value.id, said: 'Shipped it behind a flag', state }, agent(client))).ok);
  }
  /* AND A SESSION HELD ON A TOOL. */
  const held = agent('c-permit');
  const heldRun = await p.run(held);
  const asked = (await p.api.permitAsk({ tool: 'Bash', label: 'Run make release', key: 'a1b2c3d4e5f60718293a4b5c6d7e8f90', always: true }, held)) as { ok: boolean; value: { id: string } };
  assert.ok(asked.ok, JSON.stringify(asked));

  const pass = await p.send();
  assert.equal(pass.failed, 0, JSON.stringify(pass));
  assert.equal(p.apple.length, 3);
  const said = p.apple.map((a) => ({
    open: a.body.open,
    body: (a.body.aps as { alert: { body: string } }).alert.body,
    category: (a.body.aps as { category: string }).category,
    why: a.body.why,
    permit: a.body.permit,
  }));
  assert.deepEqual(said, [
    { open: '/the-studio/agents/S1', body: 'An agent finished what you gave it', category: 'open', why: 'done', permit: undefined },
    { open: '/the-studio/agents/S2', body: 'An agent needs your answer', category: 'asks', why: 'asks', permit: undefined },
    { open: `/the-studio/agents/${heldRun}`, body: 'A session is waiting on your OK', category: 'permit', why: 'permit', permit: asked.value.id },
  ]);
  /* NONE OF THE WORDS ANYBODY SAID, no tool, no label, no project. */
  assert.doesNotMatch(JSON.stringify(p.apple), /invoice|Shipped|flag|Bash|make release|portage|kiln/u);
  p.sql.close();
});

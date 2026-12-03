/**
 * What Apple is handed for the iPhone's Live Activity (`src/apns.ts`, `liveactivity`): a message's step and its times.
 *
 * WHAT IS HELD: an activity's token is read as the app registered it and goes under the app's live-activity topic; a move
 * is read field by field, so nothing beside the session's handle, the step and the times reaches Apple; an update, an end
 * that stays an hour once answered, and an end that goes at once when the message was taken back; Delivered and Read go
 * at Apple's low priority and the answer at once; a dead token is said gone; and, end to end over the real record, a
 * message he sent moves its activity Delivered, Read and Answered while his phone alone is rung for the answer, and no
 * word anybody said or name reaches Apple.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext } from '@braindog/record';

import { fixedClock, openSqlite } from '../../../packages/kernel/test/sqlite.ts';
import { LIVE_DISMISS_S, apnsLiveAddress, isApns, isApnsLive, liveMoveIn, livePayload, sendApnsLive, type Apns, type LiveMove } from '../src/apns.ts';
import { delivers, leasedTarget, makeDeliver, type PushAddress } from '../src/deliver.ts';
import { pump, type Leasable } from '../src/pump.ts';

const NOW = Date.UTC(2026, 9, 24, 12);
const S = Math.floor(NOW / 1000);
const HEX = 'c4'.repeat(40);
const LIVE = `apnslive://sandbox/dog.brain.app/S12/IN34/${HEX}`;
const PHONE = `apns://sandbox/dog.brain.app/${'ab'.repeat(32)}`;

async function key(): Promise<Apns> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  return { keyId: 'ABC123DEFG', teamId: 'TEAM123456', key: pair.privateKey };
}

test('AN ACTIVITY’S TOKEN IS ITS OWN ADDRESS, under the app’s live-activity topic, never a phone’s', () => {
  assert.equal(isApnsLive(LIVE), true);
  assert.equal(isApns(LIVE), false, 'an activity’s token was read as a phone’s');
  assert.equal(isApnsLive(PHONE), false);
  assert.deepEqual(apnsLiveAddress(LIVE), { host: 'https://api.sandbox.push.apple.com', topic: 'dog.brain.app.push-type.liveactivity', token: HEX });
  assert.equal(apnsLiveAddress(LIVE.replace('sandbox', 'production'))?.host, 'https://api.push.apple.com');
  assert.equal(apnsLiveAddress(PHONE), null);
  assert.equal(apnsLiveAddress(`apnslive://sandbox/dog.brain.app/S12/${HEX}`), null);
});

test('A MOVE IS READ FIELD BY FIELD: the handle, the step, the times and the end, and nothing that rides beside them', () => {
  const move = { run: 'S12', state: 'read', sent: S, delivered: S + 4, read: S + 30, answered: null, end: false };
  assert.deepEqual(liveMoveIn({ ...move, said: 'Ship it', name: 'Release notes', project: 'things#2' }), move);
  for (const bad of [
    null,
    'read',
    { ...move, run: 'Release notes' },
    { ...move, state: 'working' },
    { ...move, sent: 'yesterday' },
    { ...move, sent: S + 0.5 },
    { ...move, read: 'soon' },
    { ...move, delivered: -1 },
  ])
    assert.equal(liveMoveIn(bad), null, JSON.stringify(bad));
});

test('WHAT APPLE IS HANDED: an update, an answered end that stays an hour, an unanswered end that goes at once', () => {
  const read: LiveMove = { run: 'S12', state: 'read', sent: S, delivered: S + 4, read: S + 30, answered: null, end: false };
  const update = livePayload(read, NOW + 60_000);
  assert.deepEqual(update, {
    aps: { timestamp: S + 30, event: 'update', 'content-state': { run: 'S12', state: 'read', sent: S, delivered: S + 4, read: S + 30, answered: null } },
  });
  const answered = livePayload({ ...read, state: 'answered', answered: S + 90, end: true }, NOW + 100_000);
  assert.equal((answered.aps as { event: string }).event, 'end');
  assert.equal((answered.aps as { timestamp: number }).timestamp, S + 90);
  assert.equal((answered.aps as { 'dismissal-date': number })['dismissal-date'], S + 100 + LIVE_DISMISS_S);
  const withdrawn = livePayload({ ...read, state: 'sent', delivered: null, read: null, end: true }, NOW + 200_000);
  assert.equal((withdrawn.aps as { 'dismissal-date': number })['dismissal-date'], S + 200);
  assert.equal((withdrawn.aps as { timestamp: number }).timestamp, S + 200, 'an end stamped before the step it ends was dropped by Apple');
  assert.equal(JSON.stringify(update).includes('alert'), false, 'an activity’s move carried an alert');
});

test('THE HEADERS: liveactivity under the live topic, the answer at once and the steps before it at low priority; a dead token is gone', async () => {
  const apns = await key();
  const sent: { url: string; headers: Record<string, string> }[] = [];
  let status = 200;
  const send = async (url: string, headers: Record<string, string>) => (sent.push({ url, headers }), { status, ...(status === 410 ? { reason: 'Unregistered' } : {}) });
  const read: LiveMove = { run: 'S12', state: 'read', sent: S, delivered: S + 4, read: S + 30, answered: null, end: false };
  assert.equal(await sendApnsLive(apns, send, LIVE, livePayload(read, NOW), NOW), 'sent');
  assert.equal(await sendApnsLive(apns, send, LIVE, livePayload({ ...read, state: 'answered', answered: S + 60, end: true }, NOW), NOW), 'sent');
  assert.equal(sent[0]!.url, `https://api.sandbox.push.apple.com/3/device/${HEX}`);
  assert.equal(sent[0]!.headers['apns-push-type'], 'liveactivity');
  assert.equal(sent[0]!.headers['apns-topic'], 'dog.brain.app.push-type.liveactivity');
  assert.deepEqual(
    sent.map((s) => s.headers['apns-priority']),
    ['5', '10'],
  );
  assert.match(sent[0]!.headers.authorization!, /^bearer [\w-]+\.[\w-]+\.[\w-]+$/u);
  status = 410;
  assert.equal(await sendApnsLive(apns, send, LIVE, livePayload(read, NOW), NOW), 'gone');
  status = 500;
  await assert.rejects(sendApnsLive(apns, send, LIVE, livePayload(read, NOW), NOW), /Apple answered 500/u);
  await assert.rejects(sendApnsLive(apns, send, PHONE, livePayload(read, NOW), NOW), /not one/u);
});

/* ─── end to end: the real record queues, the pump leases, Apple is a function ─── */

const ADA: CallContext = { principal: { kind: 'person', id: 'p_1', level: 'owner' } };
const agent: CallContext = {
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_1', level: 'owner' },
  session: { host: 'kiln-mbp', repo: 'portage', agent: 'claude', client_id: 'c-live' },
};

test('END TO END: a message he sent moves its activity Delivered, Read and Answered, and his phone alone is rung', async () => {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock, delivers: ['notify.push'] as never });
  assert.ok((await api.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAD', slug: 'the-studio', name: 'The Studio', tz: 'UTC', locale: 'en', owner: { id: 'p_1', email: 'ada@example.com', name: 'Ada' } } as never)).ok);
  assert.ok((await api.subscribePush({ endpoint: PHONE }, ADA)).ok);
  const target = leasedTarget(async (args) => {
    const out = api.kernel.pushTarget(args) as { ok: boolean; value: PushAddress | null };
    if (!out.ok || !out.value?.open) return out as never;
    return { ok: true, value: { ...out.value, open: `/the-studio${out.value.open}` } };
  });
  const apple: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const deliver = makeDeliver({
    from: 'notify@brain.example',
    app: async () => 'https://app.brain.example/the-studio',
    apns: { key: await key(), send: async (url, headers, body) => (apple.push({ url, headers, body: JSON.parse(body) as Record<string, unknown> }), { status: 200 }), target },
  });
  const record: Leasable = {
    lease: async (n = 10) => api.kernel.leaseOutbox(delivers({ APNS_KEY_ID: 'x', APNS_TEAM_ID: 'y', APNS_KEY: 'z' }), n),
    ack: async (done) => void api.kernel.ackOutbox(done),
  };
  const send = async () => {
    const pass = await pump(record, deliver);
    assert.equal(pass.failed, 0, JSON.stringify(pass));
  };

  const run = ((await api.attach({ source: 'startup', doing: 'Working' }, agent)) as { value: { spoken: string } }).value.spoken;
  const told = (await api.instruct({ said: 'Tidy the invoice export', kind: 'tell', to: 'run', to_run: run, when: 'now' }, ADA)) as { ok: boolean; value: { id: string } };
  assert.ok(told.ok, JSON.stringify(told));
  const token = `apnslive://sandbox/dog.brain.app/${run}/${told.value.id}/${HEX}`;
  assert.ok((await api.subscribePush({ endpoint: token }, ADA)).ok);

  clock.advance(4_000);
  assert.ok((await api.pulse({}, agent)).ok);
  await send();
  clock.advance(26_000);
  assert.ok((await api.instructionsMine({ take: told.value.id }, agent)).ok);
  await send();
  clock.advance(60_000);
  assert.ok((await api.instructionsMine({ reply: told.value.id, said: 'Tidied it, two files', state: 'done' }, agent)).ok);
  await send();

  const toActivity = apple.filter((a) => a.headers['apns-push-type'] === 'liveactivity');
  const toPhone = apple.filter((a) => a.headers['apns-push-type'] === 'alert');
  assert.deepEqual(
    toActivity.map((a) => [(a.body.aps as { event: string }).event, (a.body.aps as { 'content-state': { state: string } })['content-state'].state]),
    [
      ['update', 'delivered'],
      ['update', 'read'],
      ['end', 'answered'],
    ],
  );
  assert.ok(toActivity.every((a) => a.url.endsWith(`/3/device/${HEX}`)));
  assert.deepEqual((toActivity[2]!.body.aps as { 'content-state': unknown })['content-state'], {
    run,
    state: 'answered',
    sent: S,
    delivered: S + 4,
    read: S + 30,
    answered: S + 90,
  });
  assert.equal(toPhone.length, 1, 'the answer did not ring his phone, or rang the activity');
  assert.ok(toPhone[0]!.url.endsWith(`/3/device/${'ab'.repeat(32)}`));
  assert.doesNotMatch(JSON.stringify(apple), /invoice|Tidied|two files|portage|kiln|Ada/u);
  sql.close();
});

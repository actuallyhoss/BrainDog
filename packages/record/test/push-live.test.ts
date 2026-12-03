/**
 * The iPhone's Live Activity for a message he sent a session: the record keeps the activity's token beside his phones
 * (`subscribePush`, `push_sub`) and sends it the message's steps as they move (`followLive`). Every word here is made up.
 *
 * WHAT IS HELD: a token follows a message of his to that session and no other; it never rings as a phone does (a test
 * push, a finished instruction's push and every other picker pass it over) and never pushes a phone out of the ten kept;
 * one activity follows one message; each step, Delivered, Read and Answered, is queued once, in order, content-free (the
 * session's handle, the step and the times, never a word said or a name), and Sent alone queues nothing; the answer ends
 * it, and so does a message taken back; a token registered after its message moved hears where it is at once; and a row
 * goes after twelve hours, or when its message is gone.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ownersPushSubs, personPushSubs } from '@braindog/kernel';

import { createRecordApi, type CallContext } from '../src/index.ts';
import { LIVE_KEPT_MS, LIVE_SUBS_MOST, PUSH_SUBS_MOST, followLive, liveMoveOf, liveOf, readPushSub, type LiveMove } from '../src/push.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

const MIN = 60_000;
const value = <T>(r: unknown): T => {
  const x = r as { ok: boolean; value: T; refusal?: { code: string; fix: string } };
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value;
};
const refused = (r: unknown): { code: string; fix: string } => {
  const x = r as { ok: boolean; refusal?: { code: string; fix: string } };
  assert.equal(x.ok, false, 'it was not refused');
  return x.refusal!;
};

const owner: CallContext = { principal: { kind: 'person', id: 'p_seed', level: 'owner' } };
const other: CallContext = { principal: { kind: 'person', id: 'p_other', level: 'write' } };
const agent = (client: string): CallContext => ({
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_seed', level: 'owner' },
  session: { host: 'kiln-mbp', repo: 'portage', agent: 'claude', client_id: client },
});

const PHONE = `apns://sandbox/dog.brain.app/${'ab'.repeat(32)}`;
const hex = (n: number): string => n.toString(16).padStart(2, '0').repeat(40);
const live = (run: string, said: string, token = hex(1)): string => `apnslive://sandbox/dog.brain.app/${run}/${said}/${token}`;

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock });
  value(await installSeed(api.kernel));
  sql.exec("INSERT OR REPLACE INTO person (id, email, name) VALUES ('p_seed', 'teo@vance-studio.example', 'Teodor')");
  sql.exec("INSERT OR REPLACE INTO person (id, email, name) VALUES ('p_other', 'ines@vance-studio.example', 'Ines')");
  sql.exec("INSERT OR REPLACE INTO member (person_id, register, level) VALUES ('p_seed', '*', 'owner')");
  sql.exec("INSERT OR REPLACE INTO member (person_id, register, level) VALUES ('p_other', '*', 'write')");
  value(await api.subscribePush({ endpoint: PHONE }, owner));
  clock.advance(MIN);
  const pushes = () =>
    sql.all<{ payload: string }>("SELECT payload FROM outbox WHERE kind = 'notify.push' ORDER BY rowid").map((r) => JSON.parse(r.payload) as Record<string, unknown>);
  const moves = (): LiveMove[] => pushes().flatMap((p) => (p.live ? [p.live as LiveMove] : []));
  const opened = async (ctx: CallContext): Promise<string> => value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, ctx)).spoken;
  const told = async (run: string, said = 'Rename the export button, then stop'): Promise<string> =>
    value<{ id: string }>(await api.instruct({ said, kind: 'tell', to: 'run', to_run: run, when: 'now' }, owner)).id;
  return { api, sql, clock, pushes, moves, opened, told };
}

test('A TOKEN IS READ AS THE APP SENDS IT: the session, the message, the activity, and no keys', () => {
  const at = liveOf(live('S12', 'IN34'));
  assert.deepEqual(at, { run: 'S12', instruction: 'IN34', token: hex(1) });
  assert.ok(readPushSub({ endpoint: live('S12', 'IN34') }).ok);
  assert.equal(refused(readPushSub({ endpoint: live('S12', 'IN34'), keys: { p256dh: 'x', auth: 'y' } })).code, 'FIELD_UNKNOWN');
  for (const bad of [
    'apnslive://sandbox/dog.brain.app/S0/IN34/' + hex(1),
    'apnslive://sandbox/dog.brain.app/S12/IN/' + hex(1),
    'apnslive://sandbox/dog.brain.app/S12/IN34/' + 'ab'.repeat(10),
    'apnslive://staging/dog.brain.app/S12/IN34/' + hex(1),
    'apnslive://sandbox/dog.brain.app/IN34/' + hex(1),
  ]) {
    assert.equal(liveOf(bad), null, bad);
    assert.equal(refused(readPushSub({ endpoint: bad })).code, 'VALUE_MALFORMED', bad);
  }
});

test('A TOKEN FOLLOWS A MESSAGE OF HIS TO THAT SESSION, and no other: anything else is a message that is not there', async () => {
  const r = await record();
  const run = await r.opened(agent('c-own'));
  const second = await r.opened(agent('c-own-2'));
  const said = await r.told(run);
  assert.equal(refused(await r.api.subscribePush({ endpoint: live(second, said) }, owner)).code, 'ROW_UNKNOWN', 'a token followed a message to another session');
  assert.equal(refused(await r.api.subscribePush({ endpoint: live(run, 'IN999') }, owner)).code, 'ROW_UNKNOWN');
  assert.equal(refused(await r.api.subscribePush({ endpoint: live(run, said) }, other)).code, 'ROW_UNKNOWN', 'a colleague followed his message');
  value(await r.api.subscribePush({ endpoint: live(run, said) }, owner));
  r.sql.close();
});

test('IT NEVER RINGS: a finished message rings his phone and not the activity, and a test push passes it over', async () => {
  const r = await record();
  const ctx = agent('c-ring');
  const run = await r.opened(ctx);
  const said = await r.told(run);
  value(await r.api.subscribePush({ endpoint: live(run, said) }, owner));
  const phone = r.sql.one<{ id: string }>('SELECT id FROM push_sub WHERE endpoint = ?', PHONE)!.id;
  assert.deepEqual(ownersPushSubs(r.sql, 'agents'), [phone], 'an activity’s token was picked to ring');
  assert.deepEqual(ownersPushSubs(r.sql), [phone]);
  assert.deepEqual(personPushSubs(r.sql, 'p_seed', 'people'), [phone], 'an activity’s token was picked to ring for a colleague’s doing');
  value(await r.api.instructionsMine({ take: said }, ctx));
  value(await r.api.instructionsMine({ reply: said, said: 'Renamed it to Download', state: 'done' }, ctx));
  const rang = r.pushes().filter((p) => p.cause !== undefined);
  assert.equal(rang.length, 1);
  assert.deepEqual(rang[0]!.sub, { id: phone });
  const tested = value<{ devices: number }>(await r.api.pushTest(undefined, owner));
  assert.equal(tested.devices, 1, 'a test push counted the activity as a device');
  r.sql.close();
});

test('EACH STEP ONCE, IN ORDER, CONTENT-FREE: Delivered, Read, then Answered, which ends it', async () => {
  const r = await record();
  const ctx = agent('c-steps');
  const run = await r.opened(ctx);
  const said = await r.told(run, 'Draft the release note for the Quarry update');
  value(await r.api.subscribePush({ endpoint: live(run, said) }, owner));
  assert.equal(r.moves().length, 0, 'Sent alone was pushed: the activity starts at Sent on the phone');

  /* DELIVERED: the session's bridge takes it on a pulse. A second pulse moves nothing. */
  r.clock.advance(5_000);
  value(await r.api.pulse({}, ctx));
  r.clock.advance(15_000);
  value(await r.api.pulse({}, ctx));
  assert.deepEqual(
    r.moves().map((m) => m.state),
    ['delivered'],
  );
  /* READ: the session takes it. */
  r.clock.advance(20_000);
  value(await r.api.instructionsMine({ take: said }, ctx));
  /* ANSWERED: its reply, which ends the activity. */
  r.clock.advance(60_000);
  value(await r.api.instructionsMine({ reply: said, said: 'Drafted it under Notes', state: 'done' }, ctx));
  /* AND ANY WRITE AFTER IT MOVES NOTHING MORE. */
  value(await r.api.pulse({}, ctx));
  const moves = r.moves();
  assert.deepEqual(
    moves.map((m) => [m.state, m.end]),
    [
      ['delivered', false],
      ['read', false],
      ['answered', true],
    ],
  );
  const last = moves.at(-1)!;
  assert.equal(last.run, run);
  assert.ok(last.sent <= last.delivered! && last.delivered! <= last.read! && last.read! <= last.answered!, JSON.stringify(last));
  assert.equal(last.answered, Math.floor((NOW + MIN + 5_000 + 15_000 + 20_000 + 60_000) / 1000));
  /* WHAT THE OUTBOX CARRIES FOR AN ACTIVITY: its row's id and the move, and none of the words or names. */
  for (const p of r.pushes().filter((x) => x.live)) {
    assert.deepEqual(Object.keys(p).sort(), ['live', 'sub']);
    assert.deepEqual(Object.keys(p.live as object).sort(), ['answered', 'delivered', 'end', 'read', 'run', 'sent', 'state']);
  }
  assert.doesNotMatch(JSON.stringify(r.pushes()), /Draft|release|Quarry|Notes|portage|kiln|Teodor/u);
  r.sql.close();
});

test('A TOKEN THAT COMES LATE HEARS WHERE ITS MESSAGE IS AT ONCE, and a message taken back ends its activity', async () => {
  const r = await record();
  const ctx = agent('c-late');
  const run = await r.opened(ctx);
  const said = await r.told(run);
  value(await r.api.pulse({}, ctx));
  r.clock.advance(3_000);
  value(await r.api.subscribePush({ endpoint: live(run, said) }, owner));
  assert.deepEqual(
    r.moves().map((m) => m.state),
    ['delivered'],
  );

  /* TAKEN BACK BEFORE IT WAS READ: the activity ends where it stood. */
  const again = await r.told(run, 'Then check the footer');
  value(await r.api.subscribePush({ endpoint: live(run, again, hex(2)) }, owner));
  value(await r.api.withdrawInstruction({ id: again }, owner));
  const ended = r.moves().at(-1)!;
  assert.equal(ended.end, true);
  assert.equal(ended.answered, null);
  r.sql.close();
});

test('ONE ACTIVITY FOLLOWS ONE MESSAGE, and activities never push his phones out of the ten kept', async () => {
  const r = await record();
  const run = await r.opened(agent('c-trim'));
  const first = await r.told(run);
  const second = await r.told(run, 'And the header');
  value(await r.api.subscribePush({ endpoint: live(run, first) }, owner));
  value(await r.api.subscribePush({ endpoint: live(run, second) }, owner));
  const rows = () => r.sql.all<{ endpoint: string }>("SELECT endpoint FROM push_sub WHERE endpoint LIKE 'apnslive://%' ORDER BY created_at, id").map((x) => x.endpoint);
  assert.deepEqual(rows(), [live(run, second)], 'one activity followed two messages');

  const keys = { p256dh: Buffer.from([4, ...Array.from({ length: 64 }, (_, n) => n)]).toString('base64url'), auth: Buffer.alloc(16, 7).toString('base64url') };
  for (let n = 0; n < PUSH_SUBS_MOST + 3; n++) {
    r.clock.advance(1_000);
    value(await r.api.subscribePush({ endpoint: `https://fcm.googleapis.com/fcm/send/device-${String(n)}`, keys }, owner));
  }
  for (let n = 0; n < LIVE_SUBS_MOST + 3; n++) {
    r.clock.advance(1_000);
    const id = await r.told(run, `Step ${String(n)}`);
    value(await r.api.subscribePush({ endpoint: live(run, id, hex(10 + n)) }, owner));
  }
  const phones = r.sql.one<{ n: number }>("SELECT count(*) AS n FROM push_sub WHERE endpoint NOT LIKE 'apnslive://%'")!.n;
  assert.equal(Number(phones), PUSH_SUBS_MOST);
  assert.equal(rows().length, LIVE_SUBS_MOST);
  r.sql.close();
});

test('A ROW GOES AFTER TWELVE HOURS, and when its message is gone; the same token sent again changes nothing', async () => {
  const r = await record();
  const ctx = agent('c-old');
  const run = await r.opened(ctx);
  const said = await r.told(run);
  value(await r.api.subscribePush({ endpoint: live(run, said) }, owner));
  value(await r.api.pulse({}, ctx));
  /* SENT AGAIN, as the app does at each launch: still one row, and the step already sent is not sent again. */
  value(await r.api.subscribePush({ endpoint: live(run, said) }, owner));
  assert.equal(r.moves().length, 1);
  r.clock.advance(LIVE_KEPT_MS);
  value(await r.api.pulse({}, ctx));
  assert.equal(r.sql.one<{ n: number }>("SELECT count(*) AS n FROM push_sub WHERE endpoint LIKE 'apnslive://%'")!.n, 0);

  const deps = { sql: r.sql, outbox: () => assert.fail('a gone message was followed'), nowMs: r.clock.now() };
  r.sql.exec("INSERT INTO push_sub (id, person_id, endpoint, p256dh, auth, created_at) VALUES ('ps_gone', 'p_seed', ?, '', '', ?)", live(run, 'IN777'), new Date(r.clock.now()).toISOString());
  assert.equal(followLive({ ...deps, instruction: () => null }), 0);
  assert.equal(r.sql.one('SELECT 1 AS y FROM push_sub WHERE id = ?', 'ps_gone'), undefined);
  r.sql.close();
});

test('A STEP IS READ AS THE WEB READS IT: Read is the take where nothing saw it first, Delivered is Read where no bridge took it', () => {
  const at = '2026-10-24T12:00:00.000Z';
  const base = { at, state: 'sent' as const, delivered_at: null, seen_at: null, taken_at: null, replied_at: null };
  assert.equal(liveMoveOf(base, 'S1').state, 'sent');
  const taken = liveMoveOf({ ...base, state: 'working', taken_at: '2026-10-24T12:01:00.000Z' }, 'S1');
  assert.equal(taken.state, 'read');
  assert.equal(taken.delivered, taken.read);
  const expired = liveMoveOf({ ...base, state: 'expired' }, 'S1');
  assert.deepEqual([expired.state, expired.end], ['sent', true]);
  const declined = liveMoveOf({ ...base, state: 'declined', taken_at: at, replied_at: '2026-10-24T12:03:00.000Z' }, 'S1');
  assert.deepEqual([declined.state, declined.end], ['answered', true]);
});

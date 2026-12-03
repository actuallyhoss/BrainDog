/**
 * A push when a session waits on his OK for a tool (`permitAsk` -> `tellPermit`). Every word here is made up.
 *
 * WHAT IS HELD: an ask rings his phones once per card, content-free (a phone id, the card's handle, the conversation's
 * path and the `agents` kind, never the tool or its label); the same ask again while the card waits rings nothing more,
 * and an ask after the card was answered or let go is a new card and rings; the run's settings row decides as it does for
 * Needs you (off rings nothing, the Needs you list only rings nothing, `told` and `long` ring); quiet hours hold it and
 * queue nothing; his `agents` switch holds it and another kind's does not; a record with no phone, and a member's agent,
 * queue nothing; and the hook's answer is the same whatever the push did.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_PROFILE, type Profile } from '@braindog/kernel';

import { createRecordApi, type CallContext } from '../src/index.ts';
import { permitCause, tellPermit } from '../src/push.ts';
import type { PermitAsked, PermitOpen } from '../src/methods/permits.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

const MIN = 60_000;
const value = <T>(r: unknown): T => {
  const x = r as { ok: boolean; value: T; refusal?: { code: string; fix: string } };
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value;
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

const KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const OTHER = 'b1b2c3d4e5f60718293a4b5c6d7e8f90';
const ask = { tool: 'Bash', label: 'Run pnpm deploy-preview', key: KEY, always: true };

async function record(opts: { phone?: boolean } = {}) {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock });
  value(await installSeed(api.kernel));
  sql.exec("INSERT OR REPLACE INTO person (id, email, name) VALUES ('p_seed', 'teo@vance-studio.example', 'Teodor')");
  sql.exec("INSERT OR REPLACE INTO member (person_id, register, level) VALUES ('p_seed', '*', 'owner')");
  if (opts.phone !== false)
    sql.exec("INSERT INTO push_sub (id, person_id, endpoint, p256dh, auth, created_at) VALUES ('ps_1', 'p_seed', 'https://fcm.googleapis.com/fcm/send/seed', 'k', 'a', ?)", new Date(NOW).toISOString());
  clock.advance(MIN);
  const pushes = () =>
    sql.all<{ payload: string }>("SELECT payload FROM outbox WHERE kind = 'notify.push' ORDER BY rowid").map((r) => JSON.parse(r.payload) as Record<string, unknown>);
  const opened = async (ctx: CallContext): Promise<string> => value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, ctx)).spoken;
  return { api, sql, clock, pushes, opened };
}

test('AN ASK RINGS ONCE, content-free, and opens that session’s conversation', async () => {
  const r = await record();
  const a = agent('c-one');
  const run = await r.opened(a);
  const asked = value<PermitAsked>(await r.api.permitAsk(ask, a));
  assert.equal(asked.run, run, 'the hook was answered differently because of the push');
  const out = r.pushes();
  assert.equal(out.length, 1);
  assert.deepEqual(Object.keys(out[0]!).sort(), ['cause', 'kind', 'open', 'sub']);
  assert.deepEqual(out[0]!.sub, { id: 'ps_1' });
  assert.equal(out[0]!.kind, 'agents');
  assert.equal(out[0]!.open, `/agents/${run}`);
  /* THE CAUSE IS THE CARD'S NAME, the one `permitsOpen` hands Needs you and `permitDecide` takes back. */
  const card = value<{ open: PermitOpen[] }>(await r.api.permitsOpen({}, owner)).open[0]!;
  assert.equal(card.key, asked.id);
  assert.equal(out[0]!.cause, permitCause(card.key));
  const all = JSON.stringify(r.sql.all("SELECT payload FROM outbox WHERE kind = 'notify.push'"));
  assert.doesNotMatch(all, /Bash|pnpm|deploy-preview|portage|kiln/u, 'the tool, its label or the session reached the outbox');
  r.sql.close();
});

test('THE SAME ASK AGAIN WHILE ITS CARD WAITS RINGS NOTHING; another ask, or another session, rings', async () => {
  const r = await record();
  const a = agent('c-twice');
  await r.opened(a);
  value(await r.api.permitAsk(ask, a));
  r.clock.advance(1_000);
  value(await r.api.permitAsk(ask, a));
  assert.equal(r.pushes().length, 1, 'one card rang twice');
  value(await r.api.permitAsk({ ...ask, key: OTHER, label: 'Run pnpm lint' }, a));
  assert.equal(r.pushes().length, 2, 'a second card in the same session did not ring');
  const b = agent('c-other');
  await r.opened(b);
  value(await r.api.permitAsk(ask, b));
  assert.equal(r.pushes().length, 3, 'the same ask from another session is its own card, and did not ring');
  assert.equal(new Set(r.pushes().map((p) => p.cause)).size, 3);
  r.sql.close();
});

test('AN ASK AFTER HIS ANSWER, OR AFTER THE HOOK LET GO, IS A NEW CARD AND RINGS', async () => {
  const r = await record();
  const a = agent('c-again');
  await r.opened(a);
  const first = value<PermitAsked>(await r.api.permitAsk(ask, a));
  value(await r.api.permitDecide({ key: first.id!, answer: 'once' }, owner));
  r.clock.advance(5_000);
  const second = value<PermitAsked>(await r.api.permitAsk(ask, a));
  assert.equal(r.pushes().length, 2);
  value(await r.api.permitGone({ id: second.id }, a));
  r.clock.advance(5_000);
  const third = value<PermitAsked>(await r.api.permitAsk(ask, a));
  assert.deepEqual(
    r.pushes().map((p) => p.cause),
    [first.id, second.id, third.id].map((id) => permitCause(id!)),
  );
  r.sql.close();
});

test('THE RUN’S SETTINGS ROW DECIDES, as for Needs you: off and the Needs you list ring nothing, told and long ring', async () => {
  const off = await record();
  value(await off.api.setAgentProfile({ name: 'Claude Code', match: { kind: 'claude' }, notify: { on: 'off', by: 'push' } }, owner));
  const a = agent('c-off');
  await off.opened(a);
  const asked = value<PermitAsked>(await off.api.permitAsk(ask, a));
  assert.ok(asked.id, 'an ask with its push off was not kept');
  assert.equal(off.pushes().length, 0, 'a push rang with On finish off');
  off.sql.close();

  const list = await record();
  value(await list.api.setAgentProfile({ name: 'Claude Code', match: { kind: 'claude' }, notify: { on: 'told', by: 'needs_you' } }, owner));
  await list.opened(agent('c-list'));
  value(await list.api.permitAsk(ask, agent('c-list')));
  assert.equal(list.pushes().length, 0, 'a push rang for a row that says the Needs you list only');
  assert.equal(value<{ open: PermitOpen[] }>(await list.api.permitsOpen({}, owner)).open.length, 1, 'the card left Needs you');
  list.sql.close();

  /* LONG RINGS AT ONCE: a session held on a tool waits on him however short its run. */
  const long = await record();
  value(await long.api.setAgentProfile({ name: 'Claude Code', match: { kind: 'claude' }, notify: { on: 'long', minutes: 30, by: 'push' } }, owner));
  await long.opened(agent('c-long'));
  value(await long.api.permitAsk(ask, agent('c-long')));
  assert.equal(long.pushes().length, 1);
  long.sql.close();
});

test('QUIET HOURS HOLD IT, and nothing is queued to go later', async () => {
  const r = await record();
  const tz = r.api.kernel.identity()?.tz ?? 'UTC';
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(new Date(NOW + MIN))) % 24;
  const pad = (h: number): string => `${String((h + 24) % 24).padStart(2, '0')}:00`;
  const row = value<{ id: string }>(await r.api.setAgentProfile({ name: 'Claude Code', match: { kind: 'claude' }, quiet: { from: pad(hour - 1), to: pad(hour + 2) } }, owner));
  const a = agent('c-quiet');
  await r.opened(a);
  value(await r.api.permitAsk(ask, a));
  assert.equal(r.pushes().length, 0, 'a push sounded inside the row\'s quiet hours');
  assert.equal(r.sql.one<{ n: number }>('SELECT count(*) AS n FROM outbox')?.n ?? 0, 0, 'something was queued to go later');
  /* THE SAME CARD, ASKED AGAIN ONCE THE HOURS ARE OVER, RINGS: it was never told. */
  value(await r.api.setAgentProfile({ id: row.id, quiet: { from: pad(hour + 3), to: pad(hour + 5) } }, owner));
  value(await r.api.permitAsk(ask, a));
  assert.equal(r.pushes().length, 1);
  r.sql.close();
});

test('HIS AGENTS SWITCH HOLDS IT, and another kind switched off does not', async () => {
  const r = await record();
  value(await r.api.setPref({ key: 'push.off', value: ['needs', 'people'] }, owner));
  const a = agent('c-kinds');
  await r.opened(a);
  value(await r.api.permitAsk(ask, a));
  assert.equal(r.pushes().length, 1, 'turning other kinds off held a permit\'s push');
  value(await r.api.setPref({ key: 'push.off', value: ['agents'] }, owner));
  value(await r.api.permitAsk({ ...ask, key: OTHER }, a));
  assert.equal(r.pushes().length, 1, 'a push rang with the agents kind off');
  r.sql.close();
});

test('A RECORD WITH NO PHONE, AND A MEMBER’S AGENT, QUEUE NOTHING', async () => {
  const r = await record({ phone: false });
  const a = agent('c-nophone');
  await r.opened(a);
  assert.ok(value<PermitAsked>(await r.api.permitAsk(ask, a)).id);
  assert.equal(r.pushes().length, 0);
  r.sql.close();

  const s = await record();
  const m = memberAgent('c-member');
  await s.api.attach({ source: 'startup', doing: 'Working' }, m);
  assert.deepEqual(value<PermitAsked>(await s.api.permitAsk(ask, m)), { id: null, run: null });
  assert.equal(s.pushes().length, 0);
  s.sql.close();
});

/** A stand-in for the two reads a push makes: the outbox's told count and the owners' phones. */
function fake(subs: string[]) {
  const queued: { cause: string; open: string }[] = [];
  const sql = {
    one: (q: string, ...a: unknown[]) => (q.includes('FROM outbox') ? { n: queued.filter((p) => p.cause === a[0]).length } : null),
    all: () => subs.map((id) => ({ id })),
  };
  const deps = { sql: sql as never, outbox: (_k: 'notify.push', p: unknown) => void queued.push(p as { cause: string; open: string }), nowMs: Date.UTC(2026, 9, 21, 12), tz: 'UTC' };
  return { deps, queued };
}
const quietless: Profile = { ...DEFAULT_PROFILE, quiet: null };

test('tellPermit: once per card, the reason it did not ring, and the conversation it opens', () => {
  const { deps, queued } = fake(['ps_1', 'ps_2']);
  const card = { card: '01JZ8QK3F7R2M9V4XN6TCB5HAD', run: 'S12' };
  assert.equal(tellPermit(deps, card, quietless), 'sent');
  assert.equal(queued.length, 2, 'one row per phone');
  assert.equal(tellPermit(deps, card, quietless), 'told');
  assert.equal(tellPermit(deps, { ...card, card: '01JZ8QK3F7R2M9V4XN6TCB5HAE' }, { ...quietless, notify: { on: 'off', by: 'push' } }), 'off');
  assert.equal(tellPermit(deps, { ...card, card: '01JZ8QK3F7R2M9V4XN6TCB5HAE' }, { ...quietless, notify: { on: 'told', by: 'needs_you' } }), 'not_pushed');
  assert.equal(tellPermit(fake([]).deps, card, quietless), 'no_phone');
  assert.deepEqual([...new Set(queued.map((p) => p.open))], ['/agents/S12']);
  assert.equal(queued[0]!.cause, 'permit.01JZ8QK3F7R2M9V4XN6TCB5HAD');
});

/**
 * Claude Duet in the kernel (migration 50, `src/duet.ts`, `src/instruction.ts`): its checks and cadence, its one run a
 * day that a Claude call on the same key never joins, its settings row, the lease that sends an instruction back, the
 * pass-on by handle, and the trail.
 *
 * On the real kernel and `node:sqlite`, through the kernel's own methods, as the record's will call them.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CADENCE_DEFAULT_MS,
  CHECK_GAP_MS,
  DUET_PROFILE_ID,
  cadenceOf,
  checkSaid,
  dayStartIn,
  duetSaid,
  heardCall,
  leaseMsOf,
  openRecord,
  type Declaration,
  type Instr,
  type WriteContext,
} from '../src/index.ts';
import { fixedClock, openSqlite } from './sqlite.ts';

const NOW = Date.UTC(2026, 11, 11, 9);
const MIN = 60_000;
const HOUR = 60 * MIN;

const TASKS: Declaration = {
  id: 'register.tasks',
  kind: 'register',
  body: { id: 'tasks', name: 'Tasks', title: 'what', fields: [{ id: 'what', type: 'text', required: true }] },
};

const OWNER: WriteContext = { actor: 'p_owner', principal: { kind: 'person' } };
const duet = (token = 't_chat'): WriteContext => ({ actor: 'agent:duet', principal: { kind: 'token', token }, session: { agent: 'duet' } });
const chat = (token = 't_chat'): WriteContext => ({ actor: 'agent:other', principal: { kind: 'token', token }, session: { client: 'claude-ai' } });
const code = (token = 't_code'): WriteContext => ({ actor: 'agent:claude', principal: { kind: 'token', token }, session: { agent: 'claude', client_id: 'one', repo: 'site' } });

const value = <T>(r: unknown): T => {
  const x = r as { ok: boolean; value: T; refusal?: { code: string; fix: string } };
  assert.ok(x.ok, x.refusal ? `${x.refusal.code}: ${x.refusal.fix}` : JSON.stringify(r));
  return x.value;
};
const refusal = (r: unknown): { code: string } => {
  const x = r as { ok: boolean; refusal?: { code: string } };
  assert.equal(x.ok, false, 'the call went through');
  return x.refusal!;
};

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const k = await openRecord(sql, clock);
  value(await k.install([TASKS]));
  for (const id of ['t_chat', 't_code', 't_other'])
    sql.exec("INSERT INTO token (id, person_id, hash, scope, created_at) VALUES (?, 'p_owner', ?, 'write', '2026-12-01T00:00:00.000Z')", id, `h_${id}`);
  /** The run a writer's call is, found or opened: its spoken name. */
  const runOf = (w: WriteContext): string => value<{ spoken: string }>(k.runFor(w, 'opened: test')).spoken;
  return { sql, clock, k, runOf };
}

/* ── the pure part ───────────────────────────────────────────────────────── */

test('DUET IS SAID BY ITS CLAIM OR ITS APP, and nothing else', () => {
  assert.equal(duetSaid({ agent: 'duet' }), true);
  assert.equal(duetSaid({ client: 'Claude-Duet/1.0' }), true);
  assert.equal(duetSaid({ client: 'claude-ai' }), false);
  assert.equal(duetSaid({ agent: 'claude' }), false);
  assert.equal(duetSaid(undefined), false);
});

test('A CHECK BEGINS AFTER A GAP: calls inside twenty minutes join the newest, its size and kind kept', () => {
  let { checks, began } = heardCall([], NOW, { kind: 'Morning brief' });
  assert.equal(began, true);
  ({ checks, began } = heardCall(checks, NOW + 5 * MIN, { chars: 400 }));
  assert.equal(began, false);
  assert.deepEqual([checks.length, checks[0]!.kind, checks[0]!.chars, checks[0]!.calls], [1, 'Morning brief', 400, 1]);
  ({ checks, began } = heardCall(checks, NOW + 5 * MIN + CHECK_GAP_MS, { chars: 40 }));
  assert.equal(began, true);
  assert.deepEqual([checks.length, checks[1]!.kind], [2, 'Check']);
  assert.equal(checkSaid(checks[0]!, 0).read_tokens, 100);
});

test('ITS CADENCE IS LEARNED FROM THE GAPS, a night left out, and the default until two gaps are known', () => {
  const at = (h: number): string => new Date(NOW + h * HOUR).toISOString();
  assert.equal(cadenceOf([]), CADENCE_DEFAULT_MS);
  assert.equal(cadenceOf([at(0), at(2)]), CADENCE_DEFAULT_MS);
  assert.equal(cadenceOf([at(0), at(2), at(4), at(20)]), 2 * HOUR);
  assert.equal(leaseMsOf(2 * HOUR), 4 * HOUR);
});

test('TODAY BEGINS AT MIDNIGHT IN THE RECORD’S ZONE', () => {
  const noonUtc = Date.UTC(2026, 11, 11, 12);
  assert.equal(dayStartIn(noonUtc, 'UTC'), '2026-12-11T00:00:00.000Z');
  assert.equal(dayStartIn(noonUtc, 'Africa/Cairo'), '2026-12-10T22:00:00.000Z');
  assert.equal(dayStartIn(noonUtc, 'Not/AZone'), '2026-12-11T00:00:00.000Z');
});

/* ── one run a day ───────────────────────────────────────────────────────── */

test('ONE RUN A DAY: Duet’s later call joins it, a Claude chat on the same key never does, and its row is seated', async () => {
  const { k, sql, clock, runOf } = await record();
  const morning = runOf(duet());
  assert.equal(k.get(morning)?.fields.agent, 'duet');
  assert.equal(k.agentProfiles().some((p) => p.id === DUET_PROFILE_ID && p.name === 'Claude Duet' && p.ceiling === 'propose'), true);
  clock.advance(3 * HOUR);
  assert.equal(runOf(duet()), morning, 'the afternoon check opened a second run');
  const talk = runOf(chat());
  assert.notEqual(talk, morning, 'a chat on the shared key became Duet');
  assert.notEqual(k.get(talk)?.fields.agent, 'duet');
  clock.advance(2 * MIN);
  assert.equal(runOf(duet()), morning, 'Duet joined the chat’s run');
  sql.close();
});

/* ── the lease ───────────────────────────────────────────────────────────── */

test('A LEASE: Duet takes it for two cadences, and unanswered it goes back to waiting with the trail saying so', async () => {
  const { k, sql, clock, runOf } = await record();
  const s = runOf(duet());
  value(k.instruct(OWNER, { said: 'Draft the weekly note', to_agent: 'duet', when: 'now' }));
  const taken = value<Instr>(k.takeInstruction('IN1', s));
  assert.equal(taken.taken_by, s);
  assert.equal(taken.lease_until, new Date(NOW + leaseMsOf(CADENCE_DEFAULT_MS)).toISOString());

  clock.advance(leaseMsOf(CADENCE_DEFAULT_MS) + MIN);
  assert.equal(k.releaseLeases(), 1);
  const back = k.instruction('IN1')!;
  assert.deepEqual([back.state, back.taken_by, back.lease_until], ['seen', null, null]);
  const steps = k.instructionTrail('IN1').map((t) => t.step);
  assert.deepEqual(steps, ['told', 'taken', 'let_go']);
  assert.equal(k.instructionTrail('IN1').at(-1)?.note, 'Claude Duet let it go');
  assert.equal(k.get(s)?.fields.instruction, undefined);
  sql.close();
});

test('NO LEASE FOR A SESSION WITH HOOKS: Claude Code holds what it takes until it answers', async () => {
  const { k, sql, clock, runOf } = await record();
  const s = runOf(code());
  value(k.instruct(OWNER, { said: 'Fix the footer', to_run: s }));
  assert.equal(value<Instr>(k.takeInstruction('IN1', s)).lease_until, null);
  clock.advance(24 * HOUR);
  assert.equal(k.releaseLeases(), 0);
  sql.close();
});

/* ── a later session of the same identity ───────────────────────────────── */

test('THE SAME DUET, A LATER SESSION: the evening’s run answers what the morning’s took', async () => {
  const { k, sql, clock, runOf } = await record();
  const morning = runOf(duet());
  value(k.instruct(OWNER, { said: 'Check the invoices', to_agent: 'duet', when: 'now' }));
  value(k.takeInstruction('IN1', morning));
  clock.advance(14 * HOUR);
  const evening = runOf(duet());
  assert.notEqual(evening, morning);
  const done = value<Instr>(k.replyInstruction('IN1', evening, { said: 'All paid.' }));
  assert.deepEqual([done.state, done.taken_by], ['done', evening]);
  /* AND ANOTHER DUET, on another key, may not. */
  value(k.instruct(OWNER, { said: 'Check the calendar', to_agent: 'duet', when: 'now' }));
  value(k.takeInstruction('IN2', evening));
  const stranger = runOf(duet('t_other'));
  assert.equal(refusal(k.replyInstruction('IN2', stranger, { said: 'Done' })).code, 'FORBIDDEN');
  sql.close();
});

/* ── passed on by its handle ─────────────────────────────────────────────── */

test('PASSED ON: Duet passes it with a note, the first other session to take the handle holds it and answers him', async () => {
  const { k, sql, clock, runOf } = await record();
  const d = runOf(duet());
  value(k.instruct(OWNER, { said: 'Rebuild the sitemap', to_agent: 'duet', when: 'now' }));
  value(k.takeInstruction('IN1', d));
  assert.equal(refusal(k.passInstruction('IN1', runOf(code()), 'mine now')).code, 'FORBIDDEN', 'a session that does not hold it passed it');
  const passed = value<Instr>(k.passInstruction('IN1', d, 'Code part: rebuild the sitemap.'));
  assert.deepEqual([passed.passable, passed.pass_note, passed.taken_by], [true, 'Code part: rebuild the sitemap.', d]);

  clock.advance(10 * MIN);
  const c = runOf(code());
  const held = value<Instr>(k.takeInstruction('IN1', c));
  assert.deepEqual([held.taken_by, held.passed_to, held.passable], [c, c, false]);
  assert.equal(k.get(c)?.fields.started_with, 'IN1');
  assert.equal(k.get(c)?.fields.started_by, d);
  /* THE SECOND TO ASK IS TOLD WHO HAS IT. */
  assert.equal(refusal(k.takeInstruction('IN1', runOf({ ...code('t_other'), session: { agent: 'claude', client_id: 'two', repo: 'site' } }))).code, 'TRANSITION_ILLEGAL');
  const done = value<Instr>(k.replyInstruction('IN1', c, { said: 'Rebuilt and deployed.' }));
  assert.equal(done.state, 'done');
  assert.deepEqual(
    k.instructionTrail('IN1').map((t) => [t.step, t.run]),
    [
      ['told', null],
      ['taken', d],
      ['passed', d],
      ['taken', c],
      ['answered', c],
    ],
  );
  sql.close();
});

/**
 * His message to a Claude Code session that has closed (`methods/restart.ts`). Every word here is made up.
 *
 * WHAT IS HELD: told something, a closed session's run gets one resume job on the machine it ran on, under its
 * profile, and no second while one waits; with no runner heard from that machine, the message says it is held until
 * the machine wakes, in the answer and in the conversation; a runner there that takes it is handed his words as the
 * session would read them, the message is delivered, and the line says it was started again. A message one session
 * sends another starts nothing, and nothing but his message can make the record's resume kind.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext } from '../src/index.ts';
import type { Conversation } from '../src/methods/conversation.ts';
import type { Told } from '../src/methods/instructions.ts';
import { machineWord } from '../src/methods/restart.ts';
import { digest } from '../../kernel/src/declare.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

const MIN = 60_000;
const value = <T>(r: unknown): T => {
  const x = r as { ok: boolean; value: T; refusal?: { code: string; fix: string } };
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value;
};

const owner: CallContext = { principal: { kind: 'person', id: 'p_seed', level: 'owner' } };
const agent = (client: string, seat?: string): CallContext => ({
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_seed', level: 'owner' },
  session: { host: 'Teos-MacBook-Pro.local', repo: 'portage', agent: 'claude', client_id: client, ...(seat === undefined ? {} : { seat }) },
});
/** A machine enrolled as a runner: an active grant, and the runner principal a host builds from it (`runnerIdOf`). */
async function enrolled(sql: ReturnType<typeof openSqlite>): Promise<CallContext> {
  sql.exec(
    "INSERT OR IGNORE INTO record (singleton, id, slug, name, format_ver, created_at) VALUES (1, 'rec_01JMADEUP0000000000000000', 'made-up', 'Made-up', 1, '2026-01-01T00:00:00.000Z')",
  );
  sql.exec(
    "INSERT INTO device_grant (id, code_hash, status, reach, label, expires, approved_by) VALUES ('dg_madeup', 'x', 'active', 'runner', 'Studio', '2999-01-01T00:00:00.000Z', 'p_seed')",
  );
  const id = `r_${(await digest('runner:dg_madeup')).slice(0, 16)}`;
  return { principal: { kind: 'runner', id, name: 'Studio' } } as CallContext;
}

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock });
  value(await installSeed(api.kernel));
  sql.exec("INSERT OR REPLACE INTO person (id, email, name) VALUES ('p_seed', 'teo@vance-studio.example', 'Teodor')");
  clock.advance(MIN);
  return { api, sql, clock };
}

test('THE MACHINE, SAID AS HE SAYS IT', () => {
  assert.equal(machineWord('Teos-MacBook-Pro.local'), 'the MacBook');
  assert.equal(machineWord('studio-imac'), 'the iMac');
  assert.equal(machineWord('build-box.local'), 'build-box');
  assert.equal(machineWord(null), 'its machine');
});

test('A CLOSED SESSION, TOLD SOMETHING, IS STARTED AGAIN ON ITS MACHINE, held until it wakes, then started', async () => {
  const { api, sql, clock } = await record();
  const a = agent('7d1e2f3a-made-up-session', 'work');
  const run = value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, a)).spoken;
  value(await api.end({}, a));
  clock.advance(MIN);

  const told = value<Told>(await api.instruct({ said: 'Made-up: rename the footer link.', to_run: run }, owner));
  assert.equal(told.restart?.state, 'held');
  assert.equal(told.restart?.text, 'Held until the MacBook wakes');
  const job = sql.one<{ id: string; kind: string; args: string; machine: string; seat: string | null }>(
    'SELECT j.id, j.kind, j.args, p.machine, p.seat FROM job j JOIN job_place p ON p.job_id = j.id',
  )!;
  assert.equal(job.kind, 'resume');
  assert.deepEqual(JSON.parse(job.args), { session: '7d1e2f3a-made-up-session', instruction: told.id });
  assert.equal(job.machine, 'Teos-MacBook-Pro.local');
  assert.equal(job.seat, 'work');

  /* A SECOND MESSAGE WHILE ONE START WAITS rides on it: the session reads both when it starts. */
  clock.advance(1_000);
  const again = value<Told>(await api.instruct({ said: 'Made-up: and the header.', to_run: run }, owner));
  assert.equal(again.restart?.state, 'held');
  assert.equal(sql.one<{ n: number }>("SELECT count(*) AS n FROM job WHERE kind = 'resume'")!.n, 1);

  const before = value<Conversation>(await api.conversation({ run }, owner));
  const line = JSON.stringify(before).includes('Held until the MacBook wakes');
  assert.ok(line, 'the conversation does not say it is held');

  /* THE MACHINE WAKES: its runner takes the start, and is handed his words as the session reads them. */
  clock.advance(MIN);
  const claimed = value<{ job: { kind: string; prompt: string; args: Record<string, string>; seat: string | null } | null }>(
    await api.claimJob({ host: 'Teos-MacBook-Pro.local', seats: ['work'] }, await enrolled(sql)),
  );
  assert.equal(claimed.job?.kind, 'resume');
  assert.match(claimed.job!.prompt, /Made-up: rename the footer link\./u);
  assert.match(claimed.job!.prompt, new RegExp(`\\(${told.id}\\)`, 'u'));
  assert.equal(claimed.job!.seat, 'work');

  const after = value<Conversation>(await api.conversation({ run }, owner));
  assert.ok(JSON.stringify(after).includes('Started it again'), 'the conversation does not say it was started again');
  const list = value<{ rows: { id: string; delivered_at?: string | null }[] }>(await api.instructionList({ run, limit: 10 }, owner)).rows;
  assert.ok(list.length > 0);
});

test('NOTHING STARTS FOR AN OPEN SESSION, A SESSION’S OWN MESSAGE, OR A JOB MADE BY HAND', async () => {
  const { api, sql, clock } = await record();
  const open = agent('c-open');
  const shut = agent('c-shut');
  const ro = value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, open)).spoken;
  const rs = value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, shut)).spoken;
  value(await api.end({}, shut));
  clock.advance(1_000);
  const toOpen = value<Told>(await api.instruct({ said: 'Made-up: carry on.', to_run: ro }, owner));
  assert.equal(toOpen.restart, undefined);
  value(await api.relay({ to_run: rs, text: 'Made-up note from a colleague session.' }, open));
  assert.equal(sql.one<{ n: number }>("SELECT count(*) AS n FROM job WHERE kind = 'resume'")!.n, 0);
  const byHand = (await api.createJob({ kind: 'resume', args: { session: 'c-shut', instruction: 'IN1' } } as never, owner)) as { ok: boolean };
  assert.equal(byHand.ok, false);
});

test('AN OPEN SESSION IS HELD FOR ITS MACHINE ONLY WHEN ITS BRIDGE PULSED AND WENT QUIET', async () => {
  const { api, clock } = await record();
  const bridged = agent('b-bridged');
  const bare = agent('b-bare');
  const rb = value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, bridged)).spoken;
  const rn = value<{ spoken: string }>(await api.attach({ source: 'startup', doing: 'Working' }, bare)).spoken;
  value(await api.pulse({}, bridged));
  clock.advance(1_000);
  assert.equal(value<Told>(await api.instruct({ said: 'Made-up: one.', to_run: rb }, owner)).restart, undefined);
  clock.advance(5 * MIN);
  assert.equal(value<Told>(await api.instruct({ said: 'Made-up: two.', to_run: rb }, owner)).restart?.text, undefined);
  const view = value<Conversation>(await api.conversation({ run: rb }, owner));
  assert.ok(JSON.stringify(view).includes('Held until the MacBook wakes'), 'a quiet bridge is not said to be asleep');
  /* NO BRIDGE AT ALL: read at its next call, however long it works without one. */
  value(await api.instruct({ said: 'Made-up: three.', to_run: rn }, owner));
  const unbridged = value<Conversation>(await api.conversation({ run: rn }, owner));
  assert.ok(!JSON.stringify(unbridged).includes('wakes'), 'a session with no bridge is said to be asleep');
});


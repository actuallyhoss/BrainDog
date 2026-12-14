/**
 * The pulse and live presence, through the record (agents and MCP plan §2.3 C, §4.4, §8.2; W2-A).
 *
 * WHAT IS HELD: a pulse moves the run's `pulse_at` and nothing else, no version and no line in its history, opens no
 * run, and answers what the bridge's inbox file holds: the stamp, what is pending in his voice, and what stops the run;
 * the ids it says were shown are seen "on a prompt"; the same stamp is answered as nothing changed. `presence` reads
 * the sessions open now with where each is, its worktree, its helpers, its live word and how a stop reaches it, and a
 * session nobody has pulsed or heard from in two minutes is gone and not a row.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hintsOf } from '../../host/src/session.ts';
import { createRecordApi, type CallContext } from '../src/index.ts';
import type { PresenceRow, Pulse } from '../src/methods/agents.ts';
import { fixedClock, openSqlite, type NodeSql } from '../../kernel/test/sqlite.ts';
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

const agent = (client: string, session: CallContext['session'] = {}, kind = 'claude'): CallContext => ({
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_seed', level: 'owner' },
  session: { host: 'kiln-mbp', repo: 'portage', agent: kind, client_id: client, ...session },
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
const rowOf = (sql: NodeSql, spoken: string) =>
  sql.one<{ id: string; version: number; fields: string }>("SELECT id, version, fields FROM entry WHERE register = 'session' AND seq = ?", Number(spoken.slice(1)))!;
const lines = (sql: NodeSql, id: string): number => sql.one<{ n: number }>('SELECT COUNT(*) AS n FROM event WHERE target = ?', `entry:${id}`)!.n;

test('A PULSE IS NOT A WRITE: pulse_at moves, the version and the history stay, and no run is opened', async () => {
  const { api, sql, clock } = await record();
  const runs = (): number => sql.one<{ n: number }>("SELECT COUNT(*) AS n FROM entry WHERE register = 'session'")!.n;
  const seeded = runs();
  assert.deepEqual(value<Pulse>(await api.pulse({}, agent('c-none'))), { run: null, stamp: null, changed: false, pending: [], stop: null, lines: [] });
  assert.equal(runs(), seeded, 'a pulse opened a run');

  const ctx = agent('c-pulse');
  const run = await opened(api, ctx);
  const was = rowOf(sql, run);
  const before = lines(sql, was.id);
  clock.advance(30_000);
  const first = value<Pulse>(await api.pulse({}, ctx));
  assert.equal(first.run, run);
  const now = rowOf(sql, run);
  assert.equal((JSON.parse(now.fields) as { pulse_at?: string }).pulse_at, new Date(clock.now()).toISOString());
  assert.deepEqual([now.version, lines(sql, now.id)], [was.version, before]);

  /* THE SAME STAMP IS NOTHING NEW. */
  clock.advance(15_000);
  const again = value<Pulse>(await api.pulse({ stamp: first.stamp! }, ctx));
  assert.deepEqual([again.changed, again.lines], [false, []]);

  assert.equal(refusal(await api.pulse({ shown: 'IN1' } as never, ctx)).at, 'shown');
  assert.equal(refusal(await api.pulse({ how: 'telepathy' } as never, ctx)).code, 'ENUM_VALUE_UNKNOWN');
  assert.equal(refusal(await api.pulse({ extra: 1 } as never, ctx)).code, 'FIELD_UNKNOWN');
  assert.equal(refusal(await api.pulse({}, owner)).code, 'FORBIDDEN');
  sql.close();
});

test('A PULSE HEARS WHAT HE SAID: pending in his voice, new lines once, shown ids seen on a prompt, and a stop', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-hear');
  const run = await opened(api, ctx);
  const quiet = value<Pulse>(await api.pulse({}, ctx));
  value(await api.instruct({ said: 'Look at the bounce numbers', project: 'Portage', when: 'now' }, owner));
  clock.advance(15_000);
  const heard = value<Pulse>(await api.pulse({ stamp: quiet.stamp! }, ctx));
  assert.equal(heard.changed, true);
  assert.deepEqual(heard.pending.map((i) => [i.id, i.kind, i.to]), [['IN1', 'tell', 'anyone']]);
  assert.match(heard.lines[0]!, /^Teodor said in BrainDog \(IN1\): "Look at the bounce numbers"\./u);

  clock.advance(15_000);
  value(await api.pulse({ stamp: heard.stamp!, shown: ['IN1'] }, ctx));
  const thread = value<{ rows: { id: string; state: string; seen_how: string | null; seen: { run: string; how: string }[] }[] }>(await api.instructionList({}, owner));
  assert.deepEqual([thread.rows[0]!.state, thread.rows[0]!.seen_how, thread.rows[0]!.seen.map((s) => [s.run, s.how])], ['seen', 'prompt', [[run, 'prompt']]]);

  value(await api.instruct({ said: 'Stop now', kind: 'stop', to_run: run }, owner));
  clock.advance(15_000);
  const stopped = value<Pulse>(await api.pulse({ stamp: heard.stamp! }, ctx));
  assert.deepEqual(stopped.stop && [stopped.stop.kind, stopped.stop.id], ['stop', 'IN2']);
  assert.match(stopped.lines[0]!, /^Teodor stopped this run in BrainDog \(IN2\): "Stop now"\. Reply with instructions, then end\.$/u);
  sql.close();
});

test('PRESENCE READS WHO IS HERE NOW: place, worktree, helpers, the live word and how a stop reaches it', async () => {
  const { api, sql, clock } = await record();
  /* THE HOST HANDS THE WORKTREE ON, held to its grammar: a folder's name, never a path. */
  assert.deepEqual(hintsOf({ worktree: 'builder-2', repo: 'portage' }), { repo: 'portage', worktree: 'builder-2' });
  assert.deepEqual(hintsOf({ worktree: '../etc' }), {});

  const lead = agent('c-lead');
  const leadRun = await opened(api, lead);
  const helper = agent('c-helper', { parent: leadRun, worktree: 'builder-2', branch: 'w2-a' });
  const helperRun = await opened(api, helper);
  const codex = agent('c-codex', { repo: 'kiln-type' }, 'codex');
  const codexRun = await opened(api, codex);

  const rows = value<PresenceRow[]>(await api.presence({}, owner));
  const by = new Map(rows.map((r) => [r.run, r]));
  assert.deepEqual(by.get(leadRun)?.helpers, [helperRun]);
  assert.equal(by.get(helperRun)?.worktree, 'builder-2');
  assert.equal(by.get(helperRun)?.parent, leadRun);
  assert.equal(by.get(leadRun)?.state, 'working');
  assert.equal(by.get(leadRun)?.reach, 'hooks');
  assert.equal(by.get(codexRun)?.reach, 'next_call');
  assert.equal(by.get(leadRun)?.machine, 'kiln-mbp');

  /* ONE PLACE, BY ITS REPOSITORY. */
  const there = value<PresenceRow[]>(await api.presence({ repo: 'kiln-type' }, owner));
  assert.ok(there.some((r) => r.run === codexRun) && there.every((r) => r.repo === 'kiln-type'), JSON.stringify(there.map((r) => [r.run, r.repo])));

  /* OPEN AND PULSED, NO CALL IN FIVE MINUTES, IS THINKING; NOTHING HEARD FOR TWO MINUTES IS GONE. */
  clock.advance(5 * MIN);
  value(await api.pulse({}, lead));
  const later = new Map(value<PresenceRow[]>(await api.presence({}, owner)).map((r) => [r.run, r]));
  assert.equal(later.get(leadRun)?.state, 'thinking');
  value(await api.pulse({}, codex));
  clock.advance(3 * MIN);
  value(await api.pulse({}, lead));
  const gone = new Set(value<PresenceRow[]>(await api.presence({}, owner)).map((r) => r.run));
  assert.ok(gone.has(leadRun));
  assert.ok(!gone.has(codexRun), 'a run nobody pulsed for three minutes is still a row');

  /* A STOP IS ON THE ROW. */
  value(await api.instruct({ said: 'Wait', kind: 'pause', to_run: leadRun }, owner));
  assert.equal(new Map(value<PresenceRow[]>(await api.presence({}, owner)).map((r) => [r.run, r])).get(leadRun)?.stopped, 'pause');

  assert.equal(refusal(await api.presence({ wat: 1 } as never, owner)).code, 'FIELD_UNKNOWN');
  assert.equal(refusal(await api.presence({}, { ...lead, registers: ['tasks'] })).code, 'FORBIDDEN');
  sql.close();
});

test('A RESUMED RUN COUNTS ITS TIME FROM THE RESUME: twelve hours after it stopped, it is at it for minutes', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-resume');
  const run = await opened(api, ctx);
  clock.advance(20 * MIN);
  value(await api.handoff({ state: 'idle', doing: 'Working' }, ctx));
  clock.advance(12 * 60 * MIN);
  value(await api.attach({ source: 'resume' }, ctx));
  clock.advance(5 * MIN);
  value(await api.pulse({}, ctx));
  const row = value<PresenceRow[]>(await api.presence({}, owner)).find((r) => r.run === run);
  assert.ok(row, 'the resumed run is not a row');
  assert.equal(row.for_s, 5 * 60, `for ${String(row.for_s)} s, counted from when it first opened`);
  sql.close();
});

test('A SESSION LEFT OPEN AND SILENT FOR HOURS is at it from his next prompt, not from when it opened and not from a mere call (14 Dec)', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-open');
  const run = await opened(api, ctx);
  /* It wrote once as it opened, which began its first stretch. */
  sql.exec("UPDATE entry SET fields = json_set(fields, '$.stretch_at', created_at) WHERE id = ?", rowOf(sql, run).id);
  value(await api.beat({}, ctx));
  /* OPEN ALL AFTERNOON, ITS BRIDGE PULSING, AND NO CALL. */
  clock.advance(5 * 60 * MIN);
  value(await api.pulse({}, ctx));
  value(await api.beat({}, ctx));
  clock.advance(10 * MIN);
  /* HIS PROMPT begins the stretch: a call after an hour's quiet used to, and moved a waiting session's step out from under it. */
  const said = new Date(clock.now()).toISOString();
  value(await api.conversationAdd({ lines: [{ id: 'ask-open-1', t: said, k: 'ask', text: 'Carry on with the gates' }] }, ctx));
  clock.advance(10 * MIN);
  value(await api.pulse({}, ctx));
  value(await api.beat({}, ctx));
  const row = value<PresenceRow[]>(await api.presence({}, owner)).find((r) => r.run === run);
  assert.ok(row, 'the open run is not a row');
  assert.equal(row.for_s, 10 * 60, `for ${String(row.for_s)} s, counted from when it opened five hours ago`);
  sql.close();
});

test('A ROW SAYS WHERE IT IS AND WHAT IT DID: its app, its folder, how much it wrote and the question it asked', async () => {
  const { api, sql } = await record();
  const ctx = agent('c-asks', { cwd: '/Users/teo/Developer', client: 'claude-code' });
  const run = await opened(api, ctx);
  const other = await opened(api, agent('c-quiet', { cwd: 'D:\\work' }));
  value(await api.propose({ question: 'Add this task?', body_kind: 'rowset', body: { register: 'tasks', rows: [{ fields: { what: 'Proposed' } }] } } as never, ctx));
  const by = new Map(value<PresenceRow[]>(await api.presence({}, owner)).map((r) => [r.run, r]));
  const asks = by.get(run)!;
  assert.deepEqual([asks.app, asks.cwd, asks.asked, asks.looks], ['Claude Code', '/Users/teo/Developer', 'Add this task?', false]);
  assert.equal(typeof asks.wrote, 'number');
  assert.deepEqual([by.get(other)?.app, by.get(other)?.cwd, by.get(other)?.asked], [null, 'D:\\work', null]);
  sql.close();
});

/** How many times the record read a run's instructions and stamp (`changedSince`), counted from now on. */
const stampReads = (api: Api): { n: number } => {
  const k = api.kernel as unknown as { changedSince: (...a: unknown[]) => unknown };
  const real = k.changedSince.bind(api.kernel);
  const count = { n: 0 };
  k.changedSince = (...a: unknown[]) => ((count.n += 1), real(...a));
  return count;
};
const pulseAt = (sql: NodeSql, spoken: string): string | undefined => (JSON.parse(rowOf(sql, spoken).fields) as { pulse_at?: string }).pulse_at;

/* 24 November: a pulse read the run's instructions, its stamp and its stop line about 10,000 times a day, nearly always to
   answer that nothing had changed. */
test('A QUIET PULSE ANSWERS FROM WHAT THE LAST ONE KEPT, still moves pulse_at, and hears the next instruction and stop at once', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-kept');
  const run = await opened(api, ctx);
  const reads = stampReads(api);
  clock.advance(15_000);
  const first = value<Pulse>(await api.pulse({}, ctx));
  assert.equal(reads.n, 1);

  /* THE SAME STAMP BACK AND NOTHING MOVED: the same answer, read from nothing, and the pulse still lands. */
  clock.advance(15_000);
  const quiet = value<Pulse>(await api.pulse({ stamp: first.stamp! }, ctx));
  assert.equal(reads.n, 1, 'a quiet pulse read the instructions again');
  assert.deepEqual(quiet, { ...first, changed: false, lines: [] });
  assert.equal(pulseAt(sql, run), new Date(clock.now()).toISOString(), 'a quiet pulse did not move pulse_at');

  /* A TELL LANDS: the very next pulse hears it, in his voice. */
  value(await api.instruct({ said: 'Look at the bounce numbers', project: 'Portage', when: 'now' }, owner));
  clock.advance(15_000);
  const heard = value<Pulse>(await api.pulse({ stamp: quiet.stamp! }, ctx));
  assert.equal(heard.changed, true);
  assert.deepEqual(heard.pending.map((i) => i.id), ['IN1']);
  assert.match(heard.lines[0]!, /^Teodor said in BrainDog \(IN1\)/u);
  clock.advance(15_000);
  const still = value<Pulse>(await api.pulse({ stamp: heard.stamp! }, ctx));
  assert.deepEqual(still, { ...heard, changed: false, lines: [] });
  const before = reads.n;

  /* A STOP LANDS: the very next pulse hears it. */
  value(await api.instruct({ said: 'Stop now', kind: 'stop', to_run: run }, owner));
  clock.advance(15_000);
  const stopped = value<Pulse>(await api.pulse({ stamp: still.stamp! }, ctx));
  assert.equal(reads.n, before + 1);
  assert.deepEqual(stopped.stop && [stopped.stop.kind, stopped.stop.id], ['stop', 'IN2']);
  assert.match(stopped.lines[0]!, /^Teodor stopped this run in BrainDog \(IN2\)/u);

  /* A STAMP THE PULSE WAS NOT GIVEN, OR ONE THAT SHOWS SOMETHING, IS READ WHOLE. */
  clock.advance(15_000);
  value(await api.pulse({}, ctx));
  assert.equal(reads.n, before + 2);
  sql.close();
});

test('A KEPT PULSE HEARS WHAT MOVES WITH NO LINE: a word for its next call once it calls, a word that ran out, and a helper its lead\'s stop', async () => {
  const { api, sql, clock } = await record();
  const lead = agent('c-lead-kept');
  const leadRun = await opened(api, lead);
  const helper = agent('c-helper-kept', { parent: leadRun });
  await opened(api, helper);
  clock.advance(2 * MIN);
  const a = value<Pulse>(await api.pulse({}, lead));
  const h = value<Pulse>(await api.pulse({}, helper));

  /* "NEXT" REACHES AN OPEN RUN AT ITS NEXT CALL, which moves its `last_seen` in place, with no line. */
  value(await api.instruct({ said: 'Write the release notes', project: 'Portage', when: 'next', waits_ms: 2 * MIN }, owner));
  clock.advance(15_000);
  const waiting = value<Pulse>(await api.pulse({ stamp: a.stamp! }, lead));
  assert.deepEqual(waiting.pending, [], 'a word for the next call reached a run that has not called');
  clock.advance(15_000);
  assert.deepEqual(value<Pulse>(await api.pulse({ stamp: waiting.stamp! }, lead)).pending, []);
  value(await api.beat({}, lead));
  clock.advance(15_000);
  const told = value<Pulse>(await api.pulse({ stamp: waiting.stamp! }, lead));
  assert.deepEqual(told.pending.map((i) => i.id), ['IN1'], 'the call did not bring the word on the next pulse');
  assert.equal(told.changed, true);

  /* IT RUNS OUT WITH NOBODY WRITING, two minutes after he said it: the first pulse after that no longer lists it. */
  clock.advance(15_000);
  assert.deepEqual(value<Pulse>(await api.pulse({ stamp: told.stamp! }, lead)).pending.map((i) => i.id), ['IN1']);
  clock.advance(MIN + 30_000);
  const ran = value<Pulse>(await api.pulse({ stamp: told.stamp! }, lead));
  assert.deepEqual(ran.pending, [], 'a word that ran out was still listed');
  assert.equal(ran.changed, true);

  /* A HELPER OBEYS ITS LEAD'S STOP, which is written on the lead's row: its next pulse hears it. */
  clock.advance(15_000);
  const hq = value<Pulse>(await api.pulse({ stamp: h.stamp! }, helper));
  value(await api.instruct({ said: 'Hold on', kind: 'pause', to_run: leadRun }, owner));
  clock.advance(15_000);
  const held = value<Pulse>(await api.pulse({ stamp: hq.stamp! }, helper));
  assert.equal(held.stop?.kind, 'pause', 'the helper did not hear its lead paused');
  sql.close();
});

/* 8 December: a pulse every fifteen seconds and a `conversationAdd` for the lines, from every agent's hooks, stood in
   the line in front of the owner's own reads. A pulse now carries the lines and may wait for news, so one call does
   what three did, and what he says reaches the session within a look instead of within fifteen seconds. */
const at = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const core = (p: Pulse) => ({ run: p.run, stamp: p.stamp, changed: p.changed, pending: p.pending, stop: p.stop, lines: p.lines });
let ln = 0;
const said = (t: number, k: string, rest: Record<string, unknown> = {}) => ({ id: `lp_${String(++ln).padStart(6, '0')}`, t: new Date(t).toISOString(), k, ...rest });

test('A PULSE SAYS WHAT IT TAKES, CARRIES THE LINES AS conversationAdd KEEPS THEM, and answers the same with or without them', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-carry');
  await opened(api, ctx);
  clock.advance(15_000);
  const plain = value<Pulse>(await api.pulse({}, ctx));
  assert.deepEqual(plain.takes, ['stamp', 'shown', 'how', 'wait', 'convo'], 'a bridge cannot tell this record takes lines and a wait');
  assert.equal(plain.convo, undefined);
  assert.equal(plain.held, undefined);

  /* THE LINES, KEPT ONCE BY THEIR IDS, and the answer otherwise the pulse's own. */
  const lines = [said(clock.now(), 'ask', { text: 'Fix the footer' }), said(clock.now(), 'step', { tool: 'Read', label: 'Read README.md' }), { nonsense: true }];
  clock.advance(15_000);
  const carried = value<Pulse>(await api.pulse({ stamp: plain.stamp!, convo: lines }, ctx));
  assert.deepEqual(carried.convo, { kept: 2, dropped: 1, off: false });
  assert.deepEqual(core(carried), core({ ...plain, changed: false, lines: [] }));
  clock.advance(15_000);
  assert.deepEqual(value<Pulse>(await api.pulse({ stamp: plain.stamp!, convo: lines.slice(0, 2) }, ctx)).convo, { kept: 0, dropped: 0, off: false }, 'a line sent twice was kept twice');
  assert.equal(sql.one<{ n: number }>('SELECT count(*) AS n FROM convo_line')!.n, 2);

  /* HIS SWITCH OFF KEEPS NONE, AS conversationAdd SAYS IT. */
  value(await api.setPref({ key: 'agents.keep_conversations', value: false }, owner));
  clock.advance(15_000);
  assert.deepEqual(value<Pulse>(await api.pulse({ convo: [said(clock.now(), 'ask', { text: 'Rename it' })] }, ctx)).convo, { kept: 0, dropped: 1, off: true });

  /* NO RUN: nothing kept, as conversationAdd answers it, and no refusal. */
  assert.deepEqual(value<Pulse>(await api.pulse({ convo: [said(clock.now(), 'ask', { text: 'x' })] }, agent('c-none-carry'))).convo, { kept: 0, dropped: 1, off: false });

  assert.equal(refusal(await api.pulse({ wait: 'soon' } as never, ctx)).at, 'wait');
  assert.equal(refusal(await api.pulse({ wait: -1 }, ctx)).at, 'wait');
  assert.equal(refusal(await api.pulse({ convo: 'lines' } as never, ctx)).at, 'convo');
  sql.close();
});

test('A PULSE THAT MAY WAIT is answered the moment he says something, lets every other call in meanwhile, and says the same as a plain pulse', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-wait');
  const run = await opened(api, ctx);
  clock.advance(15_000);
  const first = value<Pulse>(await api.pulse({}, ctx));

  /* NOTHING MOVES: it waits the whole wait and answers what a plain pulse would. */
  clock.advance(15_000);
  let t0 = Date.now();
  const quiet = value<Pulse>(await api.pulse({ stamp: first.stamp!, wait: 1_200 }, ctx));
  assert.ok(Date.now() - t0 >= 1_150, 'a quiet pulse did not wait');
  assert.equal(quiet.held, 'time');
  assert.deepEqual(core(quiet), core({ ...first, changed: false, lines: [] }));

  /* A TELL WHILE IT WAITS: the call to make it goes through at once, and the waiting pulse answers it at its next look. */
  t0 = Date.now();
  const waiting = api.pulse({ stamp: quiet.stamp!, wait: 5_000 }, ctx);
  await at(50);
  value(await api.instruct({ said: 'Look at the bounce numbers', project: 'Portage', when: 'now' }, owner));
  const heard = value<Pulse>(await waiting);
  assert.ok(Date.now() - t0 < 2_500, `the tell waited ${String(Date.now() - t0)} ms`);
  assert.equal(heard.held, 'moved');
  assert.equal(heard.changed, true);
  assert.deepEqual(heard.pending.map((i) => i.id), ['IN1']);
  assert.match(heard.lines[0]!, /^Teodor said in BrainDog \(IN1\)/u);
  /* THE SAME ANSWER A PLAIN PULSE SENT THEN GETS, and it was handed: Delivered. */
  const plain = value<Pulse>(await api.pulse({ stamp: quiet.stamp! }, ctx));
  assert.deepEqual(core(plain), core(heard));

  /* A STOP WHILE IT WAITS, the same way. */
  const stopping = api.pulse({ stamp: heard.stamp!, wait: 5_000 }, ctx);
  await at(50);
  value(await api.instruct({ said: 'Stop now', kind: 'stop', to_run: run }, owner));
  const stopped = value<Pulse>(await stopping);
  assert.equal(stopped.held, 'moved');
  assert.deepEqual(stopped.stop && [stopped.stop.kind, stopped.stop.id], ['stop', 'IN2']);
  assert.match(stopped.lines[0]!, /^Teodor stopped this run in BrainDog \(IN2\)/u);

  /* NEWS OR A SHOWN ID IS ANSWERED AT ONCE, never held. */
  assert.equal(value<Pulse>(await api.pulse({ stamp: quiet.stamp!, wait: 5_000 }, ctx)).held, undefined);
  assert.equal(value<Pulse>(await api.pulse({ stamp: stopped.stamp!, shown: ['IN1'], wait: 5_000 }, ctx)).held, undefined);
  sql.close();
});

test('A NEWER PULSE FROM THE SAME RUN ANSWERS THE ONE WAITING AT ONCE, with what it kept of its lines, and a word for its next call is heard once it calls', async () => {
  const { api, sql, clock } = await record();
  const ctx = agent('c-over');
  await opened(api, ctx);
  clock.advance(2 * MIN);
  const first = value<Pulse>(await api.pulse({}, ctx));
  const line = (name: string) => said(clock.now(), 'step', { tool: 'Read', label: `Read ${name}.ts` });
  let t0 = Date.now();
  const older = api.pulse({ stamp: first.stamp!, wait: 5_000, convo: [line('a1')] }, ctx);
  await at(50);
  let newer = api.pulse({ stamp: first.stamp!, wait: 5_000, convo: [line('a2')] }, ctx);
  const over = value<Pulse>(await older);
  assert.equal(over.held, 'over');
  assert.ok(Date.now() - t0 < 300, `the older wait was answered ${String(Date.now() - t0)} ms on, not at once`);
  assert.deepEqual(core(over), core({ ...first, changed: false, lines: [] }));
  assert.deepEqual(over.convo, { kept: 1, dropped: 0, off: false });

  /* A NEWER ONE THAT DOES NOT WAIT (one saying what was shown) ANSWERS IT TOO, and is answered itself at once. */
  t0 = Date.now();
  const plain = value<Pulse>(await api.pulse({ stamp: first.stamp!, convo: [line('a3')] }, ctx));
  const ended = value<Pulse>(await newer);
  assert.equal(ended.held, 'over');
  assert.equal(plain.held, undefined);
  assert.ok(Date.now() - t0 < 300, 'a plain pulse left the one waiting to its wait');
  assert.deepEqual(ended.convo, { kept: 1, dropped: 0, off: false });
  newer = api.pulse({ stamp: first.stamp!, wait: 5_000 }, ctx);

  /* "NEXT" REACHES AN OPEN RUN AT ITS NEXT CALL, which moves its row and no instruction: the waiting pulse hears it. */
  value(await api.instruct({ said: 'Write the release notes', project: 'Portage', when: 'next', waits_ms: 2 * MIN }, owner));
  await at(1_100);
  value(await api.beat({}, ctx));
  const told = value<Pulse>(await newer);
  assert.equal(told.held, 'moved');
  assert.deepEqual(told.pending.map((i) => i.id), ['IN1']);
  sql.close();
});

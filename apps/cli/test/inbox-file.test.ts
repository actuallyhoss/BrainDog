/**
 * The inbox file the bridge keeps and the hooks read (agents and MCP plan §2.3 C, §10.8; W2-D): where it is, what a
 * reader takes from it and what it leaves, when it is too old to act on, the flags the hook scripts read before Node
 * starts, the start hook's seed, and the scripts themselves, which start no Node when a hook has nothing to do.
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { hostsPath } from '../src/http.ts';
import {
  flagsOf,
  flagsPath,
  inboxPath,
  NO_STATE,
  promptFor,
  pruneInboxes,
  readInbox,
  readState,
  readyPath,
  seedInbox,
  sessionsDir,
  STALE_MS,
  statePath,
  toldAtStart,
  toldOf,
  writeFlags,
  writeInbox,
  type Inbox,
} from '../src/inbox-file.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-inbox-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const envFor = () => ({ XDG_CONFIG_HOME: join(scratch, `config${String(n++)}`) });
const HOST = 'https://brain.dog/acme';
const NOW = Date.parse('2026-10-21T12:00:00Z');
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'braindog-hook.sh');

export const told = (id: string, kind = 'tell', taken = false) => ({
  id,
  kind,
  said: `Do ${id}`,
  at: '2026-10-21T11:59:00Z',
  to: 'run',
  line: `Mara said in BrainDog (${id}): "Do ${id}". ${taken ? `Reply with instructions reply ${id} when it is done.` : `Take it with instructions take ${id}.`}`,
});

const inbox = (more: Partial<Inbox> = {}): Inbox => ({
  v: 1,
  host: HOST,
  run: 'S883',
  stamp: 'v41',
  at: new Date(NOW).toISOString(),
  pending: [],
  stop: null,
  stop_line: null,
  hooks: true,
  reported: [],
  ...more,
});

test('THE FILES SIT BESIDE THE HOSTS FILE, named by the session with every odd character made _', () => {
  for (const env of [{ XDG_CONFIG_HOME: '/x/config' }, { APPDATA: 'C:\\Users\\m\\AppData\\Roaming' }, {}])
    for (const platform of ['darwin', 'win32', 'linux'])
      assert.equal(sessionsDir(env, platform), join(dirname(hostsPath(env, platform)), 'sessions'), `${JSON.stringify(env)} on ${platform}`);
  const env = { XDG_CONFIG_HOME: '/x/config' };
  assert.equal(inboxPath(env, 'abc-123:../x'), join('/x/config', 'braindog', 'sessions', 'abc-123____x.inbox.json'));
  assert.equal(flagsPath(env, 'abc'), join('/x/config', 'braindog', 'sessions', 'abc.inbox.flags'));
  assert.equal(statePath(env, 'abc'), join('/x/config', 'braindog', 'sessions', 'abc.hooks.json'));
});

test('A FILE THAT DOES NOT READ IS NO FILE, and a reader keeps only the fields it knows', () => {
  const env = envFor();
  const file = inboxPath(env, 'one');
  assert.equal(readInbox(file), null);
  mkdirSync(dirname(file), { recursive: true });
  for (const body of ['not json', '[]', '{"v":2,"host":"h","run":"S1","at":"x"}', '{"v":1,"run":"S1","at":"x"}']) {
    writeFileSync(file, body);
    assert.equal(readInbox(file), null, body);
  }
  writeFileSync(file, JSON.stringify({ ...inbox({ pending: [told('IN4') as never, { id: 'IN5' } as never, 'x' as never] }), extra: 1, stop: { kind: 'halt' } }));
  const read = readInbox(file)!;
  assert.deepEqual(read.pending.map((t) => t.id), ['IN4'], 'an instruction with no line was kept');
  assert.equal(read.stop, null, 'a stop of no known kind was kept');
  assert.equal((read as Record<string, unknown>).extra, undefined);
  assert.deepEqual(readState(statePath(env, 'none')), NO_STATE);
});

test('TAKEN IS WHAT THE RECORD SAYS, or what the line asks for: a reply rather than a take', () => {
  assert.equal(toldOf(told('IN4'))!.taken, false);
  assert.equal(toldOf(told('IN4', 'tell', true))!.taken, true);
  assert.equal(toldOf({ ...told('IN4'), taken_by: 'S883' })!.taken, true);
  assert.equal(toldOf({ ...told('IN4', 'tell', true), taken_by: null })!.taken, true, 'a null taken_by is not the record saying untaken');
});

test('FLAGS NAME THE HOOKS WITH WORK, and none for a file two minutes old or from a clock ahead', () => {
  assert.deepEqual(flagsOf(null, NO_STATE, NOW), []);
  assert.deepEqual(flagsOf(inbox(), NO_STATE, NOW), []);
  const tell = inbox({ pending: [toldOf(told('IN4'))!] });
  /* SENT THIS RUN NOW: the next prompt, tool call or turn end says it, whichever comes first. */
  assert.deepEqual(flagsOf(tell, NO_STATE, NOW), ['prompt', 'tool', 'stop']);
  assert.deepEqual(flagsOf(inbox({ pending: [toldOf({ ...told('IN4'), when: 'next' })!] }), NO_STATE, NOW), ['prompt', 'stop'], 'a queued one went mid-turn');
  assert.deepEqual(flagsOf(inbox({ pending: [toldOf({ ...told('IN4'), to: 'anyone' })!] }), NO_STATE, NOW), ['prompt'], 'whoever is next held a turn');
  assert.deepEqual(flagsOf(tell, { ...NO_STATE, shown: { IN4: 'prompt' } }, NOW), ['stop'], 'shown to this run, so owed a reply');
  assert.deepEqual(flagsOf(tell, { ...NO_STATE, shown: { IN4: 'prompt' }, blocked: ['IN4'] }, NOW), []);
  const stopped = inbox({ stop: { kind: 'stop', id: 'IN7', said: 'wait' } });
  assert.deepEqual(flagsOf(stopped, NO_STATE, NOW), ['prompt', 'tool']);
  assert.deepEqual(flagsOf(stopped, { ...NO_STATE, said_stop: 'IN7' }, NOW), ['tool']);
  assert.deepEqual(flagsOf({ ...stopped, hooks: false }, { ...NO_STATE, said_stop: 'IN7' }, NOW), [], 'the stop switch is off in his settings');
  assert.deepEqual(flagsOf(stopped, NO_STATE, NOW + STALE_MS + 1), []);
  assert.deepEqual(flagsOf(stopped, NO_STATE, NOW - 60_000), [], 'a file written a minute in the future');
  const redirect = inbox({ pending: [toldOf(told('IN9', 'redirect', true))!] });
  assert.deepEqual(flagsOf(redirect, { ...NO_STATE, shown: { IN9: 'tool' }, redirected: ['IN9'] }, NOW), ['stop']);
  assert.deepEqual(flagsOf(redirect, { ...NO_STATE, shown: { IN9: 'tool' } }, NOW), ['tool', 'stop']);
  /* A RUN THAT COMMITTED STARTS NODE AT ITS END ONCE, to be asked for its learnings, and never after. */
  assert.deepEqual(flagsOf(inbox({ committed: true }), NO_STATE, NOW), ['stop']);
  assert.deepEqual(flagsOf(inbox({ committed: true }), { ...NO_STATE, learned: true }, NOW), []);
  assert.equal(readInbox(writeAndRead(inbox({ committed: true })))?.committed, true, 'the reader keeps it');
});

/** An inbox written to a fresh file, and the file's path. */
function writeAndRead(x: Inbox): string {
  const file = inboxPath(envFor(), 'kept');
  writeInbox(file, x);
  return file;
}

test('THE START HOOK SEEDS THE FILE from the attach, the stop first, and marks what it printed shown at the start', () => {
  const env = envFor();
  const context = {
    stamp: 'v12',
    stop: { kind: 'pause', id: 'IN2', said: 'Hold on', line: 'Mara paused this run in BrainDog (IN2): "Hold on". Wait until it is resumed.' },
    told: [told('IN2', 'pause'), told('IN3')],
  };
  const at = toldAtStart(context);
  assert.deepEqual(at.lines, [context.stop.line, told('IN3').line], 'the pause twice, or the tell missing');
  assert.deepEqual(toldAtStart({ card: ['x'] }).lines, [], 'an older host with no told');

  seedInbox(env, 'sess-1', HOST, 'S883', context, ['IN3', 'IN2'], NOW);
  const seeded = readInbox(inboxPath(env, 'sess-1'))!;
  assert.deepEqual([seeded.run, seeded.stamp, seeded.stop?.id, seeded.stop_line], ['S883', 'v12', 'IN2', context.stop.line]);
  const state = readState(statePath(env, 'sess-1'));
  assert.deepEqual(state.shown, { IN3: 'start', IN2: 'start' });
  assert.equal(state.said_stop, 'IN2');
  /* THE PAUSE WAS SAID AT THE START, so only the tool hook has work. */
  assert.equal(readFileSync(flagsPath(env, 'sess-1'), 'utf8').trim(), 'tool');
  assert.equal(seeded.hooks, true, 'the stop switch is on while the record does not say');

  /* HIS STOP SWITCH OFF FOR THIS AGENT, as the attach says it: the file says so, and no hook has work. */
  seedInbox(env, 'sess-2', HOST, 'S884', { ...context, enforce: { hooks: false, channel: false } }, ['IN3', 'IN2'], NOW);
  assert.equal(readInbox(inboxPath(env, 'sess-2'))!.hooks, false);
  assert.equal(readFileSync(flagsPath(env, 'sess-2'), 'utf8').trim(), '');

  /* RESUMED BY THE RUNNER WITH IN3 AS ITS PROMPT: read as the prompt, and the prompt hook hands it nothing again. */
  seedInbox(env, 'sess-3', HOST, 'S885', { stamp: 'v13', told: [told('IN3')] }, [], NOW, 'IN3');
  assert.deepEqual(readState(statePath(env, 'sess-3')).shown, { IN3: 'prompt' });
  assert.equal(promptFor(readInbox(inboxPath(env, 'sess-3'))!, readState(statePath(env, 'sess-3'))), null);
});

test('FILES OF SESSIONS QUIET FOR TWELVE HOURS ARE REMOVED, and nothing else in the folder', () => {
  const env = envFor();
  writeInbox(inboxPath(env, 'old'), inbox());
  writeInbox(inboxPath(env, 'new'), inbox());
  writeFlags(env, 'old', NOW, inbox());
  const theirs = join(sessionsDir(env), 'abc.json');
  writeFileSync(theirs, '{}');
  /* A READY FILE A SHELL HOOK MOVED ASIDE and was stopped before it put back. */
  const aside = join(sessionsDir(env), 'old.inbox.tool.ready.4242.state');
  writeFileSync(aside, '{}');
  const long = new Date(Date.now() - 13 * 3_600_000);
  for (const f of [inboxPath(env, 'old'), flagsPath(env, 'old'), theirs, aside]) utimesSync(f, long, long);
  pruneInboxes(env);
  assert.deepEqual([existsSync(inboxPath(env, 'old')), existsSync(flagsPath(env, 'old')), existsSync(inboxPath(env, 'new')), existsSync(theirs), existsSync(aside)], [false, false, true, true, false]);
});

/* ── the script, which starts no Node when a hook has nothing to do ───── */

const runScript = (which: string, env: Record<string, string>, stdin: string) => {
  const began = performance.now();
  const out = spawnSync('sh', [SCRIPT, which], { input: stdin, env: { PATH: process.env.PATH ?? '', HOME: scratch, ...env }, encoding: 'utf8' });
  return { code: out.status, stdout: out.stdout, ms: performance.now() - began };
};

test('THE SCRIPT ENDS IN THE SHELL WITHOUT ITS WORD, and with it runs this module alone and prints its JSON', { skip: process.platform === 'win32' }, () => {
  const env = envFor();
  const event = JSON.stringify({ session_id: 'sess:9', cwd: scratch, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } });
  /* NO FILE: the call goes on, nothing is printed. */
  const none = runScript('tool', env, event);
  assert.deepEqual([none.code, none.stdout], [0, '']);

  const stopped = inbox({ at: new Date().toISOString(), stop: { kind: 'stop', id: 'IN7', said: 'wait' }, stop_line: 'Mara stopped this run in BrainDog (IN7): "wait". Reply with instructions, then end.' });
  writeInbox(inboxPath(env, 'sess:9'), stopped);
  /* THE FILE WITHOUT ITS FLAGS is a hook with no word, which the script takes as nothing to do. */
  assert.equal(runScript('tool', env, event).stdout, '');
  writeFlags(env, 'sess:9', Date.now(), stopped);
  const denied = runScript('tool', env, event);
  assert.equal(denied.code, 0);
  const said = JSON.parse(denied.stdout) as { hookSpecificOutput: { hookEventName: string; permissionDecision: string; permissionDecisionReason: string } };
  assert.deepEqual([said.hookSpecificOutput.hookEventName, said.hookSpecificOutput.permissionDecision], ['PreToolUse', 'deny']);
  assert.match(said.hookSpecificOutput.permissionDecisionReason, /^Mara stopped this run in BrainDog \(IN7\)/u);
  /* BRAINDOG'S OWN TOOLS STILL RUN, so the run can reply and end. */
  assert.equal(runScript('tool', env, event.replace('"Bash"', '"mcp__braindog__instructions"')).stdout, '');
  /* AN EVENT WITH NO SESSION is nothing to do. */
  assert.equal(runScript('tool', env, '{"tool_name":"Bash"}').stdout, '');
});

test('TIMINGS: the shell path with no word, and the Node path with one, each under its budget', { skip: process.platform === 'win32' }, () => {
  const env = envFor();
  const event = JSON.stringify({ session_id: 'timed', cwd: scratch, hook_event_name: 'UserPromptSubmit', prompt: 'go on' });
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  /* FIVE STARTS AND THEIR MEDIAN, ASKED UP TO THREE TIMES, the best of them held to the bound. Each start is a process the
     machine schedules, so its wall is the script's and the machine's together: a full run beside four builders read
     65 ms for a path that takes 12 alone. A round inside the bound ends the asking, and a slow script is slow in all. */
  const best = (bound: number, once: () => number): number => {
    let at = Infinity;
    for (let round = 0; round < 3 && at >= bound; round++) at = Math.min(at, median(Array.from({ length: 5 }, once)));
    return at;
  };
  const quiet = best(50, () => runScript('prompt', env, event).ms);
  const busy = inbox({ at: new Date().toISOString(), pending: [toldOf(told('IN4'))!] });
  const loud = best(1_000, () => {
    writeInbox(inboxPath(env, 'timed'), busy);
    rmSync(statePath(env, 'timed'), { force: true });
    writeFlags(env, 'timed', Date.now(), busy);
    const got = runScript('prompt', env, event);
    assert.match(got.stdout, /"additionalContext":"Mara said in BrainDog \(IN4\)/u);
    return got.ms;
  });
  /* THE PLAN'S BUDGET IS 50 MS FOR A HOOK: the shell path is far inside it. The Node path is Node's own start and this
     module; it is held under a looser bound here so a slow machine does not fail, and printed for the record. */
  process.stdout.write(`# hook prompt, shell path (nothing to do): median ${quiet.toFixed(1)} ms; Node path (one instruction): median ${loud.toFixed(1)} ms\n`);
  assert.ok(quiet < 50, `the shell path took ${String(quiet)} ms`);
  assert.ok(loud < 1_000, `the Node path took ${String(loud)} ms`);
});

/* ── a hook with something to say, answered by the shell ─────────── */

test('A HOOK WITH SOMETHING TO SAY IS ANSWERED BY THE SHELL, with no Node on the path, once, and under 50 ms', { skip: process.platform === 'win32' }, () => {
  const env = envFor();
  /* NO NODE ON THE PATH: only the shell's own tools, so an answer printed here was printed without Node. */
  const bare = { ...env, PATH: '/usr/bin:/bin' };
  const event = JSON.stringify({ session_id: 'ready-1', cwd: scratch, hook_event_name: 'UserPromptSubmit', prompt: 'go on' });
  const busy = inbox({ at: new Date().toISOString(), pending: [toldOf(told('IN5'))!] });
  writeInbox(inboxPath(env, 'ready-1'), busy);
  writeFlags(env, 'ready-1', Date.now(), busy);
  assert.ok(existsSync(readyPath(env, 'ready-1', 'prompt')), 'no answer was made ready');
  const got = runScript('prompt', bare, event);
  assert.match(got.stdout, /"additionalContext":"Mara said in BrainDog \(IN5\)/u);
  /* SHOWN ONCE: the state after it is in place, so the next prompt says nothing and starts nothing. */
  assert.equal(readState(statePath(env, 'ready-1')).shown.IN5, 'prompt');
  assert.equal(runScript('prompt', bare, event).stdout, '');

  /* A STOPPED RUN: every tool but BrainDog's own is denied by the shell, each time. */
  const stopped = inbox({ at: new Date().toISOString(), stop: { kind: 'stop', id: 'IN8', said: 'wait' }, stop_line: 'Mara stopped this run in BrainDog (IN8): "wait". Reply with instructions, then end.' });
  writeInbox(inboxPath(env, 'ready-2'), stopped);
  writeFlags(env, 'ready-2', Date.now(), stopped);
  const tool = JSON.stringify({ session_id: 'ready-2', cwd: scratch, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } });
  const times: number[] = [];
  for (let i = 0; i < 5; i++) {
    const denied = runScript('tool', bare, tool);
    assert.match(denied.stdout, /"permissionDecision":"deny"/u);
    times.push(denied.ms);
  }
  assert.equal(runScript('tool', bare, tool.replace('"Bash"', '"mcp__braindog__instructions"')).stdout, '');
  const median = [...times].sort((a, b) => a - b)[2]!;
  process.stdout.write(`# hook tool with something to say, shell path: median ${median.toFixed(1)} ms\n`);
  assert.ok(median < 50, `the shell path took ${String(median)} ms`);
});

test('NOTHING IS MADE READY THAT AN EVENT WOULD CHANGE, and a stale inbox leaves no answer behind', () => {
  const env = envFor();
  const redirect = inbox({ at: new Date().toISOString(), pending: [toldOf(told('IN9', 'redirect'))!] });
  writeFlags(env, 'ready-3', Date.now(), redirect);
  /* A REDIRECT IS SAID TO THE LEAD ALONE, which only the event says: Node's to judge. */
  assert.equal(existsSync(readyPath(env, 'ready-3', 'tool')), false);
  const busy = inbox({ at: new Date(Date.now() - STALE_MS - 1000).toISOString(), pending: [toldOf(told('IN6'))!] });
  writeFlags(env, 'ready-4', Date.now() - STALE_MS, inbox({ ...busy, at: new Date(Date.now() - STALE_MS).toISOString() }));
  writeFlags(env, 'ready-4', Date.now(), busy);
  assert.equal(existsSync(readyPath(env, 'ready-4', 'prompt')), false);
});

test('A WORD SENT NOW IS HANDED BY THE SHELL AT THE NEXT TOOL CALL, once, with no Node; a helper is left to Node', { skip: process.platform === 'win32' }, () => {
  const env = envFor();
  const bare = { ...env, PATH: '/usr/bin:/bin' };
  const busy = inbox({ at: new Date().toISOString(), pending: [toldOf(told('IN5'))!] });
  writeInbox(inboxPath(env, 'now-1'), busy);
  writeFlags(env, 'now-1', Date.now(), busy);
  assert.ok(existsSync(readyPath(env, 'now-1', 'tool')), 'no answer was made ready');
  const call = JSON.stringify({ session_id: 'now-1', cwd: scratch, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } });
  /* A HELPER'S CALL IS NODE'S TO JUDGE, and Node is not on this path, so nothing is said to it. */
  assert.equal(runScript('tool', bare, call.replace('"cwd"', '"agent_id":"a1","cwd"')).stdout, '');
  const got = runScript('tool', bare, call);
  const said = JSON.parse(got.stdout) as { hookSpecificOutput: Record<string, unknown> };
  assert.equal(said.hookSpecificOutput.permissionDecision, undefined, 'the call was denied');
  assert.match(String(said.hookSpecificOutput.additionalContext), /^Mara said in BrainDog \(IN5\)/u);
  assert.equal(readState(statePath(env, 'now-1')).shown.IN5, 'tool');
  assert.equal(runScript('tool', bare, call).stdout, '', 'said twice');
});

test('THE WATCHER WAITS IN THE SHELL AND WAKES THE SESSION WITH EXIT 2 once the word is there', { skip: process.platform === 'win32' }, () => {
  const env = envFor();
  const id = 'wake-1';
  const stdin = JSON.stringify({ session_id: id, cwd: scratch, hook_event_name: 'Stop', stop_hook_active: false });
  /* NOTHING SENT: it waits its span (two seconds here) and ends with nothing. */
  const quiet = spawnSync('sh', [SCRIPT, 'watch'], { input: stdin, env: { ...process.env, ...env, BRAINDOG_WATCH_S: '2' }, encoding: 'utf8' });
  assert.deepEqual([quiet.status, quiet.stderr], [0, '']);
  /* SENT THIS RUN: exit 2 with the line on stderr, which is how Claude Code wakes an idle session. */
  const busy = inbox({ at: new Date().toISOString(), pending: [toldOf(told('IN6'))!] });
  writeInbox(inboxPath(env, id), busy);
  writeFlags(env, id, Date.now(), busy);
  assert.ok(existsSync(readyPath(env, id, 'wake')));
  const woke = spawnSync('sh', [SCRIPT, 'watch'], { input: stdin, env: { ...process.env, ...env, BRAINDOG_WATCH_S: '5' }, encoding: 'utf8' });
  assert.equal(woke.status, 2, woke.stderr);
  assert.match(woke.stderr, /^Mara said in BrainDog \(IN6\)/u);
  assert.equal(readState(statePath(env, id)).shown.IN6, 'prompt');
  assert.equal(existsSync(readyPath(env, id, 'wake')), false, 'the word stayed after it woke the session');
});

test('A MESSAGE FROM ANOTHER SESSION, NOT TAKEN, IS HANDED AT THE NEXT TOOL CALL though its line names the reply', () => {
  const line = "Another of the person's sessions, S6, sent this through BrainDog (IN1): \"Made-up hi\". Take it with instructions take IN1, then answer with instructions reply IN1, and your answer goes back to S6.";
  assert.equal(toldOf({ id: 'IN1', kind: 'tell', said: 'Made-up hi', at: '2026-01-01T00:00:00.000Z', to: 'run', line, when: 'now', taken: false })?.taken, false);
  assert.equal(toldOf({ id: 'IN1', kind: 'tell', said: 'Made-up hi', at: '2026-01-01T00:00:00.000Z', to: 'run', line, when: 'now' })?.taken, true);
});


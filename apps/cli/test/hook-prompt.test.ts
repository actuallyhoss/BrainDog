/**
 * `braindog hook prompt` (UserPromptSubmit) and `braindog hook stop` (Stop), and the watcher (agents and MCP plan
 * §2.3 C; W2-D): what he told the run reaches it on the next prompt, once each, the stop or pause first; a turn may not
 * end once per instruction while the run owes him a reply, never when a Stop hook already continued the turn and never
 * while he has stopped or paused it; and the watcher answers what a prompt would, for an idle session.
 *
 * THE OUTPUT IS THE SHAPE CLAUDE CODE 2.1.304'S OWN SCHEMA TAKES: `hookSpecificOutput.additionalContext` for
 * UserPromptSubmit, and `decision: "block"` with `reason` for Stop, whose input says `stop_hook_active`.
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';


import {
  AT_TURN_END,
  inboxPath,
  markTurn,
  NO_STATE,
  PROMPT_MOST,
  promptFor,
  readState,
  runHook,
  statePath,
  stopFor,
  toldOf,
  toolFor,
  wakeFor,
  watchHook,
  watchPath,
  WHILE_WORKING,
  writeInbox,
  type HookEvent,
  type Inbox,
  type Told,
} from '../src/inbox-file.ts';

/** The denial's or the held turn's reason, from a hook's answer that is one. */
const why = (x: unknown): string => (x as { reason: string }).reason;

const scratch = mkdtempSync(join(tmpdir(), 'braindog-hook-prompt-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const envFor = () => ({ XDG_CONFIG_HOME: join(scratch, `config${String(n++)}`) });

const tell = (id: string, more: Record<string, unknown> = {}): Told =>
  toldOf({ id, kind: 'tell', said: `Merge wave ${id}`, at: '2026-10-21T11:59:00Z', to: 'run', line: `Mara said in BrainDog (${id}): "Merge wave ${id}". Take it with instructions take ${id}.`, ...more })!;
const fresh = (more: Partial<Inbox> = {}): Inbox => ({
  v: 1,
  host: 'https://brain.dog/acme',
  run: 'S883',
  stamp: 'v41',
  at: new Date().toISOString(),
  pending: [],
  stop: null,
  stop_line: null,
  hooks: true,
  reported: [],
  ...more,
});
const turn = (more: Partial<HookEvent> = {}): HookEvent => ({ session: 's1', tool: '', server: undefined, agent: null, continued: false, ...more });

test('A PROMPT IS TOLD EACH NEW INSTRUCTION ONCE, in his voice, and the next prompt is told nothing again', () => {
  const inbox = fresh({ pending: [tell('IN4'), tell('IN5')] });
  const first = promptFor(inbox, NO_STATE)!;
  assert.equal(first.context, [tell('IN4').line, tell('IN5').line].join('\n'));
  assert.deepEqual(first.state.shown, { IN4: 'prompt', IN5: 'prompt' });
  assert.equal(promptFor(inbox, first.state), null);
  const later = promptFor(fresh({ pending: [tell('IN4'), tell('IN5'), tell('IN6')] }), first.state)!;
  assert.equal(later.context, tell('IN6').line);
});

test('A STOP IS SAID FIRST AND ONCE, and the stop instruction itself is not said twice', () => {
  const line = 'Mara stopped this run in BrainDog (IN7): "Wait". Reply with instructions, then end.';
  const inbox = fresh({ stop: { kind: 'stop', id: 'IN7', said: 'Wait' }, stop_line: line, pending: [toldOf({ id: 'IN7', kind: 'stop', said: 'Wait', line })!, tell('IN4')] });
  const first = promptFor(inbox, NO_STATE)!;
  assert.equal(first.context, `${line}\n${tell('IN4').line}`);
  assert.equal(first.state.said_stop, 'IN7');
  assert.equal(first.state.shown.IN7, 'prompt', 'the stop was not reported as seen');
  assert.equal(promptFor(inbox, first.state), null);
});

test('A LONG LIST IS CUT, and says how many more and where they are', () => {
  const many = Array.from({ length: 40 }, (_, i) => tell(`IN${String(100 + i)}`, { line: `Mara said in BrainDog (IN${String(100 + i)}): "${'x'.repeat(200)}". Take it.` }));
  const out = promptFor(fresh({ pending: many }), NO_STATE)!;
  assert.ok(out.context.length <= PROMPT_MOST + 80, String(out.context.length));
  assert.match(out.context, /\nAnd \d+ more from the person: call instructions to read them\.$/u);
  const left = Number(/And (\d+) more/u.exec(out.context)![1]);
  assert.equal(Object.keys(out.state.shown).length, 40 - left, 'an instruction cut off was marked shown');
});

test('RUN WHOLE: the JSON for UserPromptSubmit, written once, the state kept between prompts', () => {
  const env = envFor();
  const stdin = JSON.stringify({ session_id: 's1', cwd: '/w', hook_event_name: 'UserPromptSubmit', prompt: 'carry on' });
  writeInbox(inboxPath(env, 's1'), fresh({ pending: [tell('IN4')] }));
  assert.deepEqual(JSON.parse(runHook('prompt', stdin, env)), { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: tell('IN4').line } });
  assert.equal(runHook('prompt', stdin, env), '');
  assert.deepEqual(readState(statePath(env, 's1')).shown, { IN4: 'prompt' });
});

test('A TURN THAT OWES A REPLY IS HELD ONCE, per instruction, and let go when a Stop hook already continued it', () => {
  /* AS THE PULSE ANSWERS IT, with no `taken`: the line asking for the reply is what says it was taken. */
  const { taken: _no, ...raw } = tell('IN4');
  const taken = toldOf({ ...raw, said: 'Merge', line: 'Mara said in BrainDog (IN4): "Merge". Reply with instructions reply IN4 when it is done.' })!;
  assert.equal(taken.taken, true);
  const inbox = fresh({ pending: [taken] });
  const held = stopFor(inbox, NO_STATE, turn())!;
  assert.match(why(held), /^Reply to IN4 with instructions before you stop: say what you did, or that it needs the person\. They said: "Merge"\.$/u);
  assert.equal(stopFor(inbox, held.state, turn()), null, 'held twice for one instruction');
  assert.equal(stopFor(inbox, NO_STATE, turn({ continued: true })), null, 'stop_hook_active was not respected');
  assert.equal(stopFor(inbox, NO_STATE, turn({ agent: 'a1' })), null);
  /* NOT TAKEN AND NOT SHOWN: nothing is owed yet, and the turn's end hands it (`stopFor`'s first case). Shown to this run
     on a prompt: it is owed. */
  assert.ok('context' in stopFor(fresh({ pending: [tell('IN5')] }), NO_STATE, turn())!);
  assert.ok('reason' in stopFor(fresh({ pending: [tell('IN5')] }), { ...NO_STATE, shown: { IN5: 'prompt' } }, turn())!);
  /* TO AN AGENT KIND, shown but not taken by this run: another run may have it. */
  assert.equal(stopFor(fresh({ pending: [tell('IN6', { to: 'agent' })] }), { ...NO_STATE, shown: { IN6: 'prompt' } }, turn()), null);
  /* STOPPED OR PAUSED, the run is to wait or end, so the turn is never held. */
  assert.equal(stopFor(fresh({ pending: [taken], stop: { kind: 'pause', id: 'IN8', said: '' } }), NO_STATE, turn()), null);
});

test('A RUN THAT COMMITTED IS ASKED FOR ITS LEARNINGS ONCE BEFORE IT ENDS, and never loops', () => {
  assert.equal(stopFor(fresh(), NO_STATE, turn()), null, 'no commit, nothing asked');
  const committed = fresh({ committed: true });
  const asked = stopFor(committed, NO_STATE, turn())!;
  assert.match(why(asked), /^You committed in this run\. .*create learnings with topic set to the skill it bears on/u);
  assert.equal(stopFor(committed, asked.state, turn()), null, 'asked twice in one run');
  assert.equal(stopFor(committed, NO_STATE, turn({ continued: true })), null, 'stop_hook_active was not respected');
  assert.equal(stopFor(committed, NO_STATE, turn({ agent: 'a1' })), null, 'a subagent is not asked');
  assert.equal(stopFor(fresh({ committed: true, stop: { kind: 'stop', id: 'IN9', said: '' } }), NO_STATE, turn()), null, 'never while he holds the run');
  /* AN INSTRUCTION OWED IS ANSWERED FIRST, and the learning is asked at the next end. */
  const taken = toldOf({ ...tell('IN4'), taken_by: 'S883' })!;
  const first = stopFor(fresh({ committed: true, pending: [taken] }), NO_STATE, turn())!;
  assert.match(why(first), /^Reply to IN4/u);
  assert.match(why(stopFor(fresh({ committed: true, pending: [taken] }), first.state, turn())), /^You committed in this run/u);

  /* WHOLE: the Stop JSON once, then nothing, and the state keeps that it asked. */
  const env = envFor();
  writeInbox(inboxPath(env, 's2'), committed);
  const end = JSON.stringify({ session_id: 's2', cwd: '/w', hook_event_name: 'Stop', stop_hook_active: false });
  const said = JSON.parse(runHook('stop', end, env)) as { decision: string; reason: string };
  assert.equal(said.decision, 'block');
  assert.equal(runHook('stop', end, env), '', 'asked twice');
  assert.equal(readState(statePath(env, 's2')).learned, true);
});

test('RUN WHOLE: the JSON for Stop, and stop_hook_active read from the event', () => {
  const env = envFor();
  writeInbox(inboxPath(env, 's1'), fresh({ pending: [toldOf({ ...tell('IN4'), taken_by: 'S883' })!] }));
  const active = JSON.stringify({ session_id: 's1', cwd: '/w', hook_event_name: 'Stop', stop_hook_active: true });
  assert.equal(runHook('stop', active, env), '');
  const said = JSON.parse(runHook('stop', active.replace('true', 'false'), env)) as { decision: string; reason: string };
  assert.equal(said.decision, 'block');
  assert.match(why(said), /^Reply to IN4 with instructions before you stop/u);
  assert.equal(runHook('stop', active.replace('true', 'false'), env), '', 'held twice');
});

test('THE WATCHER ANSWERS WHAT A PROMPT WOULD as soon as it comes, and nothing when nothing comes by its deadline', async () => {
  const env = envFor();
  const stdin = JSON.stringify({ session_id: 's1', cwd: '/w', hook_event_name: 'Stop', stop_hook_active: false });
  writeInbox(inboxPath(env, 's1'), fresh());
  assert.equal(await watchHook(stdin, env, Date.now() + 120, 30), null);
  setTimeout(() => writeInbox(inboxPath(env, 's1'), fresh({ pending: [tell('IN4')] })), 60).unref();
  assert.equal(await watchHook(stdin, env, Date.now() + 2_000, 20), tell('IN4').line);
  assert.equal(readState(statePath(env, 's1')).shown.IN4, 'prompt');
  assert.equal(await watchHook(stdin, env, Date.now() + 80, 20), null, 'the same instruction woke the session twice');
});

test('SENT NOW REACHES A WORKING RUN AT ITS NEXT TOOL CALL, beside the call, once, to the lead, and never while it is held', () => {
  const now = tell('IN4');
  const queued = tell('IN5', { when: 'next' });
  const inbox = fresh({ pending: [now, queued] });
  const call = turn({ tool: 'Bash' });
  const first = toolFor(inbox, NO_STATE, call)!;
  assert.ok('context' in first, 'a word sent now was a denial');
  assert.equal(first.context, `${now.line}\n${WHILE_WORKING}`, 'the queued one went with it');
  assert.deepEqual(first.state.shown, { IN4: 'tool' });
  assert.equal(toolFor(inbox, first.state, call), null, 'said twice');
  assert.equal(toolFor(inbox, NO_STATE, turn({ tool: 'Bash', agent: 'a1' })), null, 'a helper was handed it');
  assert.equal(toolFor(inbox, NO_STATE, turn({ tool: 'mcp__braindog__context' })), null, "BrainDog's own answer says it");
  /* NOT FOR WHOEVER IS NEXT, and not one it took: those wait for a prompt, or are read. */
  assert.equal(toolFor(fresh({ pending: [tell('IN6', { to: 'anyone' })] }), NO_STATE, call), null);
  assert.equal(toolFor(fresh({ pending: [toldOf({ ...tell('IN7'), taken_by: 'S883' })!] }), NO_STATE, call), null);
  /* HIS STOP SWITCH OFF STILL HANDS A WORD; A PAUSE HANDS NOTHING BUT ITSELF. */
  assert.ok('context' in toolFor({ ...inbox, hooks: false }, NO_STATE, call)!);
  const paused = toolFor(fresh({ pending: [now], stop: { kind: 'pause', id: 'IN8', said: '' } }), NO_STATE, call)!;
  assert.ok('reason' in paused);
});

test('QUEUED WAITS FOR THE TURN TO END, then keeps it going with the word, once; whoever is next is never handed it there', () => {
  const queued = tell('IN5', { when: 'next' });
  const inbox = fresh({ pending: [queued] });
  assert.equal(toolFor(inbox, NO_STATE, turn({ tool: 'Bash' })), null, 'a queued word went mid-turn');
  const end = stopFor(inbox, NO_STATE, turn())!;
  assert.ok('context' in end);
  assert.equal(end.context, `${queued.line}\n${AT_TURN_END}`);
  assert.deepEqual(end.state.shown, { IN5: 'prompt' });
  /* A TURN A STOP HOOK CONTINUED IS STILL HANDED A NEW WORD; the reply it owes is asked only on a fresh end. */
  assert.ok('context' in stopFor(inbox, NO_STATE, turn({ continued: true }))!);
  assert.equal(stopFor(inbox, end.state, turn({ continued: true })), null);
  assert.ok('reason' in stopFor(inbox, end.state, turn())!, 'the reply it owes was not asked');
  assert.equal(stopFor(fresh({ pending: [tell('IN6', { to: 'anyone' })] }), NO_STATE, turn()), null);
  /* WHOLE: the Stop JSON is feedback that continues, not a block. */
  const env = envFor();
  writeInbox(inboxPath(env, 's3'), inbox);
  const said = JSON.parse(runHook('stop', JSON.stringify({ session_id: 's3', cwd: '/w', hook_event_name: 'Stop', stop_hook_active: false }), env)) as Record<string, unknown>;
  assert.deepEqual(said, { hookSpecificOutput: { hookEventName: 'Stop', additionalContext: end.context } });
  const env2 = envFor();
  writeInbox(inboxPath(env2, 's4'), fresh({ pending: [tell('IN4')] }));
  const tool = JSON.parse(runHook('tool', JSON.stringify({ session_id: 's4', cwd: '/w', hook_event_name: 'PreToolUse', tool_name: 'Bash' }), env2)) as Record<string, unknown>;
  assert.deepEqual(tool, { hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `${tell('IN4').line}\n${WHILE_WORKING}` } });
});

test('THE WATCHER WAKES ONLY FOR WHAT WAS SENT THIS RUN, and gives way to a newer watcher or his next prompt', async () => {
  const env = envFor();
  const stdin = JSON.stringify({ session_id: 's5', cwd: '/w', hook_event_name: 'Stop', stop_hook_active: false });
  writeInbox(inboxPath(env, 's5'), fresh({ pending: [tell('IN6', { to: 'anyone' })] }));
  assert.equal(await watchHook(stdin, env, Date.now() + 120, 30), null, 'woken for whoever is next');
  assert.equal(wakeFor(fresh({ pending: [tell('IN6', { to: 'anyone' })] }), NO_STATE), null);
  /* A NEWER WATCHER HOLDS THE SESSION: this one ends. */
  writeFileSync(watchPath(env, 's5'), 'other\n');
  assert.equal(await watchHook(stdin, env, Date.now() + 2_000, 20, 'mine'), null);
  /* HIS NEXT PROMPT REMOVES THE MARK (the hook script): this one ends. */
  writeFileSync(watchPath(env, 's5'), 'mine\n');
  setTimeout(() => rmSync(watchPath(env, 's5')), 40).unref();
  const started = Date.now();
  assert.equal(await watchHook(stdin, env, Date.now() + 2_000, 20, 'mine'), null);
  assert.ok(Date.now() - started < 1_000, 'the watcher waited on after his prompt');
  /* A TURN AT WORK IS NEVER WOKEN, a turn a Stop hook kept going too; once it rests, the word wakes it. */
  writeInbox(inboxPath(env, 's5'), fresh({ pending: [tell('IN7')] }));
  markTurn(env, 's5', 'work');
  assert.equal(await watchHook(stdin, env, Date.now() + 120, 20), null, 'woken mid-turn');
  setTimeout(() => markTurn(env, 's5', 'rest'), 40).unref();
  assert.equal(await watchHook(stdin, env, Date.now() + 2_000, 20), tell('IN7').line);
});

test('THE 50 MS BUDGET for a prompt with one instruction, in process', () => {
  const env = envFor();
  const stdin = JSON.stringify({ session_id: 's1', cwd: '/w', hook_event_name: 'UserPromptSubmit', prompt: 'x' });
  const times: number[] = [];
  for (let i = 0; i < 20; i++) {
    writeInbox(inboxPath(env, 's1'), fresh({ pending: [tell(`IN${String(i + 10)}`)] }));
    const began = performance.now();
    assert.notEqual(runHook('prompt', stdin, env), '');
    times.push(performance.now() - began);
  }
  const sorted = times.sort((a, b) => a - b);
  process.stdout.write(`# hook prompt in process: median ${sorted[10]!.toFixed(2)} ms, slowest ${sorted.at(-1)!.toFixed(2)} ms\n`);
  assert.ok(sorted[10]! < 50);
});

/**
 * Something sent "now" reaches the run once, however many tool hooks run at the same moment (`inbox-file.ts`,
 * `hooks/braindog-hook.sh`). Every word here is made up.
 *
 * WHAT IS HELD: Claude Code runs the PreToolUse hook of every tool call in a batch side by side. Three at once, each a
 * real `sh` running the hook script on its own temporary config folder, print the instruction once between them: by
 * the file made ready before (the shell's path) and by Node deciding from the files (a tool on another server, which
 * the shell hands to Node). A stop's denial still reaches every one of them.
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { inboxPath, readyPath, sessionsDir, toldOf, writeFlags, writeInbox, type Inbox } from '../src/inbox-file.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-hook-race-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'braindog-hook.sh');
const SESSION = '0d9e8f7a-race-4c3b-9a8f-made0up00001';
let n = 0;

/** A fresh config folder holding one session's inbox: one thing sent this run now, or a stop. */
function machine(stop = false) {
  const env = { XDG_CONFIG_HOME: join(scratch, `config${String(n++)}`) };
  const inbox: Inbox = {
    v: 1,
    host: 'https://brain.dog/made-up',
    run: 'S12',
    stamp: 'v3',
    at: new Date().toISOString(),
    pending: [toldOf({ id: 'IN41', kind: 'tell', said: 'Use the made-up staging list', at: new Date().toISOString(), to: 'run', line: 'Mara said in BrainDog (IN41): "Use the made-up staging list". Take it with instructions take IN41.' })!],
    stop: stop ? { kind: 'stop', id: 'IN42', said: 'Hold it' } : null,
    stop_line: null,
    hooks: true,
    reported: [],
  };
  writeInbox(inboxPath(env, SESSION), inbox);
  writeFlags(env, SESSION, Date.now(), inbox);
  return env;
}

/** One tool hook, as Claude Code runs it, and what it printed. */
function hook(env: Record<string, string>, tool: string, server?: string): Promise<string> {
  return new Promise((done) => {
    const child = spawn('sh', [SCRIPT, 'tool'], { env: { PATH: process.env.PATH ?? '', HOME: scratch, ...env }, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (c: string) => (out += c));
    child.on('close', () => done(out));
    child.stdin.end(JSON.stringify({ session_id: SESSION, cwd: scratch, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: {}, ...(server === undefined ? {} : { mcp_server: server }) }));
  });
}

/** Three tool hooks at once, `rounds` times over, each round on a fresh machine; how many printed IN41 in each round. */
async function rounds(count: number, tool: string, server?: string, stop = false): Promise<number[]> {
  const said: number[] = [];
  for (let i = 0; i < count; i++) {
    const env = machine(stop);
    const outs = await Promise.all([hook(env, tool, server), hook(env, tool, server), hook(env, tool, server)]);
    said.push(outs.filter((o) => o.includes(stop ? 'IN42' : 'IN41')).length);
    /* NOTHING LEFT BEHIND: a claimed file is put in place or taken away. */
    assert.deepEqual(
      readdirSync(sessionsDir(env)).filter((f) => /\.\d+$|\.\d+\.state$|\.lock$/u.test(f)),
      [],
    );
  }
  return said;
}

test('THREE TOOL HOOKS AT ONCE, THE FILE MADE READY: what was sent now is printed by exactly one', { skip: process.platform === 'win32' }, async () => {
  const env = machine();
  assert.ok(readdirSync(sessionsDir(env)).includes(readyPath(env, SESSION, 'tool').split('/').pop()!), 'no ready file to race for');
  assert.deepEqual(await rounds(12, 'Bash'), Array(12).fill(1));
});

test('THREE TOOL HOOKS AT ONCE, NODE DECIDING: what was sent now is printed by exactly one', { skip: process.platform === 'win32' }, async () => {
  assert.deepEqual(await rounds(12, 'mcp__madeup__thing', 'madeup'), Array(12).fill(1));
});

test('A STOP STILL DENIES EVERY ONE of the tool calls that run at once', { skip: process.platform === 'win32' }, async () => {
  assert.deepEqual(await rounds(6, 'Bash', undefined, true), Array(6).fill(3));
  assert.deepEqual(await rounds(6, 'mcp__madeup__thing', 'madeup', true), Array(6).fill(3));
});

/** The Stop hook asks for a handoff after 15 prompts without one, once per 15 (`nudge` in the hook scripts, `noteHandoff`). */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { noteHandoff } from '../src/inbox-file.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-nudge-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const ID = '3f2c7a9e-1b2d-4c5e-8f90-a1b2c3d4e5f6';

const home = join(scratch, 'home');
const bin = join(scratch, 'bin');
const config = join(home, '.config');
mkdirSync(bin, { recursive: true });
mkdirSync(join(config, 'braindog', 'sessions'), { recursive: true });
/* A `node` that does nothing, so only the shell's own steps are seen. */
writeFileSync(join(bin, 'node'), '#!/bin/sh\nexit 0\n');
chmodSync(join(bin, 'node'), 0o755);
const env = { HOME: home, XDG_CONFIG_HOME: config, PATH: `${bin}:/usr/bin:/bin` };
const hook = (which: string, extra: Record<string, unknown> = {}) =>
  spawnSync('sh', [join(APP, 'hooks', 'braindog-hook.sh'), which], { input: JSON.stringify({ session_id: ID, hook_event_name: which, ...extra }), env, encoding: 'utf8' });

test('THE STOP HOOK ASKS FOR A HANDOFF AFTER 15 PROMPTS, ONCE PER 15, AND A HANDOFF ZEROES THE COUNT', () => {
  for (let i = 1; i <= 14; i++) {
    hook('prompt');
    assert.equal(hook('stop').stdout, '', `asked at ${String(i)} prompts`);
  }
  hook('prompt');
  const asked = hook('stop');
  assert.match(asked.stdout, /^\{"hookSpecificOutput":\{"hookEventName":"Stop","additionalContext":"BrainDog: 15 prompts since this run last handed off\. Call handoff \{next: /u);
  assert.doesNotThrow(() => JSON.parse(asked.stdout));
  assert.equal(asked.status, 0);
  /* Once: the next stop, and the next 14 prompts, say nothing. */
  assert.equal(hook('stop').stdout, '');
  for (let i = 1; i <= 14; i++) {
    hook('prompt');
    assert.equal(hook('stop').stdout, '');
  }
  hook('prompt');
  assert.match(hook('stop').stdout, /BrainDog: 30 prompts/u);
  /* A subagent's stop, or one a hook held open, is never asked. */
  for (let i = 0; i < 15; i++) hook('prompt');
  assert.equal(hook('stop', { agent_id: 'sub-1' }).stdout, '');
  assert.equal(hook('stop', { stop_hook_active: true }).stdout, '');
  /* A handoff call from the run zeroes the count. */
  noteHandoff(JSON.stringify({ session_id: ID, hook_event_name: 'PostToolUse', tool_name: 'mcp__braindog__handoff' }), env);
  assert.equal(readFileSync(join(config, 'braindog', 'sessions', `${ID}.prompts`), 'utf8'), '0 0\n');
  assert.equal(hook('stop').stdout, '');
});

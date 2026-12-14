/** A usage-limit stop fires StopFailure, which leaves the turn at rest as Stop does (`restAtFailure`). */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { markTurn, turnOf } from '../src/inbox-file.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-stopfail-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
const ENTRY = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'inbox-file.ts');
const env = { ...process.env, XDG_CONFIG_HOME: scratch, BRAINDOG_CONVERSATIONS: 'off' } as NodeJS.ProcessEnv;
const say = (event: Record<string, unknown>) => spawnSync(process.execPath, [ENTRY, 'say'], { env, input: JSON.stringify({ session_id: 'sf-1', cwd: scratch, ...event }) });

test('STOPFAILURE LEAVES THE TURN AT REST, even with conversations off; a subagent\'s does not', () => {
  markTurn(env, 'sf-1', 'work');
  say({ hook_event_name: 'StopFailure', agent_id: 'sub-1', error: 'rate_limit' });
  assert.equal(turnOf(env, 'sf-1'), 'work');
  say({ hook_event_name: 'PostToolUse' });
  assert.equal(turnOf(env, 'sf-1'), 'work');
  say({ hook_event_name: 'StopFailure', error: 'rate_limit' });
  assert.equal(turnOf(env, 'sf-1'), 'rest');
});

/**
 * What `braindog doctor` says each way a message reaches a session needs (`delivery.ts`). Every name here is made up.
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { deliveryLines, deliveryOf, runnerHere } from '../src/delivery.ts';
import { doctor } from '../src/doctor.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-delivery-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

test('EACH WAY SAYS WHERE IT WORKS AND WHAT THE REST NEED', () => {
  const ways = deliveryOf(
    [
      { name: 'studio', hooks: ['start', 'end', 'prompt', 'tool', 'stop', 'watch', 'permit'] },
      { name: 'lab', hooks: ['start', 'end', 'prompt', 'tool'] },
    ],
    { enrolled: true, service: false, resume: false },
  );
  const lines = deliveryLines(ways);
  assert.match(lines[0]!, /^How your messages reach a session here/u);
  assert.match(lines.find((l) => l.includes('Sent now'))!, /: ready in studio, lab\.$/u);
  assert.match(lines.find((l) => l.includes('Tool permissions'))!, /ready in studio; lab need the permission hook: run braindog install\./u);
  assert.match(lines.find((l) => l.includes('wakes'))!, /lab need the watch hook/u);
  assert.match(lines.find((l) => l.includes('closed session'))!, /needs braindog runner service install/u);
  assert.match(deliveryLines(deliveryOf([{ name: 'studio', hooks: [] }], { enrolled: false, service: false, resume: false })).at(-1)!, /braindog runner enrol/u);
  assert.match(deliveryLines(deliveryOf([{ name: 'studio', hooks: [] }], { enrolled: true, service: true, resume: true })).at(-1)!, /: ready in studio\.$/u);
});

test('THE RUNNER, READ FROM ITS FILES, and doctor prints the ways without counting them as places to fix', () => {
  const home = join(scratch, 'home');
  mkdirSync(join(home, '.braindog'), { recursive: true });
  mkdirSync(join(home, '.config', 'braindog'), { recursive: true });
  const hosts = join(home, '.config', 'braindog', 'hosts.json');
  writeFileSync(hosts, JSON.stringify({ hosts: { 'https://made-up.example': { runner: { value: 'x', expires: '2999-01-01' } } } }));
  writeFileSync(join(home, '.braindog', 'runner.json'), JSON.stringify({ repos: {}, allowed: { ['a'.repeat(64)]: { kind: 'resume', at: '' } }, waiting: {} }));
  assert.deepEqual(runnerHere(home, hosts, 'freebsd'), { enrolled: true, service: false, resume: true });

  const dir = join(home, '.claude');
  mkdirSync(dir, { recursive: true });
  const hook = (word: string) => ({ hooks: [{ type: 'command', command: `sh "/opt/made-up/braindog-hook.sh" ${word}` }] });
  writeFileSync(
    join(dir, 'settings.json'),
    JSON.stringify({ hooks: { SessionStart: [hook('start')], SessionEnd: [hook('end')], UserPromptSubmit: [hook('prompt'), hook('say')], PreToolUse: [hook('tool')], PostToolUse: [hook('beat')], Stop: [hook('stop'), hook('watch')] } }),
  );
  const out = doctor([], { home, env: { XDG_CONFIG_HOME: join(home, '.config') }, crontab: () => null, clients: [], ps: () => [], installed: () => null, runner: () => ({ enrolled: true, service: true, resume: true }) });
  const permit = out.lines.find((l) => l.includes('Tool permissions'));
  assert.ok(permit, 'doctor does not say how permissions reach him');
  assert.match(permit, /needs the permission hook: run braindog install/u);
  assert.ok(!out.report.places.some((p) => p.entry === 'hooks.PermissionRequest'), 'a way counted as a place to fix');
});

/** A `--print` or `--sdk-url` session is attached at its first prompt, not at its start (`deferredPath`). */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { deferredPath, headlessWords, hookStart, runWaiter, sessionPath } from '../src/hooks.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-deferred-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const folder = (name: string) => {
  const dir = join(scratch, `${name}${String(n++)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};
const ID = '3f2c7a9e-1b2d-4c5e-8f90-a1b2c3d4e5f6';

test('THE WORDS THAT MAKE A SESSION HEADLESS', () => {
  assert.equal(headlessWords(['claude', '-p', 'hello']), true);
  assert.equal(headlessWords(['claude', '--print']), true);
  assert.equal(headlessWords(['claude', 'remote-control', '--sdk-url', 'wss://x']), true);
  assert.equal(headlessWords(['claude', '--resume', 'abc']), false);
  assert.equal(headlessWords(['claude']), false);
});

test('A HEADLESS START ATTACHES NOTHING AND LEAVES A MARKER; ITS FIRST PROMPT ATTACHES', async (t) => {
  const seen: string[] = [];
  const server = createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      const method = new URL(req.url ?? '/', 'http://x').pathname.replace(/^\/api\//u, '');
      seen.push(method);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, value: method === 'attach' ? { session: { id: 'e_1' }, spoken: 'S9', resumed: false, project: null } : {} }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise<void>((done) => (server.closeAllConnections(), server.close(() => done()))));
  const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  const home = folder('home');
  const cwd = folder('work');
  const env = { XDG_CONFIG_HOME: join(home, '.config'), BRAINDOG_HOST: base, BRAINDOG_TOKEN: 'rec_test-deferred', BRAINDOG_TIMEOUT_MS: '2000' };
  const io = (stdin: string, headless: boolean) => ({ env, stdin, cwd, home, device: 'Mac', headless, write: () => undefined });

  await hookStart(io(JSON.stringify({ session_id: ID, cwd, hook_event_name: 'SessionStart', source: 'startup' }), true));
  assert.deepEqual(seen, [], 'a headless start attached');
  assert.ok(existsSync(deferredPath(env, ID)));
  assert.equal(existsSync(sessionPath(env, cwd, ID)), false);

  /* The first prompt starts the hook again; it is not headless-deferred twice, and it removes the marker. The turn it set stays at work. */
  await hookStart(io(JSON.stringify({ session_id: ID, cwd, hook_event_name: 'UserPromptSubmit', prompt: 'hi' }), true));
  assert.deepEqual(seen, ['attach']);
  assert.equal(existsSync(deferredPath(env, ID)), false);
  assert.ok(existsSync(sessionPath(env, cwd, ID)));

  /* A session that is not headless attaches at its start. */
  const other = 'aaaaaaaa-1111-4222-8333-444455556666';
  await hookStart(io(JSON.stringify({ session_id: other, cwd, hook_event_name: 'SessionStart', source: 'startup' }), false));
  assert.deepEqual(seen, ['attach', 'attach']);
});

test('THE PROMPT SCRIPT STARTS THE HOOK WHEN A MARKER WAITS, and not otherwise', { skip: process.platform === 'win32' }, () => {
  const home = folder('home');
  const bin = folder('bin');
  const ran = join(home, 'node-ran.txt');
  writeFileSync(join(bin, 'node'), `#!/bin/sh\necho "$@" > "${ran}"\n`);
  chmodSync(join(bin, 'node'), 0o755);
  const config = join(home, '.config');
  mkdirSync(join(config, 'braindog', 'sessions'), { recursive: true });
  const script = join(dirname(fileURLToPath(import.meta.url)), '..', 'hooks', 'braindog-hook.sh');
  const prompt = () => spawnSync('sh', [script, 'prompt'], { input: JSON.stringify({ session_id: ID, hook_event_name: 'UserPromptSubmit' }), env: { HOME: home, XDG_CONFIG_HOME: config, PATH: `${bin}:/usr/bin:/bin` }, encoding: 'utf8' });
  assert.equal(prompt().status, 0);
  assert.equal(existsSync(ran), false, 'Node started with no marker');
  writeFileSync(join(config, 'braindog', 'sessions', `${ID}.deferred`), 'x');
  assert.equal(prompt().status, 0);
  assert.ok(existsSync(ran), 'Node was not started for a waiting marker');
});

test('THE BRIDGE WAITS ONCE FOR THE START HOOK\'S RUN FILE instead of naming no run, and only for a hooked session', async () => {
  const held = { host: 'h', spoken: 'S7', client_id: ID, head_at_start: null, at: '' };
  const env = { CLAUDE_SESSION_ID: ID };
  /* The file turns up after 200 ms. */
  const at = Date.now() + 200;
  const wait = runWaiter(env, () => true, 2_000, () => false);
  const got = await wait(() => (Date.now() >= at ? held : undefined));
  assert.equal(got?.spoken, 'S7');
  /* A hook that never writes one costs the wait once, then nothing. */
  const never = runWaiter(env, () => true, 300, () => false);
  const t0 = Date.now();
  assert.equal(await never(() => undefined), undefined);
  assert.ok(Date.now() - t0 >= 250);
  const t1 = Date.now();
  assert.equal(await never(() => undefined), undefined);
  assert.ok(Date.now() - t1 < 100);
  /* No hooks, or a headless session, or no session id: no wait at all. */
  for (const w of [runWaiter(env, () => false, 2_000, () => false), runWaiter(env, () => true, 2_000, () => true), runWaiter({}, () => true, 2_000, () => false)]) {
    const t = Date.now();
    assert.equal(await w(() => undefined), undefined);
    assert.ok(Date.now() - t < 100);
  }
});

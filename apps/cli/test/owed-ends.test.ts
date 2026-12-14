/**
 * An end that does not land is owed, and sent again (`owed.ts`); a closed window's end is sent by the next start.
 * The host is a stub on node:http, as in `hook-beat.test.ts`.
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { hookBeat } from '../src/beat.ts';
import { hookEnd, hookFlush, hookStart, readSession, resendOwed, sessionPath, writeSession } from '../src/hooks.ts';
import { markTurn, sessionsDir } from '../src/inbox-file.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-owed-ends-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const folder = (name: string) => {
  const dir = join(scratch, `${name}${String(n++)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};

type Seen = { method: string; headers: IncomingHttpHeaders; body: string };

/** A host answering every call as taken, or, with `mode`, hanging or answering 503 on `end`. */
async function stub(t: { after: (fn: () => Promise<void>) => void }, mode: { end: 'ok' | 'hang' | 'down' } = { end: 'ok' }) {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => (body += chunk));
    req.on('end', () => {
      const method = new URL(req.url ?? '/', 'http://stub').pathname.replace(/^\/api\//u, '');
      seen.push({ method, headers: req.headers, body });
      if (method === 'end' && mode.end === 'hang') return;
      if (method === 'end' && mode.end === 'down') {
        res.writeHead(503, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ ok: false, refusal: { code: 'RECORD_UNAVAILABLE', fix: 'busy' } }));
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, value: method === 'attach' ? { session: { id: 'e_7' }, spoken: 'S9', resumed: false, project: null } : { run: 'S7', changed: true } }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise<void>((done) => (server.closeAllConnections(), server.close(() => done()))));
  return { base: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`, seen, mode };
}

const TOKEN = 'rec_test-owed-never-printed';
const ID = '3f2c7a9e-1b2d-4c5e-8f90-a1b2c3d4e5f6';
const OLD = '9a8b7c6d-1111-4222-8333-444455556666';

function machine(base: string) {
  const home = folder('home');
  const cwd = folder('work');
  const env = { XDG_CONFIG_HOME: join(home, '.config'), BRAINDOG_HOST: base, BRAINDOG_TOKEN: TOKEN, BRAINDOG_TIMEOUT_MS: '2000' };
  const io = (stdin: string) => ({ env, stdin, cwd, home, device: 'Mac', began: Date.now(), write: () => undefined });
  return { home, cwd, env, io };
}

/** The id of a process that is gone. */
const deadPid = (): string => String(spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))']).stdout);

const endEvent = (cwd: string, id: string) => JSON.stringify({ session_id: id, cwd, hook_event_name: 'SessionEnd', reason: 'other' });
const startEvent = (cwd: string, id: string) => JSON.stringify({ session_id: id, cwd, hook_event_name: 'SessionStart', source: 'startup' });

test('A WINDOW CLOSED AT REST, ITS PROCESS GONE, IS ENDED BY THE NEXT START (the trace of `endLost`)', async (t) => {
  const host = await stub(t);
  const m = machine(host.base);
  const other = folder('other');
  writeSession(sessionPath(m.env, other, OLD), { host: host.base, spoken: 'S7', client_id: OLD, head_at_start: null, at: new Date().toISOString(), pid: deadPid(), cwd: other });
  markTurn(m.env, OLD, 'rest');
  await hookStart(m.io(startEvent(m.cwd, ID)));
  const ended = host.seen.filter((s) => s.method === 'end');
  assert.equal(ended.length, 1, `end calls: ${JSON.stringify(host.seen.map((s) => s.method))}`);
  assert.equal(ended[0]!.headers['x-braindog-session'], 'S7');
});

const started = (m: ReturnType<typeof machine>, base: string) => writeSession(sessionPath(m.env, m.cwd, ID), { host: base, spoken: 'S7', client_id: ID, head_at_start: null, at: new Date().toISOString(), cwd: m.cwd });
const owedFiles = (m: ReturnType<typeof machine>) => (existsSync(sessionsDir(m.env)) ? readdirSync(sessionsDir(m.env)).filter((n) => n.endsWith('.end.owed')) : []);
const hookLogOf = (m: ReturnType<typeof machine>) => {
  try {
    return readFileSync(join(m.env.XDG_CONFIG_HOME, 'braindog', 'hook.log'), 'utf8');
  } catch {
    return '';
  }
};

test('THE END IS SENT FIRST, before the harvest and the command lines', async (t) => {
  const host = await stub(t);
  const m = machine(host.base);
  started(m, host.base);
  mkdirSync(join(m.cwd, '.claude'), { recursive: true });
  writeFileSync(join(m.cwd, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash(git status:*)'] } }));
  spawnSync('git', ['init', '-q'], { cwd: m.cwd });
  await hookEnd(m.io(endEvent(m.cwd, ID)));
  const methods = host.seen.map((s) => s.method);
  assert.equal(methods[0], 'end', JSON.stringify(methods));
  assert.deepEqual(owedFiles(m), []);
  assert.ok(readSession(sessionPath(m.env, m.cwd, ID))?.ended, 'the file does not say the end landed');
});

test('AN END THAT DOES NOT LAND IS OWED, LOGGED, AND SENT BY THE NEXT HOOK WHATEVER THE TURN SAYS', async (t) => {
  const host = await stub(t, { end: 'hang' });
  const m = machine(host.base);
  started(m, host.base);
  /* A turn at work and a live process: the checks `lostEnds` makes, which an owed end skips. */
  markTurn(m.env, ID, 'work');
  const took = Date.now();
  await hookEnd(m.io(endEvent(m.cwd, ID)));
  assert.ok(Date.now() - took < 4_000, 'the end held the hook');
  assert.equal(host.seen.filter((s) => s.method === 'end').length, 1);
  assert.equal(owedFiles(m).length, 1);
  assert.match(hookLogOf(m), /S7: the end did not land/u);
  assert.equal(hookLogOf(m).includes(TOKEN), false);
  assert.equal(readSession(sessionPath(m.env, m.cwd, ID))?.ended, undefined);

  /* The host answers again, and a hook of another session sends it: the run's own client id and place are kept. */
  host.mode.end = 'ok';
  const other = machine(host.base);
  const sent = await resendOwed(m.env, { key: host.base, base: host.base, token: TOKEN } as never, Date.now() + 5_000, 'another-session', false);
  assert.equal(sent, 1);
  const again = host.seen.filter((s) => s.method === 'end');
  assert.equal(again.length, 2);
  assert.equal(again[1]!.headers['x-braindog-session'], 'S7');
  assert.equal(again[1]!.headers['x-braindog-client'], ID);
  assert.deepEqual(owedFiles(m), []);
  assert.ok(readSession(sessionPath(m.env, m.cwd, ID))?.ended, 'the file does not say the end landed');
  void other;
});

test('AN OWED END IS KEPT WHILE THE HOST IS DOWN, and the live session\'s own waits for its hook', async (t) => {
  const host = await stub(t, { end: 'down' });
  const m = machine(host.base);
  started(m, host.base);
  await hookEnd(m.io(endEvent(m.cwd, ID)));
  assert.equal(owedFiles(m).length, 1);
  const to = { key: host.base, base: host.base, token: TOKEN } as never;
  assert.equal(await resendOwed(m.env, to, Date.now() + 5_000, null, false), 0);
  assert.equal(owedFiles(m).length, 1, 'a down host cost the owed end');
  /* The session running now is not ended by a hook of its own. */
  host.mode.end = 'ok';
  assert.equal(await resendOwed(m.env, to, Date.now() + 5_000, ID, false), 0);
  assert.equal(owedFiles(m).length, 1);
  assert.equal(await resendOwed(m.env, to, Date.now() + 5_000, null, false), 1);
});

test('THE BEAT SENDS AN OWED END', async (t) => {
  const host = await stub(t, { end: 'down' });
  const m = machine(host.base);
  started(m, host.base);
  await hookEnd(m.io(endEvent(m.cwd, ID)));
  assert.equal(owedFiles(m).length, 1);
  host.mode.end = 'ok';
  writeSession(sessionPath(m.env, m.cwd, 'a-new-one'), { host: host.base, spoken: 'S9', client_id: 'a-new-one', head_at_start: null, at: new Date().toISOString() });
  await hookBeat(m.io(JSON.stringify({ session_id: 'a-new-one', cwd: m.cwd, hook_event_name: 'PostToolUse' })));
  assert.deepEqual(owedFiles(m), []);
  assert.equal(host.seen.filter((s) => s.method === 'end').length, 2);
});

test('THE FLUSH SENDS AN OWED END', async (t) => {
  const host = await stub(t, { end: 'down' });
  const m = machine(host.base);
  started(m, host.base);
  await hookEnd(m.io(endEvent(m.cwd, ID)));
  host.mode.end = 'ok';
  await hookFlush(m.env);
  assert.deepEqual(owedFiles(m), []);
});

/** The outbox for writes a hook could not send (`owed.ts`), and the beat timer that moves only on a beat that landed. */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { BEAT_EVERY_MS, beatFresh, beatStamp, hookBeat } from '../src/beat.ts';
import { resendOwed, sendCommands, sessionPath, writeSession } from '../src/hooks.ts';
import { sessionsDir } from '../src/inbox-file.ts';
import { flushWrites, OWED_KEEP_MS, OWED_MOST, oweWrite, writesWaiting, type OwedWrite } from '../src/owed.ts';
import type { Position } from '../src/position.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-owed-writes-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const folder = (name: string) => {
  const dir = join(scratch, `${name}${String(n++)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};
const TOKEN = 'rec_test-writes-never-printed';
const ID = '3f2c7a9e-1b2d-4c5e-8f90-a1b2c3d4e5f6';
const at = (cwd: string): Position => ({ cwd, repo: null, remote: null, host: 'mac', branch: null, head: null });

function machine(base = 'http://127.0.0.1:1') {
  const home = folder('home');
  const cwd = folder('work');
  const env = { XDG_CONFIG_HOME: join(home, '.config'), BRAINDOG_HOST: base, BRAINDOG_TOKEN: TOKEN, BRAINDOG_TIMEOUT_MS: '2000' };
  return { home, cwd, env };
}
const logOf = (env: { XDG_CONFIG_HOME: string }) => {
  try {
    return readFileSync(join(env.XDG_CONFIG_HOME, 'braindog', 'hook.log'), 'utf8');
  } catch {
    return '';
  }
};
const write = (m: ReturnType<typeof machine>, a: Record<string, unknown>, now?: number) => oweWrite(m.env, { m: 'toolsSeen', a, host: 'h', spoken: 'S7', client_id: ID, at: at(m.cwd) }, now);

test('THE OUTBOX SENDS OLDEST FIRST, STOPS AT THE FIRST THAT MUST WAIT, AND KEEPS THE REST IN ORDER', async () => {
  const m = machine();
  for (const k of [1, 2, 3]) assert.ok(write(m, { k }));
  assert.deepEqual(writesWaiting(m.env).length, 1);
  const sentOrder: number[] = [];
  let first = await flushWrites(m.env, writesWaiting(m.env)[0]!, async (o) => (o.a.k === 2 ? 'retry' : (sentOrder.push(o.a.k as number), 'sent')), () => undefined);
  assert.deepEqual(sentOrder, [1]);
  assert.equal(first.left, 2);
  /* A write made meanwhile goes behind them. */
  write(m, { k: 4 });
  const again: number[] = [];
  first = await flushWrites(m.env, writesWaiting(m.env)[0]!, async (o) => (again.push(o.a.k as number), 'sent'), () => undefined);
  assert.deepEqual(again, [2, 3, 4]);
  assert.deepEqual(writesWaiting(m.env), []);
});

test('AN ENTRY A DAY OLD IS DROPPED AND SAID, one the host will never take is dropped and said, and the file is capped', async () => {
  const m = machine();
  const now = Date.now();
  write(m, { k: 1 }, now - OWED_KEEP_MS - 1_000);
  write(m, { k: 2 });
  write(m, { k: 3 });
  const said: string[] = [];
  const sent: number[] = [];
  await flushWrites(m.env, writesWaiting(m.env)[0]!, async (o) => (o.a.k === 3 ? 'drop' : (sent.push(o.a.k as number), 'sent')), (l) => said.push(l), now);
  assert.deepEqual(sent, [2]);
  assert.equal(said.length, 2);
  assert.match(said[0]!, /owed for a day/u);
  assert.match(said[1]!, /would not take it/u);
  /* The cap: no more than OWED_MOST entries wait. */
  let kept = 0;
  for (let i = 0; i < OWED_MOST + 20; i++) if (write(m, { i })) kept++;
  assert.equal(kept, OWED_MOST);
});

test('A COMMAND LIST THE HOST DID NOT TAKE IS KEPT, LOGGED WITHOUT ITS CONTENT, AND SENT BY THE NEXT HOOK', async () => {
  const seen: { method: string; body: string }[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString()));
    req.on('end', () => {
      seen.push({ method: new URL(req.url ?? '/', 'http://x').pathname.replace(/^\/api\//u, ''), body });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, value: {} }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  after(() => new Promise<void>((done) => (server.closeAllConnections(), server.close(() => done()))));
  const base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  const m = machine(base);
  mkdirSync(join(m.cwd, '.claude'), { recursive: true });
  writeFileSync(join(m.cwd, '.claude', 'settings.json'), JSON.stringify({ permissions: { allow: ['Bash(wrangler:*)'] } }));
  const to = { key: base, base, token: TOKEN } as never;
  const io = { env: m.env, stdin: '', cwd: m.cwd, write: () => undefined };
  const down = async () => ({ ok: false as const, refusal: { code: 'UNREACHABLE', fix: 'away' } });
  await sendCommands(io, to, at(m.cwd), { spoken: 'S7', client_id: ID }, [sessionPath(m.env, m.cwd, ID)], 1_000, down as never);
  assert.equal(writesWaiting(m.env).length, 1);
  assert.match(logOf(m.env), /toolsSeen S7: no answer in time, kept to send again/u);
  assert.equal(logOf(m.env).includes(TOKEN), false);
  assert.equal(logOf(m.env).includes('wrangler'), false);
  await resendOwed(m.env, to, Date.now() + 5_000, null, false);
  assert.deepEqual(seen.map((s) => s.method), ['toolsSeen']);
  assert.match(seen[0]!.body, /wrangler/u);
  assert.deepEqual(writesWaiting(m.env), []);
});

test('A BEAT THAT DID NOT LAND DOES NOT HOLD THE TIMER: the next tool call after a minute tries again', async () => {
  const m = machine();
  writeSession(sessionPath(m.env, m.cwd, ID), { host: 'http://127.0.0.1:1', spoken: 'S7', client_id: ID, head_at_start: null, at: new Date().toISOString() });
  const now = Date.now();
  const io = { env: m.env, stdin: JSON.stringify({ session_id: ID, cwd: m.cwd, hook_event_name: 'PostToolUse' }), cwd: m.cwd, home: m.home, write: () => undefined };
  assert.equal(await hookBeat(io, now), 'failed');
  const stamp = beatStamp(m.home, ID);
  assert.ok(existsSync(stamp));
  /* Fresh for a minute, so a flood of calls is still one attempt; then due, not five minutes on. */
  assert.equal(beatFresh(stamp, now + 30_000), true);
  assert.equal(beatFresh(stamp, now + 61_000), false);
  assert.ok(now + 61_000 < now + BEAT_EVERY_MS);
  assert.match(logOf(m.env), /beat S7: no answer in time, not sent/u);
  assert.ok(statSync(stamp).mtimeMs < now);
});

test('A DROPPED ATTACH AND A LOST MARK EACH LEAVE ONE LINE IN THE HOOK LOG, with no token and no body', async () => {
  const { hookStart } = await import('../src/hooks.ts');
  const m = machine();
  const io = { env: m.env, stdin: JSON.stringify({ session_id: ID, cwd: m.cwd, hook_event_name: 'SessionStart', source: 'startup' }), cwd: m.cwd, home: m.home, device: 'Mac', write: () => undefined };
  await hookStart(io);
  const log = logOf(m.env);
  assert.match(log, /attach -: no answer in time, not sent\./u);
  assert.equal(log.includes(TOKEN), false);
  assert.equal(log.trim().split('\n').length, 1);
});

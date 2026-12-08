#!/usr/bin/env node
/**
 * What one Claude Code session costs the record while it works: every call its bridge and its hooks make, per minute,
 * against a host on this machine, and how late what he waits on arrives.
 *
 *   node tools/agent-bench/hook-traffic.mjs [--minutes 5] [--json] [--cli apps/cli]
 *
 * A SESSION PLAYED, NOT A MODEL. The seed host in memory (`door-check/seed-host.mjs`), one agent key made with its
 * server key, and a home under the system's temporary folder that is nobody's. Then what Claude Code does: the bridge
 * (`braindog mcp`) started and greeted, the start hook, and turns of made-up tool calls, each one the hooks Claude Code
 * runs for it (`hooks/braindog-hook.sh` prompt, tool, say, beat, stop), with a question for him, a permission
 * notice and a turn's end in each turn, and a pause between turns. The seed's owner tells the run something twice, once
 * while it works and once while it rests.
 *
 * WHAT IT SAYS. Calls per minute by method, counted at a front between the command and the record, over the minutes
 * after the start settled and before the end. How long each conversation line waited between its hook and the record,
 * split into the ones he waits on (a question, a permission, a notice, a turn's answer or error: `urgentLine` in
 * `apps/cli/src/convo.ts`), his prompts, and the steps. And how long each thing he told the run took to reach the
 * session's inbox file, which is what the hooks and the watcher read.
 *
 * `--cli <folder>` runs another copy of the command's folder (an older build's, with this tree's `node_modules` linked
 * in), so an older command can be measured against this tree's record. `--older-record` answers each pulse as a record
 * from before 8 December does (no `takes`), so this command can be measured against the record that is live now; a
 * pulse that sends it what it would not know (`wait`, `convo`) is counted as `sent_unknown`.
 *
 * NOTHING OF THIS MACHINE'S OWN IS READ OR WRITTEN: `HOME`, `XDG_CONFIG_HOME` and `CLAUDE_CONFIG_DIR` point inside the
 * temporary folder, the environment is built from nothing but `PATH`, and the folder is removed after.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { startSeedHost } from '../door-check/seed-host.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const { values } = parseArgs({
  options: {
    minutes: { type: 'string', default: '5' },
    json: { type: 'boolean', default: false },
    cli: { type: 'string', default: join(HERE, '..', '..', 'apps', 'cli') },
    turn: { type: 'string', default: '100' },
    rest: { type: 'string', default: '30' },
    every: { type: 'string', default: '4' },
    dump: { type: 'string' },
    'older-record': { type: 'boolean', default: false },
  },
});
const MINUTES = Number(values.minutes);
const APP = resolve(values.cli);
const HOOK = join(APP, 'hooks', 'braindog-hook.sh');
const MAIN = join(APP, 'src', 'main.ts');
const OLDER = values['older-record'];
const TURN_S = Number(values.turn);
const REST_S = Number(values.rest);
const EVERY_S = Number(values.every);
/** The minutes counted start this long after the start hook, so the start's own work is not counted. */
const SETTLE_MS = 30_000;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? null : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/* ── the record and the front that counts ──────────────────────────────── */

const host = await startSeedHost();
const seen = [];
const front = createServer(async (req, res) => {
  const at = Date.now();
  const path = new URL(req.url ?? '/', 'http://x').pathname;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  let parsed = null;
  try {
    parsed = body.length > 0 ? JSON.parse(body.toString('utf8')) : null;
  } catch {
    parsed = null;
  }
  const row = { at, path, body: parsed, ms: 0 };
  seen.push(row);
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!['host', 'connection', 'content-length', 'transfer-encoding'].includes(k) && v !== undefined) headers[k] = Array.isArray(v) ? v.join(', ') : v;
  try {
    const got = await fetch(`${host.base}${req.url}`, { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body, redirect: 'manual' });
    const out = {};
    got.headers.forEach((v, k) => {
      if (!['connection', 'transfer-encoding', 'content-encoding', 'content-length'].includes(k)) out[k] = v;
    });
    let answer = Buffer.from(await got.arrayBuffer());
    row.ms = Date.now() - at;
    if (path === '/api/pulse')
      try {
        const json = JSON.parse(answer.toString('utf8'));
        row.held = json?.value?.held ?? null;
        /* `--older-record`: the pulse answered as a record before 8 December does, which says nothing of `takes`. */
        if (OLDER && json?.value && typeof json.value === 'object') {
          delete json.value.takes;
          answer = Buffer.from(JSON.stringify(json));
        }
      } catch {
        row.held = null;
      }
    res.writeHead(got.status, out);
    res.end(answer);
  } catch {
    res.writeHead(502).end();
  }
});
await new Promise((done) => front.listen(0, '127.0.0.1', done));
const base = `http://localhost:${front.address().port}`;

const asOwner = async (method, args) =>
  (
    await fetch(`${host.base}/api/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${host.key}` },
      body: JSON.stringify(args),
    })
  ).json();

const made = await asOwner('createToken', { scope: 'write', label: 'Hook traffic bench' });
if (made?.ok !== true || typeof made.value?.bearer !== 'string') throw new Error(`no agent key: ${made?.refusal?.fix ?? 'no reason'}`);

/* ── the home, the folder and the session ──────────────────────────────── */

const home = mkdtempSync(join(tmpdir(), 'braindog-hook-traffic-'));
const config = join(home, '.config');
mkdirSync(join(config, 'braindog'), { recursive: true, mode: 0o700 });
writeFileSync(
  join(config, 'braindog', 'hosts.json'),
  `${JSON.stringify({ default: base, hosts: { [base]: { token: { value: made.value.bearer, expires: new Date(Date.now() + 30 * 86_400_000).toISOString() } } } }, null, 2)}\n`,
  { mode: 0o600 },
);
const claude = join(home, '.claude');
mkdirSync(claude, { recursive: true });
const cwd = join(home, 'Developer', 'bench-repo');
mkdirSync(cwd, { recursive: true });
writeFileSync(join(cwd, 'README.md'), 'A made-up repository.\n');
const git = (...args) => spawnSync('git', args, { cwd, stdio: 'ignore', env: { PATH: process.env.PATH, HOME: home, GIT_CONFIG_NOSYSTEM: '1' } });
git('init', '-q', '-b', 'main');
git('add', '.');
git('-c', 'user.name=Bench', '-c', 'user.email=bench@bench.example', 'commit', '-q', '-m', 'Start');

const id = randomUUID();
const env = {
  PATH: process.env.PATH,
  HOME: home,
  TMPDIR: join(home, 'tmp'),
  XDG_CONFIG_HOME: config,
  CLAUDE_CONFIG_DIR: claude,
  CLAUDE_SESSION_ID: id,
  NODE_COMPILE_CACHE: join(home, '.braindog', 'cache', 'node'),
  BRAINDOG_AGENT: 'claude',
  LANG: 'en_US.UTF-8',
};
mkdirSync(env.TMPDIR, { recursive: true });
const sessions = join(config, 'braindog', 'sessions');
const fid = id.replace(/[^A-Za-z0-9_-]/gu, '_');

/** One hook, as Claude Code runs it: the script with its word, the event on standard input. Background unless awaited. */
const hook = (which, event) =>
  new Promise((done) => {
    const child = spawn('sh', [HOOK, which], { cwd, env, stdio: ['pipe', 'ignore', 'ignore'] });
    child.on('close', () => done());
    child.on('error', () => done());
    child.stdin.end(JSON.stringify({ session_id: id, transcript_path: join(home, 'none', 'never-read.jsonl'), cwd, ...event }));
  });
const pending = new Set();
const bg = (p) => {
  pending.add(p);
  void p.finally(() => pending.delete(p));
};

/* ── the bridge ─────────────────────────────────────────────────────────── */

const bridge = spawn(process.execPath, [MAIN, 'mcp'], { cwd, env, stdio: ['pipe', 'pipe', 'ignore'] });
bridge.stdout.on('data', () => {});
const write = (m) => bridge.stdin.write(`${JSON.stringify(m)}\n`);

const began = Date.now();
bg(hook('say', { hook_event_name: 'SessionStart', source: 'startup' }));
await hook('start', { hook_event_name: 'SessionStart', source: 'startup' });
write({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-code', version: '2.1.334' } } });
write({ jsonrpc: '2.0', method: 'notifications/initialized' });

/* THE RUN THE START HOOK ATTACHED, from the session file it wrote for this session. */
const held = (() => {
  try {
    for (const n of readdirSync(sessions).filter((n) => /^[0-9a-f]{12}-[0-9a-f]{12}\.json$/u.test(n))) {
      const f = JSON.parse(readFileSync(join(sessions, n), 'utf8'));
      if (f.client_id === id) return f;
    }
  } catch {
    /* No session file: the start did not attach. */
  }
  return null;
})();
if (held === null) throw new Error('the start hook attached no run');
const run = held.spoken;
console.error(`hook traffic: ${base}, run ${run}, ${MINUTES} min of turns of ${TURN_S} s, a tool call every ${EVERY_S} s, ${REST_S} s between turns`);

/* ── what he tells it, and how long until the inbox file holds it ─────── */

const told = [];
const tell = async (when) => {
  const out = await asOwner('instruct', { said: `Made-up instruction while it ${when}`, to: 'run', to_run: run });
  if (out?.ok !== true) return;
  const iid = out.value.id ?? out.value.instruction?.id;
  const t0 = Date.now();
  const inbox = join(sessions, `${fid}.inbox.json`);
  for (let i = 0; i < 1200; i++) {
    try {
      const f = JSON.parse(readFileSync(inbox, 'utf8'));
      if (Array.isArray(f.pending) && f.pending.some((p) => p.id === iid)) {
        told.push({ when, ms: Date.now() - t0 });
        return;
      }
    } catch {
      /* Not written yet. */
    }
    await sleep(100);
  }
  told.push({ when, ms: null });
};

/* ── the turns ─────────────────────────────────────────────────────────── */

const until = began + SETTLE_MS + MINUTES * 60_000;
const TOOLS = [
  { tool_name: 'Read', tool_input: { file_path: join(cwd, 'README.md') }, tool_response: { ok: true } },
  { tool_name: 'Edit', tool_input: { file_path: join(cwd, 'README.md'), old_string: 'a', new_string: 'b' }, tool_response: { ok: true } },
  { tool_name: 'Bash', tool_input: { command: 'node --test test/made-up.test.mjs', description: 'Run the tests' }, tool_response: { stdout: 'ok' } },
  { tool_name: 'Grep', tool_input: { pattern: 'made-up' }, tool_response: { files: [] } },
];
let turns = 0;
let toldWorking = false;
let toldResting = false;
while (Date.now() < until) {
  turns++;
  bg(hook('prompt', { hook_event_name: 'UserPromptSubmit', prompt: `Made-up ask number ${turns}` }));
  bg(hook('say', { hook_event_name: 'UserPromptSubmit', prompt: `Made-up ask number ${turns}` }));
  const turnEnd = Math.min(until, Date.now() + TURN_S * 1000);
  let n = 0;
  let asked = false;
  let permitted = false;
  while (Date.now() < turnEnd) {
    const t = TOOLS[n++ % TOOLS.length];
    bg(hook('tool', { hook_event_name: 'PreToolUse', tool_name: t.tool_name, tool_input: t.tool_input }));
    if (t.tool_name === 'Bash') bg(hook('say', { hook_event_name: 'PreToolUse', tool_name: t.tool_name, tool_input: t.tool_input }));
    await sleep(EVERY_S * 500);
    bg(hook('say', { hook_event_name: 'PostToolUse', tool_name: t.tool_name, tool_input: t.tool_input, tool_response: t.tool_response, duration_ms: 1200 }));
    bg(hook('beat', { hook_event_name: 'PostToolUse', tool_name: t.tool_name }));
    const into = TURN_S * 1000 - (turnEnd - Date.now());
    if (!asked && into > TURN_S * 400) {
      asked = true;
      const q = { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue or green?', options: [{ label: 'Blue' }, { label: 'Green' }] }] } };
      bg(hook('say', { hook_event_name: 'PreToolUse', ...q }));
    }
    if (!permitted && into > TURN_S * 600) {
      permitted = true;
      bg(hook('say', { hook_event_name: 'Notification', notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' }));
      bg(hook('say', { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'node scripts/made-up.mjs' } }));
    }
    if (!toldWorking && Date.now() - began > SETTLE_MS + 40_000) {
      toldWorking = true;
      bg(tell('works'));
    }
    await sleep(EVERY_S * 500);
  }
  bg(hook('stop', { hook_event_name: 'Stop', stop_hook_active: false }));
  bg(hook('say', { hook_event_name: 'Stop', stop_hook_active: false, last_assistant_message: `Made-up answer to ask ${turns}.` }));
  const restEnd = Math.min(until, Date.now() + REST_S * 1000);
  if (!toldResting && Date.now() < restEnd) {
    toldResting = true;
    await sleep(Math.min(5_000, restEnd - Date.now()));
    bg(tell('rests'));
  }
  while (Date.now() < restEnd) await sleep(250);
}
const ended = Date.now();

/* ── the end ───────────────────────────────────────────────────────────── */

await Promise.allSettled([...pending]);
bg(hook('say', { hook_event_name: 'SessionEnd', reason: 'other' }));
await hook('end', { hook_event_name: 'SessionEnd', reason: 'other' });
bridge.stdin.end();
await new Promise((done) => {
  const t = setTimeout(done, 8_000);
  bridge.on('close', () => {
    clearTimeout(t);
    done();
  });
});
await Promise.allSettled([...pending]);
await new Promise((done) => front.close(() => done()));
await host.close();
rmSync(home, { recursive: true, force: true });

/* ── what it came to ───────────────────────────────────────────────────── */

const from = began + SETTLE_MS;
const span = (ended - from) / 60_000;
const counted = seen.filter((r) => r.at >= from && r.at <= ended);
const byPath = {};
for (const r of counted) byPath[r.path] = (byPath[r.path] ?? 0) + 1;
const perMinute = Object.fromEntries(Object.entries(byPath).sort((a, b) => b[1] - a[1]).map(([p, n]) => [p, Math.round((n / span) * 100) / 100]));
const total = Math.round((counted.length / span) * 100) / 100;

/* EACH LINE'S WAIT, from its hook's time to the first call that carried it, which the record keeps it from (a call the
   front saw reached the record; a pulse keeps its lines before it waits). The same line carried again, by a pulse
   that went again after one cut short, is counted apart (`lines_sent_again`): the record keeps it once. */
const URGENT = (l) => ['answer', 'fail', 'permit', 'notice'].includes(l.k) || (l.k === 'doing' && typeof l.q === 'string');
const waits = { urgent: [], prompts: [], steps: [] };
const firstSeen = new Set();
let again = 0;
for (const r of seen) {
  const lines = r.path === '/api/conversationAdd' ? r.body?.lines : r.path === '/api/pulse' ? r.body?.convo : null;
  if (!Array.isArray(lines)) continue;
  for (const l of lines) {
    const t = Date.parse(l?.t);
    if (!Number.isFinite(t)) continue;
    if (typeof l.id === 'string' && firstSeen.has(l.id)) {
      again++;
      continue;
    }
    if (typeof l.id === 'string') firstSeen.add(l.id);
    (URGENT(l) ? waits.urgent : l.k === 'ask' ? waits.prompts : waits.steps).push(r.at - t);
  }
}
const pulses = counted.filter((r) => r.path === '/api/pulse');
const out = {
  minutes: Math.round(span * 100) / 100,
  turns,
  calls_per_minute: total,
  by_method_per_minute: perMinute,
  pulse_ms: { median: median(pulses.map((r) => r.ms)), max: Math.max(0, ...pulses.map((r) => r.ms)) },
  line_wait_ms: Object.fromEntries(Object.entries(waits).map(([k, xs]) => [k, { n: xs.length, median: median(xs), max: xs.length ? Math.max(...xs) : null }])),
  lines_sent_again: again,
  told_to_inbox_ms: told,
  ...(OLDER ? { sent_unknown: seen.filter((r) => r.path === '/api/pulse' && (r.body?.wait !== undefined || r.body?.convo !== undefined)).length } : {}),
};
/* `--dump <file>`: each call the front saw, when, how long, and the kinds and times of the lines it carried. */
if (values.dump)
  writeFileSync(
    values.dump,
    JSON.stringify(
      seen.map((r) => ({
        at: r.at - began,
        path: r.path,
        ms: r.ms,
        held: r.held,
        wait: r.body?.wait,
        lines: (r.path === '/api/conversationAdd' ? r.body?.lines : r.body?.convo)?.map?.((l) => `${l.k}@${Date.parse(l.t) - began}`),
      })),
      null,
      1,
    ),
  );
if (values.json) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`${out.minutes} min counted, ${turns} turns: ${total} calls a minute`);
  for (const [p, n] of Object.entries(perMinute)) console.log(`  ${p.padEnd(28)} ${n}`);
  console.log(`  pulse wall ms: median ${out.pulse_ms.median}, max ${out.pulse_ms.max}`);
  for (const [k, w] of Object.entries(out.line_wait_ms)) console.log(`  ${k} lines: ${w.n}, wait median ${w.median} ms, max ${w.max} ms`);
  for (const t of told) console.log(`  told while it ${t.when}: in the inbox file after ${t.ms === null ? 'never' : `${t.ms} ms`}`);
}
process.exit(existsSync(home) ? 1 : 0);

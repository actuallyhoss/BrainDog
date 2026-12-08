#!/usr/bin/env node
/**
 * What `attach` and `boot` cost the record itself, on a host on this machine shaped like his record: milliseconds of
 * the record's own time and the queries it asked, median of `--runs`, nobody's rows.
 *
 *   node tools/agent-bench/record-cost.mjs [--runs 5] [--his] [--json] [--prof <dir>] [--answers <file>] [--screens all|none|<a,b>]
 *
 * THE SHAPE IS THE START BENCH'S (`START_SHAPE`: 27 projects, 20 skills, 34 people, 300 runs, 35 questions waiting) and
 * a day of edits on top, two hundred over the last twenty-four hours, so the log a briefing reads since yesterday is as
 * long as his. The calls go through the host's own HTTP door, as the CLI's do, and each is timed where the record
 * answers it (`api.attach`, `api.boot`), so the network and the router are not in the number.
 *
 * EACH ATTACH IS A NEW SESSION, as each start hook's is: a run opened, which is a write, so nothing a read held for the
 * version before it stands. EACH BOOT FOLLOWS ONE EDIT, as a tab's does after a write elsewhere, for the same reason.
 * The answers are compared run to run, with what moves (the run's name, the clock) left out, so a change that made a
 * call faster by saying less shows here.
 *
 * AND THE APP'S SCREENS, CALL BY CALL (`--screens`, all of them unless told otherwise): every request Today, Work, Agents,
 * People, Money, Projects and a project's page send on a cold open, with the arguments the app sends them
 * (`screens.json`, written by `capture-screens.mjs` from the built app). Each is timed three times: COLD, after one edit,
 * as his record answers nearly every read while agents write to it, WARM, asked again at once, and AGAIN, once every
 * other screen has been opened after it with nothing written between, with what each open moved the version by. A
 * `reads` is one call, as the record answers it. Timed around the whole request on this machine's own host, so the JSON
 * going out and the firewall over it are in the number, and the network is not.
 */
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { parseArgs } from 'node:util';
import { Session } from 'node:inspector/promises';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { startSeedHost } from '../door-check/seed-host.mjs';
import { growSeed, HIS } from './big-seed.mjs';

const { values } = parseArgs({ options: { runs: { type: 'string', default: '5' }, json: { type: 'boolean', default: false }, prof: { type: 'string' }, answers: { type: 'string' }, his: { type: 'boolean', default: false }, screens: { type: 'string', default: 'all' } } });
const RUNS = Number(values.runs);
const HOUR = 3_600_000;
/** The start bench's shape (`start-hook.mjs`, 23 Oct): 27 projects, 20 skills, 34 people, 300 runs, 35 questions waiting. */
const SHAPE = { ...HIS, things: 27, skills: 20, people: 34, session: 300, questions: 35 };
/* `--his` GROWS IT TO HIS WHOLE RECORD OF 24 OCT instead (`big-seed.mjs`: 910 runs, 38 skills, 30 projects), for what grows with his runs. */
const GROWN = values.his ? HIS : SHAPE;

/* EVERY QUERY THE RECORD PREPARES, counted while a timed call runs. */
let queries = 0;
/* The timed call running now, whose queries `BENCH_SQL` counts. */
let calling = null;
const prepare = DatabaseSync.prototype.prepare;
/* `BENCH_SQL=1` ALSO COUNTS EACH QUERY'S TEXT, printed per call at the end, to find the ones asked most. */
const texts = process.env.BENCH_SQL === '1' ? new Map() : null;
DatabaseSync.prototype.prepare = function (...args) {
  queries++;
  if (texts && calling !== null) {
    const text = `${calling} ${String(args[0]).replace(/\s+/gu, ' ').slice(0, 150)}`;
    texts.set(text, (texts.get(text) ?? 0) + 1);
  }
  return prepare.apply(this, args);
};

const host = await startSeedHost({
  grow: (kernel) => {
    growSeed(kernel, GROWN);
    const made = kernel.create('things', { name: 'Bench', lane: 'building', repos: ['https://github.com/bench/repo-0.git'] }, { actor: 'p_seed' });
    if (!made.ok) throw new Error(`no bench project: ${made.refusal?.fix ?? 'no reason'}`);
    /* A DAY OF EDITS: tasks and projects changed over the last day, each its own line of the log. */
    const now = Date.now();
    const tasks = kernel.count('tasks');
    const things = kernel.count('things');
    for (let i = 0; i < 200; i++) {
      const at = now - 24 * HOUR + i * 7 * 60_000;
      const out =
        i % 4 === 0
          ? kernel.backdate(at, () => kernel.update('things', `things#${1 + (i % things)}`, { about: `Edited on the day, ${i}` }, { actor: 'p_seed' }))
          : kernel.backdate(at, () => kernel.update('tasks', `tasks#${1 + (i % tasks)}`, { why: `Edited on the day, ${i}` }, { actor: 'p_seed' }));
      if (!out.ok) throw new Error(`no edit ${i}: ${out.refusal?.code} ${out.refusal?.fix}`);
    }
  },
});
const api = host.api;

/* TIMED WHERE THE RECORD ANSWERS: the method the host calls, wrapped, so the router and the network are not counted. */
const timed = [];
for (const name of ['attach', 'boot']) {
  const inner = api[name].bind(api);
  api[name] = async (...args) => {
    const q0 = queries;
    const t0 = performance.now();
    const c0 = process.cpuUsage();
    calling = name;
    const out = await inner(...args).finally(() => (calling = null));
    const cpu = process.cpuUsage(c0);
    timed.push({ name, ms: performance.now() - t0, cpu: (cpu.user + cpu.system) / 1000, queries: queries - q0 });
    return out;
  };
}

/* THE RECORD LEFT QUIET BEFORE EACH CALL: a write arms the drain, whose rules write lines of their own a moment later, and
   a call timed beside them is slower and reads a log in another order. */
const quiet = async () => {
  for (let i = 0, was = null; i < 60; i++) {
    await new Promise((done) => setTimeout(done, 250));
    const now = api.kernel.version();
    if (now === was) return;
    was = now;
  }
};
/* AND THE PROCESS IDLE: an answer handed back while the record draws again behind it (Today's `behind`) leaves CPU
   running after it, which the next timed call would be charged with. Idle is two windows of 50 ms with under a
   millisecond spent in each. */
const idle = async () => {
  for (let i = 0, calm = 0; i < 200 && calm < 2; i++) {
    const c0 = process.cpuUsage();
    await new Promise((done) => setTimeout(done, 50));
    const c = process.cpuUsage(c0);
    calm = (c.user + c.system) / 1000 < 1 ? calm + 1 : 0;
  }
};
const post = async (path, bearer, body, headers = {}) =>
  (await fetch(`${host.base}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${bearer}`, ...headers }, body: JSON.stringify(body) })).json();

await quiet();
const made = await post('createToken', host.key, { scope: 'write', label: 'Record cost bench' });
if (made?.ok !== true) throw new Error(`no agent key: ${made?.refusal?.fix ?? 'no reason'}`);
const bearer = made.value.bearer;
const session = (id) => ({ 'x-braindog-client': id, 'x-braindog-agent': 'claude', 'x-braindog-host': 'bench-mac', 'x-braindog-repo': 'repo-0', 'x-braindog-remote': 'https://github.com/bench/repo-0.git' });

/* WHAT MOVES FROM ONE CALL TO THE NEXT, left out of the comparison: the run's own name and row, and the clock. */
const MOVES = new Set(['now', 'at', 'ts', 'id', 'spoken', 'session', 'started', 'last_seen', 'updated_at', 'created_at', 'opened_at', 'version', 'age', 'seconds', 'client_id', 'token_id', 'age_s', 'ran_s', 'rowid', 'upTo']);
/* AND THE NEWS'S OWN LINES, whose order is when the drain's rules wrote theirs beside the bench's writes: two runs of one
   tree list them in two orders. Their count stays. */
const steady = (value) =>
  JSON.stringify(value, (k, v) => (MOVES.has(k) ? undefined : k === 'events' && Array.isArray(v) ? v.length : typeof v === 'string' ? v.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/gu, '<when>').replace(/\b[0-9A-HJKMNP-TV-Z]{26}\b/gu, '<ulid>') : v));

/* AN ANSWER AS TEXT, steadied the same way: parsed when it is JSON, else as it came. */
const steadyText = (text) => {
  try {
    return steady(JSON.parse(text));
  } catch {
    return text;
  }
};

const one = async (name, call) => {
  await quiet();
  const before = timed.length;
  const out = await call();
  if (out?.ok !== true) throw new Error(`${name} refused: ${out?.refusal?.code} ${out?.refusal?.fix}`);
  return { ...timed[before], answer: out.value };
};

let profiler = null;
if (values.prof) {
  profiler = new Session();
  profiler.connect();
  await profiler.post('Profiler.enable');
  await profiler.post('Profiler.start');
}

/* ONE OF EACH FIRST, as a host's first calls after it woke, then the timed ones. */
await one('attach', () => post('attach', bearer, { source: 'startup', client_id: randomUUID(), branch: 'master', head: 'abc1234' }, session(randomUUID())));
await one('boot', () => post('boot', host.key, {}));
const results = { attach: [], boot: [], pages: [] };
let n = 0;
for (let i = 0; i < RUNS; i++) {
  const id = randomUUID();
  results.attach.push(await one('attach', () => post('attach', bearer, { source: 'startup', client_id: id, branch: 'master', head: 'abc1234' }, session(id))));
  await quiet();
  const edited = await post('update', host.key, { register: 'tasks', seq: 1, patch: { why: `Edited before boot ${n++}` } });
  if (edited?.ok !== true) throw new Error(`no edit: ${edited?.refusal?.code} ${edited?.refusal?.fix}`);
  results.boot.push(await one('boot', () => post('boot', host.key, {})));
  /* AND THE PAGES BOOT IS BUILT FROM (`kernel.pages()`), after one more write, which is the part of a boot that grows with his runs. */
  await post('update', host.key, { register: 'tasks', seq: 1, patch: { why: `Edited before pages ${n++}` } });
  await quiet();
  {
    const q0 = queries;
    const t0 = performance.now();
    const c0 = process.cpuUsage();
    const answer = api.kernel.pages();
    const cpu = process.cpuUsage(c0);
    results.pages.push({ ms: performance.now() - t0, cpu: (cpu.user + cpu.system) / 1000, queries: queries - q0, answer });
  }
}

/* THE PROFILE SO FAR IS ATTACH, BOOT AND PAGES; each screen call's cold ask is profiled on its own below, one file a call. */
if (profiler) {
  const { profile } = await profiler.post('Profiler.stop');
  mkdirSync(values.prof, { recursive: true });
  writeFileSync(join(values.prof, `record-cost-${Date.now()}.cpuprofile`), JSON.stringify(profile));
}

/* THE SCREENS: each call cold (one edit before it) and then warm, in the order the screen sends them. */
const SCREENS = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'screens.json'), 'utf8'));
/* TODAY DRAWN, NOT HANDED BACK AS IT WAS: the owner's Today answers the last drawing marked `behind` and draws again behind
   it, so the screens' own `today` times the copy. `today-drawn` asks each body `fresh`, which is the drawing itself, and
   `last` as a tab asks it beside `boot`, once a screen of each shape has asked it. */
const todays = (name) => (SCREENS[name] ?? []).filter((c) => c.name === 'today' && c.body?.body !== undefined);
SCREENS['today-drawn'] = [
  ...todays('today').map((c) => ({ ...c, body: { body: c.body.body, offer: c.body.offer, fresh: true } })),
  ...todays('today-phone').map((c) => ({ ...c, body: { body: c.body.body, offer: c.body.offer, fresh: true } })),
  { name: 'today', method: 'POST', body: { last: 'wide' } },
  { name: 'today', method: 'POST', body: { last: 'phone' } },
];
const asked = values.screens === 'none' ? [] : values.screens === 'all' ? Object.keys(SCREENS) : values.screens.split(',');
const calls = {};
const screenCpu = {};
const send = async (call) => {
  const url = `${host.base}/api/${call.name}${call.query ? `?${call.query}` : ''}`;
  const init = { method: call.method, headers: { authorization: `Bearer ${host.key}`, ...(call.body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(call.body === undefined ? {} : { body: JSON.stringify(call.body) }) };
  const t0 = performance.now();
  const c0 = process.cpuUsage();
  const res = await fetch(url, init);
  const text = await res.text();
  const cpu = process.cpuUsage(c0);
  return { ms: performance.now() - t0, cpu: (cpu.user + cpu.system) / 1000, status: res.status, text };
};
/* WHAT EACH OPEN OF A SCREEN MOVED THE VERSION BY, in its `again` pass. */
const opened = {};
for (let i = 0; i < RUNS; i++) {
  for (const screen of asked) {
    const list = SCREENS[screen];
    if (!Array.isArray(list)) throw new Error(`There is no screen called ${screen} in screens.json.`);
    let total = 0;
    for (const [at, call] of list.entries()) {
      await quiet();
      const edited = await post('update', host.key, { register: 'tasks', seq: 1, patch: { why: `Edited before ${screen} ${n++}` } });
      if (edited?.ok !== true) throw new Error(`no edit: ${edited?.refusal?.code} ${edited?.refusal?.fix}`);
      await quiet();
      await idle();
      if (profiler) await profiler.post('Profiler.start');
      const cold = await send(call);
      if (profiler) {
        const { profile } = await profiler.post('Profiler.stop');
        writeFileSync(join(values.prof, `${screen}-${String(at + 1).padStart(2, '0')}-${call.name}-${i + 1}.cpuprofile`), JSON.stringify(profile));
      }
      await idle();
      const warm = await send(call);
      if (cold.status >= 500) throw new Error(`${screen} ${call.name} answered ${cold.status}: ${cold.text.slice(0, 200)}`);
      total += cold.cpu;
      const key = `${screen} ${String(at + 1).padStart(2)} ${call.name}`;
      (calls[key] ??= []).push({ cold, warm, name: call.name });
    }
    (screenCpu[screen] ??= []).push(total);
  }
  /* AND EACH SCREEN OPENED AGAIN AFTER EVERY OTHER, with no write between (`again`): what a person moving from screen to
     screen waits for while nothing changed, and the version before and after each open, since a read writes nothing. */
  for (const screen of asked) {
    const before = (await quiet(), api.kernel.version());
    for (const [at, call] of SCREENS[screen].entries()) {
      await quiet();
      await idle();
      const again = await send(call);
      calls[`${screen} ${String(at + 1).padStart(2)} ${call.name}`][i].again = again;
    }
    await quiet();
    /* AND WHO WROTE WHAT MOVED IT: a run of a rule or a script the host's own timer started while the screen was open is
       not the screen's. */
    const moved = api.kernel.version() - before;
    const by = {};
    for (const e of moved > 0 ? api.kernel.eventsBefore(null, moved).filter((e) => e.rowid > before) : []) {
      const what = e.kind === 'pull' && (e.target ?? '').startsWith('declaration:') ? `${e.to?.quiet === 1 ? 'quiet ' : ''}${e.target.slice('declaration:'.length).split('.')[0]} run` : `${e.kind} by ${e.actor}`;
      by[what] = (by[what] ?? 0) + 1;
    }
    (opened[screen] ??= []).push({ moved, by });
  }
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const report = {};
for (const [name, rs] of Object.entries(results)) {
  report[name] = {
    ms: Math.round(median(rs.map((r) => r.ms)) * 10) / 10,
    cpu: Math.round(median(rs.map((r) => r.cpu)) * 10) / 10,
    least: Math.round(Math.min(...rs.map((r) => r.ms)) * 10) / 10,
    queries: median(rs.map((r) => r.queries)),
    bytes: median(rs.map((r) => JSON.stringify(r.answer).length)),
    each: rs.map((r) => Math.round(r.cpu)),
  };
}
/* EACH SCREEN'S CALLS, cold and warm, and by method: the record's CPU, median of the runs. */
const byName = {};
const screenReport = {};
for (const [key, rs] of Object.entries(calls)) {
  const cold = median(rs.map((r) => r.cold.cpu));
  const warm = median(rs.map((r) => r.warm.cpu));
  const again = median(rs.map((r) => r.again.cpu));
  screenReport[key] = { cold: Math.round(cold * 10) / 10, warm: Math.round(warm * 10) / 10, again: Math.round(again * 10) / 10, bytes: median(rs.map((r) => r.cold.text.length)) };
  const name = rs[0].name;
  (byName[name] ??= { n: 0, cold: 0, warm: 0, again: 0 }).n++;
  byName[name].cold += cold;
  byName[name].warm += warm;
  byName[name].again += again;
}
for (const b of Object.values(byName)) {
  b.cold = Math.round((b.cold / b.n) * 10) / 10;
  b.warm = Math.round((b.warm / b.n) * 10) / 10;
  b.again = Math.round((b.again / b.n) * 10) / 10;
}
const screenTotals = Object.fromEntries(Object.entries(screenCpu).map(([s, xs]) => [s, Math.round(median(xs))]));
const againTotals = Object.fromEntries(asked.map((s) => [s, Math.round(median(Array.from({ length: RUNS }, (_, i) => SCREENS[s].reduce((t, c, at) => t + calls[`${s} ${String(at + 1).padStart(2)} ${c.name}`][i].again.cpu, 0))))]));
/* `--answers <file>` WRITES EVERY ANSWER, steadied, one a line, so two trees' can be compared with `diff`. */
if (values.answers)
  writeFileSync(
    values.answers,
    [
      ...Object.entries(results).flatMap(([name, rs]) => rs.map((r) => `${name} ${steady(name === 'attach' ? r.answer.context : r.answer)}`)),
      ...Object.entries(calls).flatMap(([key, rs]) => rs.flatMap((r) => [`${key} cold ${r.cold.status} ${steadyText(r.cold.text)}`, `${key} warm ${r.warm.status} ${steadyText(r.warm.text)}`, `${key} again ${r.again.status} ${steadyText(r.again.text)}`])),
    ].join('\n') + '\n',
  );
if (values.json) process.stdout.write(`${JSON.stringify({ ...report, calls: screenReport, byName, screens: screenTotals, again: againTotals, opened }, null, 2)}\n`);
else {
  for (const [name, r] of Object.entries(report))
    console.log(`${name.padEnd(7)} ${String(r.ms).padStart(6)} ms (least ${String(r.least).padStart(5)})  ${String(r.cpu).padStart(6)} ms cpu  ${String(r.queries).padStart(5)} queries  ${String(r.bytes).padStart(7)} bytes  cpu each [${r.each.join(' ')}]`);
  if (Object.keys(screenReport).length > 0) {
    console.log('\nscreen call                 cold cpu  warm cpu  again cpu     bytes');
    for (const [key, r] of Object.entries(screenReport)) console.log(`${key.padEnd(26)} ${String(r.cold).padStart(8)} ${String(r.warm).padStart(9)} ${String(r.again).padStart(10)} ${String(r.bytes).padStart(9)}`);
    console.log('\nby method (mean of its calls)  n  cold cpu  warm cpu  again cpu');
    for (const [name, b] of Object.entries(byName).sort((a, b) => b[1].cold * b[1].n - a[1].cold * a[1].n)) console.log(`${name.padEnd(28)} ${String(b.n).padStart(3)} ${String(b.cold).padStart(9)} ${String(b.warm).padStart(9)} ${String(b.again).padStart(10)}`);
    console.log('\nscreen, cpu ms: every call cold, every call again after the other screens, and what each open moved the version by');
    for (const [s, t] of Object.entries(screenTotals))
      console.log(`${s.padEnd(14)} ${String(t).padStart(6)} ${String(againTotals[s]).padStart(6)}   ${(opened[s] ?? []).map((o) => `+${o.moved}${o.moved > 0 ? ` (${Object.entries(o.by).map(([w, n]) => `${n} ${w}`).join(', ')})` : ''}`).join('  ')}`);
  }
}
if (texts) for (const [text, n] of [...texts].sort((a, b) => b[1] - a[1]).slice(0, 60)) console.error(String(n).padStart(6), text);
await host.close();
process.exit(0);

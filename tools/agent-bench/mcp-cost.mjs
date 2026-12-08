#!/usr/bin/env node
/**
 * What an agent's calls through the MCP door cost the record, on the bench's host shaped like his record, nobody's rows.
 *
 *   node tools/agent-bench/mcp-cost.mjs [--rounds 6] [--prof <dir>] [--answers <file>]
 *
 * EACH ROUND, AS AN AGENT AND AS THE OWNER: an `update` and a `create` on Tasks, then a `get` and a `list`, each after the
 * host has gone quiet, so what one call left running is not in the next one's number. An agent's write is filed as a
 * question for the owner, and its answer names who asked and links the question. Timed around the whole request on this
 * machine's own host, CPU and not the clock. `--answers` writes every answer, one a line, to compare two builds by.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Session } from 'node:inspector/promises';
import { parseArgs } from 'node:util';

import { startSeedHost } from '../door-check/seed-host.mjs';
import { growSeed, HIS } from './big-seed.mjs';

const { values } = parseArgs({ options: { rounds: { type: 'string', default: '6' }, prof: { type: 'string' }, answers: { type: 'string' } } });
const ROUNDS = Number(values.rounds);

const host = await startSeedHost({ grow: (kernel) => growSeed(kernel, HIS) });
const api = host.api;

/** Until the record's version stands still for a quarter of a second. */
const quiet = async () => {
  for (let i = 0, was = null; i < 60; i++) {
    await new Promise((done) => setTimeout(done, 250));
    const now = api.kernel.version();
    if (now === was) return;
    was = now;
  }
};
/** Until this process has spent under a millisecond of CPU in each of two windows of 50 ms. */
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

/* AN AGENT'S KEY AND ITS RUN, attached as a start hook attaches one. */
const bearer = (await post('createToken', host.key, { scope: 'write', label: 'bench' })).value.bearer;
const client = randomUUID();
const hints = { 'x-braindog-client': client, 'x-braindog-agent': 'claude', 'x-braindog-host': 'bench-host', 'x-braindog-repo': 'bench-repo' };
await post('attach', bearer, { source: 'startup', client_id: client, branch: 'main', head: 'abc1234' }, hints);

let id = 0;
const call = async (name, args, key) => {
  const body = { jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args, _meta: { session: { client_id: client } } } };
  const c0 = process.cpuUsage();
  const res = await fetch(`${host.base}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-method': 'tools/call', 'mcp-name': name, authorization: `Bearer ${key}`, ...hints },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  const c = process.cpuUsage(c0);
  return { cpu: (c.user + c.system) / 1000, status: res.status, text };
};

let profiler = null;
if (values.prof) {
  profiler = new Session();
  profiler.connect();
  await profiler.post('Profiler.enable');
  await profiler.post('Profiler.start');
}

const cpu = {};
const said = [];
const timed = async (label, name, args, key) => {
  await quiet();
  await idle();
  const got = await call(name, args, key);
  (cpu[label] ??= []).push(got.cpu);
  said.push(`${label} ${got.status} ${got.text}`);
};
for (let i = 0; i < ROUNDS; i++) {
  const row = `tasks#${2 + (i % 20)}`;
  await timed('agent update', 'update', { spoken: row, patch: { why: `bench why ${i}` } }, bearer);
  await timed('agent create', 'create', { register: 'tasks', fields: { what: `Bench task ${i}`, state: 'open' } }, bearer);
  await timed('agent get', 'get', { spoken: row }, bearer);
  await timed('agent list', 'list', { register: 'tasks', limit: 20 }, bearer);
  await timed('owner update', 'update', { spoken: row, patch: { why: `owner why ${i}` } }, host.key);
  await timed('owner create', 'create', { register: 'tasks', fields: { what: `Owner task ${i}`, state: 'open' } }, host.key);
}

if (profiler) {
  const { profile } = await profiler.post('Profiler.stop');
  mkdirSync(values.prof, { recursive: true });
  writeFileSync(join(values.prof, `mcp-cost-${Date.now()}.cpuprofile`), JSON.stringify(profile));
}
if (values.answers) writeFileSync(values.answers, `${said.join('\n')}\n`);

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
console.log('call            median cpu ms   each');
for (const [label, xs] of Object.entries(cpu)) console.log(`${label.padEnd(16)} ${median(xs).toFixed(1).padStart(10)}   ${xs.map((x) => Math.round(x)).join(' ')}`);
await host.close();
process.exit(0);

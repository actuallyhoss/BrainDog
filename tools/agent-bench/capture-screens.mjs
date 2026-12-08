#!/usr/bin/env node
/**
 * The calls the app's screens send, as it sends them, written to `screens.json` for `record-cost.mjs --screens`.
 *
 *   pnpm --filter @braindog/web build
 *   node tools/agent-bench/capture-screens.mjs [--out tools/agent-bench/screens.json] [--wait 5000]
 *
 * THE BUILT APP AGAINST THE BENCH'S SEED, grown to his shape (`big-seed.mjs`), nobody's rows: each screen opened cold in
 * a fresh browser, wide and on a phone's Today, and every request it sends to the record kept in order. `whoami` and a
 * `version` asked `since` a stamp are left out: the first says who is signed in and the second answers from a number
 * that is only this run's. Repeats inside one screen are kept once.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

import { startSeedHost } from '../door-check/seed-host.mjs';
import { recordsAnswer } from '../gates/record.mjs';
import { serve } from '../look/run.mjs';
import { growSeed, HIS } from './big-seed.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { out: { type: 'string', default: join(here, 'screens.json') }, wait: { type: 'string', default: '5000' } } });

/** The request headers a forward drops. */
const HOP = new Set(['host', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'content-length']);

const host = await startSeedHost({ grow: (kernel) => growSeed(kernel, HIS) });
const sent = [];
let screen = null;
const source = {
  name: 'bench',
  prefix: '',
  async handle(req, res, at) {
    if (req.method === 'GET' && /^\/+account\/records\/?$/u.test(at.pathname)) {
      for await (const _ of req);
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(recordsAnswer()));
    }
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k) && v !== undefined) headers[k] = Array.isArray(v) ? v.join(', ') : v;
    if (/^\/api(\/|$)/u.test(at.pathname) && headers.authorization === undefined) headers.authorization = `Bearer ${host.key}`;
    const got = await fetch(`${host.base}${at.pathname}${at.search}`, { method: req.method, headers, body });
    const bytes = Buffer.from(await got.arrayBuffer());
    if (screen !== null && at.pathname.startsWith('/api/')) sent.push({ screen, method: req.method, name: at.pathname.slice('/api/'.length), search: at.search, body: body?.toString('utf8') ?? null });
    const back = {};
    got.headers.forEach((v, k) => {
      if (!HOP.has(k) && k !== 'content-encoding') back[k] = v;
    });
    res.writeHead(got.status, back);
    res.end(bytes);
  },
};
const served = await serve(source, { build: join(here, '..', '..', 'apps', 'web', 'build') });

/* WHERE EACH PLACE OPENS, as the rail picks it: a section's first page, and the first project's own. */
const booted = await (await fetch(`${host.base}/api/boot`, { headers: { authorization: `Bearer ${host.key}` } })).json();
const pages = booted.value.pages ?? [];
const lead = (section) => pages.filter((p) => String(p?.nav?.section ?? '').toLowerCase() === section).sort((a, b) => (a.nav.order ?? 0) - (b.nav.order ?? 0))[0];
const at = (page) => (page ? `/p/${encodeURIComponent(page.slug)}` : null);
const SCREENS = [
  ['today', '/', 1512],
  ['today-phone', '/', 390],
  ['work', '/?work', 1512],
  ['agents', '/p/agents', 1512],
  ['people', at(lead('people')), 1512],
  ['money', at(lead('money')), 1512],
  ['projects', at(lead('projects')), 1512],
  ['project', at(pages.find((p) => p?.about && String(p?.nav?.section ?? '').toLowerCase() === 'projects')), 1512],
];

const browser = await chromium.launch();
for (const [name, path, width] of SCREENS) {
  if (path === null) continue;
  const phone = width < 600;
  const context = await browser.newContext({ viewport: { width, height: phone ? 844 : 1000 }, isMobile: phone, hasTouch: phone });
  const page = await context.newPage();
  screen = name;
  await page.goto(`${served.app}${path}`);
  await page.waitForSelector('main[data-screen]', { timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(Number(values.wait));
  screen = null;
  await context.close();
}
await browser.close();
await served.close();
await host.close();

const out = {};
for (const c of sent) {
  if (c.name === 'whoami') continue;
  const query = new URLSearchParams(c.search);
  if (c.name === 'version' && query.has('since')) continue;
  const call = { name: c.name, method: c.method, ...(c.method === 'GET' && c.search ? { query: c.search.slice(1) } : {}), ...(c.body ? { body: JSON.parse(c.body) } : {}) };
  const list = (out[c.screen] ??= []);
  if (!list.some((had) => JSON.stringify(had) === JSON.stringify(call))) list.push(call);
}
/* ONE CALL A LINE, so a change to what a screen sends reads as a line changed. */
const names = Object.keys(out);
const lines = ['{'];
names.forEach((name, i) => {
  lines.push(`  ${JSON.stringify(name)}: [`);
  out[name].forEach((call, j) => lines.push(`    ${JSON.stringify(call)}${j < out[name].length - 1 ? ',' : ''}`));
  lines.push(`  ]${i < names.length - 1 ? ',' : ''}`);
});
lines.push('}');
mkdirSync(dirname(values.out), { recursive: true });
writeFileSync(values.out, `${lines.join('\n')}\n`);
for (const name of names) console.log(`${name.padEnd(12)} ${out[name].map((c) => c.name).join(' ')}`);
process.exit(0);

/**
 * A plan at the record: the page tool writes it in a plan's kinds and holds its decisions to the live version
 * (`methods/page-write.ts`); a reader's last-read version and answers are kept for them, and what changed since is worked
 * out from the two versions (`methods/page-read.ts`).
 *
 * EACH TEST DRIVES A REAL RECORD over `node:sqlite`, with a file store in memory. The plan is made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { createRecordApi, type CallContext, type VisualStore } from '../src/index.ts';
import { PAGES_READ } from '../src/methods/page-read.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';

const NOW = Date.UTC(2026, 11, 2, 12);

type Out = { ok: boolean; value?: unknown; refusal?: { code: string; fix: string; at?: string } };
const value = <T>(r: unknown): T => {
  const x = r as Out;
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code} at ${x.refusal?.at}: ${x.refusal?.fix}`);
  return x.value as T;
};
const refused = (r: unknown): { code: string; fix: string; at?: string } => {
  const x = r as Out;
  assert.equal(x.ok, false, `expected a refusal, got ${JSON.stringify(x.value)?.slice(0, 200)}`);
  return x.refusal!;
};

const owner: CallContext = { principal: { kind: 'person', id: 'p_owner', level: 'owner' }, credentialed: true };
const agent: CallContext = { principal: { kind: 'token', id: 't_write', scope: 'write', person: 'p_owner', level: 'owner' }, session: { agent: 'claude', client_id: 'c-plan' } };

function png(width: number, height: number): Uint8Array {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
}

async function record() {
  const sql = openSqlite();
  const files = new Map<string, Uint8Array>();
  const store: VisualStore = {
    putPage: async () => undefined,
    getPage: async () => null,
    file: async (hash) => (files.has(hash) ? { bytes: files.get(hash)!.byteLength, mime: 'application/octet-stream' } : null),
    getFile: async (hash) => files.get(hash) ?? null,
    putFile: async (hash, bytes) => void files.set(hash, Uint8Array.from(bytes)),
  };
  const put = (bytes: Uint8Array): string => {
    const h = createHash('sha256').update(bytes).digest('hex');
    files.set(h, bytes);
    return h;
  };
  const api = await createRecordApi({ sql, clock: fixedClock(NOW), visuals: store });
  value(api.kernel.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAE', slug: 'the-studio', name: 'The Studio', tz: 'UTC', locale: 'en', owner: { id: owner.principal.id } }));
  sql.exec('INSERT INTO token (id, person_id, hash, scope, label, created_at) VALUES (?, ?, ?, ?, ?, ?)', 't_write', 'p_owner', 'h_write', 'write', 'Claude', new Date(NOW).toISOString());
  return { sql, api, put };
}

const decision = (n: number, call: string, extra: Record<string, unknown> = {}) => ({ n, call, says: 'Build it this way first.', why: 'It is the cheapest test of the idea.', unless: 'Testers ask for the other way.', ...extra });

const plan = (sha: string, beta: string, decisions: Record<string, unknown>[]): Record<string, unknown>[] => [
  { kind: 'lede', body: 'A small reading app, built in three stages. Each stage waits for the one before.' },
  { kind: 'decisions', key: 'calls', heading: 'Decisions', parts: decisions },
  {
    kind: 'stages',
    key: 'road',
    heading: 'The road',
    parts: [
      { name: 'Prototype', on: '2026-12-20', picture: { sha256: sha }, marks: [{ text: 'You read a chapter in it' }, { text: 'Testers who finish a chapter', pass: 6, of: 10 }] },
      { name: 'Beta', on: beta, marks: [{ text: 'Questions still open', pass: 2, aim: 'less', reading: '{{questions-open}}' }] },
    ],
  },
  { kind: 'costs', heading: 'What it costs', parts: [{ label: 'Prototype', low: 100, high: 400 }], basis: { source: 'the hosting price list', read_at: '2026-12-01' }, currency: 'USD' },
  { kind: 'provenance', read: ['The price list'], read_at: '2026-12-02T11:00:00Z' },
];

type Written = { page: string; version: number };
type Plan = { version: number; read: number | null; changes: { how: string; on: string; label: string }[]; done: number[]; answers: Record<string, { word: string; said?: string; sent?: { id: string; run: string } }>; versions: { version: number; live: boolean }[] };

test('A PLAN WRITTEN RIGHT IS PUBLISHED, its stage picture filled from the store and its reading bound', async () => {
  const { api, put } = await record();
  const sha = put(png(800, 600));
  const got = value<Written>(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-01-30', [decision(1, 'Web first')]) } as never, agent));
  assert.equal(got.version, 1);
  const body = JSON.parse(api.kernel.declarations().find((d) => d.id === 'page.plan-reader')!.body) as { blocks: { kind: string; parts?: { picture?: Record<string, unknown> }[] }[] };
  assert.deepEqual(body.blocks.find((b) => b.kind === 'stages')!.parts![0]!.picture, { sha256: sha, mime: 'image/png', bytes: 64, name: 'picture.png', width: 800, height: 600 });
});

test("EVERY FAULT OF A PLAN'S BLOCKS IS NAMED IN ONE REFUSAL", async () => {
  const { api } = await record();
  const blocks = [
    { kind: 'lede', body: 'A plan with faults.' },
    { kind: 'decisions', parts: [{ n: 1, call: 'Web first' }] },
    { kind: 'stages', parts: [{ name: 'Prototype', on: '2026-12-20', marks: [] }] },
    { kind: 'costs', parts: [{ label: 'Prototype', low: 100, high: 400 }] },
    { kind: 'provenance', read: ['Nothing'], read_at: '2026-12-02' },
  ];
  const r = refused(await api.writePage({ title: 'Faults', doc: { kind: 'plan' }, blocks } as never, agent));
  assert.match(r.fix, /^6 things are wrong, so nothing was written:/u);
  assert.match(r.fix, /blocks\[1\] decisions: parts\[0\]\.says: is what is suggested/u);
  assert.match(r.fix, /blocks\[2\] stages: parts\[0\]\.marks: is what it passes on/u);
  assert.match(r.fix, /blocks\[3\] costs: parts\[0\]\.low: 100 is a typed number with nothing behind it/u);
});

test('A DECISION IS SUPERSEDED, NEVER EDITED: the next version keeps its word or replaces it', async () => {
  const { api, put } = await record();
  const sha = put(png(10, 10));
  value(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-01-30', [decision(1, 'Web first'), decision(2, 'One price')]) } as never, agent));
  const edited = refused(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-01-30', [decision(1, 'Phone first'), decision(2, 'One price')]) } as never, agent));
  assert.match(edited.fix, /decision 1 says call differently from the live page\. A decision is superseded, never edited: keep 1 as it was and write the new one as 3, with replaces: 1/u);
  const dropped = refused(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-01-30', [decision(2, 'One price')]) } as never, agent));
  assert.match(dropped.fix, /decision 1 is on the live page and not in this one/u);
  const v2 = value<Written>(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-01-30', [decision(2, 'One price'), decision(3, 'Phone first', { replaces: 1 })]) } as never, agent));
  assert.equal(v2.version, 2);
});

test('SINCE YOU LAST READ: worked out from the version this reader read, kept for them and never by setPref', async () => {
  const { api, put } = await record();
  const sha = put(png(10, 10));
  value(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-01-30', [decision(1, 'Web first')]) } as never, agent));
  const first = value<Plan>(await api.pagePlan({ page: 'plan-reader' }, owner));
  assert.equal(first.read, null);
  assert.deepEqual(first.changes, []);
  value(await api.pageRead({ page: 'plan-reader', version: 1, done: [] }, owner));
  value(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-02-14', [decision(1, 'Web first'), decision(2, 'One price')]) } as never, agent));
  const after = value<Plan>(await api.pagePlan({ page: 'plan-reader' }, owner));
  assert.equal(after.read, 1);
  assert.equal(after.version, 2);
  assert.deepEqual(after.changes.map((c) => `${c.how} ${c.on} ${c.label}`), ['added decision One price', 'moved stage Beta']);
  assert.deepEqual(after.versions.map((v) => [v.version, v.live]), [[2, true], [1, false]]);
  value(await api.pageRead({ page: 'plan-reader', version: 2 }, owner));
  assert.deepEqual(value<Plan>(await api.pagePlan({ page: 'plan-reader' }, owner)).changes, []);
  assert.equal(refused(await api.pageRead({ page: 'plan-reader', version: 2 }, agent)).code, 'NEEDS_BROWSER_SESSION');
  assert.equal(refused(await api.pageRead({ page: 'plan-reader', version: 9 }, owner)).at, 'version');
  assert.equal(refused(await api.setPref({ key: PAGES_READ, value: {} } as never, owner)).at, 'key', 'no setPref reaches it');
});

test('AN ANSWER IS KEPT ON THE PAGE, AND A CHANGE GOES TO THE SESSION THAT WROTE IT', async () => {
  const { api, put } = await record();
  const sha = put(png(10, 10));
  value(await api.writePage({ page: 'plan-reader', title: 'The reading app', doc: { kind: 'plan' }, blocks: plan(sha, '2027-01-30', [decision(1, 'Web first'), decision(2, 'One price')]) } as never, agent));
  value(await api.planAnswer({ page: 'plan-reader', n: 1, word: 'agree' }, owner));
  const changed = value<{ answer: { sent?: { id: string; run: string } }; to: string }>(await api.planAnswer({ page: 'plan-reader', n: 2, word: 'change', said: 'Two prices, one for schools.' }, owner));
  assert.match(changed.to, /^S[1-9][0-9]*$/u);
  assert.ok(changed.answer.sent, 'the change went as an instruction');
  const read = value<Plan>(await api.pagePlan({ page: 'plan-reader' }, owner));
  assert.deepEqual(Object.fromEntries(Object.entries(read.answers).map(([n, a]) => [n, a.word])), { 1: 'agree', 2: 'change' });
  assert.equal(read.answers['2']!.said, 'Two prices, one for schools.');
  value(await api.planAnswer({ page: 'plan-reader', n: 2, undo: true }, owner));
  assert.deepEqual(Object.keys(value<Plan>(await api.pagePlan({ page: 'plan-reader' }, owner)).answers), ['1']);
  assert.equal(refused(await api.planAnswer({ page: 'plan-reader', n: 7, word: 'agree' }, owner)).at, 'n');
  assert.equal(refused(await api.planAnswer({ page: 'plan-reader', n: 1, word: 'change' }, owner)).at, 'said');
  assert.equal(refused(await api.planAnswer({ page: 'plan-reader', n: 1, word: 'agree' }, agent)).code, 'NEEDS_BROWSER_SESSION');
});

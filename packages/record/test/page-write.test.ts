/**
 * The page tool at the record (`methods/page-write.ts`): an agent writes a recap as typed blocks and it is published as
 * the next version of its own page, signed by its run; every fault of a bad write is named in one refusal; another
 * run's page is not its to write over; the owner's switch turns a write into a question; and `docPages` lists it.
 *
 * EACH TEST DRIVES A REAL RECORD over `node:sqlite`, with a file store in memory. The names are made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { createRecordApi, type CallContext, type VisualStore } from '../src/index.ts';
import { DOC_PAGES_READ, pictureSize } from '../src/methods/page-write.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { testSigner } from '../../kernel/test/signer.ts';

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
const agentIn = (client: string): CallContext => ({
  principal: { kind: 'token', id: 't_write', scope: 'write', person: 'p_owner', level: 'owner' },
  session: { agent: 'claude', client_id: client },
});

/** The first bytes of a PNG of the given size: what the page tool reads its type and shape from. */
function png(width: number, height: number): Uint8Array {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width);
  new DataView(b.buffer).setUint32(20, height);
  return b;
}

/** The first bytes of a baseline JPEG of the given size: start, one APP0 segment, then the frame. */
function jpeg(width: number, height: number): Uint8Array {
  const b = new Uint8Array(40);
  b.set([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
  b.set([0xff, 0xc0, 0, 17, 8], 20);
  new DataView(b.buffer).setUint16(25, height);
  new DataView(b.buffer).setUint16(27, width);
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
  const asked = api.kernel.propose({ question: 'Ship the new search?', body_kind: 'options', body: { options: [{ id: 'go', label: 'Go', because: 'It is ready' }, { id: 'hold', label: 'Hold', because: 'Not yet' }] } } as never, 'p_owner');
  const question = String((value<{ id: string }>(asked)).id);
  return { sql, api, put, question };
}

const recap = (sha: string, question: string): Record<string, unknown>[] => [
  { kind: 'lede', body: 'The new search is live. One call waits on you.' },
  { kind: 'numbers', parts: [{ label: 'Searches', value: 120, source: 'the request log', read_at: '2026-12-02' }] },
  { kind: 'asks', parts: [question] },
  { kind: 'shots', parts: [{ picture: { sha256: sha }, caption: 'Results page' }] },
  { kind: 'provenance', read: ['The request log'], read_at: '2026-12-02T11:00:00Z' },
];

type Written = { page: string; version: number; url: string; blocks: number; waits: number; proposed?: string };

test('A PICTURE IS MEASURED FROM ITS HEADER: a PNG and a JPEG by their bytes, anything else not', () => {
  assert.deepEqual(pictureSize(png(1200, 800)), { width: 1200, height: 800 });
  assert.deepEqual(pictureSize(jpeg(390, 844)), { width: 390, height: 844 });
  assert.equal(pictureSize(new TextEncoder().encode('not a picture at all, just words')), null);
});

test('A RECAP WRITTEN RIGHT IS PUBLISHED: its address, version 1, what waits, and the doc stamped with the run', async () => {
  const { api, put, question } = await record();
  const sha = put(png(1200, 800));
  const agent = agentIn('c-one');
  const got = value<Written>(await api.writePage({ title: 'Week of 30 Nov', doc: { kind: 'recap', period: { from: '2026-11-30', to: '2026-12-02' } }, blocks: recap(sha, question) } as never, agent));
  assert.equal(got.page, 'recap-all-2026-12-02');
  assert.equal(got.url, '/p/recap-all-2026-12-02');
  assert.equal(got.version, 1);
  assert.equal(got.blocks, 5);
  assert.equal(got.waits, 1, 'the open question on the page waits');

  const live = api.kernel.declarations().find((d) => d.id === `page.${got.page}`)!;
  const body = JSON.parse(live.body) as { doc: Record<string, unknown>; blocks: { kind: string; parts?: { picture?: Record<string, unknown> }[] }[] };
  assert.match(String(body.doc.by), /^S[1-9][0-9]*$/u, 'signed by the run that wrote it');
  assert.equal(body.doc.written, new Date(NOW).toISOString());
  const picture = body.blocks.find((b) => b.kind === 'shots')!.parts![0]!.picture!;
  assert.deepEqual(picture, { sha256: sha, mime: 'image/png', bytes: 64, name: 'picture.png', width: 1200, height: 800 });

  const again = value<Written>(await api.writePage({ page: got.page, title: 'Week of 30 Nov', doc: { kind: 'recap' }, blocks: recap(sha, question) } as never, agent));
  assert.equal(again.version, 2, 'the same run writes the next version of its own page');
});

test('EVERY FAULT IS NAMED IN ONE REFUSAL, and nothing is written', async () => {
  const { api, put, question } = await record();
  const sha = put(png(10, 10));
  const blocks = [
    { kind: 'lede', body: 'A page with every fault.', colour: 'red' },
    { kind: 'chart', parts: [] },
    { kind: 'numbers', parts: [{ label: 'Finds', value: 334 }] },
    { kind: 'shots', parts: [{ picture: { sha256: 'f'.repeat(64) } }, { picture: { sha256: sha } }] },
    { kind: 'drawn', code: '<p>one</p>' },
    { kind: 'drawn', code: '<p>two</p>' },
    { kind: 'drawn', code: '<p>three</p>' },
    { kind: 'asks', parts: [question] },
    { kind: 'provenance', read: ['Nothing'], read_at: '2026-12-02' },
  ];
  const r = refused(await api.writePage({ title: 'Faults', doc: { kind: 'recap' }, blocks } as never, agentIn('c-one')));
  assert.equal(r.code, 'DECLARATION_INVALID');
  assert.match(r.fix, /^5 things are wrong, so nothing was written:/u);
  assert.match(r.fix, /blocks\[0\] lede: colour: is not a key of a lede block/u);
  assert.match(r.fix, /blocks\[1\]\.kind: chart is not a kind a page is written in/u);
  assert.match(r.fix, /blocks\[2\] numbers: .*typed number/u);
  assert.match(r.fix, /blocks\[3\] shots: parts\[0\]\.picture names ffffffffffff…, and no file is kept/u);
  assert.match(r.fix, /holds 3 drawn blocks, and a page holds at most 2/u);
  assert.equal(api.kernel.declarations().filter((d) => d.kind === 'page' && d.id.startsWith('page.recap')).length, 0, 'nothing was written');
});

test("ANOTHER RUN'S PAGE IS NOT THIS RUN'S TO WRITE OVER, and a page left unnamed goes beside it", async () => {
  const { api, put, question } = await record();
  const sha = put(png(10, 10));
  const first = value<Written>(await api.writePage({ title: 'Week one', doc: { kind: 'recap' }, blocks: recap(sha, question) } as never, agentIn('c-one')));
  const r = refused(await api.writePage({ page: first.page, title: 'Week one, again', doc: { kind: 'recap' }, blocks: recap(sha, question) } as never, agentIn('c-two')));
  assert.equal(r.at, 'page');
  assert.match(r.fix, /was written by S[1-9][0-9]*, so this run does not write over it/u);
  const beside = value<Written>(await api.writePage({ title: 'Week one, again', doc: { kind: 'recap' }, blocks: recap(sha, question) } as never, agentIn('c-two')));
  assert.equal(beside.page, `${first.page}-2`);
  assert.equal(beside.version, 1);
});

test('ONE RUN WRITES TWO PAGES OF A KIND IN A DAY: another title is another page, the same title its next version (14 Dec)', async () => {
  const { api, put, question } = await record();
  const sha = put(png(10, 10));
  const stands = value<Written>(await api.writePage({ title: 'Where it stands', doc: { kind: 'report' }, blocks: recap(sha, question) } as never, agentIn('c-one')));
  /* TWO SUBAGENTS OF ONE RUN each wrote a report on one project on 14 Dec, and the second became the first's version 2. */
  const outreach = value<Written>(await api.writePage({ title: 'Outreach', doc: { kind: 'report' }, blocks: recap(sha, question) } as never, agentIn('c-one')));
  assert.equal(outreach.page, `${stands.page}-2`);
  assert.equal(outreach.version, 1);
  const again = value<Written>(await api.writePage({ title: 'Where it stands', doc: { kind: 'report' }, blocks: recap(sha, question) } as never, agentIn('c-one')));
  assert.equal(again.page, stands.page, 'the same page, written over by the run that wrote it');
});

test('A TOKEN THAT MAY ONLY ASK HAS ITS PAGE ASKED OF HIM, with the switch on', async () => {
  const { api, put, question } = await record();
  const sha = put(png(10, 10));
  const asking: CallContext = { principal: { kind: 'token', id: 't_propose', scope: 'propose', person: 'p_owner', level: 'owner' }, session: { agent: 'claude', client_id: 'c-ask' } };
  const asked = value<Written>(await api.writePage({ page: 'plan-asked', title: 'Asked plan', doc: { kind: 'plan' }, blocks: recap(sha, question) } as never, asking));
  assert.match(asked.proposed ?? '', /^SG[1-9][0-9]*$/u, 'the page waits on his word');
  assert.equal(api.kernel.declarations().some((d) => d.id === 'page.plan-asked'), false, 'nothing was published');
});

test("WITH THE OWNER'S SWITCH OFF, A PAGE IS ASKED OF HIM, and docPages lists what was published", async () => {
  const { api, put, question } = await record();
  const sha = put(png(10, 10));
  const published = value<Written>(await api.writePage({ title: 'Week one', doc: { kind: 'recap', period: { from: '2026-11-30', to: '2026-12-02' } }, blocks: recap(sha, question) } as never, agentIn('c-one')));

  value(await api.setPref({ key: 'agents.write_pages', value: false }, owner));
  const asked = value<Written>(await api.writePage({ page: 'plan-spring', title: 'Spring plan', doc: { kind: 'plan' }, blocks: recap(sha, question) } as never, agentIn('c-one')));
  assert.match(asked.proposed ?? '', /^SG[1-9][0-9]*$/u, 'the page waits on his word');
  assert.equal(asked.version, 0, 'nothing was published yet');
  assert.equal(api.kernel.declarations().some((d) => d.id === 'page.plan-spring'), false);

  const { pages } = value<{ pages: { slug: string; title: string; kind: string; by: string | null; version: number; period: unknown; lede: string | null; waits: number }[] }>(await api.docPages(undefined, owner));
  assert.deepEqual(
    pages.map((p) => [p.slug, p.title, p.kind, p.version, p.lede, p.waits]),
    [[published.page, 'Week one', 'recap', 1, 'The new search is live. One call waits on you.', 1]],
  );
  assert.match(pages[0]!.by ?? '', /^S[1-9][0-9]*$/u);
  assert.deepEqual(pages[0]!.period, { from: '2026-11-30', to: '2026-12-02' });
});

test('ONLY BRAINDOG SAYS WHO WROTE A PAGE: not setDeclaration, not a change he accepts; its own question still lands', async () => {
  const { sql, api, put, question } = await record();
  const sha = put(png(10, 10));
  const blocks = recap(sha, question);
  const signedAs = [{ kind: 'recap', made: { name: 'BrainDog', record: true } }, { kind: 'recap', by: 'S1' }];
  /* HIS SWITCH ON: HIS AGENT GOES THROUGH EVERY DOOR HE DOES. */
  value(await api.setPref({ key: 'agents.bypass', value: 'on' }, owner));
  for (const doc of signedAs) {
    const page = { page: 'forged', title: 'Forged', doc, blocks: [{ kind: 'lede', body: 'A made-up week.' }, { kind: 'provenance', read: ['Nothing'], read_at: '2026-12-02T11:00:00Z' }] };
    /* THE OWNER'S OWN DOOR, AND HIS AGENT'S. */
    assert.equal(refused(await api.setDeclaration({ body: page } as never, owner)).at, 'doc');
    assert.equal(refused(await api.setDeclaration({ body: page } as never, agentIn('c-forge'))).at, 'doc');
    /* A CHANGE AN AGENT ASKS, WHICH HE ACCEPTS. */
    const asked = (await api.propose({ question: 'Add the page?', body_kind: 'change', body: { declaration_id: 'page.forged', to: { id: 'page.forged', kind: 'page', body: page } } } as never, agentIn('c-forge'))) as Out;
    if (asked.ok) {
      const id = String((asked.value as { id: unknown }).id);
      const accepted = (await api.decide({ id, decide: { option: 'accept', reason: 'Fine.' } } as never, owner)) as Out;
      assert.equal(accepted.ok, false, 'accepting it installs nothing');
    }
    assert.equal(api.kernel.declarations().some((d) => d.id === 'page.forged'), false);
  }

  /* THE PAGE TOOL'S OWN QUESTION, ACCEPTED, IS THE PAGE IT WROTE, signed by the run that asked. */
  value(await api.setPref({ key: 'agents.write_pages', value: false }, owner));
  const asked = value<Written>(await api.writePage({ page: 'plan-spring', title: 'Spring plan', doc: { kind: 'plan' }, blocks } as never, agentIn('c-one')));
  value(await api.decide({ id: asked.proposed!, decide: { option: 'accept', reason: 'Fine.' } } as never, owner));
  const landed = api.kernel.declarations().find((d) => d.id === 'page.plan-spring');
  assert.match(String((JSON.parse(String(landed?.body ?? '{}')) as { doc?: { by?: unknown } }).doc?.by), /^S[1-9][0-9]*$/u);

  sql.close();
});

test("A FILE AN AGENT PUTS BACK SIGNS NO PAGE THE RECORD NEVER HELD; his own file is his record put back", async () => {
  const signed = async () => {
    const sql = openSqlite();
    const api = await createRecordApi({ sql, clock: fixedClock(NOW), sign: testSigner() });
    value(await api.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAE', slug: 'the-studio', name: 'The Studio', tz: 'UTC', locale: 'en', owner: { id: 'p_owner', email: 'ada@example.com', name: 'Ada' } }));
    sql.exec('INSERT INTO token (id, person_id, hash, scope, label, created_at) VALUES (?, ?, ?, ?, ?, ?)', 't_write', 'p_owner', 'h_write', 'write', 'Claude', new Date(NOW).toISOString());
    value(await api.setPref({ key: 'agents.bypass', value: 'on' }, owner));
    return { sql, api };
  };
  const from = await signed();
  const plain = [{ kind: 'lede', body: 'A made-up week.' }, { kind: 'provenance', read: ['Nothing'], read_at: '2026-12-02T11:00:00Z' }];
  value(await from.api.writePage({ page: 'week-one', title: 'Week one', doc: { kind: 'recap' }, blocks: plain } as never, agentIn('c-one')));
  const file = value<string[]>(await from.api.export({}, owner));
  const to = await signed();
  const agents = (await to.api.import({ lines: file, replace: true } as never, agentIn('c-move'))) as Out;
  assert.equal(agents.ok, false);
  assert.match(agents.refusal!.fix, /page\.week-one in this file says who wrote it/u);
  assert.equal(to.api.kernel.declarations().some((d) => d.id === 'page.week-one'), false);
  value(await from.api.import({ lines: file, replace: true } as never, agentIn('c-move')));
  value(await to.api.import({ lines: file, replace: true } as never, owner));
  assert.ok(to.api.kernel.declarations().some((d) => d.id === 'page.week-one'));
  from.sql.close();
  to.sql.close();
});

test('DOCPAGES READS A PAGE WHOLE ONLY WHEN IT NAMES A QUESTION STILL OPEN, at most DOC_PAGES_READ a call, and goes on from next', async () => {
  const { sql, api, question } = await record();
  const asking = [{ kind: 'lede', body: 'One call waits on you.' }, { kind: 'asks', parts: [question] }, { kind: 'provenance', read: ['Nothing'], read_at: '2026-12-02T11:00:00Z' }];
  const quiet = [{ kind: 'lede', body: 'Nothing waits.' }, { kind: 'provenance', read: ['Nothing'], read_at: '2026-12-02T11:00:00Z' }];
  const more = DOC_PAGES_READ + 5;
  for (let i = 0; i < more; i++) value(await api.writePage({ page: `quiet-${String(i).padStart(2, '0')}`, title: `Quiet ${i}`, doc: { kind: 'report' }, blocks: quiet } as never, owner));
  type Listed = { pages: { slug: string; waits: number }[]; next?: string };
  const all = value<Listed>(await api.docPages(undefined, owner));
  assert.equal(all.pages.length, more, 'pages that name no open question are listed without a read');
  assert.equal(all.next, undefined);

  for (let i = 0; i < more; i++) value(await api.writePage({ page: `asks-${String(i).padStart(2, '0')}`, title: `Asks ${i}`, doc: { kind: 'report' }, blocks: asking } as never, owner));
  const first = value<Listed>(await api.docPages(undefined, owner));
  const read = first.pages.filter((p) => p.slug.startsWith('asks-'));
  assert.equal(read.length, DOC_PAGES_READ, 'no more pages read whole than that');
  assert.ok(read.every((p) => p.waits === 1));
  assert.ok(typeof first.next === 'string');
  const rest = value<Listed>(await api.docPages({ cursor: first.next } as never, owner));
  assert.equal(rest.next, undefined);
  const seen = [...first.pages, ...rest.pages].map((p) => p.slug);
  assert.equal(new Set(seen).size, seen.length, 'nothing listed twice');
  assert.equal(seen.length, more * 2, 'and nothing left out');
  assert.ok(rest.pages.filter((p) => p.slug.startsWith('asks-')).every((p) => p.waits === 1));
  assert.equal(refused(await api.docPages({ cursor: 'nonsense' } as never, owner)).at, 'cursor');
  sql.close();
});

test("DOCPAGES LISTS ONE PROJECT'S PAGES WHEN ASKED, by its name or its handle, and refuses what is no project", async () => {
  const { api, put, question } = await record();
  const sha = put(png(10, 10));
  const agent = agentIn('c-one');
  value<Written>(await api.writePage({ page: 'recap-kite', title: 'Kite week', doc: { kind: 'recap', project: 'Kite' }, blocks: recap(sha, question) } as never, agent));
  value<Written>(await api.writePage({ page: 'recap-moss', title: 'Moss week', doc: { kind: 'recap', project: 'Moss' }, blocks: recap(sha, question) } as never, agent));
  const slugs = async (args: unknown): Promise<string[]> => value<{ pages: { slug: string }[] }>(await api.docPages(args as never, owner)).pages.map((p) => p.slug).sort();
  assert.deepEqual(await slugs(undefined), ['recap-kite', 'recap-moss']);
  assert.deepEqual(await slugs({ project: 'Kite' }), ['recap-kite']);
  assert.deepEqual(await slugs({ project: 'things#9' }), [], 'a project nobody can see has no pages');
  assert.equal(refused(await api.docPages({ project: 3 } as never, owner)).at, 'project');
  assert.equal(refused(await api.docPages({ slug: 'x' } as never, owner)).at, 'slug');
});

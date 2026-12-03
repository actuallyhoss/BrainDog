/**
 * A recap the record writes itself is the owner's alone (`methods/recaps.ts`, `OWNER_ALONE`).
 *
 * THE RECORD COMPOSES IT FROM EVERYTHING IT HOLDS: task titles on every work list, private rows among them, the runs, the
 * key numbers, as plain words that no reader's cut reaches. So the page itself is refused to every reader but the owner:
 * listed nowhere, read nowhere, its plan, versions and marks nowhere, no link, no add-on, and no "See as" or narrowed
 * key of his own. Each test drives a real record over `node:sqlite` with the seed's made-up projects.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { no } from '@braindog/ports';

import { createRecordApi, type CallContext } from '../src/index.ts';
import type { RecordDeps } from '../src/methods/index.ts';
import { methods as shareMethods } from '../src/methods/shares.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

type Out = { ok: boolean; value?: unknown; refusal?: { code: string; fix: string; at?: string } };
const value = <T>(r: unknown): T => {
  const x = r as Out;
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code} at ${x.refusal?.at}: ${x.refusal?.fix}`);
  return x.value as T;
};
const refusal = (r: unknown): { code: string; fix: string } => {
  const x = r as Out;
  assert.ok(!x.ok && x.refusal, `expected a refusal, and the call answered ${JSON.stringify(x.value)?.slice(0, 200)}`);
  return x.refusal!;
};

const OWNER: CallContext = { principal: { kind: 'person', id: 'p_seed', level: 'owner' }, credentialed: true };
const KEY: CallContext = { principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_seed', level: 'owner' } };

/** A record with the seed, one made-up session in Portage that shipped, and the recap the record wrote as it ended. */
async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock });
  value(api.kernel.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAE', slug: 'the-studio', name: 'The Studio', tz: 'Europe/London', locale: 'en-GB', owner: { id: 'p_seed' } }));
  value(await installSeed(api.kernel));
  sql.exec("INSERT OR REPLACE INTO person (id, email, name) VALUES ('p_seed', 'teo@vance-studio.example', 'Teodor')");
  await api.slashTick();
  const agent: CallContext = { ...KEY, session: { host: 'kiln-mbp', repo: 'portage', agent: 'claude', client_id: 'c-busy' } };
  value(await api.attach({ source: 'startup', doing: 'Fixing the footer' }, agent));
  const t = clock.now();
  value(
    await api.conversationAdd(
      {
        lines: [
          { id: 'ln_000001', t: new Date(t).toISOString(), k: 'ask', text: 'Fix the footer' },
          { id: 'ln_000002', t: new Date(t + 1_000).toISOString(), k: 'step', tool: 'Bash', g: 'dep', label: 'Put the footer live', ok: true, card: { kind: 'deploy', what: 'Put the footer live' } },
        ],
      },
      agent,
    ),
  );
  clock.advance(60_000);
  value(await api.end({}, agent));
  await api.slashTick();
  const slugs = sql
    .all<{ body: string }>("SELECT body FROM declaration WHERE kind = 'page' AND superseded_at IS NULL AND retired = 0 AND json_extract(body, '$.doc.made.record') = 1")
    .map((r) => String((JSON.parse(r.body) as { page: string }).page));
  assert.equal(slugs.length, 1, 'the record wrote one recap');
  /* A MEMBER BUILT AS A HOST BUILDS ONE, from `kernel.access`. */
  const as = (person: string): CallContext => {
    const held = api.kernel.access(person)!;
    return { principal: { kind: 'person', id: person, level: held.level }, ...(held.registers === null ? {} : { registers: held.registers }), levels: held.levels };
  };
  value(await api.invite({ person: 'p_vic', name: 'Vic', level: 'read' }, OWNER));
  value(await api.invite({ person: 'p_ada', name: 'Ada', level: 'decide' }, OWNER));
  value(await api.invite({ person: 'p_tam', name: 'Tam', level: 'read', registers: { tasks: 'read' } }, OWNER));
  return { sql, api, clock, slug: slugs[0]!, as };
}

const listed = async (api: Awaited<ReturnType<typeof record>>['api'], ctx: CallContext): Promise<string[]> =>
  value<{ slug: string }[]>(await api.pages(ctx)).map((p) => p.slug);

test('THE OWNER READS IT, in the app and through his own key: listed, opened, its plan and its versions', async () => {
  const { sql, api, slug } = await record();
  assert.ok((await listed(api, OWNER)).includes(slug));
  assert.ok(value<{ pages: { slug: string }[] }>(await api.docPages({}, OWNER)).pages.some((p) => p.slug === slug));
  value(await api.page({ slug }, OWNER));
  value(await api.page({ slug }, KEY));
  assert.equal(value<{ page: string }>(await api.pagePlan({ page: slug }, OWNER)).page, slug);
  value(await api.pageRead({ page: slug, version: 1 }, OWNER));
  assert.ok(value<{ versions: unknown[] }>(await api.pageVersions({ page: slug }, OWNER)).versions.length >= 1);
  sql.close();
});

test('A VIEWER, AN ADMIN AND A MEMBER OF ONE LIST NEVER SEE IT: not listed, not opened, no plan, no versions, no mark', async () => {
  const { sql, api, slug, as } = await record();
  for (const [who, ctx] of [
    ['a viewer of the whole record', as('p_vic')],
    ['an Admin', as('p_ada')],
    ['a member of Tasks alone', as('p_tam')],
  ] as const) {
    assert.ok(!(await listed(api, ctx)).includes(slug), `${who}: pages`);
    assert.ok(!value<{ pages: { slug: string }[] }>(await api.docPages({}, ctx)).pages.some((p) => p.slug === slug), `${who}: docPages`);
    assert.equal(refusal(await api.page({ slug }, ctx)).code, 'PAGE_UNKNOWN', `${who}: page`);
    assert.equal(refusal(await api.pagePlan({ page: slug }, ctx)).code, 'PAGE_UNKNOWN', `${who}: pagePlan`);
    assert.equal(refusal(await api.pageRead({ page: slug, version: 1 }, ctx)).code, 'PAGE_UNKNOWN', `${who}: pageRead`);
    assert.equal(refusal(await api.pageVersions({ page: slug }, ctx)).code, 'PAGE_UNKNOWN', `${who}: pageVersions`);
    /* AND NOT AS A ROW OF THE CENSUS OF PAGES, which a reader of the whole record may draw. */
    const census = (await api.pagesCensus({}, ctx)) as Out;
    if (census.ok) assert.ok(!JSON.stringify(census.value).includes(slug), `${who}: pagesCensus`);
  }
  sql.close();
});

test('NOR DOES THE OWNER SEEING AS SOMEBODY, A KEY OF HIS NARROWED TO ONE LIST, OR A READ THAT LEAVES THE RECORD', async () => {
  const { sql, api, slug } = await record();
  const seeing: CallContext = { ...OWNER, preview: 'p_vic', previewBy: 'p_seed' };
  const narrowed: CallContext = { ...KEY, registers: ['tasks'] };
  const outbound: CallContext = { ...OWNER, outbound: true };
  for (const [who, ctx] of [
    ['See as', seeing],
    ['a narrowed key', narrowed],
    ['outbound', outbound],
  ] as const) {
    assert.ok(!(await listed(api, ctx)).includes(slug), `${who}: pages`);
    assert.equal(refusal(await api.page({ slug }, ctx)).code, 'PAGE_UNKNOWN', `${who}: page`);
    assert.equal(refusal(await api.pagePlan({ page: slug }, ctx)).code, 'PAGE_UNKNOWN', `${who}: pagePlan`);
  }
  sql.close();
});

test('NO LINK OPENS ON IT, AND NO ADD-ON CARRIES IT', async () => {
  const { sql, api, clock, slug } = await record();
  const links = shareMethods({ kernel: api.kernel, sql, clock, no, tail: async <T>(o: T) => o, scoped: () => null, admin: () => null, shares: () => ({ can: true }) } as unknown as RecordDeps);
  const said = refusal(await links.openShare({ slug }, OWNER));
  assert.equal(said.code, 'FORBIDDEN');
  const asked = value<{ page?: unknown }>(await links.shareable({ slug }, OWNER));
  assert.equal(asked.page, undefined, 'the sheet offers no page to link');
  const offered = value<{ offered: { id: string }[] }>(await api.exportPack({} as never, OWNER)).offered.map((o) => o.id);
  assert.ok(!offered.includes(`page.${slug}`), 'not offered as part of an add-on');
  sql.close();
});

test('A PLAN ANY READER OPENS GIVES THEM ITS BLOCKS AS WRITTEN: a figure stays its pointer, its value is never in them', async () => {
  const { sql, api, as } = await record();
  const writer: CallContext = { ...KEY, session: { host: 'kiln-mbp', repo: 'portage', agent: 'claude', client_id: 'c-plan' } };
  const blocks = [
    { kind: 'lede', body: 'A small reading app, built in two stages. The second waits for the first.' },
    { kind: 'stages', key: 'road', heading: 'The road', parts: [{ name: 'Beta', on: '2027-01-30', marks: [{ text: 'Cash in hand', pass: 2, aim: 'more', reading: '{{cash-now}}' }] }] },
    { kind: 'provenance', read: ['The plan notes'], read_at: '2026-12-02T11:00:00Z' },
  ];
  const slug = value<{ page: string }>(await api.writePage({ page: 'plan-cash', title: 'Cash plan', doc: { kind: 'plan' }, blocks } as never, writer)).page;
  const plan = value<{ versions: { blocks: { kind: string; parts?: { marks?: Record<string, unknown>[] }[] }[] }[] }>(await api.pagePlan({ page: slug }, as('p_tam')));
  const mark = plan.versions[0]!.blocks.find((b) => b.kind === 'stages')!.parts![0]!.marks![0]!;
  assert.equal(mark.reading, '{{cash-now}}', 'the pointer, which the page draws or cuts for each reader');
  assert.deepEqual(Object.keys(mark).sort(), ['aim', 'pass', 'reading', 'text'], 'and nothing read off the record beside it');
  sql.close();
});

/**
 * The month board (`methods/month-board.ts`, `methods/month-compose.ts`, `kinds/month.ts`): worked out from what the
 * record holds whenever it is read, never written.
 *
 * THE PURE HALF FIRST, over made-up facts: the stages counted, the days things go out, the work by week. THEN ON A REAL
 * RECORD over `node:sqlite` with the seed's made-up projects: a run that deploys, a task that goes live with a picture
 * attached, a staging deploy that is not a ship day, the same board handed back while nothing moved, and a member who
 * does not read the whole record held from it. Every name here is the seed's or made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { createRecordApi, type CallContext, type VisualStore } from '../src/index.ts';
import { monthBoard } from '../src/methods/month-board.ts';
import { addMonths, composeMonth, mondayOf, monthDays, stagingSaid, type ItemFact, type MonthBoard, type MonthFacts } from '../src/methods/month-compose.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { NOW, installSeed } from '../../seed/src/index.ts';

/* ── the pure half ── */

const KILN = { ref: 'things#1', name: 'Kiln' };
const item = (ref: string, title: string, rest: Partial<ItemFact> = {}): ItemFact => ({
  ref,
  title,
  stage: 'planned',
  blocked: false,
  due: null,
  done: null,
  parent: null,
  project: KILN,
  picture: null,
  waits: null,
  updated: '2026-12-01T10:00:00Z',
  ...rest,
});
const facts = (rest: Partial<MonthFacts>): MonthFacts => ({ month: '2026-12', today: '2026-12-08', nowIso: '2026-12-08T12:00:00Z', about: KILN, items: [], deploys: [], dated: [], projects: [], from: ['Tasks'], ...rest });

test('A MONTH IS ITS DAYS, ITS WEEKS BEGIN MONDAY, and the month before December is November', () => {
  assert.deepEqual(monthDays('2026-02'), { first: '2026-02-01', last: '2026-02-28' });
  assert.deepEqual(monthDays('2028-02'), { first: '2028-02-01', last: '2028-02-29' });
  assert.equal(mondayOf('2026-12-08'), '2026-12-07');
  assert.equal(mondayOf('2026-12-13'), '2026-12-07', 'Sunday is the end of its week');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2026-01', -1), '2025-12');
});

test('A DEPLOY GOES TO STAGING ONLY WHERE ITS WORDS SAY SO; unclear words count as shipped', () => {
  assert.equal(stagingSaid('Deploy the web app to staging'), true);
  assert.equal(stagingSaid('wrangler deploy --env preview'), true);
  assert.equal(stagingSaid('Deploy to production'), false);
  assert.equal(stagingSaid('Promote staging to production'), false, 'naming production says where it went');
  assert.equal(stagingSaid('Deploy the worker'), false);
});

test('THE STAGES ARE COUNTED, A BLOCKED ONE MARKED; WHAT IS BUILT OR CHECKED AND DUE IS A SHIP DAY', () => {
  const b = composeMonth(
    facts({
      items: [
        item('tasks#1', 'Specimen page', { stage: 'building', due: '2026-12-11' }),
        item('tasks#2', 'Illustrations', { stage: 'check', due: '2026-12-10', parent: 'tasks#1' }),
        item('tasks#3', 'Type tester', { stage: 'planned', due: '2026-12-16', parent: 'tasks#1' }),
        item('tasks#4', 'Licence tiers', { stage: 'building', blocked: true, due: '2026-12-09', waits: 'Ada' }),
        item('tasks#5', 'Kerning pass', { stage: 'live', done: '2026-12-03', picture: 'a'.repeat(64) }),
        item('tasks#6', 'Old note', { stage: 'live', done: '2026-11-28' }),
      ],
      deploys: [
        { at: '2026-12-03T10:00:00Z', day: '2026-12-03', what: 'Deploy to production', staging: false, project: KILN, title: 'Kerning pass' },
        { at: '2026-12-04T10:00:00Z', day: '2026-12-04', what: 'Deploy to staging', staging: true, project: KILN, title: 'Specimen page' },
      ],
      dated: [{ day: '2026-12-20', title: 'Domain renews', ref: 'services#1', project: KILN }],
    }),
  );
  assert.deepEqual(b.counts, { planned: 1, building: 2, check: 1, live: 1, blocked: 1 }, 'last month’s live task is not this month’s');
  assert.equal(b.undated, 0);
  assert.deepEqual(
    b.ship_days.map((s) => [s.day, s.ahead]),
    [
      ['2026-12-03', false],
      ['2026-12-10', true],
      ['2026-12-11', true],
    ],
    'the production deploy, then the days built or checked work is due; the staging deploy is not one, nor a blocked task',
  );
  assert.equal(b.next_ship, '2026-12-10');
  assert.deepEqual(
    b.dates.map((d) => d.day),
    ['2026-12-09', '2026-12-16', '2026-12-20'],
  );
  assert.equal(b.big.length, 1, 'the task with parts is the big card');
  assert.deepEqual(
    b.big[0]!.parts.map((p) => p.title),
    ['Illustrations', 'Type tester'],
  );
  assert.deepEqual(
    b.small.map((c) => c.title),
    ['Licence tiers'],
    'its parts are on it, not beside it',
  );
  assert.deepEqual(
    b.next.map((c) => [c.key, c.rows.map((r) => r.title)]),
    [
      ['this', ['Licence tiers', 'Illustrations', 'Specimen page']],
      ['next', ['Type tester']],
      ['week', []],
      ['later', []],
    ],
  );
  assert.deepEqual(
    b.shipped.big.map((s) => s.title),
    ['Kerning pass'],
    'a live task with a picture is a picture card',
  );
  assert.deepEqual(b.shipped_days, [{ day: '2026-12-03', n: 1 }]);
});

test('ONLY THE WORK OF THE MONTH IS COUNTED: a day in it or before it, or a place on an In progress card; the backlog is one number', () => {
  const b = composeMonth(
    facts({
      items: [
        item('tasks#1', 'Specimen page', { stage: 'planned' }),
        item('tasks#2', 'Illustrations', { stage: 'building', parent: 'tasks#1' }),
        item('tasks#3', 'Type tester', { stage: 'planned', parent: 'tasks#1' }),
        item('tasks#4', 'Late proof', { stage: 'planned', due: '2026-11-30' }),
        item('tasks#5', 'Due this month', { stage: 'planned', due: '2026-12-20' }),
        item('tasks#6', 'Due next month', { stage: 'planned', due: '2027-01-12' }),
        item('tasks#7', 'Someday', { stage: 'planned' }),
        item('tasks#8', 'Being built', { stage: 'building' }),
        item('tasks#9', 'Backlog parent', { stage: 'planned' }),
        item('tasks#10', 'Backlog part', { stage: 'planned', parent: 'tasks#9' }),
        item('tasks#11', 'Held up someday', { stage: 'planned', blocked: true }),
      ],
    }),
  );
  assert.deepEqual(b.counts, { planned: 4, building: 2, check: 0, live: 0, blocked: 0 }, 'the card, its planned part, the late one and the one due');
  assert.equal(b.undated, 5, 'next month’s, someday, the backlog parent and part, and the one held up with no day');
  assert.deepEqual(
    b.big.map((c) => c.title),
    ['Specimen page'],
    'a parent with nothing moving is no card',
  );
  assert.deepEqual(
    b.small.map((c) => c.title),
    ['Being built'],
  );
});

test('A MONTH GONE BY SAYS WHAT WENT LIVE AND WHEN, and nothing of what is open now', () => {
  const b = composeMonth(facts({ month: '2026-11', items: [item('tasks#1', 'Open now', { stage: 'building', due: '2026-12-11' }), item('tasks#6', 'Old note', { stage: 'live', done: '2026-11-28' })] }));
  assert.equal(b.current, false);
  assert.deepEqual(b.counts, { planned: 0, building: 0, check: 0, live: 1, blocked: 0 });
  assert.deepEqual([b.big, b.small, b.next], [[], [], []]);
  assert.deepEqual(
    b.shipped.also.map((s) => s.day),
    ['2026-11-28'],
  );
});

/* ── on a real record ── */

type Out = { ok: boolean; value?: unknown; refusal?: { code: string; fix: string } };
const value = <T>(r: unknown): T => {
  const x = r as Out;
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value as T;
};
const OWNER: CallContext = { principal: { kind: 'person', id: 'p_seed', level: 'owner' }, credentialed: true };
const agent = (client: string): CallContext => ({
  principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_seed', level: 'owner' },
  session: { host: 'kiln-mbp', repo: 'kiln', agent: 'claude', client_id: client },
});

/** A 1 by 1 PNG, the smallest picture the file door reads as one. */
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201c2a0e8b90000000049454e44ae426082', 'hex');

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const files = new Map<string, Uint8Array>();
  const visuals: VisualStore = {
    putPage: async () => undefined,
    getPage: async () => null,
    file: async (hash) => (files.has(hash) ? { bytes: files.get(hash)!.byteLength, mime: 'image/png' } : null),
    getFile: async (hash) => files.get(hash) ?? null,
    putFile: async (hash, bytes) => void files.set(hash, Uint8Array.from(bytes)),
  };
  const api = await createRecordApi({ sql, clock, visuals });
  value(api.kernel.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAE', slug: 'the-studio', name: 'The Studio', tz: 'Europe/London', locale: 'en-GB', owner: { id: 'p_seed' } }));
  value(await installSeed(api.kernel));
  const put = (bytes: Uint8Array): string => {
    const h = createHash('sha256').update(bytes).digest('hex');
    files.set(h, bytes);
    return h;
  };
  let n = 0;
  const line = (ms: number, k: string, rest: Record<string, unknown> = {}) => ({ id: `ln_${String(++n).padStart(6, '0')}`, t: new Date(ms).toISOString(), k, ...rest });
  /** A run on a project's task that deploys, with what its words say. */
  const deploys = async (client: string, task: string, what: string): Promise<void> => {
    const ctx = agent(client);
    value(await api.attach({ source: 'startup', doing: 'Shipping' }, ctx));
    value(await api.handoff({ task }, ctx));
    const t = clock.now();
    value(await api.conversationAdd({ lines: [line(t, 'ask', { text: 'Ship it' }), line(t + 1_000, 'step', { tool: 'Bash', g: 'dep', label: what, ok: true, card: { kind: 'deploy', what } })] }, ctx));
    clock.advance(60_000);
  };
  const board = async (ctx: CallContext, about?: string): Promise<{ month_board?: MonthBoard; refusals: { code: string }[] }> => {
    const out = value<{ blocks: { month_board?: MonthBoard; refusals: { code: string }[] }[] }>(
      await api.previewPage({ body: { page: 'month', title: 'Month', blocks: [{ kind: 'month', source: 'month', ...(about ? { about } : {}) }] } }, ctx),
    );
    return out.blocks[0]!;
  };
  return { sql, api, clock, put, deploys, board };
}

test('ON A RECORD: A DEPLOY IS A SHIP DAY, A TASK GONE LIVE WITH A PICTURE IS SHOWN, AND STAGING IS NOT A SHIP DAY', async () => {
  const r = await record();
  await r.deploys('c-prod', 'tasks#8', 'Deploy the site to production');
  await r.deploys('c-stage', 'tasks#8', 'Deploy the site to staging');
  value(await r.api.attachFile({ on: 'tasks#8', name: 'axis.png', sha256: r.put(PNG) } as never, OWNER));
  const at = r.api.kernel.get('tasks#8')!;
  value(await r.api.update({ register: 'tasks', seq: 8, patch: { state: 'done', done_on: '2026-09-03' }, version: at.version } as never, OWNER));

  const b = (await r.board(OWNER, 'things#1')).month_board!;
  assert.ok(b, 'the owner is drawn the board');
  assert.equal(b.about?.name, 'Kiln');
  const ships = b.ship_days.filter((s) => !s.ahead);
  assert.deepEqual(
    ships.map((s) => [s.day, s.n, s.what]),
    [['2026-09-03', 1, 'Variable axis QA on the new cut']],
    'one production deploy, named by the task its run worked',
  );
  const live = [...b.shipped.big, ...b.shipped.also].find((s) => s.ref === 'tasks#8');
  assert.ok(live?.picture && /^[0-9a-f]{64}$/u.test(live.picture), 'the picture attached to the task is its picture');
  assert.ok(b.shipped.big.some((s) => s.ref === 'tasks#8'), 'and it is drawn big');
  assert.ok(b.read.from.includes('Tasks'), 'the foot says where it was read from');

  const all = (await r.board(OWNER)).month_board!;
  assert.equal(all.about, null);
  assert.ok(all.projects.some((p) => p.name === 'Kiln' && p.ships === 1 && p.active), 'every project, each with its ship days');
});

test('A PROJECT WITH MORE WORK THAN ONE STATEMENT BINDS IS STILL DRAWN: a Durable Object takes 100 values at most', async () => {
  const r = await record();
  for (let i = 0; i < 70; i++) value(r.api.kernel.create('tasks', { what: `Sample task ${i}`, thing: 'things#1', state: 'open' }, { actor: 'p_seed' }));
  const b = await r.board(OWNER, 'things#1');
  assert.deepEqual(b.refusals, [], 'one project with 140 handles to look up');
  assert.ok(b.month_board, 'and the board is drawn');
  const all = await r.board(OWNER);
  assert.deepEqual(all.refusals, [], 'and every project at once');
});

test('THE SAME RECORD IS THE SAME BOARD, AND ANY CHANGE IS A NEW ONE', async () => {
  const r = await record();
  const read = monthBoard({ kernel: r.api.kernel, sql: r.sql, clock: r.clock });
  const one = read.board({ about: 'things#1' });
  assert.equal(read.board({ about: 'things#1' }), one, 'a second look is the first one handed back');
  value(await r.api.update({ register: 'tasks', seq: 9, patch: { state: 'doing' }, version: r.api.kernel.get('tasks#9')!.version } as never, OWNER));
  const two = read.board({ about: 'things#1' });
  assert.notEqual(two, one);
  assert.equal(typeof read.board({ about: 'things#999' }), 'string', 'a project that is not one is said');
  assert.equal(typeof read.board({ month: 'December' }), 'string', 'and a month that is not one');
});

test('A MEMBER WHO DOES NOT READ THE WHOLE RECORD IS HELD FROM THE BOARD', async () => {
  const r = await record();
  value(await r.api.invite({ person: 'p_reader', name: 'Ada', registers: { tasks: 'read' } } as never, OWNER));
  const held = r.api.kernel.access('p_reader')!;
  const reader: CallContext = { principal: { kind: 'person', id: 'p_reader', level: held.level }, ...(held.registers === null ? {} : { registers: held.registers }), levels: held.levels };
  const got = await r.board(reader, 'things#1');
  assert.equal(got.month_board, undefined, 'nothing of the month is answered to her');
});

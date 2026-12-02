/**
 * The kinds a recap is written in (`kinds/recap.ts`): each installs when it is right, is refused by key when it is not,
 * and is answered with the tasks and questions it names as they are now. A page's `doc:` is checked at install.
 *
 * EACH TEST DRIVES A REAL RECORD over `node:sqlite`. The names are made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Declaration } from '../src/index.ts';
import type { PageBlock } from '../src/pages.ts';
import { recapFaults, docFault, type Resolved } from '../src/kinds/recap.ts';
import { fixedClock, openSqlite } from './sqlite.ts';

const { openRecord } = await import('../src/index.ts');

const NOW = Date.UTC(2026, 11, 2, 12);
const SHA = 'a'.repeat(64);
const PICTURE = { sha256: SHA, mime: 'image/png', bytes: 2048, name: 'home.png' };

const pageOf = (blocks: Record<string, unknown>[], doc: unknown = { kind: 'recap' }): Declaration => ({
  id: 'page.week',
  kind: 'page',
  body: { page: 'week', title: 'Week of 30 Nov', doc, blocks } as never,
});

const refusalOf = (out: { ok: boolean }) => (!out.ok && 'refusal' in out ? (out as { refusal: { code: string; fix: string; at?: string } }).refusal : null);

const CHORES: Declaration = {
  id: 'register.chores',
  kind: 'register',
  body: {
    id: 'chores',
    name: 'Chores',
    title: 'what',
    state: 'state',
    done: ['done'],
    fields: [
      { id: 'what', type: 'text', required: true },
      { id: 'state', type: 'enum', values: ['open', 'done'] },
      { id: 'due', type: 'day', deadline: true },
    ],
  } as never,
};

const RIGHT: Record<string, unknown>[] = [
  { kind: 'lede', body: 'The new checkout is live. Two fixes wait for your go.' },
  {
    kind: 'numbers',
    heading: 'The week in numbers',
    items: [
      { label: 'Areas shipped', value: 4, source: 'the deploy log', read_at: '2026-12-02T11:00:00Z', chart: 'dots', dots: ['good', 'good', 'warn', 'good'] },
      { label: 'Open', value: '{{chores.open}}', icon: 'list-checks' },
      { label: 'Build time', from: 13, value: 4, unit: 'min', source: 'CI timings', read_at: '2026-12-02', chart: 'two' },
    ],
  },
  { kind: 'prose', heading: 'In short', items: ['Checkout is live.', { text: 'Search is faster.', jump: 'search' }] },
  { kind: 'asks', heading: 'Yours first', items: ['SG1'] },
  { kind: 'section', heading: 'What shipped' },
  { kind: 'shipped', key: 'search', heading: 'Search', status: { word: 'Live', tone: 'good' }, since: '2026-12-01T15:33:00Z', at: 'shop.example.com/search', refs: ['#12'], lines: ['Results come back in half the time.'], shots: [{ picture: PICTURE, caption: 'Results page' }] },
  { kind: 'compare', items: [{ before: { picture: PICTURE }, after: { picture: { ...PICTURE, sha256: 'b'.repeat(64) } } }], like: true },
  { kind: 'next', heading: "What's next", items: [{ title: 'Today', who: 'you', items: ['chores#1', { text: 'Read the draft', due: '2026-12-03' }] }] },
  { kind: 'dates', items: [{ on: '2026-12-04', text: 'Next release.' }] },
  { kind: 'provenance', read: ['The deploy log'], unchecked: ['A real phone'], read_at: '2026-12-02T16:00:00Z', read_from: 'live shop' },
];

test('a recap written right installs, and its tasks and questions are answered as they are now', async () => {
  const sql = openSqlite();
  const k = await openRecord(sql, fixedClock(NOW));
  assert.equal(refusalOf(await k.install([CHORES])), null);
  const chore = k.create('chores', { what: 'Water the plants', state: 'open', due: '2026-12-03' } as never, { actor: 'p_1' });
  assert.ok(chore.ok);
  const asked = k.propose({ question: 'Ship the fix?', body_kind: 'options', body: { options: [{ id: 'go', label: 'Go', because: 'It is ready' }, { id: 'hold', label: 'Hold', because: 'Not yet' }] } }, 'p_1');
  assert.ok(asked.ok);
  const sg = (asked as { value: { id: string } }).value.id;
  const blocks = RIGHT.map((b) => (b.kind === 'asks' ? { ...b, items: [sg] } : b));
  assert.equal(refusalOf(await k.install([pageOf(blocks, { kind: 'recap', period: { from: '2026-11-30', to: '2026-12-02' }, by: 'S12', written: '2026-12-02T16:06:00Z' })])), null);

  const ask = k.block(blocks[3] as unknown as PageBlock);
  assert.deepEqual(ask.refusals, []);
  const q = (ask as { resolved?: Record<string, Resolved> }).resolved?.[sg];
  assert.equal(q?.kind, 'question');
  assert.equal(q?.kind === 'question' && q.title, 'Ship the fix?');
  assert.deepEqual(q?.kind === 'question' && q.options.map((o) => o.label), ['Go', 'Hold']);

  const next = k.block(blocks[7] as unknown as PageBlock);
  const task = (next as { resolved?: Record<string, Resolved> }).resolved?.['chores#1'];
  assert.equal(task?.kind, 'task');
  assert.equal(task?.kind === 'task' && task.title, 'Water the plants');
  assert.equal(task?.kind === 'task' && task.done, false);
  assert.equal(task?.kind === 'task' && task.due, '2026-12-03');

  const missing = k.block({ kind: 'next', items: [{ title: 'Later', items: ['chores#9'] }] } as unknown as PageBlock);
  assert.equal((missing as { resolved?: Record<string, Resolved> }).resolved?.['chores#9']?.kind, 'missing');
  sql.close();
});

test('a bare typed number is refused, naming the number and the fix', () => {
  const faults = recapFaults({ kind: 'numbers', items: [{ label: 'Finds', value: 334 }] });
  assert.equal(faults.length, 1);
  assert.equal(faults[0]?.at, 'items[0].value');
  assert.match(faults[0]?.fix ?? '', /typed number/u);
  assert.match(faults[0]?.fix ?? '', /source:/u);
  assert.deepEqual(recapFaults({ kind: 'numbers', items: [{ label: 'Finds', value: 334, source: 'the run', read_at: '2026-12-02' }] }), []);
  assert.deepEqual(recapFaults({ kind: 'numbers', items: [{ label: 'Open', value: '{{chores.open}}' }] }), []);
  /* A BEFORE WITH NOTHING BEHIND IT IS REFUSED AS THE VALUE IS. */
  assert.equal(recapFaults({ kind: 'numbers', items: [{ label: 'Open', value: '{{chores.open}}', from: 12 }] })[0]?.at, 'items[0].from');
});

test('a picture that is not a stored picture is refused, and a shipped area needs proof', () => {
  assert.match(recapFaults({ kind: 'shots', items: [{ picture: 'https://example.com/a.png' }] })[0]?.fix ?? '', /stored picture/u);
  assert.match(recapFaults({ kind: 'shots', items: [{ picture: { ...PICTURE, mime: 'application/pdf' } }] })[0]?.fix ?? '', /PNG, JPEG/u);
  const bare = recapFaults({ kind: 'shipped', heading: 'Search', lines: ['It works.'] });
  assert.equal(bare.length, 1);
  assert.match(bare[0]?.fix ?? '', /no proof/u);
  assert.deepEqual(recapFaults({ kind: 'shipped', heading: 'Search', checks: [{ ok: false, text: 'A real phone' }] }), []);
});

test('every fault of a block is said, not only the first', () => {
  const faults = recapFaults({ kind: 'numbers', items: [{ label: 'A', value: 1 }, { label: 'B', value: 2, tone: 'pink' }] });
  assert.deepEqual(
    faults.map((f) => f.at),
    ['items[0].value', 'items[1].value', 'items[1].tone'],
  );
});

test('a sentence of more than sixty words, and a lede of four sentences, are refused', () => {
  const long = Array.from({ length: 61 }, () => 'word').join(' ') + '.';
  assert.match(recapFaults({ kind: 'prose', items: [long] })[0]?.fix ?? '', /more than 60 words/u);
  assert.match(recapFaults({ kind: 'lede', body: 'One. Two. Three. Four.' })[0]?.fix ?? '', /at most 3/u);
});

test("a page's doc: is checked at install, and a recap block reading a list is refused", async () => {
  const sql = openSqlite();
  const k = await openRecord(sql, fixedClock(NOW));
  assert.match(refusalOf(await k.install([pageOf([{ kind: 'lede', body: 'Hello.' }], { kind: 'memo' })]))?.fix ?? '', /doc\.kind/u);
  assert.equal(docFault({ kind: 'plan', by: 'S1' }), null);
  assert.equal(docFault({ kind: 'plan', colour: 'red' })?.at, 'doc.colour');
  assert.match(refusalOf(await k.install([pageOf([{ kind: 'lede', body: 'Hello.', source: 'register.chores' }])]))?.at ?? '', /source$/u);
  assert.match(refusalOf(await k.install([pageOf([{ kind: 'numbers', items: [{ label: 'Finds', value: 334 }] }])]))?.fix ?? '', /typed number/u);
  sql.close();
});

/**
 * A plan as one reader stands with it (`plan.ts`): what changed since they last read, his answers laid on the page and
 * counted, the order a plan reads in, and two versions paired block by block. The plan is made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readingOrder } from './doc.ts';
import { answerSlot, answeredNow, stillHost, compareRows, decisionsTally, planStateOf, sinceOf, versionLine, withAnswers, type PlanState } from './plan.ts';

const O = { now: Date.parse('2026-12-03T12:00:00Z'), zone: 'UTC' };
const when = (iso: string): string => iso.slice(0, 10);

const decision = (n: number, call: string, extra: Record<string, unknown> = {}) => ({ n, call, says: 'Do it this way.', why: 'It is cheaper.', unless: 'It costs more.', ...extra });
const decisions = (replies: Record<string, unknown> = {}) => ({ kind: 'decisions', key: 'calls', heading: 'Decisions', parts: [decision(1, 'Web first'), decision(2, 'One price'), decision(3, 'Two prices', { replaces: 2 })], replies });
const stages = { kind: 'stages', key: 'road', heading: 'The road', parts: [{ name: 'Prototype', on: '2026-12-20', marks: [] }, { name: 'Beta', key: 'beta', on: '2027-02-14', marks: [] }] };

const state = (over: Partial<PlanState> = {}): PlanState => ({
  version: 3,
  read: 2,
  read_at: '2026-12-02T09:00:00Z',
  changes: [
    { how: 'added', on: 'decision', n: 3, label: 'Two prices', replaces: 2, key: 'calls' },
    { how: 'moved', on: 'stage', label: 'Beta', was: '2027-01-30', now: '2027-02-14', key: 'road' },
    { how: 'dropped', on: 'block', label: 'How it could fail', kind: 'risks', key: 'risks:how it could fail' },
  ],
  done: [],
  answers: {},
  versions: [
    { version: 3, at: '2026-12-03T08:00:00Z', by: 'S4', live: true, blocks: [] },
    { version: 2, at: '2026-12-02T08:00:00Z', by: 'S4', live: false, blocks: [] },
  ],
  ...over,
});

test('THE RECORD ANSWER IS NARROWED, a word that is not an answer dropped', () => {
  const got = planStateOf({ version: 2, read: 1, changes: [{ how: 'added', on: 'block', label: 'x', key: 'k' }, 'junk'], done: [1, 'x'], answers: { 1: { word: 'agree' }, 2: { word: 'maybe' } }, versions: [{ version: 2, live: true, blocks: [{ kind: 'lede' }, 3] }] });
  assert.ok(got);
  assert.equal(got.changes.length, 1);
  assert.deepEqual(got.done, [1]);
  assert.deepEqual(Object.keys(got.answers), ['1']);
  assert.equal(got.versions[0]!.blocks.length, 1);
  assert.equal(planStateOf({ version: 0 }), null);
});

test('SINCE YOU LAST READ says each change in its word, jumps to it, and adds what was answered since', () => {
  const raw = [{ kind: 'lede', body: 'A plan.' }, decisions({ 1: { word: 'agree' } }), stages];
  const since = sinceOf(state(), raw, O, when);
  assert.ok(since);
  assert.equal(since.read, 'version 2, 2026-12-02');
  assert.deepEqual(
    since.shown.map((r) => [r.word, r.text, r.place]),
    [
      ['New', 'Decision 3, Two prices, in place of decision 2', 'pg-calls-d-3'],
      ['Moved', 'Beta moved from 30 Jan to 14 Feb.', 'pg-beta'],
      ['Dropped', 'How it could fail', null],
      ['Decided', 'Decision 1, Web first: you agreed', 'pg-calls-d-1'],
    ],
  );
  assert.deepEqual(
    since.counts.map((c) => `${c.n} ${c.word}`),
    ['1 new', '1 dates moved', '1 dropped', '1 decided'],
  );
  assert.equal(sinceOf(state({ done: [1] }), raw, O, when)!.shown.length, 3, 'an answer he had already seen is not new');
  assert.equal(sinceOf(state({ read: null }), raw, O, when), null, 'a first read has nothing since');
  assert.equal(sinceOf(state({ read: 3 }), raw, O, when), null, 'the live version read has nothing since');
});

test('WHAT STAYED THE SAME IS COUNTED AS KEPT, block by block between the version read and the live one', () => {
  const v2 = [{ kind: 'lede', body: 'One.' }, stages, { kind: 'leftout', parts: ['Accounts'] }];
  const v3 = [{ kind: 'lede', body: 'One.' }, stages, { kind: 'leftout', parts: ['Accounts', 'Gift cards'] }];
  const s = state({
    changes: [{ how: 'changed', on: 'block', label: 'Left out', kind: 'leftout', key: 'leftout:' }],
    versions: [
      { version: 3, at: '2026-12-03T08:00:00Z', by: 'S4', live: true, blocks: v3 },
      { version: 2, at: '2026-12-02T08:00:00Z', by: 'S4', live: false, blocks: v2 },
    ],
  });
  assert.deepEqual(
    sinceOf(s, v3, O, when)!.counts.map((c) => `${c.n} ${c.word}`),
    ['1 changed', '2 kept'],
  );
});

test('THE RAIL SAYS WHICH VERSION OF HOW MANY, and today when all were', () => {
  const vs = state().versions;
  assert.deepEqual(versionLine(3, vs, () => true), { n: '3', rest: 'of two today.' });
  assert.deepEqual(versionLine(3, vs, (iso) => iso.startsWith('2026-12-03')), { n: '3', rest: 'of two.' });
});

test('PAST THE FIRST SIX, THE REST FOLD under how many changed in all, and one extra is never folded', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ how: 'changed', on: 'block', label: `Part ${i + 1}`, key: `p${i}` }));
  const seven = sinceOf(state({ changes: many(7) }), [], O, when)!;
  assert.deepEqual([seven.shown.length, seven.rest.length], [7, 0]);
  const nine = sinceOf(state({ changes: many(9) }), [], O, when)!;
  assert.deepEqual([nine.shown.length, nine.rest.length, nine.more], [6, 3, 'Every change, 9 in all']);
});

test('HIS ANSWERS ARE LAID ON THE DECISIONS and counted against those that stand, a replaced one not among them', () => {
  const live = [{ kind: 'lede', answer: { kind: 'lede', body: 'x' } }, { kind: 'decisions', answer: decisions() }];
  const laid = withAnswers(live, { 1: { word: 'agree', said: null }, 3: { word: 'change', said: 'Three prices.' } });
  const raw = laid.map((b) => ({ ...(b as { answer: Record<string, unknown> }).answer, kind: b.kind }));
  assert.deepEqual(decisionsTally(raw, O), { answered: 2, of: 2 });
  assert.deepEqual(answeredNow(raw, O), [1, 3]);
  assert.deepEqual(decisionsTally([decisions()], O), { answered: 0, of: 2 });
});

test('A PLAN READS lede, then the one thing it needs from him, then the rest; any other page as written', () => {
  const ask = { kind: 'asks', parts: ['plan#1'], resolved: { 'plan#1': { kind: 'ask', open: true } } };
  const blocks = [{ kind: 'lede' }, stages, decisions(), ask, { kind: 'provenance' }];
  assert.deepEqual(readingOrder('plan', blocks), [0, 3, 1, 2, 4]);
  assert.deepEqual(readingOrder('recap', blocks), [0, 1, 2, 3, 4]);
  const answered = { ...ask, resolved: { 'plan#1': { kind: 'ask', open: false } } };
  assert.deepEqual(readingOrder('plan', [{ kind: 'lede' }, stages, answered]), [0, 1, 2], 'nothing open moves nothing');
});

test('TWO VERSIONS ARE PAIRED BLOCK BY BLOCK, the dropped one where it stood and the same ones said so', () => {
  const v1 = [{ kind: 'lede', body: 'One.' }, stages, { kind: 'risks', heading: 'How it could fail', parts: [] }];
  const v2 = [{ kind: 'lede', body: 'One.' }, { ...stages, heading: 'The road' }, { kind: 'leftout', parts: ['Accounts'] }];
  assert.deepEqual(
    compareRows(v1, v2).map((r) => [r.label, r.before !== null, r.after !== null, r.same]),
    [
      ['lede', true, true, true],
      ['The road', true, true, true],
      ['How it could fail', true, false, false],
      ['Left out', false, true, false],
    ],
  );
});

test('TWO BLOCKS KEPT UNDER ONE KEY ARE TWO ROWS side by side, each with its own id', () => {
  const v1 = [{ kind: 'prose', key: 'notes', parts: ['One.'] }, { kind: 'prose', key: 'notes', parts: ['Two.'] }];
  const v2 = [{ kind: 'prose', key: 'notes', parts: ['One.'] }, { kind: 'prose', key: 'notes', parts: ['Three.'] }];
  const ids = compareRows(v1, v2).map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, ids.join(' '));
});

test('TWO DECISIONS BLOCKS THAT NUMBER ONE THE SAME ARE ANSWERED APART, each by the record\'s slot for it', () => {
  const more = { kind: 'decisions', key: 'more', heading: 'More', parts: [decision(1, 'Night mode')] };
  const live = [{ kind: 'lede', answer: { kind: 'lede', body: 'x' } }, { kind: 'decisions', answer: decisions() }, { kind: 'decisions', answer: more }];
  assert.deepEqual([answerSlot(live, 1, 1), answerSlot(live, 2, 1), answerSlot(live, 1, 3)], ['1', '2:1', '3']);
  const laid = withAnswers(live, { '2:1': { word: 'agree', said: null } });
  const replies = laid.map((b) => (b as { answer: { replies?: Record<string, unknown> } }).answer.replies);
  assert.deepEqual(replies[1], {}, 'the first block does not take the second block\'s answer');
  assert.deepEqual(replies[2], { 1: { word: 'agree', said: null } });
});

test('THE COMPARE VIEW KEEPS WHAT DRAWS AND DROPS WHAT ACTS: pictures stay, no button answers', () => {
  const act = async () => true;
  const held = stillHost({ ...O, recap: { picture: (sha: string) => `/api/files/${sha}`, work: '/work', answer: act, tick: act, decide: act } });
  assert.equal(held.recap?.picture?.('abc'), '/api/files/abc');
  assert.equal(held.recap?.work, '/work');
  assert.deepEqual(Object.keys(held.recap ?? {}).sort(), ['picture', 'work']);
});

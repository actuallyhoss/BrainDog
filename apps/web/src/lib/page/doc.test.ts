/**
 * A page written as a document, as its frame reads it (`doc.ts`): the head, the blocks laid out, the outline, what waits
 * on the reader, and what the agent sent. The page is made up: an imaginary shop's week.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DOC_WORDS, areasUnder, docOf, jsonOf, kindsSent, laidOut, outlineOf, periodWords, placeOf, plainDay, provenanceOf, sentOf, waitsOf, writtenWords, byRecord } from './doc.ts';

const ASK = (ref: string, open = true) => ({ kind: 'ask', ref, title: 'Ship it?', effect: null, asks: null, open, at: null, options: [] });

const BLOCKS = [
  { kind: 'lede', body: 'Search is live. One call waits on you.' },
  { kind: 'numbers', heading: 'The week in numbers', parts: [] },
  { kind: 'asks', key: 'yours', heading: 'Yours first', parts: ['SG1', 'SG2'], resolved: { SG1: ASK('SG1'), SG2: ASK('SG2', false) } },
  { kind: 'section', heading: 'What shipped' },
  { kind: 'shipped', key: 'search', heading: 'Search', refs: ['#12'], asks: ['SG3'], resolved: { SG3: ASK('SG3') } },
  { kind: 'shipped', heading: 'Invoices', refs: ['#13'] },
  { kind: 'next', parts: [] },
  { kind: 'provenance', read: ['The request log'], read_at: '2026-12-02T11:00:00Z', read_from: 'the request log', next_at: '2026-12-09' },
];

test('A PAGE IS A DOCUMENT BY ITS doc:, and its head is narrowed from it', () => {
  assert.equal(docOf({ page: 'x', blocks: [] }), null);
  assert.equal(docOf({ doc: { kind: 'essay' } }), null);
  const head = docOf({ doc: { kind: 'recap', project: { ref: 'projects#3', name: 'Shop' }, period: { from: '2026-11-30', to: '2026-12-02' }, by: 'S12', written: '2026-12-02T16:06:00Z', made: { name: 'Shop', model: 'Model 1', agent: 'Claude Code' } } });
  assert.deepEqual(head, {
    kind: 'recap',
    project: { ref: 'projects#3', name: 'Shop' },
    period: { from: '2026-11-30', to: '2026-12-02' },
    by: 'S12',
    written: '2026-12-02T16:06:00Z',
    made: { name: 'Shop', agent: 'Claude Code', client: null, model: 'Model 1' },
  });
  assert.deepEqual(docOf({ doc: { kind: 'plan', project: 'Shop' } })?.project, { ref: null, name: 'Shop' });
  assert.equal(byRecord(head), false, 'a session wrote it');
  assert.equal(byRecord(docOf({ doc: { kind: 'recap', made: { name: 'BrainDog', record: true } } })), true, 'a name and no session: the record wrote it');
});

test('THE DAYS A PAGE COVERS ARE SAID PLAINLY, never "today"', () => {
  assert.equal(plainDay('2026-11-30'), 'Mon 30 Nov');
  assert.equal(periodWords({ from: '2026-11-30', to: '2026-12-02' }), 'Mon 30 Nov to Wed 2 Dec');
  assert.equal(periodWords({ from: '2026-12-02', to: '2026-12-02' }), 'Wed 2 Dec');
  const o = { now: Date.UTC(2026, 11, 2, 18), zone: 'UTC' };
  assert.equal(writtenWords('2026-12-02T16:06:00Z', o), 'today 16:06');
  assert.match(writtenWords('2026-11-30T09:12:00Z', o), /30 Nov, 09:12$/u);
});

test('EVERY BLOCK GETS A PLACE TO JUMP TO, AND THE SHIPPED AREAS THEIR NUMBERS, in the order they were written', () => {
  const laid = laidOut(BLOCKS);
  assert.deepEqual(
    laid.map((b) => b.anchor),
    ['lede-1', 'numbers-2', 'yours', 'section-4', 'search', 'shipped-6', 'next-7', 'provenance-8'],
  );
  assert.deepEqual(
    laid.filter((b) => b.kind === 'shipped').map((b) => b.n),
    [1, 2],
  );
  assert.equal(placeOf(laid[2]!), 'pg-yours');
  assert.equal(laid[0]!.body, BLOCKS[0]!.body, 'nothing the agent sent is changed');
});

test('THE OUTLINE IS THE PARTS WITH HEADINGS, the areas under their section, and what waits where it is asked', () => {
  const laid = laidOut(BLOCKS) as unknown as Record<string, unknown>[];
  assert.deepEqual(outlineOf(laid), [
    { place: 'pg-numbers-2', label: 'The week in numbers', waits: 0 },
    { place: 'pg-yours', label: 'Yours first', waits: 1 },
    { place: 'pg-section-4', label: 'What shipped', waits: 0 },
    { place: 'pg-next-7', label: 'What’s next', waits: 0 },
    { place: 'pg-provenance-8', label: 'Sources', waits: 0 },
  ]);
  assert.deepEqual([...areasUnder(laid)], [['pg-section-4', 2]]);
});

test('AREAS WITH NO SECTION BEFORE THEM ARE ONE LINE, the first standing for them all', () => {
  const laid = laidOut([{ kind: 'shipped', heading: 'A', refs: ['#1'] }, { kind: 'shipped', heading: 'B', refs: ['#2'] }]) as unknown as Record<string, unknown>[];
  assert.deepEqual(outlineOf(laid), [{ place: 'pg-shipped-1', label: 'What shipped', waits: 0 }]);
});

test('WHAT WAITS ON THE READER is every open ask on the page, each once, and where the first is', () => {
  const laid = laidOut([...BLOCKS, { kind: 'asks', parts: ['SG1'], resolved: { SG1: ASK('SG1') } }]) as unknown as Record<string, unknown>[];
  assert.deepEqual(waitsOf(laid), { refs: ['SG1', 'SG3'], place: 'pg-yours' });
  assert.deepEqual(waitsOf([]), { refs: [], place: null });
});

test('THE PROVENANCE SAYS WHEN IT WAS READ, FROM WHERE, AND WHEN THE NEXT ONE COMES', () => {
  assert.deepEqual(provenanceOf(BLOCKS), { read_at: '2026-12-02T11:00:00Z', read_from: 'the request log', next_at: '2026-12-09' });
  assert.deepEqual(provenanceOf([]), { read_at: null, read_from: null, next_at: null });
});

test('WHAT THE AGENT SENT is the block without what the read and the frame added', () => {
  const laid = laidOut(BLOCKS) as unknown as Record<string, unknown>[];
  assert.deepEqual(sentOf({ ...laid[4]!, rows: [], drawn: true }), { kind: 'shipped', key: 'search', heading: 'Search', refs: ['#12'], asks: ['SG3'] });
  assert.deepEqual(kindsSent(BLOCKS as unknown as Record<string, unknown>[]).slice(0, 2), [
    { kind: 'shipped', n: 2 },
    { kind: 'asks', n: 1 },
  ]);
  assert.equal(jsonOf({ refs: ['#12', '#13'], state: { word: 'Live' } }), '{\n  "refs": ["#12", "#13"],\n  "state": {\n    "word": "Live"\n  }\n}');
});

test('A KEY THAT NAMES ANOTHER BLOCK\'S PLACE IS MADE ITS OWN, so the page never keys one place twice', () => {
  const laid = laidOut([{ kind: 'lede' }, { kind: 'note' }, { kind: 'prose', key: 'note-2' }, { kind: 'prose', key: 'note-2' }]);
  const anchors = laid.map((b) => b.anchor);
  assert.equal(new Set(anchors).size, anchors.length, anchors.join(' '));
  assert.equal(anchors[2], 'note-2', 'a key the record gave keeps its place');
});

test('WHEN A PAGE WAS READ IS SAID AS A SENTENCE, never "at yesterday"', () => {
  assert.equal(DOC_WORDS.readFrom(null, 'yesterday, 21:28'), 'Read yesterday at 21:28');
  assert.equal(DOC_WORDS.readFrom(null, '09:12'), 'Read today at 09:12');
  assert.equal(DOC_WORDS.readFrom('Stripe', 'Mon 30 Nov, 09:12'), 'Read from Stripe on Mon 30 Nov at 09:12');
});

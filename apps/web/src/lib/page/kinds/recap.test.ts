/**
 * A recap's kinds drawn from the record's answer: one segment each, the block as sent riding on it as `recap`, through
 * the path every page takes (`blocks.ts` `draw` asks the table in `index.ts` first). The answers are the kernel's shape
 * (`packages/kernel/src/kinds/recap.ts` reads them) with made-up words: an imaginary shop's week.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { KIND_KEYS } from '@braindog/kernel';
import { RECAP_DRAWN } from 'braindog-render';

import type { Refusal } from '../../record/blocks.ts';
import { draw } from '../../record/blocks.ts';
import { blockOf } from '../../record/page-live.ts';
import { drawerOf, type DrawOptions } from './index.ts';
import { OWN_KEYS, recapOfAnswer } from './recap.ts';

const NOW = Date.UTC(2026, 11, 2, 12);
const NOTHING: Refusal = { kind: 'no-results', title: 'Nothing matched.' };
const OPTS: DrawOptions = { home: 'GBP', now: NOW, nothing: () => NOTHING };

/** What the read answers beside a block's own keys, which no drawing reads. */
const READ = { rows: [], refusals: [], drawn: true };

test('EVERY KIND A RECAP IS WRITTEN IN HAS A DRAWER, registered by its name', () => {
  for (const kind of RECAP_DRAWN) assert.ok(drawerOf(kind), kind);
});

test('A SHIPPED AREA DRAWS AS ONE SEGMENT WITH THE BLOCK ON IT, its number and place kept, the read left off', () => {
  const answer = {
    ...READ,
    kind: 'shipped',
    key: 'search',
    heading: 'Search',
    status: { word: 'Live', tone: 'good' },
    refs: ['#12'],
    lines: ['Results come back in half the time.'],
    anchor: 'search',
    n: 2,
    resolved: { 'tasks#3': { kind: 'task', ref: 'tasks#3', title: 'Check it on a phone', state: 'open', done: false, due: null, row: { register: 'tasks', seq: 3, version: 1 } } },
  };
  const live = blockOf(answer as never, new Map(), NOW);
  assert.ok(live.answer, 'the page read keeps the answer on a shipped area');
  const { segments, refusal } = draw(live);
  assert.equal(refusal, null);
  assert.equal(segments.length, 1);
  const s = segments[0] as unknown as { type: string; kind: string; heading?: string; rows: unknown[]; recap: Record<string, unknown> };
  assert.equal(s.type, 'block');
  assert.equal(s.kind, 'shipped');
  assert.equal(s.heading, 'Search');
  assert.deepEqual(s.rows, []);
  assert.equal(s.recap.n, 2);
  assert.equal(s.recap.anchor, 'search');
  assert.deepEqual(s.recap.refs, ['#12']);
  assert.ok(s.recap.resolved, 'what the record read of its refs rides along');
  for (const k of ['rows', 'refusals', 'drawn']) assert.equal(k in s.recap, false, `${k} is the read's, not the block's`);
});

test('A LEDE IS DRAWN BY ITS BODY; ONE WITH NO WORDS IS DRAWN AS NOTHING, as every kind draws nothing', () => {
  assert.equal(drawerOf('lede')!.draw({ ...READ, kind: 'lede', body: 'Search is live.' } as never, OPTS).segments.length, 1);
  const bare = drawerOf('lede')!.draw({ ...READ, kind: 'lede', body: '  ' } as never, OPTS);
  assert.deepEqual(bare.segments, []);
  assert.equal(bare.refusal, NOTHING);
});

test('A KIND WITH NONE OF ITS OWN KEYS SAYS NOTHING, so a block from another build draws no empty frame', () => {
  assert.equal(recapOfAnswer('numbers', { kind: 'numbers', heading: 'Numbers' }), null);
  assert.equal(recapOfAnswer('numbers', null), null);
  assert.deepEqual(recapOfAnswer('numbers', { kind: 'numbers', items: [], stray: 1 }), { kind: 'numbers', items: [] });
});

test('THE KIND IS THE DRAWER\'S, whatever the answer claims', () => {
  assert.equal(recapOfAnswer('asks', { kind: 'shipped', items: ['SG1'] })?.kind, 'asks');
});

test('THE KEYS KEPT ARE THE KEYS THE KERNEL TAKES, kind by kind, so a key it takes is never cut off before the drawer', () => {
  for (const kind of RECAP_DRAWN) assert.deepEqual([...OWN_KEYS[kind]].sort(), [...KIND_KEYS[kind]].sort(), kind);
});

/**
 * The card each line of what is new carries (`src/news-card.ts`, Duet build of 12 Dec): who did it, the title, the line
 * under it and its tone, drawn from the line `whatsNew` already holds.
 *
 * On a kernel and a store that hold only what a card reads: two lists, a project row and one person.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { Sql } from '@braindog/ports';
import type { Kernel } from '@braindog/kernel';

import { newsCards, type CardLine } from '../src/news-card.ts';

const LISTS: Record<string, { name: string; done?: string[]; scopes?: object }> = {
  tasks: { name: 'Tasks', done: ['done'] },
  things: { name: 'Projects', scopes: {} },
};
const kernel = {
  register: (id: string) => LISTS[id],
  get: (id: string) => (id === 'e_kiln' ? { id: 'e_kiln', fields: { mark: 'K', hue: 30 } } : null),
  nameOf: (id: string) => (id === 'e_kiln' ? 'TH4' : id),
  titleOfRow: (id: string) => (id === 'e_kiln' ? 'Kiln works' : null),
} as unknown as Kernel;
const sql = { one: () => ({ name: 'Sam Lee' }), all: () => [], exec: () => undefined, transactionSync: <T>(fn: () => T) => fn() } as unknown as Sql;

const line = (more: Partial<CardLine>): CardLine => ({
  actor: 'p_owner',
  kind: 'create',
  target: 'entry:e_1',
  field: null,
  to: null,
  note: null,
  register: 'tasks',
  seq: 1,
  title: 'Week of 7 Dec',
  ...more,
});

test('AN AGENT WROTE IT: Claude Duet by name and session, the list under it, and new is info', () => {
  const [card] = newsCards(sql, kernel, 'p_owner', [line({ actor: 'S88', run_by: { run: 'S88', agent: 'duet', client: null } })]);
  assert.deepEqual(card, { who: { kind: 'agent', agent: 'duet', name: 'Claude Duet', run: 'S88' }, title: 'Wrote “Week of 7 Dec”', sub: 'Tasks', tone: 'info' });
});

test('DONE IS GOOD, A QUESTION IS BAD, AND THE READER IS YOU', () => {
  const [done, asked, other] = newsCards(sql, kernel, 'p_owner', [
    line({ kind: 'state', to: 'done', title: 'Fix the sitemap' }),
    line({ kind: 'suggest', register: null, seq: null, target: 'suggestion:SG4', title: 'Add a task from an email?', actor: 'slash' }),
    line({ actor: 'p_other', kind: 'edit' }),
  ]);
  assert.deepEqual([done!.title, done!.tone, done!.who], ['Finished “Fix the sitemap”', 'good', { kind: 'person', name: 'You' }]);
  assert.deepEqual([asked!.title, asked!.tone, asked!.who.kind], ['Asked: Add a task from an email?', 'bad', 'agent']);
  assert.deepEqual([other!.title, other!.tone, other!.who], ['Changed “Week of 7 Dec”', 'quiet', { kind: 'person', name: 'Sam Lee' }]);
});

test('A PROJECT’S OWN LINE NOBODY SIGNED IS SAID BY THE PROJECT, and one held from the reader by BrainDog', () => {
  const [own, held] = newsCards(sql, kernel, 'p_owner', [
    line({ actor: 'system', kind: 'edit', register: 'things', target: 'entry:e_kiln', title: 'Kiln works' }),
    line({ actor: 'system', kind: 'edit', register: 'things', target: 'entry:e_kiln', title: null }),
  ]);
  assert.deepEqual(own!.who, { kind: 'project', id: 'TH4', name: 'Kiln works', mark: 'K', hue: 30 });
  assert.deepEqual(held!.who, { kind: 'record', name: 'BrainDog' });
});

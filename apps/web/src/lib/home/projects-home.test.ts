/**
 * The Projects page is known by its board (`projects-home.ts`): a cards block keyed `board` with projects in it, its rows
 * and every other cards block's over the same list, once each; a page with none in play keeps its own blocks.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { projectsHomeOf } from './projects-home.ts';

const row = (seq: number, lane: string) => ({ seq, fields: { name: `P${seq}`, lane } });
const page = (blocks: object[], decl: object = { page: 'portfolio' }) => ({ page: decl, blocks });

test('the board and the parked under it, each row once', () => {
  const got = projectsHomeOf(
    page([
      { kind: 'note', body: 'x' },
      { kind: 'cards', key: 'board', source: 'register.things', drawn: true, entries: [row(1, 'building'), row(2, 'earning')] },
      { kind: 'cards', source: 'register.things', drawn: true, entries: [row(3, 'parked'), row(1, 'building')] },
      { kind: 'cards', source: 'register.people', drawn: true, entries: [row(9, 'x')] },
    ]),
  );
  assert.equal(got?.list, 'things');
  assert.deepEqual(got?.entries.map((r) => r.seq), [1, 2, 3]);
});

test('no project in play, no board drawn, or a page about one row is not the Projects page', () => {
  assert.equal(projectsHomeOf(page([{ kind: 'cards', key: 'board', source: 'register.things', drawn: true, entries: [] }])), null);
  assert.equal(projectsHomeOf(page([{ kind: 'cards', key: 'board', source: 'register.things', drawn: false, entries: [row(1, 'building')] }])), null);
  assert.equal(projectsHomeOf(page([{ kind: 'cards', source: 'register.things', entries: [row(1, 'building')] }])), null);
  assert.equal(projectsHomeOf(page([{ kind: 'cards', key: 'board', source: 'register.things', entries: [row(1, 'building')] }], { page: 'x', param: 'seq' })), null);
});

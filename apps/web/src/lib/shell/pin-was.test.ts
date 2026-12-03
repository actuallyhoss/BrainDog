/** A pin kept under a project's former address is found by the names its row's history holds, and looked for once. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formerNames, lookFor, lookedFor, orphansOf } from './pin-was.ts';
import type { PinProject } from './pin-match.ts';

/* MADE-UP PROJECTS AND HISTORY. */
const kiln: PinProject = { key: 'things#2', href: '/p/kiln', name: 'Kiln' };
const glaze: PinProject = { key: 'things#5', href: '/p/things%235', name: 'Glaze shop' };

test('only a page address no project, page or row answers is looked for, once each', () => {
  const pins = ['/p/kiln', '/p/old-name', '/p/things%239', '/r/things/7', '/p/money', '/p/old-name', '/settings'];
  assert.deepEqual(orphansOf(pins, [kiln, glaze], ['money', 'pages']), ['old-name']);
  assert.deepEqual(orphansOf(['/p/glaze-shop'], [kiln, glaze], []), []);
});

test('the names a row had are the one it was made with and each a change replaced, never the one it has now', () => {
  const events = [
    { kind: 'create', field: null, to: { name: 'Pottery', lane: 'building' } },
    { kind: 'note', field: 'visual:1', to: { title: 'A note' } },
    { kind: 'update', field: 'lane', from: 'building', to: 'earning' },
    { kind: 'update', field: 'name', from: 'Pottery', to: 'Glaze' },
    { kind: 'update', field: 'name', from: 'Glaze', to: 'Glaze shop' },
  ];
  assert.deepEqual(formerNames(events, 'name', 'Glaze shop'), ['Pottery', 'Glaze']);
  assert.deepEqual(formerNames([{ kind: 'create', to: { name: 'Kiln' } }], 'name', 'Kiln'), []);
  assert.deepEqual(formerNames([null, 'x', { kind: 'create', to: null }], 'name', 'Kiln'), []);
});

test('what was looked for is remembered for that record, so the same pins are not looked for again', () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  assert.equal(lookedFor('https://a.example', ['old-name'], store), false);
  lookFor('https://a.example', ['old-name'], store);
  assert.equal(lookedFor('https://a.example', ['old-name'], store), true);
  assert.equal(lookedFor('https://a.example', ['old-name', 'other'], store), false, 'a new pin is looked for');
  assert.equal(lookedFor('https://b.example', ['old-name'], store), false, 'another record looks for its own');
});

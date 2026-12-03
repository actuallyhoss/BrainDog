/**
 * One number for live projects: the Projects page counts it (`liveOf`) and the sidebar says that number, never another.
 * The same for People: the page's count, never the shell's, which holds the reader's own row.
 *
 * COMPILED ON THE WAY IN, as `nav-prefs.svelte.test.ts` explains: a rune has no runtime binding under a plain `node --test`.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';

registerHooks({
  load(url, context, next) {
    if (url.endsWith('.svelte.ts')) {
      const filename = fileURLToPath(url);
      const { js } = compileModule(stripTypeScriptTypes(readFileSync(filename, 'utf8')), { generate: 'server', filename });
      return { format: 'module', source: js.code, shortCircuit: true };
    }
    return next(url, context);
  },
});

const { countFresh, countNow, folkKey, heardCount, heardLive, liveFresh, liveNow } = await import('./live-count.svelte.ts');
const { liveOf } = await import('../home/projects-board.ts');

const rows = (n: number) => Array.from({ length: n }, () => ({}) as never);

test('live is the projects in play less the quiet ones', () => {
  assert.equal(liveOf({ groups: [{ id: 'earning', name: 'Earning', said: '', rows: rows(3) }, { id: 'moving', name: 'Building', said: '', rows: rows(5) }, { id: 'quiet', name: 'Building, quiet', said: '', rows: rows(12) }] }), 8);
  assert.equal(liveOf({ groups: [] }), 0);
});

test('the sidebar says the number the page counted, for that record, and none before', () => {
  assert.equal(liveNow('https://a.example'), null);
  heardLive('https://a.example', 8);
  assert.equal(liveNow('https://a.example'), 8);
  assert.equal(liveNow('https://b.example'), null, 'another record’s count is not this one’s');
  heardLive('https://a.example', 7);
  assert.equal(liveNow('https://a.example'), 7);
});

test('a count is fresh for as long as it is held, then read again; another record never had one', () => {
  const at = Date.UTC(2026, 11, 3, 12);
  assert.equal(liveFresh('https://c.example', 600_000, at), false, 'none told is not fresh');
  heardLive('https://c.example', 4, at);
  assert.equal(liveFresh('https://c.example', 600_000, at + 599_999), true);
  assert.equal(liveFresh('https://c.example', 600_000, at + 600_000), false, 'old, so the light read asks again');
  assert.equal(liveFresh('https://d.example', 600_000, at), false);
  assert.equal(liveNow('https://c.example'), 4);
});

test('the people count is kept apart from the live count, by list, and is fresh on its own clock', () => {
  const at = Date.UTC(2026, 11, 3, 12);
  assert.equal(countNow('https://e.example', folkKey('people')), null);
  heardCount('https://e.example', folkKey('people'), 31, at);
  assert.equal(countNow('https://e.example', folkKey('people')), 31);
  assert.equal(countNow('https://e.example', folkKey('contacts')), null);
  assert.equal(liveNow('https://e.example'), null, 'a people count is no live count');
  assert.equal(countFresh('https://e.example', folkKey('people'), 600_000, at + 1), true);
  assert.equal(liveFresh('https://e.example', 600_000, at + 1), false);
});

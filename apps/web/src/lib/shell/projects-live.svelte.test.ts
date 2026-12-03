/**
 * One number for live projects: the Projects page counts it (`liveOf`) and the sidebar says that number, never another.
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

const { heardLive, liveNow } = await import('./projects-live.svelte.ts');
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

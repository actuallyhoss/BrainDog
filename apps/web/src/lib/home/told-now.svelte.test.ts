/**
 * What came back from what he told agents, as the shell heard it (`told-now.svelte.ts`): whether it was heard at all, so
 * Today's Needs you counts an agent's question as its foot draws it, and an answer given there takes one off at once.
 *
 * COMPILED ON THE WAY IN, as `nav-prefs.svelte.test.ts` explains.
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

const { heardTold, toldHeard, toldNow } = await import('./told-now.svelte.ts');

test('an empty list says nothing until the shell has heard one', () => {
  assert.equal(toldHeard(), false);
  heardTold({ needs: [], done: [] });
  assert.equal(toldHeard(), true);
  assert.equal(toldNow().needs.length, 0);
});

test("Today's Needs you counts an agent's question from the list its foot draws, so an answer there takes it off at once", () => {
  const tile = readFileSync(new URL('../work/TodayNeeds.svelte', import.meta.url), 'utf8');
  assert.match(tile, /const toldN = \$derived\(toldHeard\(\) \? toldNow\(\)\.needs\.length : needs\.length - mine\.length\);/u);
  assert.match(tile, /const total = \$derived\(read \? needsTotal\(read, mine\) \+ toldN : 0\);/u);
});

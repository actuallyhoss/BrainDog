/**
 * The Work screen draws what it last read in this tab (`kept.ts`) at once, asks nothing at the same version, and keeps
 * only a read that landed, so a refusal is never drawn from the store.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const work = readFileSync(new URL('./Work.svelte', import.meta.url), 'utf8');

test('WORK DRAWS ITS KEPT READ AT ONCE, asks nothing at the same version, and keeps only a read that landed', () => {
  assert.match(work, /const was = keptAnswer<WorkRead>\(KEPT, apiBase\(\), live\.version\);/u);
  assert.match(work, /read = was\.got\.value;\s*if \(was\.fresh\) return;\s*\}\s*void load\(\);/u, 'a moved version is read over the kept one, not blanked');
  /* AND A REREAD THAT LOST THE TASKS IS NOT DRAWN OVER THEM, nor kept: only a read with the tasks in it is. */
  assert.match(
    work,
    /if \(got === null \|\| \(got\.tasks === false && read !== null && read\.tasks !== false\)\) \{[\s\S]*?return closed\(read !== null, at\);\s*\}\s*read = got;[\s\S]*?if \(got\.tasks !== false\) keep\(KEPT, apiBase\(\), version, \{ ok: true, value: got \}\);/u,
  );
  /* THE KEY IS THE RECORD'S ADDRESS, so another record's tasks are never drawn. */
  assert.match(work, /keep\(KEPT, apiBase\(\), version/u);
});

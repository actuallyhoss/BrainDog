/**
 * The shell's count of what needs you (`needs-heard.svelte.ts`): the newest word wins, never the last to arrive, so a
 * slow read never sets an older number, and the shell's own count waits a minute between reads.
 *
 * COMPILED ON THE WAY IN, as `nav-prefs.svelte.test.ts` explains: a rune has no runtime binding under a plain `node
 * --test`, and compiled for the server a `$state` field is a plain field, so these hold the values, not reactivity.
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

const { COUNT_EVERY, COUNT_QUIET, countWait, heardNeeds, needsHeard } = await import('./needs-heard.svelte.ts');

test('a count asked before the one held is dropped: Work said 3 as it was answered, the shell’s older read of 4 lands late', () => {
  assert.equal(needsHeard(), null);
  assert.equal(heardNeeds(5, 100), true, 'the shell counts 5');
  assert.equal(heardNeeds(3, 300), true, 'Work answers two, and says 3 as it does');
  assert.equal(heardNeeds(4, 200), false, 'a read asked before that lands after it');
  assert.equal(needsHeard(), 3, 'the badge does not go back up');
  assert.equal(heardNeeds(2, 400), true, 'a read asked after it is the newest word');
  assert.equal(needsHeard(), 2);
});

test('the shell counts at most once a minute, and never before the page is quiet', () => {
  assert.equal(countWait(Number.NEGATIVE_INFINITY, 5_000), COUNT_QUIET, 'the first count, once quiet');
  assert.equal(countWait(10_000, 20_000), COUNT_EVERY - 10_000, 'ten seconds after the last, fifty to go');
  assert.equal(countWait(10_000, 10_000 + COUNT_EVERY + 1), COUNT_QUIET, 'a minute on, as soon as it is quiet');
});

test('the shell asks only in front, waits its minute, says when it asked, and reads fresh rather than what Work kept', () => {
  const frame = readFileSync(new URL('../shell/AppFrame.svelte', import.meta.url), 'utf8');
  const count = readFileSync(new URL('./needs-count.ts', import.meta.url), 'utf8');
  assert.match(frame, /if \(!holdsTasks \|\| needsDrawn\(\) \|\| !shown\) return;/u);
  assert.match(frame, /countWait\(countAsked, performance\.now\(\)\)/u);
  assert.match(frame, /heardNeeds\(n, asked\)/u);
  assert.doesNotMatch(count, /keptAnswer/u, 'Work’s kept read is from before what was answered there');
});

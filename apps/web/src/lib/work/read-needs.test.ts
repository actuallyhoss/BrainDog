/**
 * Where the tasks cannot be read (a record without the list, or a reader it is not shared with), what waits on the reader
 * is read all the same (`readWorkOrNeeds`): the questions, the permissions sessions wait on and what agents asked back,
 * so Work and Today's Needs you still list them and the badge still counts them. Not read is not nothing: when the
 * questions cannot be read either, the answer is `null`, which Today says as a read that could not be done.
 *
 * THE RECORD IS STUBBED AT `fetch`, and the rune modules on the way are compiled as `nav-prefs.svelte.test.ts` explains.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '$app/environment') return { url: 'data:text/javascript,export const dev=false,browser=false,building=false', shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.endsWith('.svelte.ts')) {
      const filename = fileURLToPath(url);
      const { js } = compileModule(stripTypeScriptTypes(readFileSync(filename, 'utf8')), { generate: 'server', filename });
      return { format: 'module', source: js.code, shortCircuit: true };
    }
    return next(url, context);
  },
});

const g = globalThis as unknown as { location: { origin: string; pathname: string }; fetch: typeof fetch };
g.location = { origin: 'https://record.test', pathname: '/' };

const no = { ok: false, refusal: { code: 'not-allowed', fix: 'Ask the owner.' } };
const question = (id: string) => ({ id, question: `Pick for ${id}`, options: [{ id: 'a', label: 'A' }], at: '2026-03-20T09:00:00Z' });
const permit = { key: 'k1', tool: 'Bash', at: '2026-03-20T09:00:00Z', runs: [{ run: 'r1', name: 'A session' }] };

/** The record, as each method answers: the tasks are never readable here. */
function record(questions: boolean): void {
  g.fetch = (async (u: string | URL) => {
    const method = new URL(String(u)).pathname.split('/').pop();
    const body =
      method === 'previewPage' && questions
        ? { ok: true, value: { blocks: [{ kind: 'queue', queue: [question('q1'), question('q2')], matched: 3 }] } }
        : method === 'permitsOpen'
          ? { ok: true, value: { open: [permit] } }
          : no;
    return new Response(JSON.stringify(body), { status: body.ok ? 200 : 403, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

const { readWorkOrNeeds } = await import('./read.ts');

test('the tasks unread, the questions and permissions waiting are read all the same, with no tasks', async () => {
  record(true);
  const read = await readWorkOrNeeds('2026-03-20');
  assert.ok(read !== null);
  assert.equal(read.tasks, false);
  assert.deepEqual(read.open, []);
  assert.deepEqual(
    read.questions.map((q) => q.id),
    ['q1', 'q2'],
  );
  assert.equal(read.asked, 3, 'one more waits than the queue drew');
  assert.equal(read.permits.length, 1);
});

test('not even the questions read: null, never an empty list that says nothing needs you', async () => {
  record(false);
  assert.equal(await readWorkOrNeeds('2026-03-20'), null);
});

test('Work draws Needs you alone without tasks, the sidebar draws Work while something waits, Today says a failed read', () => {
  const work = readFileSync(new URL('./Work.svelte', import.meta.url), 'utf8');
  const frame = readFileSync(new URL('../shell/AppFrame.svelte', import.meta.url), 'utf8');
  const top = readFileSync(new URL('../home/TodayTop.svelte', import.meta.url), 'utf8');
  const tile = readFileSync(new URL('./TodayNeeds.svelte', import.meta.url), 'utf8');
  assert.match(work, /\{:else if tasksless\}\s*\{@render needsTile\(\)\}/u);
  assert.match(frame, /const workShown = \$derived\(holdsTasks \|\| open > 0 \|\| onWork\);/u);
  assert.match(frame, /\{ work: workShown \? WORK : null, counts \}/u);
  assert.match(tile, /read === null \? 'all'/u);
  assert.match(top, /\{:else if v\.drawn > 0 \|\| v\.failed !== null\}/u, 'a failed read draws the tile and its sentence, not the calm foot');
});

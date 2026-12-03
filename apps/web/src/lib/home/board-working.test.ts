/**
 * One list of who is working: the Agents board's Working group. The rail's count, the phone's tab and the projects' dots
 * say it, never `boot`'s runs heard from, which held a session done with its turn as working.
 *
 * COMPILED ON THE WAY IN, as `nav-prefs.svelte.test.ts` explains: a rune has no runtime binding under a plain `node --test`.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';

import type { Session, SessionState } from '../agents/convo-shape.ts';
import type { Working } from '../record/boot-live.ts';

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

const BASE = 'https://record.example';
(globalThis as { location?: unknown }).location = { origin: BASE, pathname: '/' };

const { keptWorking, seqOfRun, workingEntry, workingFrom } = await import('./board-working.ts');
const { boardWorking } = await import('../agents/working.ts');
const { boardSub, grouped } = await import('../agents/board.ts');
const { bootWorking, heardNoBoard, heardWaits, heardWorking, waitsNow, workingNow } = await import('./waits.svelte.ts');

const session = (run: string, state: SessionState, project: string | null, extra: Partial<Session> = {}): Session => ({
  run,
  name: `Session ${run}`,
  project: project === null ? null : { id: `things#${run.slice(1)}`, name: project, mark: null, hue: null },
  state,
  word: state,
  now: 'Reading files',
  lastAsk: null,
  model: null,
  asks: null,
  steps: null,
  builders: null,
  tokens: null,
  compactions: null,
  lastAt: '2026-12-03T10:00:00.000Z',
  where: { host: null, cwd: null },
  asking: null,
  ...extra,
});

const run = (seq: number, project: string | null): Working => ({ seq, agent: 'Claude', kind: 'claude', project, doing: 'Building', since: '2026-12-03T09:00:00.000Z', quiet: false });

test('a run takes its number from its handle', () => {
  assert.equal(seqOfRun('S12'), 12);
  assert.equal(seqOfRun('S'), null);
});

test('the board’s Working list is the one the Agents page counts in its line', () => {
  const sessions = [
    session('S1', 'working', 'Alpha'),
    session('S2', 'ready', 'Beta'),
    session('S3', 'check', 'Beta'),
    session('S4', 'working', null, { asking: { id: '', q: 'Which one?', effect: '', options: [] } }),
    session('S5', 'working', 'Gamma'),
    session('S6', 'ended', 'Alpha'),
  ];
  const rows = boardWorking(sessions);
  assert.deepEqual(
    rows.map((r) => r.seq),
    [1, 5],
  );
  assert.match(boardSub(grouped(sessions)), new RegExp(` ${String(rows.length)} working `));
  assert.deepEqual(boardWorking([session('S2', 'ready', 'Beta'), session('S3', 'check', 'Beta')]), [], 'every session Ready is nobody working');
});

test('each Working session keeps what boot said of its run, and the board’s project', () => {
  const said = workingFrom([{ seq: 4, project: 'Alpha', doing: 'Reading' }, { seq: 9, project: null, doing: 'Planning' }], [run(4, null), run(7, 'Beta')]);
  assert.equal(said.length, 2, 'a run boot hears that the board does not have Working is not working');
  assert.deepEqual(said[0], { ...run(4, null), project: 'Alpha' });
  assert.equal(said[1]!.seq, 9);
  assert.equal(said[1]!.project, null);
  assert.equal(said[1]!.doing, 'Planning');
});

test('the kept list is one record’s and one person’s, with no words', () => {
  const raw = workingEntry(BASE, 'P1', [{ seq: 3, project: 'Alpha', doing: 'Reading a private file' }], 1_000);
  assert.deepEqual(keptWorking(raw, BASE, 'P1'), { rows: [{ seq: 3, project: 'Alpha', doing: null }], at: 1_000 });
  assert.equal(keptWorking(raw, 'https://other.example', 'P1'), null);
  assert.equal(keptWorking(raw, BASE, 'P2'), null);
  assert.equal(keptWorking(raw, BASE, null), null);
  assert.equal(keptWorking('{bad', BASE, 'P1'), null);
  assert.ok(!raw.includes('private'));
});

test('the rail, the tab and the dots say the board’s count once it is read, and boot’s where it is not shown', () => {
  heardWaits({ waits: { questions: 0, late: 0, hard: 0, inbox: null, working: 2 }, working: [run(1, 'Alpha'), run(2, 'Beta')] });
  assert.equal(workingNow().length, 2, 'before the board is read, boot says it');
  assert.equal(waitsNow()?.working, 2);

  heardWorking(BASE, boardWorking([session('S1', 'ready', 'Alpha'), session('S2', 'check', 'Beta')]));
  assert.equal(workingNow().length, 0, 'every session Ready: nobody working, as the Agents page says');
  assert.equal(waitsNow()?.working, 0);
  assert.equal(bootWorking().length, 2, 'boot’s runs are still there to tell the next read');

  heardWorking(BASE, boardWorking([session('S1', 'working', 'Alpha'), session('S2', 'ready', 'Beta')]));
  assert.deepEqual(
    workingNow().map((w) => w.project),
    ['Alpha'],
    'only the project whose session is Working wears the dot',
  );

  heardNoBoard(BASE);
  assert.equal(workingNow().length, 2, 'a reader the board is refused to is told by boot');
});

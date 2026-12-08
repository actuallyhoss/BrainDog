/**
 * THE SHELL'S BADGE READS ONLY WHAT CAN NEED THE READER (`readWork`'s `needsOnly`) AND COUNTS WORK'S NUMBER: a task asks
 * the reader only in one of its list's waiting states, and whether it does is its own row's to say, so Needs you counted
 * over those tasks alone is Needs you counted over every open task. Counted here both ways, by the rules Work draws with.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileModule } from 'svelte/compiler';

import { REGISTERS as SEED } from '@braindog/seed';

import type { Entry, Fields, RegisterDecl } from '../record/schema.ts';
import type { WorkRead } from './read.ts';
import type { SessionLine, WhoseContext } from './whose.ts';

/* WORK'S OWN RULES ARE LOADED AS THE APP LOADS THEM, `$lib` and the rune modules on the way included. */
const LIB = new URL('../', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('$app/')) return { url: 'data:text/javascript,export const dev=false,browser=false,building=false;export const page={};export const goto=()=>{};export const invalidate=()=>{};export const invalidateAll=()=>{}', shortCircuit: true };
    if (specifier.startsWith('$lib/')) return next(pathToFileURL(fileURLToPath(new URL(specifier.slice('$lib/'.length), LIB))).href, context);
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

const { shapeOf } = await import('./board.ts');
const { needsOf, needsTotal } = await import('./needs.ts');
const { sortWork } = await import('./whose.ts');

const decl = SEED.tasks as unknown as RegisterDecl;
const shape = shapeOf(decl);
const TODAY = '2026-12-02';
const ME = new Set([1]);

let next = 100;
const task = (fields: Fields): Entry => ({ seq: next++, fields: { what: 'Something to do', state: 'open', ...fields }, version: 1 }) as unknown as Entry;
const session = (over: Partial<SessionLine>): SessionLine => ({ run: 'S1', name: 'A session', state: 'working', word: 'Working', task: null, project: null, ...over });

const OPEN: Entry[] = [
  task({ state: 'review' }),
  task({ state: 'review', agent: 'claude' }),
  task({ state: 'blocked', owner: 1 }),
  task({ state: 'blocked', waits: 2 }),
  task({ state: 'review', owner: 2 }),
  task({ state: 'blocked' }),
  task({ agent: 'claude', by: TODAY }),
  task({ waits: 2, by: '2026-11-20' }),
  task({ owner: 1, by: TODAY }),
  task({ by: '2026-11-28' }),
  task({ state: 'doing', owner: 1 }),
  task({ state: 'backlog', by: TODAY }),
];

const read = (open: Entry[], sessions: SessionLine[]): WorkRead =>
  ({
    decl,
    shape,
    open,
    done: [],
    names: new Map(),
    me: ME,
    sessions,
    questions: [{ id: 'q1', question: 'Pick one', title: 'Pick one', who: 'claude', options: [{ id: 'a', label: 'A' }], at: '2026-12-01T09:00:00Z', about: `tasks#${OPEN[0]!.seq}` }],
    asked: 3,
    told: { needs: [], done: [], agents: {} },
    permits: [],
  }) as unknown as WorkRead;

const count = (r: WorkRead): number => {
  const ctx: WhoseContext = { today: TODAY, me: r.me, sessions: r.sessions };
  return needsTotal(r, needsOf(r, r.open, sortWork(r.open, r.shape, ctx), ctx));
};

test('the tasks in a waiting state count what every open task counts, with or without the runs open now', () => {
  assert.ok(shape.state && shape.waiting.length > 0, 'the seed tasks list has waiting states');
  const waiting = OPEN.filter((t) => shape.waiting.includes(String(t.fields[shape.state!])));
  assert.ok(waiting.length < OPEN.length);
  const sessions = [session({ task: OPEN[1]!.seq }), session({ run: 'S2', task: OPEN[6]!.seq, state: 'needs_you' })];
  const whole = count(read(OPEN, sessions));
  assert.ok(whole > 3, 'tasks are among what needs the reader');
  assert.equal(count(read(waiting, [])), whole);
});

test('the badge asks the tasks in the waiting states alone, and neither the week done nor the runs, and keeps nothing for Work', () => {
  const src = readFileSync(new URL('./read.ts', import.meta.url), 'utf8');
  const count = readFileSync(new URL('./needs-count.ts', import.meta.url), 'utf8');
  assert.match(src, /needsOnly \? \(waiting \? allOpen\(TASKS, waiting\)/u);
  assert.match(src, /!needsOnly && shape\.state && shape\.tickTo/u);
  assert.match(src, /needsOnly\s*\? Promise\.resolve\(null\)\s*: control\(apiBase\(\)\)/u);
  assert.match(count, /readWorkOrNeeds\(today, true\)/u);
  assert.doesNotMatch(count, /keep\(WORK_KEPT/u);
});

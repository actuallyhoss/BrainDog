/**
 * A project's next step follows the newest step a run still holds there (`readRunWorkIn`).
 *
 * MEASURED BEFORE: the follow read every run with a step, ended ones included, so a run that finished weeks ago kept
 * putting its old step back on the project each time another run there opened, over whatever had been written since.
 * What is asserted: a live or handed-off run's step is followed, and an ended run's step is not.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { openRecord, type Declaration, type Entry, type SessionHints, type WriteContext } from '../src/index.ts';
import { fixedClock, openSqlite } from './sqlite.ts';

const NOW = Date.UTC(2026, 10, 2, 12);
const MIN = 60_000;

const PROJECTS: Declaration = {
  id: 'register.things',
  kind: 'register',
  body: {
    id: 'things',
    name: 'Projects',
    title: 'name',
    scopes: { repos: 'repos', folders: 'folders' },
    fields: [
      { id: 'name', type: 'text', required: true },
      { id: 'repos', type: 'list', of: 'text' },
      { id: 'folders', type: 'list', of: 'text' },
      { id: 'next', type: 'text' },
    ],
  },
};

const TASKS: Declaration = {
  id: 'register.tasks',
  kind: 'register',
  body: {
    id: 'tasks',
    name: 'Tasks',
    title: 'what',
    fields: [
      { id: 'what', type: 'text', required: true },
      { id: 'thing', type: 'ref', to: 'things', scope: {} },
    ],
  },
};

const ok = <T>(r: unknown): T => {
  const x = r as { ok: boolean; value: T; refusal?: { code: string; fix: string } };
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value;
};

const HERE: SessionHints = { cwd: '/work/site' };
const as = (client: string): WriteContext => ({ actor: 'p_owner', principal: { kind: 'token', token: 't_1' }, session: { ...HERE, client_id: client } });

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const k = await openRecord(sql, clock);
  ok(await k.install([PROJECTS, TASKS]));
  const project = ok<Entry>(k.create('things', { name: 'Site', folders: ['/work/site'] }, { actor: 'p_owner' }));
  const run = (client: string) => {
    ok(k.create('tasks', { what: `Work of ${client}` }, as(client)));
    const r = k.findRun({ client_id: client }, 't_1')!;
    return `S${String(r.seq)}`;
  };
  const next = () => k.get(project.id)!.fields.next;
  return { sql, clock, k, project, run, next };
}

test('A LIVE RUN’S STEP IS FOLLOWED, and a handed-off one still is', async () => {
  const { sql, clock, k, run, next } = await record();
  const a = run('a');
  ok(k.update('session', a, { next: 'Wire the export' }, as('a')));
  clock.advance(MIN);
  run('b');
  assert.equal(next(), 'Wire the export');
  ok(k.endRun(as('a'), {}));
  assert.equal(k.get(a)!.state, 'handoff');
  clock.advance(MIN);
  run('c');
  assert.equal(next(), 'Wire the export', 'a step waiting to be taken is still where the project stands');
  sql.close();
});

test('AN ENDED RUN’S STEP IS NOT PUT BACK over what was written since', async () => {
  const { sql, clock, k, project, run, next } = await record();
  const a = run('a');
  ok(k.update('session', a, { next: 'Old step' }, as('a')));
  ok(k.update('session', a, { state: 'done' }, { actor: 'p_owner' }));
  assert.equal(k.get(a)!.fields.next, 'Old step', 'the ended run still holds its words');
  clock.advance(MIN);
  ok(k.update('things', project.id, { next: 'Fresh step' }, as('b')));
  clock.advance(MIN);
  run('c');
  assert.equal(next(), 'Fresh step');
  sql.close();
});

test('A RUN THE SWEEP LEFT AS STOPPED is not followed either', async () => {
  const { sql, clock, k, project, run, next } = await record();
  const a = run('a');
  ok(k.update('session', a, { next: 'Half done' }, as('a')));
  ok(k.update('session', a, { state: 'abandoned' }, { actor: 'p_owner' }));
  clock.advance(MIN);
  ok(k.update('things', project.id, { next: 'Fresh step' }, as('b')));
  clock.advance(MIN);
  run('c');
  assert.equal(next(), 'Fresh step');
  sql.close();
});

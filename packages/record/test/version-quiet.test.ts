/**
 * The version says when all that moved since a tab's version was scripts' quiet runs (`Version.quiet`): `moved` says `[]`
 * for one as it does for a question, and a tab asked its whole screen again for each, every fifteen seconds, while the
 * scheduled drain ran.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type CallContext, type Version } from '../src/index.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';

const NOW = Date.UTC(2026, 9, 24, 9);
const HOUR = 3_600_000;
const owner: CallContext = { principal: { kind: 'person', id: 'p_1', level: 'owner' } };
const member: CallContext = { principal: { kind: 'person', id: 'p_2', level: 'read' }, registers: ['notes'] };

const NOTES = {
  id: 'register.notes',
  kind: 'register' as const,
  body: { id: 'notes', name: 'Notes', title: 'name', fields: [{ id: 'name', type: 'text', required: true }] } as never,
};
const TICK = {
  id: 'script.tick',
  kind: 'script' as const,
  body: { script: 'tick', runs: { every: '1h' }, egress: [], keys: [], reads: [], writes: ['notes'], source: 'export default async function run(ctx) {}' } as never,
};
const usage = { fetches: 0, bytes: 0, wall_ms: 1, cpu_ms: 1 };

async function record() {
  const sql = openSqlite();
  const clock = fixedClock(NOW);
  const api = await createRecordApi({ sql, clock });
  api.kernel.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAW', slug: 'the-studio', name: 'The Studio', tz: 'UTC', locale: 'en', owner: { id: 'p_1' } });
  assert.ok((await api.kernel.install([NOTES, TICK])).ok);
  /* ONE PASS OF THE DRAIN, the script answering as a sandbox would. */
  const run = async (said: () => Promise<unknown>) => {
    clock.advance(2 * HOUR);
    const out = await api.kernel.runActions(async () => assert.fail('the script sends no action'), { script: said as never });
    assert.equal(out.ran, 1);
  };
  return { sql, api, run };
}

const version = async (api: Awaited<ReturnType<typeof createRecordApi>>, ctx: CallContext, since?: number): Promise<Version> => {
  const out = await (api.version as (c: CallContext, a?: { since?: number }) => Promise<{ ok: boolean; value: Version }>)(ctx, since === undefined ? undefined : { since });
  assert.ok(out.ok, JSON.stringify(out));
  return out.value;
};

const quiet = async () => ({ writes: [], log: '', usage });

test('A SCRIPT THAT RAN AND WROTE NOTHING IS QUIET, two such runs are, and nothing since the newest is not', async () => {
  const { sql, api, run } = await record();
  const before = (await version(api, owner)).version;
  await run(quiet);
  const once = await version(api, owner, before);
  assert.ok(once.version > before);
  assert.deepEqual([once.moved, once.quiet], [[], true]);
  await run(quiet);
  assert.equal((await version(api, owner, before)).quiet, true);
  const now = await version(api, owner);
  assert.equal('quiet' in (await version(api, owner, now.version)), false, 'a version that did not move is not a quiet one');
  sql.close();
});

test('A ROW WRITTEN BESIDE A QUIET RUN IS NOT QUIET, nor a run that was refused, nor one that wrote a row', async () => {
  const { sql, api, run } = await record();
  let at = (await version(api, owner)).version;
  await run(quiet);
  assert.ok(((await api.create({ register: 'notes', fields: { name: 'Swept' } }, owner)) as { ok: boolean }).ok);
  const wrote = await version(api, owner, at);
  assert.deepEqual([wrote.moved, 'quiet' in wrote], [['notes'], false]);

  at = wrote.version;
  await run(async () => ({ refused: { code: null, why: 'TypeError: nothing to read' }, log: '', usage }));
  const refused = await version(api, owner, at);
  assert.deepEqual([refused.moved, 'quiet' in refused], [[], false], 'a refusal is a line somebody is shown');

  at = refused.version;
  await run(async () => ({ writes: [{ op: 'create', register: 'notes', fields: { name: 'Filed' } }], log: '', usage }));
  const filed = await version(api, owner, at);
  assert.deepEqual([filed.moved, 'quiet' in filed], [['notes'], false]);
  sql.close();
});

test('UNASKED, OR ASKED BY A CALLER WHOSE VERSION IS NOT THE LOG, nothing is said quiet', async () => {
  const { sql, api, run } = await record();
  const v = (await version(api, member)).version;
  const o = (await version(api, owner)).version;
  await run(quiet);
  assert.equal('quiet' in (await version(api, owner)), false);
  const hers = await version(api, member, v);
  assert.deepEqual([hers.moved, 'quiet' in hers], [null, false]);
  assert.equal((await version(api, owner, o)).quiet, true);
  sql.close();
});

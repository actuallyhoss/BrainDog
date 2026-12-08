/**
 * `peopleLook` says what `boot` says of who and when, for every caller an answer is said to.
 *
 * AN AGENT'S ANSWER READ A WHOLE `boot` FOR FIVE OF ITS FIELDS: the names it may say, who the caller is, the clock, the
 * zone and the record's address and language (`peopleOf` and `slugOf` in `@braindog/mcp`). After a write that drew the
 * rail, the pen and the bell again, most of what the write cost. `peopleLook` reads those five alone, so it must say
 * each as `boot` does, and refuse whom `boot` refuses.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createRecordApi, type Attached, type CallContext } from '../src/index.ts';
import { fixedClock, openSqlite } from '../../kernel/test/sqlite.ts';
import { installSeed } from '../../seed/src/index.ts';

const NOW = Date.UTC(2026, 8, 24, 12);
const owner: CallContext = { principal: { kind: 'person', id: 'p_1', level: 'owner' } };

const value = <T>(r: unknown): T => {
  const x = r as { ok: boolean; value: T; refusal?: { code: string; fix: string } };
  assert.ok(x.ok, x.ok ? '' : `${x.refusal?.code}: ${x.refusal?.fix}`);
  return x.value;
};

type Said = { now: string; zone: string; names?: Record<string, string>; record: { slug: string; locale: string } | null; me: Record<string, unknown> };

/** The part of `boot` an answer reads, in the shape `peopleLook` answers. */
const ofBoot = (b: Said): Said => ({
  now: b.now,
  zone: b.zone,
  record: b.record === null ? null : { slug: b.record.slug, locale: b.record.locale },
  me: Object.fromEntries(['kind', 'person', 'name', 'level', 'run', 'app'].filter((k) => b.me[k] !== undefined).map((k) => [k, b.me[k]])),
  ...(b.names === undefined ? {} : { names: b.names }),
});

async function record() {
  const sql = openSqlite();
  const api = await createRecordApi({ sql, clock: fixedClock(NOW) });
  value(await installSeed(api.kernel));
  assert.ok(api.kernel.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAD', slug: 'the-studio', name: 'The Studio', tz: 'UTC', locale: 'en', owner: { id: 'p_1' } }).ok);
  return api;
}

test('the owner, a key of his with a run, and a key with no run are each said as boot says them', async () => {
  const api = await record();
  const key = value<{ id: string }>(await api.createToken({ scope: 'write', label: 'claude-code' }, owner)).id;
  const agent: CallContext = {
    principal: { kind: 'token', id: key, scope: 'write', person: 'p_1', level: 'owner' },
    session: { client_id: 'c-1', agent: 'claude', host: 'studio-mac', repo: 'kiln' },
  };
  value<Attached>(await api.attach({ source: 'startup', client_id: 'c-1' }, agent));
  const bare: CallContext = { principal: { kind: 'token', id: 'tok_none', scope: 'read', person: 'p_1', level: 'owner' } };
  for (const ctx of [owner, agent, bare]) {
    const look = value<Said>(await api.peopleLook(ctx));
    assert.deepEqual(look, ofBoot(value<Said>(await api.boot(ctx))));
  }
  /* AND THE RUN AND THE APP ARE THERE TO SAY, so the comparison above is not of two empty answers. */
  const said = value<Said>(await api.peopleLook(agent)).me;
  assert.match(String(said.run), /^S\d+$/u);
  assert.equal(typeof said.app, 'string');
});

test('a caller boot refuses is refused it too, with the same refusal', async () => {
  const api = await record();
  const nobody: CallContext = { principal: { kind: 'token', id: 'tok_x', scope: 'read', person: 'p_9', level: null } };
  const boot = (await api.boot(nobody)) as { ok: boolean; refusal?: unknown };
  const look = (await api.peopleLook(nobody)) as { ok: boolean; refusal?: unknown };
  assert.equal(boot.ok, false);
  assert.deepEqual(look, boot);
});

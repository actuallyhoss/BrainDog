/**
 * A new project's own icon, given at create beside its hue (`methods/marked.ts`): the words of its name and what it is
 * matched against the library's names and tags, no model, so the same words give the same icon every time.
 *
 * A mark sent stands, and so does `null`; a list that is not the projects' (the one that declares `scopes:`) keeps what
 * it is sent; where no word fits, nothing is written and the project wears its letter.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isMarkGlyph } from '@braindog/kernel';

import { createRecordApi, type CallContext } from '../src/index.ts';
import { iconFor, markedOf, type MarkedDecl } from '../src/methods/marked.ts';
import { openSqlite } from '../../kernel/test/sqlite.ts';

const owner: CallContext = { principal: { kind: 'person', id: 'p_1', level: 'owner' }, credentialed: true };
const clock = { now: () => Date.UTC(2026, 11, 2, 9) } as never;

const FIELDS = [
  { id: 'name', type: 'text', required: true },
  { id: 'about', type: 'text', search: true },
  { id: 'mark', type: 'text' },
  { id: 'hue', type: 'int', min: 0, max: 359 },
  { id: 'repos', type: 'list', of: 'text' },
];
const THINGS: MarkedDecl = { id: 'things', title: 'name', scopes: { repos: 'repos' }, identity: { mark: 'mark' }, fields: FIELDS };

test('THE ICON FITS THE WORDS, and the same words give the same one', () => {
  assert.equal(iconFor('Dog walking'), 'dog');
  assert.equal(iconFor('Coffee shop'), 'coffee');
  const bakery = iconFor('Bakery', 'cakes and bread');
  assert.ok(bakery !== null && isMarkGlyph(bakery), String(bakery));
  assert.equal(iconFor('Bakery', 'cakes and bread'), bakery);
  assert.equal(iconFor('Zzzqqq'), null, 'no word fits, no icon');
  assert.equal(iconFor('Discord bot'), iconFor('Discord bot'));
  assert.ok(!String(iconFor('Discord bot')).startsWith('tb-brand-'), "never a brand's logo");
});

test('ONLY A SILENT PROJECT IS GIVEN ONE: a mark sent stands, null stands, other lists keep what they are sent', () => {
  assert.equal(markedOf<Record<string, unknown>>(THINGS, { name: 'Dog walking' }).mark, 'dog');
  assert.equal(markedOf(THINGS, { name: 'Dog walking', mark: '' }).mark, 'dog', 'an empty mark is silence');
  assert.equal(markedOf(THINGS, { name: 'Dog walking', mark: 'rocket' }).mark, 'rocket');
  assert.equal(markedOf(THINGS, { name: 'Dog walking', mark: null }).mark, null);
  assert.deepEqual(markedOf(THINGS, { name: 'Zzzqqq' }), { name: 'Zzzqqq' });
  assert.deepEqual(markedOf({ ...THINGS, id: 'clubs', scopes: undefined }, { name: 'Dog walking' }), { name: 'Dog walking' }, 'not the projects');
  assert.equal(markedOf<Record<string, unknown>>({ ...THINGS, id: 'clubs' }, { name: 'Dog walking' }).mark, 'dog', 'the list runs are placed in, whatever it is called');
  assert.deepEqual(markedOf({ ...THINGS, identity: {} }, { name: 'Dog walking' }), { name: 'Dog walking' }, 'no mark declared');
  assert.equal(markedOf(undefined, { name: 'Dog walking' }).name, 'Dog walking');
});

test('A PROJECT MADE THROUGH THE RECORD WEARS ITS ICON, beside its hue', async () => {
  const sql = openSqlite();
  const api = await createRecordApi({ sql, clock });
  const decl = (id: string, projects = false) => ({
    id: `register.${id}`,
    kind: 'register' as const,
    body: { id, name: id, title: 'name', ...(projects ? { scopes: { repos: 'repos' } } : {}), identity: { mark: 'mark', accent: 'hue' }, fields: FIELDS } as never,
  });
  assert.ok((await api.kernel.install([decl('things', true), decl('clubs')])).ok);
  const made = async (register: string, fields: Record<string, unknown>) => {
    const r = await api.create({ register, fields } as never, owner);
    assert.ok(r.ok, JSON.stringify(r));
    return (r.value as { fields: Record<string, unknown> }).fields;
  };
  const bakery = await made('things', { name: 'Bakery', about: 'cakes and bread' });
  assert.equal(bakery.mark, iconFor('Bakery', 'cakes and bread'));
  assert.equal(typeof bakery.hue, 'number');
  assert.equal((await made('things', { name: 'Kiln', mark: 'flame' })).mark, 'flame');
  assert.equal((await made('things', { name: 'Zzzqqq' })).mark ?? null, null);
  assert.equal((await made('clubs', { name: 'Dog walking' })).mark ?? null, null, 'only the projects');
  sql.close();
});

test('AN AGENT THAT MAKES A PROJECT SETS ITS OWN ICON IN ITS NEXT CALL, over the one it was given, and never over his', async () => {
  const sql = openSqlite();
  const api = await createRecordApi({ sql, clock });
  const projects = { id: 'register.things', kind: 'register' as const, body: { id: 'things', name: 'things', title: 'name', scopes: { repos: 'repos' }, identity: { mark: 'mark', accent: 'hue' }, fields: FIELDS } as never };
  assert.ok((await api.kernel.install([projects])).ok);
  const agent: CallContext = {
    principal: { kind: 'token', id: 'tok_1', scope: 'write', person: 'p_1', level: 'owner' },
    session: { host: 'kiln-mbp', repo: 'bakery', agent: 'claude', client_id: 'c-maker' },
  };
  const out = (r: unknown) => r as { ok: boolean; value?: { seq: number; fields: Record<string, unknown> }; refusal?: { code: string } };
  const made = out(await api.create({ register: 'things', fields: { name: 'Bakery', about: 'cakes and bread' } } as never, agent));
  assert.ok(made.ok && made.value!.fields.mark === iconFor('Bakery', 'cakes and bread'), 'given its icon at create');
  const own = out(await api.update({ register: 'things', seq: made.value!.seq, patch: { mark: 'flame' } } as never, agent));
  assert.ok(own.ok, JSON.stringify(own.refusal));
  assert.equal(own.value!.fields.mark, 'flame');
  assert.equal(out(await api.update({ register: 'things', seq: made.value!.seq, patch: { mark: 'gift' } } as never, agent)).refusal?.code, 'MARK_IS_FROZEN', 'then it is held');
  /* ONE HE MADE, its icon given the same way, is not the agent's to change. */
  const his = out(await api.create({ register: 'things', fields: { name: 'Bakery two', about: 'cakes and bread' } } as never, owner));
  assert.equal(out(await api.update({ register: 'things', seq: his.value!.seq, patch: { mark: 'flame' } } as never, agent)).refusal?.code, 'MARK_IS_FROZEN');
  sql.close();
});

/**
 * THE ACCOUNTS IN NO BOOK (`looseCard`): Money drew accounts book by book, so an account filed in no book was on no part
 * of the board, and with no books at all Money listed no account. The card the board asks for reads, on a real record,
 * the open accounts whose book is empty, and every open account where there are no books.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { looseCard } from './board-read.ts';
import type { Ledger } from './ledger.ts';

/* LOADED BY A RUNTIME URL so the web's typecheck does not walk the record's sources, which other packages own. */
const at = (p: string) => new URL(`../../../../../packages/${p}`, import.meta.url).href;
const { createRecordApi } = await import(at('record/src/index.ts'));
const { fixedClock, openSqlite } = await import(at('kernel/test/sqlite.ts'));

type Answer = { ok: boolean; value?: unknown; refusal?: unknown };
const owner = { principal: { kind: 'person', id: 'p_1', level: 'owner' } };
const reg = (body: Record<string, unknown>) => ({ id: `register.${String(body.id)}`, kind: 'register' as const, body });
const value = <T>(r: Answer): T => {
  assert.ok(r.ok, JSON.stringify(r));
  return r.value as T;
};

const ledger = {
  account: { list: 'accounts', title: 'name', state: 'state', done: ['closed'], money: 'balance', kind: 'kind' },
  book: { field: 'book', list: 'books', title: 'name', state: null, done: [] },
} as unknown as Ledger;

test('the accounts in no book are read as a card of their own, and every open account where there are no books', async () => {
  const api = await createRecordApi({ sql: openSqlite(), clock: fixedClock(Date.UTC(2026, 11, 2, 12)) });
  const put = await api.kernel.install([
    reg({ id: 'books', name: 'Books', title: 'name', fields: [{ id: 'name', type: 'text', required: true }] }),
    reg({
      id: 'accounts',
      name: 'Accounts',
      title: 'name',
      state: 'state',
      done: ['closed'],
      fields: [
        { id: 'name', type: 'text', required: true },
        { id: 'kind', type: 'enum', values: ['bank', 'cash'], required: true },
        { id: 'balance', type: 'money', required: true },
        { id: 'book', type: 'ref', to: 'books', index: true },
        { id: 'state', type: 'enum', values: ['open', 'closed'], default: 'open', index: true },
      ],
    }),
  ]);
  assert.ok(put.ok, JSON.stringify(put));
  assert.ok(api.kernel.createRecord({ id: 'rec_01JZ8QK3F7R2M9V4XN6TCB5HAD', slug: 'the-studio', name: 'The Studio', tz: 'UTC', locale: 'en', owner: { id: 'p_1' } }).ok);
  const book = value<{ id: string }>(await api.create({ register: 'books', fields: { name: 'Studio' } }, owner));
  const account = async (name: string, inBook: boolean, state = 'open') =>
    value(await api.create({ register: 'accounts', fields: { name, kind: 'bank', balance: { amount: 1000, currency: 'EUR' }, state, ...(inBook ? { book: book.id } : {}) } }, owner));
  await account('Studio current', true);
  await account('Cash tin', false);
  await account('Old savings', false, 'closed');

  for (const [inBooks, want] of [
    [true, ['Cash tin']],
    [false, ['Studio current', 'Cash tin']],
  ] as const) {
    const out = value<{ blocks: { rows: { fields: Record<string, unknown> }[]; refusals: unknown[] }[] }>(
      await api.previewPage({ body: { page: 'money-board', title: 'Money', blocks: [looseCard(ledger, undefined, inBooks)] } }, owner),
    );
    assert.deepEqual(out.blocks[0]!.refusals, []);
    assert.deepEqual(
      out.blocks[0]!.rows.map((r) => r.fields.name),
      want,
    );
  }
});

test("where a book's page draws its accounts, the card in no book reads them the same way", () => {
  const card = { kind: 'cards', columns: [{ field: 'name', as: 'title' }, { field: 'as_of', as: 'when' }], order: [{ field: 'name', dir: 'asc' }], stale: { field: 'as_of', after: '7d', figure: 'account-ages' } };
  const got = looseCard(ledger, card, true);
  assert.equal(got.where, 'book is empty, state is not closed');
  assert.deepEqual(got.columns, card.columns);
  assert.deepEqual(got.order, card.order);
  assert.deepEqual(got.stale, card.stale);
  /* WITH NO PAGE TO COPY, no day is claimed: a name, the money, the kind. */
  assert.deepEqual(looseCard(ledger, undefined, false).columns, [
    { field: 'name', as: 'title' },
    { field: 'balance', as: 'figure' },
    { field: 'kind', as: 'fact' },
  ]);
  assert.equal(looseCard(ledger, undefined, false).where, 'state is not closed');
});

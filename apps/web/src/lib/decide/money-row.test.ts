/**
 * The money row (today F4) and the line an answer leaves (today F7): the record's sentence taken apart into what, the
 * amount, how late and the answer that names the amount; and the outcome said with its object.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { amountAnswer, moneyRowOf, outcomeOf } from './money-row.ts';

test('a late invoice is a row: what, the amount on its own, how late, and no question the button already asks', () => {
  assert.deepEqual(moneyRowOf('Invoice 2026-041: brand system was due 38 days ago, £4,800. Chase it?', ['Chase it', 'Not yet']), {
    title: 'Invoice 2026-041: brand system',
    amount: '£4,800',
    late: '38 days late',
    asks: '',
    owed: true,
    kind: 'due',
    days: -38,
  });
  assert.deepEqual(moneyRowOf('Ledger Post, sending plan was due 4 days ago, £12.50. Did it go through?', ['It went through', 'It stopped']), {
    title: 'Ledger Post, sending plan',
    amount: '£12.50',
    late: '4 days late',
    asks: 'Did it go through?',
    owed: false,
    kind: 'due',
    days: -4,
  });
  assert.equal(moneyRowOf('Rent was due 1 day ago, $400 USD. Pay it?')?.late, '1 day late');
  /* WORDED ANY OTHER WAY, it is no money row. */
  assert.equal(moneyRowOf('Does Tallow get retired, or parked for another year?'), null);
  assert.equal(moneyRowOf('Update Kiln’s note and move Portage to earning?'), null);
});

test('A QUESTION ASKED ON THE DAY IT FELL DUE SAYS HOW LATE IT IS NOW, never "was due today" beside "3d ago"', () => {
  const now = Date.parse('2026-12-08T10:00:00Z');
  const row = moneyRowOf('Studio rent was due today, $900. Did it go through?', ['It went through', 'It stopped'], { at: '2026-12-05T09:00:00Z', now });
  assert.equal(row?.title, 'Studio rent');
  assert.equal(row?.amount, '$900');
  assert.equal(row?.late, '3 days late');
  assert.equal(row?.days, -3);
  assert.equal(moneyRowOf('Studio rent was due today, $900. Did it go through?')?.late, 'Due today', 'asked today, it is due today');
  assert.equal(moneyRowOf('Rent was due 2 days ago, $400. Pay it?', [], { at: '2026-12-07T09:00:00Z', now })?.late, '3 days late');
  assert.equal(moneyRowOf('kiln.example renews in 5 days for £14. Keep it?', [], { at: '2026-12-05T09:00:00Z', now })?.late, 'Renews in 2 days');
});

test('the answer names the amount', () => {
  assert.equal(amountAnswer('Chase it', '£4,800'), 'Chase £4,800');
  assert.equal(amountAnswer('Not yet', '£4,800'), 'Not yet');
});

test('an answer leaves its outcome with its object, never only the option’s name', () => {
  assert.equal(outcomeOf('Chase it', { title: 'Invoice 2026-041: brand system', amount: '£4,800' }), 'Chased Invoice 2026-041: brand system for £4,800');
  assert.equal(outcomeOf('Accept', { title: 'Update Kiln’s note and move Portage to earning?' }), 'Accepted: Update Kiln’s note and move Portage to earning');
  assert.equal(outcomeOf('Park it another year', { title: 'Does Tallow get retired?' }), 'Parked it another year');
  assert.equal(outcomeOf('It went through', { title: 'Ledger Post', amount: '£39' }), '“It went through”');
});

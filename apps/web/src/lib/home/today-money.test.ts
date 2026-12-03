/**
 * Today's Money tile (`today-money.ts`) adds nothing up: one book's months, in one currency.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { monthsFor } from './today-money.ts';

const month = (key: string, inn: number, out: number) => ({ key, in: inn, out, running: false });

test("one book's months in one currency: cash's, else the first that moved", () => {
  const gbp = { unit: 'GBP', months: [month('2026-02', 100, 50)], now: null };
  const eur = { unit: 'EUR', months: [month('2026-02', 9, 3)], now: null };
  const none = { unit: 'USD', months: [], now: null };
  assert.equal(monthsFor([gbp, eur], 'EUR'), eur, "the currency cash is said in");
  assert.equal(monthsFor([none, gbp, eur], 'JPY'), gbp, 'else the first with a month that moved');
  assert.equal(monthsFor([none], 'USD'), null, 'a book with no month that moved draws no bars');
  assert.equal(monthsFor([], null), null);
});

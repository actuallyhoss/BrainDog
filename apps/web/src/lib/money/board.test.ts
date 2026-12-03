import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  aboutMoney,
  accountsOf,
  besideOf,
  cashOf,
  comingOf,
  daySaid,
  holdingsOf,
  ladderOf,
  ladderSaid,
  listsOf,
  monthsOf,
  overTimeOf,
  placesUnder,
  plansOf,
  rateSaid,
  shareSaid,
  waitingSaid,
  type BlockLike,
} from './board.ts';

const TODAY = '2026-12-02';

/* A made-up record: a home in GBP, a side book in USD, two accounts, one plan, two things coming. */
const lead: BlockLike = {
  kind: 'stat',
  lead: true,
  cells: [{ label: 'Cash now', note: 'Lasts until {{runs-out}}. Rate {{rate-age}} · [Update](/r/rates)' }, { label: 'In, next 30 days', sign: 'in' }, { label: 'Out, next 30 days', sign: 'out' }],
  values: { 'runs-out': 'a long while', 'rate-age': 'a day old' },
  readings: [
    {
      label: 'Cash now',
      note: 'Lasts until {{runs-out}}. Rate {{rate-age}} · [Update](/r/rates)',
      reading: { value: 1_250_000, unit: 'GBP', rows: 3, as_of: '2026-11-20', fx: { pairs: [{ from: 'USD', rate: 0.79 }] } },
      trend: [1_000_000, null, 1_100_000, 1_250_000],
      ahead: { from: TODAY, currency: 'GBP', low: { day: '2027-01-15', value: 400_000 } },
    },
    { label: 'In, next 30 days', sign: 'in', reading: { value: 300_000, unit: 'GBP' } },
    { label: 'Out, next 30 days', sign: 'out', reading: { value: 210_000, unit: 'GBP' } },
  ],
};

test('cash now is the lead figure that walks ahead, with its walk, its lowest day, its rates and what it counts', () => {
  const cash = cashOf([{ kind: 'note' }, { kind: 'stat', readings: [] }, lead])!;
  assert.deepEqual(cash.now, { minor: 1_250_000, currency: 'GBP' });
  assert.deepEqual(cash.trend, [1_000_000, 1_100_000, 1_250_000], 'a day with no figure is left out of the walk');
  assert.deepEqual(cash.low, { day: '2027-01-15', amount: { minor: 400_000, currency: 'GBP' } });
  assert.deepEqual(cash.rates, [{ from: 'USD', rate: 0.79 }]);
  assert.equal(cash.accounts, 3);
  assert.equal(cash.asOf, '2026-11-20');
  assert.equal(cash.note, 'Lasts until a long while. Rate a day old', 'the note is said with its figures and without its links');
  assert.deepEqual(
    cash.beside.map((b) => [b.label, b.amount.minor, b.out]),
    [
      ['In, next 30 days', 300_000, false],
      ['Out, next 30 days', 210_000, true],
    ],
  );
  assert.equal(cashOf([{ kind: 'stat', lead: true, readings: [{ reading: { value: 1, unit: 'GBP' } }] }]), null, 'a lead that does not walk ahead is not cash');
});

const cards: BlockLike = {
  kind: 'cards',
  source: 'register.wallets',
  stale: { after: '7d', field: 'checked' },
  columns: [
    { field: 'label', as: 'title' },
    { field: 'holds', as: 'figure' },
    { field: 'sort', as: 'fact' },
    { field: 'checked', as: 'when' },
  ],
  rows: [
    { seq: 1, fields: { label: 'Northbank current', holds: { amount: 500_000, currency: 'GBP' }, sort: 'bank', checked: '2026-12-01' } },
    { seq: 2, fields: { label: 'Tin in the drawer', holds: { amount: 4_000, currency: 'GBP' }, sort: 'cash', checked: '2026-09-28' } },
    { seq: 3, fields: { holds: { amount: 1, currency: 'GBP' } } },
  ],
};
test('an account is read off its book page by the roles its columns are drawn as, with the balance it was confirmed at', () => {
  const accounts = accountsOf([{ kind: 'note' }, cards], 'wallets', TODAY, (v) => (v === 'bank' ? 'Bank' : v));
  assert.deepEqual(
    accounts.map((a) => [a.name, a.kind, a.says, a.confirmed, a.stale]),
    [
      ['Northbank current', 'Bank', { minor: 500_000, currency: 'GBP' }, '2026-12-01', false],
      ['Tin in the drawer', 'cash', { minor: 4_000, currency: 'GBP' }, '2026-09-28', true],
    ],
    'a row with no name is not drawn; a balance older than the page allows is stale',
  );
  assert.deepEqual(accountsOf([cards], 'other', TODAY), [], 'cards over another list are not accounts');
});

test("a book's months are the bars its page draws, from the first month anything moved, out as a size", () => {
  const series: BlockLike = {
    kind: 'series',
    bars: {
      current: '2026-12',
      keys: ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'],
      states: ['', '', '', '', 'partial'],
      values: [
        [0, 0, 10_000, 20_000, 5_000],
        [null, 0, -4_000, 9_000, null],
      ],
      unit: 'USD',
    },
  };
  const [m, ...more] = monthsOf([series]);
  assert.ok(m);
  assert.equal(more.length, 0);
  assert.equal(m.unit, 'USD');
  assert.deepEqual(
    m.months.map((x) => [x.key, x.in, x.out, x.running]),
    [
      ['2026-10', 10_000, 4_000, false],
      ['2026-11', 20_000, 9_000, false],
      ['2026-12', 5_000, 0, true],
    ],
  );
  assert.equal(m.now?.key, '2026-12');
  assert.deepEqual(monthsOf([{ kind: 'series' }]), []);
});

test('a book in two currencies the record could not add up is two sets of months, each in its own and none dropped', () => {
  const series: BlockLike = {
    kind: 'series',
    bars: {
      current: '2026-12',
      keys: ['2026-10', '2026-11', '2026-12'],
      states: ['', '', 'partial'],
      /* THE FIRST CURRENCY AGAIN, as the record writes it beside the split. */
      values: [
        [1_000, 2_000, 500],
        [-300, -900, 0],
      ],
      unit: 'EUR',
      split: [
        {
          unit: 'EUR',
          values: [
            [1_000, 2_000, 500],
            [-300, -900, 0],
          ],
        },
        {
          unit: 'JPY',
          values: [
            [null, 40_000, 70_000],
            [null, -10_000, -5_000],
          ],
        },
      ],
    },
  };
  const got = monthsOf([series]);
  assert.deepEqual(
    got.map((m) => [m.unit, m.months.map((x) => [x.key, x.in, x.out]), m.now?.in]),
    [
      [
        'EUR',
        [
          ['2026-10', 1_000, 300],
          ['2026-11', 2_000, 900],
          ['2026-12', 500, 0],
        ],
        500,
      ],
      [
        'JPY',
        [
          ['2026-11', 40_000, 10_000],
          ['2026-12', 70_000, 5_000],
        ],
        70_000,
      ],
    ],
  );
});

test('a plan is read by what each cell is: counts, days and money, so the next part is what is left less what is left after it', () => {
  const g = (pairs: [string, number][]) => pairs.map(([key, value]) => ({ key, value }));
  const plans = plansOf([
    { kind: 'progress', source: 'register.budgets', readings: [{ format: 'money', reading: { groups: [] } }] },
    {
      kind: 'progress',
      readings: [
        { format: 'int', reading: { groups: g([['Flat', 9]]) } },
        { format: 'int', reading: { groups: g([['Flat', 24]]) } },
        { format: 'day', reading: { groups: g([['Flat', 20_823]]) } },
        { format: 'money', reading: { unit: 'GBP', groups: g([['Flat', 1_500_000]]) } },
        { format: 'money', reading: { unit: 'GBP', groups: g([['Flat', 1_400_000]]) } },
        { format: 'day', reading: { groups: g([['Flat', 21_200]]) } },
      ],
    },
  ]);
  assert.equal(plans.length, 1);
  assert.deepEqual(plans[0], {
    name: 'Flat',
    paid: 9,
    parts: 24,
    left: { minor: 1_500_000, currency: 'GBP' },
    next: { minor: 100_000, currency: 'GBP' },
    nextDue: '2027-01-05',
    lastDue: '2028-01-17',
  });
});

test('what is coming is read by its columns, out where its sign says, linking to the row it comes from', () => {
  const ahead: BlockLike = {
    kind: 'timeline',
    horizon: 14,
    columns: [{ field: 'day' }, { field: 'title' }, { field: 'amount', sign: { field: 'direction', minus: 'out' } }],
    rows: [
      { id: 'a', fields: { list: 'repeats', row: 'repeats#3', title: 'Pay day', day: '2026-12-04', amount: { amount: 250_000, currency: 'GBP' }, direction: 'in' } },
      { id: 'b', fields: { title: 'Phone bill', day: '2026-12-09', amount: { amount: 1_500, currency: 'GBP' }, direction: 'out' } },
    ],
  };
  assert.deepEqual(comingOf(ahead), [
    { key: 'a', day: '2026-12-04', title: 'Pay day', amount: { minor: 250_000, currency: 'GBP' }, out: false, href: '/r/repeats/3' },
    { key: 'b', day: '2026-12-09', title: 'Phone bill', amount: { minor: 1_500, currency: 'GBP' }, out: true, href: null },
  ]);
  assert.equal(daySaid('2026-12-04', TODAY), '4 Dec');
  assert.equal(daySaid('2027-01-05', TODAY), '5 Jan 2027');
});

test('what you own is the figure drawn over time, and the figures a book page draws beside it', () => {
  const over = overTimeOf([lead, { kind: 'stat', readings: [{ metric: 'worth', label: 'Net worth', note: 'All of it', reading: { value: 9_000_000, unit: 'GBP' }, trend: [null, 8_000_000, 9_000_000] }] }])!;
  assert.equal(over.label, 'Net worth');
  assert.deepEqual(over.trend, [8_000_000, 9_000_000]);
  const beside = besideOf(
    [
      {
        kind: 'stat',
        readings: [
          { metric: 'beyond', label: 'Held beyond cash', note: 'Funds and policies', reading: { value: 2_000_000, unit: 'GBP' } },
          { metric: 'worth', label: 'Net worth', reading: { value: 9_000_000, unit: 'GBP' } },
        ],
      },
    ],
    over.metric,
  );
  assert.deepEqual(beside, [{ metric: 'beyond', label: 'Held beyond cash', note: 'Funds and policies', amount: { minor: 2_000_000, currency: 'GBP' } }]);
});

test("a question is about money when it names an amount or one of Money's lists", () => {
  const lists = listsOf(['register.wallets', 'register.lines', 'metric.x']);
  assert.deepEqual([...lists], ['wallets', 'lines']);
  assert.ok(aboutMoney({ money: [{ amount: 999, currency: 'USD' }] }, lists));
  assert.ok(aboutMoney({ list: 'lines' }, lists));
  assert.ok(!aboutMoney({ list: 'tasks' }, lists));
  assert.equal(waitingSaid(0), 'Nothing waiting on your word');
  assert.equal(waitingSaid(1), '1 proposal waiting');
  assert.equal(waitingSaid(6), '6 proposals waiting');
});

test('agents may file alone only where he let them, amounts ask unless everything is let, and moving money is never theirs', () => {
  const asks = ladderOf(false, ['add tasks'], ['Lines', 'line']);
  assert.deepEqual(
    asks.map((r) => r.does),
    ['Ask me', 'Ask me', 'Never'],
  );
  assert.equal(ladderSaid(asks), 'file ask · amounts ask · moving money never');
  assert.deepEqual(
    ladderOf(false, ['edit lines'], ['Lines']).map((r) => r.does),
    ['Alone', 'Ask me', 'Never'],
  );
  assert.deepEqual(
    ladderOf(true, [], ['Lines']).map((r) => r.does),
    ['Alone', 'Alone', 'Never'],
    'even with everything let, no agent moves money',
  );
});

test('a rate is said in the figures that count, so a small one is never rounded to nothing', () => {
  assert.equal(rateSaid(0.79), '0.79');
  assert.equal(rateSaid(0.0052137), '0.00521');
  assert.equal(rateSaid(1.2649), '1.26');
  assert.equal(rateSaid(152.3), '152.30');
});

/* A MADE-UP INVESTMENTS PAGE: two holdings in GBP, a price a gram over five days, and where it sits. */
const days = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05'];
const investments: BlockLike[] = [
  { kind: 'stat', lead: true, drawn: false, readings: [] },
  {
    kind: 'stat',
    lead: true,
    readings: [
      { label: 'Worth now', metric: 'w', reading: { value: 1_200_000, unit: 'GBP' } },
      { label: 'Paid in', metric: 'c', reading: { value: 1_000_000, unit: 'GBP' } },
      { label: 'Gain', metric: 'g', reading: { value: 200_000, unit: 'GBP' } },
      { label: 'Gain on what was paid', metric: 'p', format: 'pct', reading: { value: 0.2 } },
    ],
  },
  {
    kind: 'lines',
    heading: 'Price a gram',
    against: 3,
    measures: [{ name: 'price', unit: 'GBP', bucket: 'day', keys: days, now: [null, 50, 52.5, null, 55.25], was: [40, 41, 42, 43, 44], latest: { value: 55.25, at: '2026-11-05T09:00:00Z', day: '2026-11-05' } }],
  },
  {
    kind: 'split',
    heading: 'Where it sits',
    readings: [{ metric: 's', reading: { value: 1_200_000, unit: 'GBP', groups: [{ key: 'bars', label: 'Bars', value: 900_000 }, { key: 'coins', value: 300_000 }, { key: 'none', label: 'None', value: 0 }] } }],
  },
];

test('the investments page is read for its tile: worth, what stands beside it, the price and where it sits', () => {
  const h = holdingsOf('Investments', investments);
  assert.ok(h);
  assert.equal(h.title, 'Investments');
  assert.deepEqual(h.lead, { label: 'Worth now', amount: { minor: 1_200_000, currency: 'GBP' } });
  assert.deepEqual(h.beside, [
    { label: 'Paid in', amount: { minor: 1_000_000, currency: 'GBP' }, share: null, note: null },
    { label: 'Gain', amount: { minor: 200_000, currency: 'GBP' }, share: null, note: null },
    { label: 'Gain on what was paid', amount: null, share: 0.2, note: null },
  ]);
  assert.ok(h.price);
  assert.equal(h.price.label, 'Price a gram');
  assert.deepEqual(h.price.trend, [50, 52.5, 55.25]);
  assert.deepEqual(h.price.first, { day: '2026-11-02', amount: { minor: 5000, currency: 'GBP' } });
  assert.deepEqual(h.price.last, { day: '2026-11-05', amount: { minor: 5525, currency: 'GBP' } });
  /* THREE DAYS BACK FROM THE 5TH IS THE 2ND: 55.25 against 50. */
  assert.equal(Math.round((h.price.change ?? 0) * 1000) / 1000, 0.105);
  assert.equal(h.price.against, '3 days ago');
  assert.deepEqual(h.split, {
    label: 'Where it sits',
    parts: [
      { key: 'bars', label: 'Bars', amount: { minor: 900_000, currency: 'GBP' }, share: 0.75 },
      { key: 'coins', label: 'coins', amount: { minor: 300_000, currency: 'GBP' }, share: 0.25 },
    ],
  });
});

test('worth now is every holding, and a gain over fewer of them says on how many', () => {
  /* THREE HOLDINGS, ONE WITH NO COST: worth now is all three (as the split is), the gain is over the two with a cost. */
  const stat: BlockLike = {
    kind: 'stat',
    lead: true,
    values: { costed: 2, count: 3 },
    readings: [
      { label: 'Worth now', metric: 'w', note: '{{costed}} of {{count}} at what they cost', reading: { value: 1_500_000, unit: 'GBP' } },
      { label: 'Paid in', metric: 'c', reading: { value: 1_000_000, unit: 'GBP' } },
      { label: 'Gain', metric: 'g', note: 'on {{costed}} of {{count}}', reading: { value: 200_000, unit: 'GBP' } },
    ],
  };
  const split: BlockLike = { kind: 'split', heading: 'Where it sits', readings: [{ metric: 's', reading: { value: 1_500_000, unit: 'GBP', groups: [{ key: 'bars', label: 'Bars', value: 1_200_000 }, { key: 'policy', label: 'Policy', value: 300_000 }] } }] };
  const h = holdingsOf('Investments', [stat, split]);
  assert.ok(h);
  assert.equal(h.lead?.amount.minor, h.split?.parts.reduce((n, p) => n + p.amount.minor, 0), 'the tile and where it sits say two totals');
  assert.deepEqual(h.beside.map((f) => [f.label, f.note]), [['Paid in', null], ['Gain', 'on 2 of 3']]);
});

test('an investments page that draws nothing yet gives no tile', () => {
  assert.equal(holdingsOf('Investments', [{ kind: 'stat', lead: true, drawn: false, readings: [] }, { kind: 'note', body: 'Add one' }]), null);
  assert.equal(holdingsOf('Investments', []), null);
  const priceOnly = holdingsOf('Investments', [investments[2]!]);
  assert.equal(priceOnly?.lead, null);
  assert.equal(priceOnly?.price?.trend.length, 3);
});

test('a share is said short, with its sign where it moved', () => {
  assert.equal(shareSaid(0.2), '20%');
  assert.equal(shareSaid(0.032, true), '+3.2%');
  assert.equal(shareSaid(-0.1234, true), '−12%');
  assert.equal(shareSaid(0), '0%');
});

test('the pages kept under Money are his places whose page sits in Money’s section, in his order', () => {
  const nav = [
    { id: 'cash', href: '/p/cash', section: 'Cash' },
    { id: 'cash-ledger', href: '/p/cash-ledger', section: 'Cash' },
    { id: 'savings', href: '/p/savings', section: 'Cash' },
    { id: 'savings-row', href: '/p/pots%233', section: 'Cash', row: true as const },
    { id: 'garden', href: '/p/garden', section: 'Home' },
  ];
  const places = ['/p/garden', '/p/savings', '/p/cash', '/p/pots%233', '/p/cash-ledger', '/p/gone'];
  assert.deepEqual(placesUnder(nav, places, 'cash'), ['savings', 'cash-ledger'], 'its own page, a row’s page, another section’s and one gone are not');
  assert.deepEqual(placesUnder(nav, [], 'cash'), []);
  assert.deepEqual(placesUnder(nav, places, 'nowhere'), [], 'a page the nav does not hold has nothing under it');
});

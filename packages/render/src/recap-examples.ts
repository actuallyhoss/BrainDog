/**
 * WHAT AN AGENT SENDS FOR EACH KIND A RECAP IS WRITTEN IN, as the design book shows it (`design-book.ts`): one block
 * of invented data each, the shape the one checked page write takes (`kinds/recap.ts` in the kernel checks it). A
 * picture is the one the agent attached first, named by its sha256; a task or a question by its handle. The kinds that
 * name tasks or questions are shown as sent and drawn on a page that has them.
 */

import type { RecapDrawn } from './recap-kinds.ts';

/** A picture as the write names it once it is attached: made up, so the book draws its frame and no picture. */
const PICTURE = (n: number) => ({ sha256: String(n).repeat(64).slice(0, 64), mime: 'image/png', bytes: 48_000, name: `screen-${n}.png`, width: 1440, height: 900 });

export const RECAP_SENT: Readonly<Record<RecapDrawn, Readonly<Record<string, unknown>>>> = {
  lede: { kind: 'lede', body: 'Checkout is faster and the new invoice screen is live. Two questions wait on you.' },
  numbers: {
    kind: 'numbers',
    key: 'numbers',
    heading: 'This week in numbers',
    items: [
      { label: 'Checkout time', icon: 'clock', from: '4.1', value: '1.8', unit: 's', tone: 'good', chart: 'two', line: 'Down by more than half', source: 'the speed report', read_at: '2026-12-01' },
      { label: 'Orders a day', icon: 'layout-list', value: 153, chart: 'bars', bars: [{ label: 'Mon', value: 40 }, { label: 'Tue', value: 52 }, { label: 'Wed', value: 61 }], source: 'the orders list', read_at: '2026-12-02' },
      { label: 'Checks passing', icon: 'check', value: 3, of: 4, chart: 'dots', dots: ['good', 'good', 'good', 'warn'], source: 'the test run', read_at: '2026-12-02' },
    ],
  },
  prose: { kind: 'prose', heading: 'In short', items: ['Checkout takes one screen instead of three.', { text: 'Invoices show their tax line.', jump: 'invoices' }] },
  asks: { kind: 'asks', key: 'asks', heading: 'Waiting on you', items: ['ship#4', 'ship#5'] },
  shipped: {
    kind: 'shipped',
    key: 'invoices',
    heading: 'Invoices',
    status: { word: 'Live', tone: 'good' },
    since: '2026-11-30T15:20:00Z',
    at: 'example.com/invoices',
    refs: [{ label: '#118', href: 'https://example.com/pr/118' }],
    body: 'The invoice screen, rebuilt.',
    lines: ['Tax shows on its own line', 'A paid invoice says when', 'Search finds an invoice by its number', 'Totals line up on a phone'],
    checks: [{ ok: true, text: 'Every total matched the old screen.' }, { ok: false, text: 'Nobody has paid one with a card yet.' }],
  },
  compare: {
    kind: 'compare',
    heading: 'Checkout, before and after',
    like: true,
    items: [{ label: 'Checkout', before: { picture: PICTURE(1), caption: 'Three screens' }, after: { picture: PICTURE(2), caption: 'One screen' } }],
  },
  shots: { kind: 'shots', heading: 'The new screens', shape: 'wide', items: [{ picture: PICTURE(3), caption: 'An invoice' }, { picture: PICTURE(4), caption: 'Search' }] },
  next: {
    kind: 'next',
    heading: "What's next",
    items: [
      { who: 'you', title: 'For you', items: ['ship#7', { text: 'Try paying an invoice with a card', due: '2026-12-04' }] },
      { who: 'agents', title: 'The agents', items: ['ship#8'] },
    ],
  },
  dates: {
    kind: 'dates',
    heading: 'Key dates',
    items: [
      { on: '2026-12-04', text: 'Card payments open' },
      { on: '2026-12-11', text: 'The old checkout goes' },
      { on: '2027-01-08', text: 'The first monthly report' },
    ],
  },
  provenance: {
    kind: 'provenance',
    heading: 'Where this came from',
    read: ['The orders list', 'The speed report', { text: 'Pull request #118', href: 'https://example.com/pr/118' }],
    unchecked: ['A real card payment'],
    read_at: '2026-12-02T16:00:00Z',
  },
};

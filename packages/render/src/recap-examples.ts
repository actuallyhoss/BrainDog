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
    parts: [
      { label: 'Checkout time', icon: 'clock', from: '4.1', value: '1.8', unit: 's', tone: 'good', chart: 'two', line: 'Down by more than half', source: 'the speed report', read_at: '2026-12-01' },
      { label: 'Orders a day', icon: 'layout-list', value: 153, chart: 'bars', bars: [{ label: 'Mon', value: 40 }, { label: 'Tue', value: 52 }, { label: 'Wed', value: 61 }], source: 'the orders list', read_at: '2026-12-02' },
      { label: 'Checks passing', icon: 'check', value: 3, of: 4, chart: 'dots', dots: ['good', 'good', 'good', 'warn'], source: 'the test run', read_at: '2026-12-02' },
    ],
  },
  prose: { kind: 'prose', heading: 'In short', parts: ['Checkout takes one screen instead of three.', { text: 'Invoices show their tax line.', jump: 'invoices' }] },
  asks: { kind: 'asks', key: 'asks', heading: 'Waiting on you', parts: ['ship#4', 'ship#5'] },
  shipped: {
    kind: 'shipped',
    key: 'invoices',
    heading: 'Invoices',
    state: { word: 'Live', tone: 'good' },
    since: '2026-11-30T15:20:00Z',
    at: 'example.com/invoices',
    refs: [{ label: '#118', href: 'https://example.com/pr/118' }],
    body: 'The invoice screen, rebuilt.',
    lines: ['Tax shows on its own line', 'A paid invoice says when', 'Search finds an invoice by its number', 'Totals line up on a phone'],
    proof: [{ ok: true, text: 'Every total matched the old screen.' }, { ok: false, text: 'Nobody has paid one with a card yet.' }],
  },
  compare: {
    kind: 'compare',
    heading: 'Checkout, before and after',
    like: true,
    parts: [{ label: 'Checkout', before: { picture: PICTURE(1), caption: 'Three screens' }, after: { picture: PICTURE(2), caption: 'One screen' } }],
  },
  shots: { kind: 'shots', heading: 'The new screens', shape: 'wide', parts: [{ picture: PICTURE(3), caption: 'An invoice' }, { picture: PICTURE(4), caption: 'Search' }] },
  next: {
    kind: 'next',
    heading: "What's next",
    parts: [
      { who: 'you', title: 'For you', parts: ['ship#7', { text: 'Try paying an invoice with a card', due: '2026-12-04' }] },
      { who: 'agents', title: 'The agents', parts: ['ship#8'] },
    ],
  },
  dates: {
    kind: 'dates',
    heading: 'Key dates',
    parts: [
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
  decisions: {
    kind: 'decisions',
    key: 'decisions',
    heading: 'Decisions',
    parts: [
      { n: 1, call: 'Cards before bank transfers', says: 'Open card payments first and add transfers once cards hold.', why: 'Most invoices are small, and a card settles the same day.', unless: 'More than a third of customers ask for transfers.' },
      { n: 2, call: 'One fee for every card', says: 'Charge the same fee whatever the card.', why: 'One number is easier to explain on an invoice.', unless: 'The fee gap between cards grows past one percent.' },
      { n: 3, call: 'A receipt by email only', says: 'Send the receipt by email and keep it on the invoice.', why: 'Nobody asked for a printed one.', unless: 'An auditor asks for paper.' },
      { n: 4, call: 'Refunds by hand at first', says: 'A person approves each refund for the first month.', why: 'It shows what goes wrong before it is automatic.', unless: 'More than ten refunds a week.' },
    ],
  },
  stages: {
    kind: 'stages',
    key: 'road',
    heading: 'The road',
    body: 'Each stage waits for the one before to pass its marks.',
    parts: [
      {
        name: 'Test cards',
        start: '2026-12-01',
        on: '2026-12-12',
        state: 'running',
        what: 'Card payments open for test invoices only, on the sandbox.',
        picture: PICTURE(5),
        marks: ['Every test card settles', { text: 'Test payments that settle', pass: 18, of: 20 }],
        fail: 'If fewer than 15 settle, stop and fix before anyone pays.',
      },
      {
        name: 'Ten customers',
        on: '2027-01-09',
        what: 'Ten customers pay real invoices by card.',
        marks: [
          { text: 'Customers who pay by card', pass: 6, of: 10 },
          { text: 'Time to pay', pass: 2, aim: 'less', unit: 'min', stop: 5, note: 'From opening the invoice to paid.' },
        ],
      },
      { name: 'Everyone', on: '2027-02-06', what: 'Card payments open on every invoice.', marks: [{ text: 'Refunds a week', pass: 3, aim: 'less', stop: 10 }] },
    ],
  },
  costs: {
    kind: 'costs',
    key: 'costs',
    heading: 'What it costs',
    currency: 'USD',
    parts: [
      { label: 'Test cards', low: 0, high: 200, on: '2026-12-12', line: 'The sandbox is free; the rest is test fees.' },
      { label: 'Ten customers', low: 400, high: 1200, on: '2027-01-09' },
      { label: 'Everyone', low: 1500, high: 4000, on: '2027-02-06', line: 'Card fees grow with what is paid.' },
    ],
    whole: { label: 'The whole plan', low: 1900, high: 5400, was: { label: 'the last plan', low: 2500, high: 7000 } },
    basis: { source: 'the card company price list', read_at: '2026-12-01' },
  },
  risks: {
    kind: 'risks',
    key: 'risks',
    heading: 'How it could fail',
    parts: [
      { text: 'Payments fail at the bank', sign: 'More than one in twenty test payments fails', then: 'Stop and fix before real invoices.' },
      { text: 'Customers keep paying by transfer', sign: 'Fewer than three of the ten use a card', then: 'Ask why before opening it to everyone.' },
      { text: 'Refunds pile up', sign: 'More than ten a week', then: 'Pause new card payments.' },
    ],
  },
  leftout: {
    kind: 'leftout',
    key: 'leftout',
    heading: 'Left out',
    parts: [{ text: 'Bank transfers', why: 'They come after cards hold.' }, { text: 'Saved cards', why: 'Nobody pays often enough yet.' }, 'Paying in other currencies'],
  },
  unknowns: {
    kind: 'unknowns',
    key: 'unknowns',
    heading: 'Still open',
    parts: [{ text: 'Which card company?', why: 'Two quotes are in, a third comes Friday.', by: '2026-12-08' }, { text: 'Who approves a refund?' }],
  },
  carried: {
    kind: 'carried',
    key: 'carried',
    heading: 'Carried over',
    parts: [
      { how: 'moved', was: 'Ten customers by 2 January', now: 'Ten customers by 9 January', jump: 'road' },
      { how: 'changed', was: 'Refunds automatic from the start', now: 'Refunds by hand for the first month', jump: 'decisions' },
      { how: 'dropped', was: 'A printed receipt' },
      { how: 'added', now: 'A stop if refunds pass ten a week', jump: 'risks' },
    ],
    also: ['Cards before transfers', 'One fee for every card'],
  },
};

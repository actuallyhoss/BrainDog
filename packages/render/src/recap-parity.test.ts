/**
 * THE KINDS A RECAP IS WRITTEN IN ARE ONE TREE IN BOTH RENDERERS: `svelte/Recap.svelte` compiled and rendered on the server against
 * `recapHTML` through `toHTML`, for every kind, with no host and with one. What a host adds (the answers and the ticks
 * a reader presses) is the whole of the difference, and only where the host can act on them.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compile, compileModule } from 'svelte/compiler';
import { render } from 'svelte/server';
import type { Component } from 'svelte';

import type { Block as BlockSegment } from './parse.ts';
import { toHTML, type RenderOptions } from './html.ts';
import { RECAP_DRAWN, type RecapDrawn } from './recap-kinds.ts';
import { RECAP_SENT } from './recap-examples.ts';
import { RECAP_WORDS, comparePlan, datesPlan, nextPlan, openAsks, shippedPlan, shotsPlan } from './recap.ts';

registerHooks({
  load(url, context, next) {
    if (url.endsWith('.svelte')) {
      const filename = fileURLToPath(url);
      const { js } = compile(readFileSync(filename, 'utf8'), { generate: 'server', filename });
      return { format: 'module', source: js.code, shortCircuit: true };
    }
    if (url.endsWith('.svelte.ts')) {
      const filename = fileURLToPath(url);
      const { js } = compileModule(stripTypeScriptTypes(readFileSync(filename, 'utf8')), { generate: 'server', filename });
      return { format: 'module', source: js.code, shortCircuit: true };
    }
    return next(url, context);
  },
});

const { default: Block } = (await import(new URL('../svelte/Block.svelte', import.meta.url).href)) as {
  default: Component<{ block: BlockSegment; opts?: RenderOptions }>;
};

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" };
const decode = (s: string): string => s.replace(/&(amp|lt|gt|quot|#39|#x27);/gu, (_, e: string) => ENTITY[e] ?? '');

/** The markup as a browser builds it: no comments, no whitespace between tags, attributes in one order, a void tag as one. */
function tree(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(/<(img|br|hr|input)(\s[^>]*?)?\s*\/>/gu, '<$1$2>')
    .replace(/\s+/gu, ' ')
    .replace(/> </gu, '><')
    .replace(/<([a-z][\w-]*)((?:\s+[^\s=>]+(?:="[^"]*")?)*)\s*>/giu, (_, tag: string, attrs: string) => {
      const pairs = [...attrs.matchAll(/([^\s=>]+)(?:="([^"]*)")?/gu)].map(([, name, value]) => (value ? `${name}="${decode(value)}"` : name!)).sort();
      return `<${tag}${pairs.length ? ` ${pairs.join(' ')}` : ''}>`;
    })
    .replace(/>([^<]+)</gu, (_, t: string) => `>${decode(t)}<`)
    .trim();
}

/** A recap block as the app's drawer hands it on: the sent block, and what the kernel resolved for this reader. */
const seg = (recap: Record<string, unknown>): BlockSegment =>
  ({ type: 'block', kind: recap.kind as string, rows: [], raw: '', start: 0, end: 0, recap }) as unknown as BlockSegment;

const NOW = Date.parse('2026-12-02T16:00:00Z');
const BASE: RenderOptions = { now: NOW, zone: 'UTC' };

const sha = (c: string): string => c.repeat(64);
const pic = (c: string, w = 1440, h = 900) => ({ sha256: sha(c), mime: 'image/png', bytes: 1000, name: `${c}.png`, width: w, height: h });

const QUESTION = (title: string, open = true) => ({
  kind: 'ask',
  ref: 'q',
  title,
  effect: 'Picks which plan ships first.',
  asks: 'call',
  open,
  at: '2026-12-01T09:00:00Z',
  options: [
    { key: 'a', label: 'Ship the small one', recommended: false },
    { key: 'b', label: 'Ship both', recommended: true },
  ],
});
const TASK = (title: string, done = false, due?: string) => ({ kind: 'task', ref: 't', title, state: done ? 'done' : 'open', done, ...(due ? { due } : {}), row: { register: 'tasks', seq: 7, version: 3 } });

/** Every kind, written the way an agent writes it, with the record's answers for what it names. */
const CASES: Record<string, Record<string, unknown>> = {
  ...Object.fromEntries(RECAP_DRAWN.map((k) => [`the book's ${k}`, RECAP_SENT[k] as Record<string, unknown>])),
  'a lede with a mark in it': { kind: 'lede', key: 'top', body: 'The **invoice screen** is live, and [the guide](https://example.com/guide) is up.' },
  'figures with every chart': {
    kind: 'numbers',
    heading: 'Numbers',
    items: [
      { label: 'Rooms', from: 12, value: 4400, chart: 'two', tone: 'good', jump: 'rooms', source: 'the rooms list', read_at: '2026-12-02' },
      { label: 'Checks', value: '5', chart: 'dots', dots: ['good', 'good', 'bad', 'warn', 'info'] },
      { label: 'Range', from: '1', value: '9', chart: 'range' },
      { label: 'Share', value: '30', of: '1,000', chart: 'share', tone: 'bad', line: 'Most **never** came back' },
      { label: 'Days', value: '3', chart: 'bars', bars: [{ label: 'a', value: 1 }, { label: 'b', value: 3 }] },
      { label: 'Plain', value: 'n/a' },
    ],
  },
  'asks, one open and one answered, and one hidden': {
    kind: 'asks',
    heading: 'Asks',
    items: ['plan#1', 'plan#2', 'plan#3'],
    resolved: { 'plan#1': QUESTION('Which plan ships first?'), 'plan#2': QUESTION('Name the beta?', false), 'plan#3': { kind: 'missing', ref: 'plan#3' } },
  },
  'an area beside its pair, shots under it, checks and its asks': {
    kind: 'shipped',
    key: 'area',
    n: 2,
    heading: 'Search',
    status: { word: 'Live', tone: 'good' },
    since: '2026-12-01T10:00:00Z',
    at: 'https://example.com/search/',
    refs: ['#12', { label: '#13', href: 'https://example.com/pr/13' }],
    lines: ['one', 'two', 'three', 'four', 'five'],
    side: true,
    like: true,
    compare: [{ before: { picture: pic('a'), caption: 'old' }, after: { picture: pic('b'), caption: 'new' } }],
    shape: 'phone',
    shots: [1, 2, 3, 4, 5, 6].map((n) => ({ picture: pic(String(n), 390, 844), caption: `Screen ${n}`, label: n === 1 ? 'Home' : undefined })),
    chart: { heading: 'Load time', bars: [{ label: 'Before', value: 900, note: 'ms' }, { label: 'Now', value: 300, note: 'ms' }], split: { heading: 'Where it goes', parts: [{ label: 'Fonts', value: 2 }, { label: 'Code', value: 5 }] }, source: 'the speed report' },
    checks: [{ ok: true, text: 'Loads on a phone' }, { ok: false, text: 'Not tried on a tablet', href: '/p/work' }],
    asks: ['plan#1'],
    resolved: { 'plan#1': QUESTION('Turn it on for everyone?') },
  },
  'an area whose proof came to nothing': { kind: 'shipped', heading: 'Empty', shots: [{ picture: { sha256: 'nope' } }], compare: [{ before: {} }] },
  'an area with a note in place of its pictures': { kind: 'shipped', heading: 'Quiet', shots_note: 'Nothing to see: this was a server change.' },
  'two pairs side by side, not like for like': {
    kind: 'compare',
    heading: 'Two',
    items: [
      { label: 'Home', before: { picture: pic('c') }, after: { picture: pic('d'), caption: 'After' } },
      { label: 'Menu', before: { picture: pic('e') }, after: { picture: pic('f') } },
    ],
  },
  'phone shots with a fold': { kind: 'shots', shape: 'phone', items: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ picture: pic(String(n)), caption: `c${n}` })) },
  'next steps for three, with gone ones': {
    kind: 'next',
    heading: 'Next',
    items: [
      { who: 'agents', title: 'Agents', items: ['w#1'] },
      { who: 'you', title: 'You', items: ['w#2', 'w#3', 'plan#1', 'gone#1', { text: 'Read the guide', due: '2026-11-30' }] },
      { who: 'others', title: 'Others', items: ['w#4'] },
    ],
    resolved: {
      'w#1': TASK('Write the docs'),
      'w#2': TASK('Pick a name', false, '2026-12-01'),
      'w#3': TASK('Sign off the copy', true),
      'w#4': TASK('Review the build'),
      'plan#1': QUESTION('Which plan?'),
    },
  },
  'dates across a new year, today among them': {
    kind: 'dates',
    heading: 'Dates',
    items: [
      { on: '2026-12-02', text: 'Today' },
      { on: '2026-11-20', text: 'Started' },
      { on: '2027-02-10', text: 'Launch' },
    ],
  },
  'provenance with nothing unchecked': { kind: 'provenance', read: ['the list'], unchecked: [], read_at: '2026-12-02T15:00:00Z' },
};

const host = (extra: Partial<NonNullable<RenderOptions['recap']>> = {}): RenderOptions => ({
  ...BASE,
  recap: { picture: (s) => `/api/files/${s}`, task: (ref) => `/p/work?task=${ref}`, work: '/p/work', ...extra },
});

for (const [name, recap] of Object.entries(CASES)) {
  for (const [who, opts] of [
    ['no host', BASE],
    ['a host that serves pictures and links', host()],
  ] as const) {
    test(`one tree with ${who}: ${name}`, () => {
      const block = seg(recap);
      const svelte = tree(render(Block, { props: { block, opts } }).body);
      const html = tree(toHTML([block], opts));
      assert.equal(svelte, html);
      assert.match(html, new RegExp(`data-kind="${recap.kind}"`, 'u'));
    });
  }
}

test('the comparison is not vacuous: every kind draws something past its frame', () => {
  for (const k of RECAP_DRAWN) {
    const html = toHTML([seg(RECAP_SENT[k] as Record<string, unknown>)], BASE);
    assert.match(html, /class="pg-/u, k);
  }
});

test('A HOST THAT CAN ANSWER AND TICK GETS BUTTONS for exactly the ways and the boxes, and the rest of the tree is the same', () => {
  const acting = host({ answer: async () => true, tick: async () => true });
  for (const name of ['asks, one open and one answered, and one hidden', 'next steps for three, with gone ones']) {
    const block = seg(CASES[name]!);
    const app = tree(render(Block, { props: { block, opts: acting } }).body);
    const mirror = tree(toHTML([block], acting));
    assert.ok(app.includes('<button'), name);
    const asSpans = app
      .replace(/<button class="pg-cap"( data-pri)? type="button">([^<]*)<\/button>/gu, (_, pri: string | undefined, label: string) => `<span class="pg-cap"${pri ? ' data-pri' : ''}>${label}</span>`)
      .replace(/<button aria-label="([^"]*)" aria-pressed="(true|false)" class="pg-chk"( data-on)? type="button">/gu, (_, label: string, on: string, data: string | undefined) => {
        void label;
        return `<span aria-label="${on === 'true' ? RECAP_WORDS.done : RECAP_WORDS.notDone}" class="pg-chk"${data ? ' data-on' : ''} role="img">`;
      })
      .replace(/(<span aria-label="[^"]*" class="pg-chk"[^>]*>(?:<svg[\s\S]*?<\/svg>)?)<\/button>/gu, '$1</span>');
    assert.equal(asSpans, mirror, name);
  }
});

test('a picture is drawn only where the host serves it, and the frame keeps its shape either way', () => {
  const block = seg(RECAP_SENT.shots as Record<string, unknown>);
  assert.doesNotMatch(toHTML([block], BASE), /<img/u);
  const served = toHTML([block], host());
  assert.match(served, /<img src="\/api\/files\/3{64}"/u);
  assert.match(served, /class="pg-th" data-shape="wide"/u);
});

test('SIDE BY SIDE UNLESS LIKE FOR LIKE: the slider is chosen only where the agent said the two are one screen', () => {
  const pair = [{ before: { picture: pic('a') }, after: { picture: pic('b') } }];
  assert.equal(comparePlan(pair, 'wide', true, BASE).mode, 'slider');
  assert.equal(comparePlan(pair, 'wide', false, BASE).mode, 'side');
  assert.equal(comparePlan(pair, 'wide', undefined, BASE).mode, 'side');
  assert.equal(comparePlan([{ before: { picture: pic('a') } }], 'wide', true, BASE).pairs.length, 0, 'half a pair is no pair');
});

test('pictures past what fits fold behind how many, and one extra is never folded', () => {
  const items = (n: number) => Array.from({ length: n }, (_, i) => ({ picture: pic(String(i % 10)) }));
  assert.deepEqual([shotsPlan(items(5), 'phone', null, BASE).shown.length, shotsPlan(items(5), 'phone', null, BASE).rest.length], [5, 0]);
  const six = shotsPlan(items(6), 'phone', null, BASE);
  assert.deepEqual([six.shown.length, six.rest.length, six.more], [4, 2, '2 more']);
  assert.equal(shotsPlan(items(3), 'wide', null, BASE).rest.length, 0);
  assert.equal(shotsPlan(items(4), 'wide', null, BASE).rest.length, 2);
});

test('an area folds its lines past three, or past two under a line that says what it is, and its pictures take their own ratio', () => {
  const area = shippedPlan(CASES['an area beside its pair, shots under it, checks and its asks']!, host());
  assert.deepEqual([area.shown.length, area.rest.length, area.more], [3, 2, '2 more changes']);
  assert.equal(area.side, true);
  assert.equal(area.shots?.shown[0]?.ratio, '390/844');
  assert.equal(area.at?.text, 'example.com/search');
  assert.equal(area.at?.href, 'https://example.com/search/');
  const said = shippedPlan({ heading: 'x', body: 'What it is', lines: ['a', 'b', 'c', 'd'] }, BASE);
  assert.deepEqual([said.shown.length, said.rest.length], [2, 2]);
  const empty = shippedPlan(CASES['an area whose proof came to nothing']!, BASE);
  assert.equal(empty.shots, null);
  assert.equal(empty.compare, null);
});

test('NEXT STEPS GROUP BY WHO ACTS, the reader first, with what is still open counted and a late day said late', () => {
  const p = nextPlan(CASES['next steps for three, with gone ones']!, BASE);
  assert.deepEqual(
    p.whos.map((w) => [w.who, w.count]),
    [
      ['you', 3],
      ['agents', 1],
      ['others', 1],
    ],
  );
  assert.equal(p.first, 'you');
  assert.equal(p.missing, true);
  const you = p.groups.find((g) => g.who === 'you')!;
  const late = you.steps.find((s) => s.kind === 'task' && s.title === 'Pick a name');
  assert.ok(late && late.kind === 'task' && late.late && late.due === 'yesterday');
  const signed = you.steps.find((s) => s.kind === 'task' && s.title === 'Sign off the copy');
  assert.ok(signed && signed.kind === 'task' && signed.done && !signed.late);
});

test('KEY DATES ARE TO SCALE: first and last at the ends, the rest where they fall, today marked, a new month on the axis', () => {
  const p = datesPlan(CASES['dates across a new year, today among them']!, BASE);
  assert.deepEqual(
    p.events.map((e) => [e.day, e.left, e.now]),
    [
      ['20 Nov', '0%', false],
      ['2 Dec', '14.6%', true],
      ['10 Feb', '100%', false],
    ],
  );
  assert.equal(p.events[1]!.weekday, 'Today');
  assert.deepEqual(
    p.marks.map((m) => m.label),
    ['20 Nov', '1 Jan 2027', '10 Feb'],
  );
});

test('what waits on the reader is every open question a block names, once', () => {
  assert.deepEqual(openAsks(CASES['asks, one open and one answered, and one hidden']!), ['plan#1']);
  assert.deepEqual(openAsks(CASES['next steps for three, with gone ones']!), ['plan#1']);
  assert.deepEqual(openAsks(CASES['an area beside its pair, shots under it, checks and its asks']!), ['plan#1']);
});

test('no recap kind is drawn with a caption over it: its heading is its own', () => {
  for (const k of RECAP_DRAWN satisfies readonly RecapDrawn[]) assert.doesNotMatch(toHTML([seg(RECAP_SENT[k] as Record<string, unknown>)], BASE), /block-head/u, k);
});

test('A SHOT GROUP THAT SAYS NO SHAPE TAKES ITS FIRST PICTURE\'S, so a laptop screen is never cut into a phone frame', () => {
  const pic = (width: number, height: number) => ({ picture: { sha256: 'a'.repeat(64), mime: 'image/png', bytes: 1, width, height } });
  assert.equal(shotsPlan([pic(1280, 800)], undefined, null, {}).shape, 'wide');
  assert.equal(shotsPlan([pic(390, 760)], undefined, null, {}).shape, 'phone');
  assert.equal(shotsPlan([pic(1280, 800)], 'phone', null, {}).shape, 'phone', 'a shape the agent said wins');
  assert.equal(shotsPlan([{ picture: { sha256: 'a'.repeat(64) } }], undefined, null, {}).shape, 'phone', 'with no size, a phone as before');
});

test('A CAPTION THAT ONLY REPEATS ITS LABEL IS SAID ONCE', () => {
  const shot = (caption: string) => ({ picture: { sha256: 'b'.repeat(64) }, caption });
  const plan = comparePlan([{ label: 'Receipt', before: shot('Before'), after: shot('The new layout') }], undefined, false, {});
  assert.equal(plan.pairs[0]!.before.caption, null);
  assert.equal(plan.pairs[0]!.after.caption, 'The new layout');
});

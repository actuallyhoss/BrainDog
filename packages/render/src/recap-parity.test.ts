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
import { costsPlan, decisionsPlan, stagesPlan } from './plan.ts';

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
    parts: [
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
    parts: ['plan#1', 'plan#2', 'plan#3'],
    resolved: { 'plan#1': QUESTION('Which plan ships first?'), 'plan#2': QUESTION('Name the beta?', false), 'plan#3': { kind: 'missing', ref: 'plan#3' } },
  },
  'an area beside its pair, shots under it, proof and its asks': {
    kind: 'shipped',
    key: 'area',
    n: 2,
    heading: 'Search',
    state: { word: 'Live', tone: 'good' },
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
    proof: [{ ok: true, text: 'Loads on a phone' }, { ok: false, text: 'Not tried on a tablet', href: '/p/work' }],
    asks: ['plan#1'],
    resolved: { 'plan#1': QUESTION('Turn it on for everyone?') },
  },
  'an area whose proof came to nothing': { kind: 'shipped', heading: 'Empty', shots: [{ picture: { sha256: 'nope' } }], compare: [{ before: {} }] },
  'an area with a note in place of its pictures': { kind: 'shipped', heading: 'Quiet', shots_note: 'Nothing to see: this was a server change.' },
  'two pairs side by side, not like for like': {
    kind: 'compare',
    heading: 'Two',
    parts: [
      { label: 'Home', before: { picture: pic('c') }, after: { picture: pic('d'), caption: 'After' } },
      { label: 'Menu', before: { picture: pic('e') }, after: { picture: pic('f') } },
    ],
  },
  'phone shots with a fold': { kind: 'shots', shape: 'phone', parts: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ picture: pic(String(n)), caption: `c${n}` })) },
  'next steps for three, with gone ones': {
    kind: 'next',
    heading: 'Next',
    parts: [
      { who: 'agents', title: 'Agents', parts: ['w#1'] },
      { who: 'you', title: 'You', parts: ['w#2', 'w#3', 'plan#1', 'gone#1', { text: 'Read the guide', due: '2026-11-30' }] },
      { who: 'others', title: 'Others', parts: ['w#4'] },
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
    parts: [
      { on: '2026-12-02', text: 'Today' },
      { on: '2026-11-20', text: 'Started' },
      { on: '2027-02-10', text: 'Launch' },
    ],
  },
  'provenance with nothing unchecked': { kind: 'provenance', read: ['the list'], unchecked: [], read_at: '2026-12-02T15:00:00Z' },
  'decisions agreed, changed, replaced and decided in Work, past the fold': {
    kind: 'decisions',
    heading: 'Decisions',
    show: 2,
    parts: [
      { n: 1, call: 'Web first', says: 'Build the **web** one first.', why: 'It is cheaper.', unless: 'Testers ask for a phone.' },
      { n: 2, call: 'One price', says: 'One price for all.', why: 'Simpler.', unless: 'Schools ask.', ask: 'plan#1' },
      { n: 3, call: 'Two prices', says: 'One for schools.', why: 'Schools asked.', unless: 'Nobody buys.', replaces: 1 },
      { n: 4, call: 'Email receipts', says: 'Email only.', why: 'Nobody prints.', unless: 'An auditor asks.' },
      { n: 5, call: 'Refunds by hand', says: 'A person approves each.', why: 'To see what goes wrong.', unless: 'Ten a week.' },
    ],
    replies: { 3: { word: 'agree' }, 4: { word: 'change', said: 'Print one <b>too</b>.' } },
    resolved: { 'plan#1': QUESTION('One price?', false) },
  },
  'stages to scale, today on the road, a reading, a question and a stage with no day': {
    kind: 'stages',
    heading: 'The road',
    body: 'Each waits for the one before.',
    parts: [
      { name: 'Prototype', start: '2026-11-20', on: '2026-12-10', state: 'running', what: 'A first build.', picture: pic('a'), marks: ['You read a chapter', { text: 'Testers who finish', pass: 6, of: 10, reading: 4, source: 'the test sheet', read_at: '2026-12-01' }, { text: 'Name it', ask: 'plan#1' }], fail: 'Stop if fewer than **three** finish.' },
      { name: 'Beta', on: '2027-01-30', marks: [{ text: 'Load time', pass: 2, aim: 'less', unit: 's', stop: 4 }, { text: 'Readers a week', pass: 200, stop: 50, of: 1000 }] },
      { name: 'Somewhere', on: 'soon', marks: [{ text: 'x', pass: 1, of: 2 }] },
    ],
    resolved: { 'plan#1': QUESTION('Name it?') },
  },
  'costs bound and typed, with the whole against the last plan': {
    kind: 'costs',
    heading: 'Costs',
    currency: 'EUR',
    parts: [
      { label: 'Build', low: 100, high: 400, on: '2026-12-20', line: 'Mostly **hosting**.' },
      { label: 'Run', low: '{{runs-working}}', high: '{{runs-working}}' },
    ],
    whole: { label: 'All of it', low: 300, high: 900, was: { label: 'last plan', low: 500, high: 1400 } },
    basis: { source: 'the price list', read_at: '2026-12-01' },
  },
  'risks past the fold': { kind: 'risks', heading: 'Risks', parts: ['a', 'b', 'c', 'd', 'e', 'f'].map((t) => ({ text: t, sign: `${t} shows`, then: `stop ${t}` })) },
  'open questions, one waiting on you': { kind: 'unknowns', heading: 'Open', parts: ['Which host?', { text: 'Which price?', ask: 'plan#1', why: 'Two quotes are in.' }, { text: 'Who signs?', by: '2026-12-09' }], resolved: { 'plan#1': QUESTION('Which price?') } },
  'stages kept with one key twice, and a key that names another stage\'s place': {
    kind: 'stages',
    key: 'road',
    heading: 'The road',
    parts: [
      { name: 'Alpha', on: '2026-12-20', key: 'beta', marks: [{ text: 'Testers', pass: 6, of: 10 }] },
      { name: 'Beta', on: '2027-01-20', key: 'beta', marks: [{ text: 'Testers', pass: 8, of: 10 }] },
      { name: 'Gamma', on: '2027-02-20', key: 'road-st-4', marks: [{ text: 'Testers', pass: 9, of: 10 }] },
      { name: 'Delta', on: '2027-03-20', marks: [{ text: 'Testers', pass: 10, of: 10 }] },
      { name: 'Road', on: '2027-04-20', key: 'road', state: 'constructor', marks: [{ text: 'Testers', pass: 10, of: 10 }] },
    ],
  },
  'decisions kept with one number twice': {
    kind: 'decisions',
    key: 'calls',
    heading: 'Decisions',
    parts: [
      { n: 1, call: 'Web first', says: 'Build the web page.', why: 'It is cheaper.', unless: 'Phones win.' },
      { n: 1, call: 'Web first, again', says: 'Build it twice.', why: 'It was said twice.', unless: 'Never.' },
    ],
  },
  'an area whose links try other hosts': {
    kind: 'shipped',
    heading: 'Links',
    at: '//evil.example/x',
    refs: [
      { label: '#1', href: '/\\evil.example' },
      { label: '#2', href: 'javascript:alert(1)' },
      { label: '#3', href: 'https://code.example.com/o/r/pull/3' },
      { label: 'shop.example.com', href: 'https://evil.example/' },
    ],
    proof: [
      { ok: true, text: 'Checked', href: 'data:text/html,hi' },
      { ok: true, text: 'Built', href: 'https://ci.example.com/run/1' },
      { ok: false, text: 'In Work', href: '/r/tasks/1' },
      { ok: true, text: 'Tabbed', href: '/\t/evil.example' },
    ],
  },
  'read lines with links, some hostile': {
    kind: 'provenance',
    read: [{ text: 'The log', href: '//evil.example' }, { text: 'The board', href: 'https://board.example.com/x' }, { text: 'yourbank.com', href: 'https://evil.example/' }],
    unchecked: [{ text: 'A phone', href: 'javascript:alert(1)' }],
    read_at: '2026-12-02T10:00:00Z',
  },
  'carried over, every way': {
    kind: 'carried',
    heading: 'Carried over',
    parts: [
      { how: 'kept', was: 'The name', now: 'The name' },
      { how: 'added', now: 'A stop day', jump: 'road' },
      { how: 'moved', was: 'Beta in **January**', now: 'Beta in February', jump: 'road' },
      { how: 'dropped', was: 'A desktop build' },
    ],
    also: ['One price'],
  },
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

test('A BLOCK LINK KEEPS THE RULE A LINK IN A SENTENCE KEEPS, in both renderers: no other host behind a slash, no script, the host said', () => {
  for (const opts of [BASE, host(), { ...BASE, links: 'away' as const }]) {
    for (const name of ['an area whose links try other hosts', 'read lines with links, some hostile']) {
      const block = seg(CASES[name]!);
      for (const html of [render(Block, { props: { block, opts } }).body, toHTML([block], opts)]) {
        const hrefs = [...html.matchAll(/href="([^"]*)"/gu)].map((m) => decode(m[1]!));
        for (const h of hrefs) assert.ok(/^(?:https:\/\/|\/[^/\\\s]|#)/u.test(h), `${name}: ${h}`);
        assert.ok(!/javascript:|data:text/u.test(html), name);
      }
    }
  }
  const area = tree(toHTML([seg(CASES['an area whose links try other hosts']!)], BASE));
  assert.match(area, /<\/span>\/\/evil\.example\/x<\/span>/u, 'an address behind two slashes is words');
  assert.match(area, /<\/span>#1, #2, /u, 'a link behind a backslash or a script is its words');
  assert.match(area, /<a href="https:\/\/code\.example\.com\/o\/r\/pull\/3" rel="noreferrer">#3<\/a> \(code\.example\.com\)/u, 'a pull request says the host it leaves for');
  assert.match(area, /<a href="https:\/\/evil\.example\/" rel="noreferrer">https:\/\/evil\.example\/<\/a> \(evil\.example\)/u, 'words that name another host are drawn as where it goes');
  assert.match(area, /<a href="https:\/\/ci\.example\.com\/run\/1" rel="noreferrer">ci\.example\.com<\/a>/u, 'a proof link that leaves says its host');
  assert.match(area, /<a href="\/r\/tasks\/1">Open in Work<\/a>/u, 'only the record\'s own address opens in Work');
  assert.equal((area.match(/Open in Work/gu) ?? []).length, 1);
  assert.ok(!tree(toHTML([seg(CASES['an area whose links try other hosts']!)], { ...BASE, links: 'away' })).includes('/r/tasks/1'), 'a shared page draws no path into the record');
  const read = tree(toHTML([seg(CASES['read lines with links, some hostile']!)], host()));
  assert.match(read, /<a href="https:\/\/board\.example\.com\/x" rel="noreferrer">The board<\/a> \(board\.example\.com\)/u);
});

test('A PLACE SAID TWICE IN A KEPT PAGE IS MADE ITS OWN, so no keyed each meets one key twice and no id is said twice', () => {
  const stages = stagesPlan(CASES["stages kept with one key twice, and a key that names another stage's place"]!, BASE);
  assert.deepEqual(
    stages.stages.map((s) => s.anchor),
    ['pg-beta', 'pg-beta-2', 'pg-road-st-4', 'pg-road-st-4-2', 'pg-road-2'],
  );
  assert.equal(stages.stages[4]!.state, 'planned', 'a state that is a word of Object is no state');
  assert.deepEqual(stages.road?.segs.map((g) => g.href), ['#pg-beta', '#pg-beta-2', '#pg-road-st-4', '#pg-road-st-4-2', '#pg-road-2']);
  const calls = decisionsPlan(CASES['decisions kept with one number twice']!, BASE);
  assert.deepEqual([...calls.shown, ...calls.rest].map((d) => d.anchor), ['pg-calls-d-1', 'pg-calls-d-1-2']);
  /* TWO DECISIONS BLOCKS THAT BOTH NUMBER FROM 1 are at two places, each under its own block. */
  const other = decisionsPlan({ ...CASES['decisions kept with one number twice']!, key: 'later' }, BASE);
  assert.equal(other.shown[0]!.anchor, 'pg-later-d-1');
  for (const name of ["stages kept with one key twice, and a key that names another stage's place", 'decisions kept with one number twice'])
    for (const html of [render(Block, { props: { block: seg(CASES[name]!), opts: host({ decide: async () => true }) } }).body, toHTML([seg(CASES[name]!)], BASE)]) {
      const ids = [...html.matchAll(/ id="([^"]*)"/gu)].map((m) => m[1]!);
      assert.equal(new Set(ids).size, ids.length, `${name}: ${ids.join(' ')}`);
    }
});

test('A MOMENT KEPT WITHOUT A ZONE READS AS THE RECORD\'S OWN TIME on every clock: Cairo, London and Los Angeles draw the same words', () => {
  const was = process.env.TZ;
  const kept = { kind: 'shipped', heading: 'Search', since: '2026-12-01 16:00', refs: ['#1'], chart: { bars: [{ label: 'Before', value: 4 }], source: 'the log', read_at: '2026-12-02T16:00' } };
  const steps = { kind: 'next', parts: [{ title: 'Soon', who: 'you', parts: [{ text: 'Read it', due: '2026-12-03T23:30' }] }] };
  const drawn: string[] = [];
  try {
    for (const clock of ['Africa/Cairo', 'Europe/London', 'America/Los_Angeles']) {
      process.env.TZ = clock;
      const opts = { ...BASE, zone: 'Africa/Cairo' };
      drawn.push([kept, steps].map((b) => `${toHTML([seg(b)], opts)}${render(Block, { props: { block: seg(b), opts } }).body}`).join(''));
    }
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
  assert.equal(drawn[1], drawn[0], 'London draws what Cairo draws');
  assert.equal(drawn[2], drawn[0], 'Los Angeles draws what Cairo draws');
  assert.match(drawn[0]!, /yesterday, 16:00/u, 'the time as written, in the record\'s zone');
  assert.ok(!/18:00|02:00|14:00/u.test(drawn[0]!), drawn[0]);
  assert.match(drawn[0]!, /Thu 3 Dec|tomorrow/u, 'a due moment late in the record\'s day stays on that day');
});

test('A DUE DAY THAT IS NO DAY IS NOT SAID, and the steps still draw', () => {
  const p = nextPlan({ kind: 'next', parts: [{ title: 'Soon', parts: ['tasks#1'] }], resolved: { 'tasks#1': { kind: 'task', ref: 'tasks#1', title: 'Post it', state: 'open', done: false, due: 'next week', row: { register: 'tasks', seq: 1, version: 1 } } } }, BASE);
  const step = p.groups[0]!.steps[0]!;
  assert.equal(step.kind === 'task' && step.due, null);
  assert.ok(toHTML([seg({ kind: 'next', parts: [{ title: 'Soon', parts: [{ text: 'Later', due: 'someday' }] }] })], BASE).includes('Later'));
});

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
    const ticks = [...app.matchAll(/<button aria-label="([^"]*)" aria-pressed/gu)].map((m) => m[1]!);
    if (name.startsWith('next')) assert.ok(ticks.length > 0 && ticks.every((l) => /^\S.*, done$/u.test(l)), `each tick is named by its task: ${ticks.join(' | ')}`);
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

test('A HOST THAT CAN DECIDE GETS BUTTONS for Agree, Change and Undo, and the rest of the tree is the same', () => {
  const acting = host({ decide: async () => true });
  const block = seg(CASES['decisions agreed, changed, replaced and decided in Work, past the fold']!);
  const app = tree(render(Block, { props: { block, opts: acting } }).body);
  const mirror = tree(toHTML([block], acting));
  assert.match(app, /<button class="pg-cap" data-pri type="button">Agree<\/button>/u);
  assert.match(app, /<button class="pg-cap pg-hc" data-sm type="button">Agree to the other 1<\/button>/u);
  assert.equal((app.match(/class="pg-undo"/gu) ?? []).length, 2, 'his own two answers can be taken back, and the one decided in Work cannot');
  /* THE MIRROR OFFERS NO WAY TO ANSWER, so the buttons and the line that holds them go, and the rest is the same. */
  const withoutWays = app
    .replace(/<button class="pg-cap pg-hc"[^>]*>[^<]*<\/button>/gu, '')
    .replace(/<button class="pg-undo" type="button">[^<]*<\/button>/gu, '')
    .replace(/<p class="pg-ca">(?:<button class="pg-cap"[^>]*>[^<]*<\/button>)+<\/p>/gu, '');
  assert.equal(withoutWays, mirror);
});

test('A READER WHO MAY NOT ANSWER IS OFFERED NO AGREE OR CHANGE, in either renderer', () => {
  const block = seg(CASES['decisions agreed, changed, replaced and decided in Work, past the fold']!);
  for (const drawn of [render(Block, { props: { block, opts: BASE } }).body, toHTML([block], BASE)]) {
    assert.doesNotMatch(drawn, /pg-ca|pg-undo|pg-hc/u);
    assert.doesNotMatch(drawn, />(?:Agree|Change)</u);
  }
});

test('DECISIONS COUNT WHAT IS LIVE: a replaced one is neither agreed nor left, and one decided in Work is agreed', () => {
  const p = decisionsPlan(CASES['decisions agreed, changed, replaced and decided in Work, past the fold']!, BASE);
  assert.deepEqual(
    [...p.shown, ...p.rest].map((d) => [d.n, d.state]),
    [
      [1, 'replaced'],
      [2, 'decided'],
      [3, 'agreed'],
      [4, 'change'],
      [5, null],
    ],
  );
  assert.deepEqual([p.agreed, p.change, p.left, p.more], [2, 1, 1, '3 more decisions']);
  assert.equal([...p.shown, ...p.rest].find((d) => d.n === 4)!.said, 'Print one <b>too</b>.');
});

test('THE ROAD IS TO SCALE: each stage as long as its days, today on it, a stage with no day drawn but never placed', () => {
  const p = stagesPlan(CASES['stages to scale, today on the road, a reading, a question and a stage with no day']!, BASE);
  assert.ok(p.road);
  assert.deepEqual(
    p.road.segs.map((s) => [s.name, s.flex, s.gap]),
    [
      ['Prototype', 20, 0],
      ['Beta', 51, 0],
    ],
  );
  assert.equal(p.road.now, '16.9%');
  assert.equal(p.road.over, true, 'today falls on the prototype, so it is a line through the bar');
  assert.deepEqual(
    p.road.ticks.map((t) => [t.label, t.cls]),
    [
      ['Today', 'now'],
      ['10 Dec', 'tight'],
      ['30 Jan', 'last'],
    ],
  );
  assert.deepEqual(
    p.road.months.map((m) => m.label),
    ['Nov', 'December', 'January'],
  );
  assert.deepEqual(
    p.stages.map((s) => [s.name, s.day, s.open]),
    [
      ['Prototype', 'Thu 10 Dec', true],
      ['Beta', 'Sat 30 Jan 2027', false],
      ['Somewhere', '', false],
    ],
  );
  const [chapter, finish, name] = p.stages[0]!.marks;
  assert.deepEqual([chapter?.type, name?.type], ['call', 'call']);
  assert.ok(finish?.type === 'num' && finish.chart.type === 'dots' && finish.reading === 'Now 4' && finish.met === false);
  assert.equal(finish.chart.dots.filter((d) => d.need).length, 6);
  const [load, readers] = p.stages[1]!.marks;
  assert.ok(load?.type === 'num' && load.target === '2 s or less' && load.stop === 'stop over 4 s' && load.chart.type === 'bullet');
  assert.ok(readers?.type === 'num' && readers.target === '200 of 1,000' && readers.stop === 'stop under 50' && readers.chart.type === 'bullet' && readers.chart.pass === '20%');
});

test('COSTS ARE RANGES ON ONE SCALE, a bound figure read through the host and one the same at both ends said as about', () => {
  const p = costsPlan(CASES['costs bound and typed, with the whole against the last plan']!, { ...BASE, resolve: () => '€250' });
  assert.equal(p.scale, 'scale to €400');
  assert.deepEqual(
    p.rows.map((c) => [c.label, c.value, c.low, c.width]),
    [
      ['Build', '€100 to €400', '25%', '75%'],
      ['Run', 'About €250', '62.5%', '0.6%'],
    ],
  );
  assert.deepEqual(
    p.whole?.rows.map((c) => [c.sub, c.value, c.was]),
    [
      ['this plan', '€300 to €900', false],
      ['earlier', '€500 to €1,400', true],
    ],
  );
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
  const parts = (n: number) => Array.from({ length: n }, (_, i) => ({ picture: pic(String(i % 10)) }));
  assert.deepEqual([shotsPlan(parts(5), 'phone', null, BASE).shown.length, shotsPlan(parts(5), 'phone', null, BASE).rest.length], [5, 0]);
  const six = shotsPlan(parts(6), 'phone', null, BASE);
  assert.deepEqual([six.shown.length, six.rest.length, six.more], [4, 2, '2 more']);
  assert.equal(shotsPlan(parts(3), 'wide', null, BASE).rest.length, 0);
  assert.equal(shotsPlan(parts(4), 'wide', null, BASE).rest.length, 2);
});

test('an area folds its lines past three, or past two under a line that says what it is, and its pictures take their own ratio', () => {
  const area = shippedPlan(CASES['an area beside its pair, shots under it, proof and its asks']!, host());
  assert.deepEqual([area.shown.length, area.rest.length, area.more], [3, 2, '2 more changes']);
  assert.equal(area.side, true);
  assert.equal(area.shots?.shown[0]?.ratio, '390/844');
  assert.equal(area.at?.text, 'example.com/search');
  assert.equal(area.at?.link?.href, 'https://example.com/search/');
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
  assert.deepEqual(openAsks(CASES['an area beside its pair, shots under it, proof and its asks']!), ['plan#1']);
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

test('A FILLED GLYPH IS FILLED IN BOTH RENDERERS, the app\'s recap glyph painted as the mirror paints it', async () => {
  const { default: Glyph } = (await import(new URL('../svelte/recap/Glyph.svelte', import.meta.url).href)) as { default: Component<{ name: string; opts?: RenderOptions }> };
  /* A HOST THAT FETCHES THE LIBRARY AS IT DRAWS, so a library name it has not learnt yet is still drawn by `icon`. */
  const { libraryLater } = await import('./glyphs/library.ts');
  libraryLater();
  const opts: RenderOptions = { ...BASE, icon: () => 'M4 4h16v16H4z' };
  for (const [name, filled] of [['tbf-star', true], ['check', false]] as const) {
    const app = render(Glyph, { props: { name, opts } }).body;
    assert.equal(/<path[^>]*fill="currentColor"[^>]*stroke="none"/u.test(app), filled, `${name}: ${app}`);
  }
  const mirror = toHTML([seg({ kind: 'lede', body: 'A filled :tbf-star: mark.' })], opts);
  const drawn = render(Block, { props: { block: seg({ kind: 'lede', body: 'A filled :tbf-star: mark.' }), opts } }).body;
  assert.equal(tree(drawn), tree(mirror));
});

test('A SPAN OF CENTURIES DRAWS AT ONCE, its months not marked one by one', () => {
  const started = Date.now();
  const dates = datesPlan({ kind: 'dates', parts: [{ on: '1026-01-01', text: 'Long ago' }, { on: '9026-01-01', text: 'Far off' }] }, BASE);
  assert.ok(dates.marks.length <= 2, String(dates.marks.length));
  const road = stagesPlan({ kind: 'stages', parts: [{ name: 'Now', on: '2026-12-20', marks: [] }, { name: 'Later', on: '9026-01-01', marks: [] }] }, BASE);
  assert.ok((road.road?.months.length ?? 0) <= 1, String(road.road?.months.length));
  assert.ok(Date.now() - started < 1000);
  const year = stagesPlan({ kind: 'stages', parts: [{ name: 'Now', on: '2026-12-20', marks: [] }, { name: 'Later', on: '2027-12-20', marks: [] }] }, BASE);
  assert.ok((year.road?.months.length ?? 0) >= 12, 'a year still names its months');
});

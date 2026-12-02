/**
 * THE CONVERSATIONS CONTRACT, READ (`convo-shape.ts`): an answer in the contract's shape reads whole, an answer that
 * moved a little still draws what it holds and never throws, and today's reads stand in for a record without the
 * methods, marked thin and saying nothing they were not told.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { LiveRun, Thread } from '../record/instruct.ts';
import { boardFromToday, boardOf, conversationFromToday, conversationOf, relayOf, sessionOf } from './convo-shape.ts';

const NOW = Date.parse('2026-09-03T12:00:00Z');

const session = {
  run: 'S12',
  name: 'Kiln',
  project: { id: 'things#1', name: 'Kiln', mark: 'K', hue: 30 },
  state: 'working',
  word: 'Working',
  now: 'Writing the glaze notes',
  lastAsk: { at: '2026-09-03T11:40:00Z', text: 'Write up the glaze tests' },
  model: 'claude-opus-4-5',
  asks: 4,
  steps: 120,
  builders: 2,
  tokens: 1_200_000,
  compactions: 1,
  lastAt: '2026-09-03T11:58:00Z',
  where: { host: 'Studio Mac', cwd: '/work/kiln' },
  asking: null,
};

test('a session in the contract shape reads whole', () => {
  const s = sessionOf(session);
  assert.ok(s);
  assert.equal(s.run, 'S12');
  assert.equal(s.project?.name, 'Kiln');
  assert.equal(s.state, 'working');
  assert.equal(s.tokens, 1_200_000);
  assert.equal(s.where.host, 'Studio Mac');
  assert.equal(s.lastAsk?.text, 'Write up the glaze tests');
});

test('a session with no run is no session, and an unknown state reads as ready', () => {
  assert.equal(sessionOf({ ...session, run: '' }), null);
  assert.equal(sessionOf(null), null);
  assert.equal(sessionOf({ ...session, state: 'dancing' })?.state, 'ready');
  assert.equal(sessionOf({ ...session, steps: -3, tokens: 'many' })?.steps, null);
});

test('a question waiting keeps its options, with the label standing in for a missing value', () => {
  const s = sessionOf({ ...session, asking: { id: 'IN4', q: 'Ship it?', effect: 'It merges and deploys.', options: [{ label: 'Yes', value: 'yes' }, { label: 'No' }, { value: 'x' }] } });
  assert.deepEqual(s?.asking?.options, [
    { label: 'Yes', value: 'yes' },
    { label: 'No', value: 'No' },
  ]);
});

test('a relay keeps its delivery times, and `true` for a step with no time is an empty time', () => {
  const r = relayOf({ id: 'R1', from: { run: 'S1', name: 'Kiln' }, to: { run: 'S2', name: 'Portage' }, kind: 'handover', at: '2026-09-03T10:00:00Z', text: 'Over to you', delivered: '2026-09-03T10:00:05Z', read: true, answered: null });
  assert.equal(r?.delivered, '2026-09-03T10:00:05Z');
  assert.equal(r?.read, '');
  assert.equal(r?.answered, null);
  assert.equal(relayOf({ from: { run: 'S1' } }), null);
});

test('the board reads its sessions, lanes and relay, and drops what is not one', () => {
  const b = boardOf({
    today: { since: '2026-09-03T07:00:00Z', asks: 9, steps: 900, sessions: 2, builders: 3, tokens: 2_000_000 },
    sessions: [session, { nope: true }],
    lanes: [{ run: 'S12', spans: [['2026-09-03T08:00:00Z', '2026-09-03T09:00:00Z', 'working'], ['bad']], asks: ['2026-09-03T08:00:00Z', 'x'], compactions: [], handovers: [] }],
    relay: [],
  });
  assert.ok(b);
  assert.equal(b.thin, false);
  assert.equal(b.sessions.length, 1);
  assert.equal(b.lanes[0]?.spans.length, 1);
  assert.equal(b.lanes[0]?.asks.length, 1);
  assert.equal(b.today.steps, 900);
  assert.equal(boardOf({ today: {} }), null);
});

test('a conversation reads its turns oldest first, its cards and markers, and a page card keeps its own kind', () => {
  const c = conversationOf({
    session,
    turns: [
      { n: 2, at: '2026-09-03T11:00:00Z', ask: { text: 'Second', at: '2026-09-03T11:00:00Z', images: [] }, more: [], work: null, answer: null, cards: [], markers: [] },
      {
        n: 1,
        at: '2026-09-03T09:00:00Z',
        ask: { text: 'First', at: '2026-09-03T09:00:00Z', images: [{ sha: 'abc' }] },
        more: [{ text: 'And this', at: '2026-09-03T09:01:00Z' }],
        work: { mins: 9, steps: 51, files: 1, failed: 2, groups: [{ label: 'Read', count: 20, failed: 0 }], builders: [{ name: 'Glaze check', at: '2026-09-03T09:02:00Z', mins: 4, steps: 30, report: 'All good' }] },
        answer: { at: '2026-09-03T09:10:00Z', text: 'Done.' },
        cards: [{ kind: 'page', slug: 'glaze-notes', title: 'Glaze notes', kind2: 'x', version: 2 }, { kind: 'deploy', what: 'Site', at: null, ok: true }, { kind: 'mystery' }],
        markers: [{ kind: 'compact', at: '2026-09-03T09:05:00Z', text: '' }, { kind: 'odd' }],
      },
    ],
    sheet: { now: 'Writing', waits: 1, plan: [{ text: 'Test', done: true }], changed: ['3 files'], pages: [], tasks: [], builders: [], relay: [], size: { tokens: 5, compactions: 1 } },
  });
  assert.ok(c);
  assert.deepEqual(c.turns.map((t) => t.ask.text), ['First', 'Second']);
  assert.equal(c.turns[0]?.ask.images[0]?.mime, 'image/png');
  assert.equal(c.turns[0]?.cards.length, 2);
  assert.equal(c.turns[0]?.cards[0]?.kind === 'page' && c.turns[0].cards[0].pageKind, 'Page');
  assert.equal(c.turns[0]?.markers.length, 1);
  assert.equal(c.sheet.plan[0]?.done, true);
  assert.equal(conversationOf({ turns: [] }), null);
});

const run = (over: Partial<LiveRun> = {}): LiveRun => ({
  run: 'S7',
  name: 'Claude Code in Kiln',
  agent: 'claude',
  machine: 'Studio Mac',
  project: 'things#1',
  repo: null,
  worktree: null,
  branch: null,
  doing: 'Checking the kiln log',
  state: 'working',
  instruction: null,
  task: null,
  stopped: null,
  helpers: [],
  parent: null,
  for_s: 600,
  heard_s: 20,
  quiet_s: 20,
  reach: 'hooks',
  ...over,
});

const word = (over: Partial<Thread> = {}): Thread => ({
  id: 'IN4',
  said: 'Check the kiln log',
  kind: 'tell',
  when: 'now',
  to: 'run',
  to_run: 'S7',
  to_agent: null,
  project: 'things#1',
  task: null,
  state: 'done',
  seen_by: 'S7',
  seen_how: 'prompt',
  seen_at: '2026-09-03T11:00:10Z',
  taken_by: 'S7',
  taken_at: '2026-09-03T11:00:10Z',
  reply: 'The log is clean.',
  replied_at: '2026-09-03T11:05:00Z',
  expires_at: null,
  at: '2026-09-03T11:00:00Z',
  updated_at: '2026-09-03T11:05:00Z',
  seen: [],
  receipts: null,
  ...over,
});

const projects = new Map([['things#1', { key: 'things#1', name: 'Kiln', hue: 30 }]]);

test('today stands in for the board: one session a lead run, thin, with nothing counted it was not told', () => {
  const b = boardFromToday([run(), run({ run: 'S8', parent: 'S7' }), run({ run: 'S9', state: 'ended' })], [word()], projects, NOW, '2026-09-03T00:00:00Z');
  assert.equal(b.thin, true);
  assert.deepEqual(b.sessions.map((s) => s.run), ['S7']);
  assert.equal(b.sessions[0]?.name, 'Kiln');
  assert.equal(b.sessions[0]?.state, 'working');
  assert.equal(b.sessions[0]?.lastAsk?.text, 'Check the kiln log');
  assert.equal(b.sessions[0]?.steps, null);
  assert.equal(b.today.asks, 1);
  assert.equal(b.today.steps, null);
  assert.deepEqual(b.lanes, []);
});

test('a thread waiting on him puts its session under Needs you, with the question on one line', () => {
  const b = boardFromToday([run({ state: 'waiting' })], [word({ state: 'needs_you', replies: [{ said: 'The log has two gaps. Should I fill them from the backup?', state: 'needs_you', at: '2026-09-03T11:05:00Z' }] })], projects, NOW, null);
  const s = b.sessions[0]!;
  assert.equal(s.state, 'needs_you');
  assert.equal(s.asking?.id, 'IN4');
  assert.match(s.asking?.q ?? '', /Should I fill them/);
  assert.deepEqual(s.asking?.options.map((o) => o.label), ['Yes', 'No']);
});

test('a stopped run reads as stopped, and a paused one says so', () => {
  const b = boardFromToday([run({ stopped: 'pause', state: 'waiting' })], [], projects, NOW, null);
  assert.equal(b.sessions[0]?.state, 'stopped');
  assert.equal(b.sessions[0]?.word, 'Paused');
});

test('today stands in for a conversation: his words from BrainDog as asks, each with its answer, marked thin', () => {
  const c = conversationFromToday('S7', run(), [word(), word({ id: 'IN5', said: 'Now the glaze', at: '2026-09-03T11:30:00Z', state: 'working', reply: null, replied_at: null })], projects, NOW);
  assert.ok(c);
  assert.equal(c.thin, true);
  assert.deepEqual(c.turns.map((t) => t.ask.text), ['Check the kiln log', 'Now the glaze']);
  assert.equal(c.turns[0]?.answer?.text, 'The log is clean.');
  assert.equal(c.turns[1]?.answer, null);
  assert.equal(c.turns[0]?.told, 'IN4');
});

test('a run nobody told anything and nobody can see is no conversation', () => {
  assert.equal(conversationFromToday('S99', null, [word()], projects, NOW), null);
  const ended = conversationFromToday('S7', null, [word()], projects, NOW);
  assert.equal(ended?.session.state, 'ended');
  assert.equal(ended?.session.name, 'Kiln');
});

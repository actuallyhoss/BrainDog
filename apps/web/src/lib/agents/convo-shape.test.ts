/**
 * THE CONVERSATIONS CONTRACT, READ (`convo-shape.ts`): an answer in the contract's shape reads whole, an answer that
 * moved a little still draws what it holds and never throws, and today's reads stand in for a record without the
 * methods, marked thin and saying nothing they were not told.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { LiveRun, Thread } from '../record/instruct.ts';
import { boardFromToday, boardOf, conversationFromToday, conversationOf, hostName, relayOf, restartSaid, runNameOf, sessionOf } from './convo-shape.ts';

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

test('what a session left to check reads by kind with its time, his mark as a time, and anything else is dropped', () => {
  const s = sessionOf({
    ...session,
    state: 'check',
    left: [
      { kind: 'deploy', what: 'Ship the docs', at: '2026-09-03T11:07:00Z', ok: false },
      { kind: 'draft', where: 'Slack', to: null, at: '2026-09-03T11:08:00Z' },
      { kind: 'page', slug: 'week-one', title: 'Week one', type: 'recap', version: 2, at: '2026-09-03T11:09:00Z' },
      { kind: 'page', title: 'No time' },
      { kind: 'shot', caption: 'Not a thing to check', at: '2026-09-03T11:10:00Z' },
      'nonsense',
    ],
    checked: '2026-09-03T11:07:00Z',
  });
  assert.deepEqual(s?.left, [
    { kind: 'deploy', what: 'Ship the docs', ok: false, at: '2026-09-03T11:07:00Z' },
    { kind: 'draft', where: 'Slack', to: '', at: '2026-09-03T11:08:00Z' },
    { kind: 'page', title: 'Week one', slug: 'week-one', pageKind: 'Recap', at: '2026-09-03T11:09:00Z' },
  ]);
  assert.equal(s?.checked, '2026-09-03T11:07:00Z');
  const older = sessionOf(session);
  assert.deepEqual([older?.left, older?.checked], [[], null], 'a record that says neither leaves nothing to check');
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
  assert.deepEqual(c.turns.map((t) => t.ask?.text), ['First', 'Second']);
  assert.equal(c.turns[0]?.ask?.images[0]?.mime, 'image/png');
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

test('sessions that share a name are told apart: by profile where it differs, else a number by age, never a clock time', () => {
  const opened = (iso: string) => (NOW - Date.parse(iso)) / 1000;
  const inFolder = (over: Partial<LiveRun>) => run({ project: null, cwd: '/work', ...over });
  const bySeat = boardFromToday([inFolder({ run: 'S1', seat: 'north', for_s: 900 }), inFolder({ run: 'S2', seat: 'south', for_s: 800 }), run({ run: 'S3' })], [], projects, NOW, null);
  assert.deepEqual(bySeat.sessions.map((s) => s.name), ['work (as north)', 'work (as south)', 'Kiln']);
  /* THE ONE OPENED FIRST KEEPS THE PLAIN NAME, whichever order the record lists them in. */
  const byAge = boardFromToday([inFolder({ run: 'S2', for_s: opened('2026-09-03T10:30:00Z') }), inFolder({ run: 'S1', for_s: opened('2026-09-03T09:00:00Z') })], [], projects, NOW, null);
  assert.deepEqual(byAge.sessions.map((s) => [s.run, s.name]), [['S1', 'work'], ['S2', 'work 2']]);
  /* TWO MACHINES TELL THEM APART BY WHAT THEY ARE, never by the host names they gave themselves. */
  const byMachine = boardFromToday([inFolder({ run: 'S1', machine: 'Maras-MacBook-Pro.local' }), inFolder({ run: 'S2', machine: 'DESKTOP-7KQ2M9R' })], [], projects, NOW, null);
  assert.deepEqual(byMachine.sessions.map((s) => s.name).sort(), ['work (MacBook Pro)', 'work (Windows PC)']);
  const same = { ...session, project: null, name: 'Notes', where: { host: 'Studio Mac', cwd: '/work' } };
  const b = boardOf({ today: {}, sessions: [{ ...same, run: 'S1' }, { ...same, run: 'S2' }], lanes: [], relay: [{ id: 'R1', from: { run: 'S2', name: 'Notes' }, to: { run: 'S1', name: 'Notes' }, kind: 'told', at: '2026-09-03T11:00:00Z', text: 'Over to you' }] });
  assert.deepEqual(b?.sessions.map((s) => s.name), ['Notes', 'Notes 2']);
  assert.deepEqual([b?.relay[0]?.from.name, b?.relay[0]?.to?.name], ['Notes 2', 'Notes']);
});

test('a fallback session wears the time it last moved, by the record, never the moment of the read', () => {
  /* HEARD A SECOND AGO, LAST CALL TWO HOURS AGO: the row says two hours ago, as its "Silent for 2 h" does. */
  const quiet = boardFromToday([run({ state: 'waiting', heard_s: 1, quiet_s: 7200 })], [], projects, NOW, null).sessions[0]!;
  assert.equal(quiet.lastAt, '2026-09-03T10:00:00.000Z');
  /* ITS DOING WRITTEN LATER THAN ITS LAST CALL SAYS SO; HIS LAST WORD TO IT, ANSWERED LATER STILL, WINS. */
  assert.equal(boardFromToday([run({ state: 'waiting', heard_s: 1, quiet_s: 7200, doing_at: '2026-09-03T11:00:00Z' })], [], projects, NOW, null).sessions[0]?.lastAt, '2026-09-03T11:00:00.000Z');
  assert.equal(boardFromToday([run({ state: 'waiting', heard_s: 1, quiet_s: 7200 })], [word()], projects, NOW, null).sessions[0]?.lastAt, '2026-09-03T11:05:00.000Z');
  /* NOTHING SAYS: no time rather than the device's clock. */
  const none = run({ state: 'waiting', heard_s: 1 });
  delete none.quiet_s;
  assert.equal(boardFromToday([none], [], projects, NOW, null).sessions[0]?.lastAt, null);
});

test('a machine is named as people name it: its kind from the name it gave itself, a name a person gave it as written', () => {
  assert.equal(hostName('Maras-MacBook-Pro.local'), 'MacBook Pro');
  assert.equal(hostName('DESKTOP-7KQ2M9R'), 'Windows PC');
  assert.equal(hostName('Studio Mac'), 'Studio Mac');
  assert.equal(hostName(null), null);
  /* TWO OF ONE KIND KEEP THE WORDS THEIR OWNERS GAVE THEM. */
  const among = ['Maras-MacBook-Pro.local', 'Kiln-MacBook-Pro.local'];
  assert.deepEqual(among.map((h) => hostName(h, among)), ['Maras MacBook Pro', 'Kiln MacBook Pro']);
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
  assert.deepEqual(c.turns.map((t) => t.ask?.text), ['Check the kiln log', 'Now the glaze']);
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

test('the record’s conversation reads whole: a turn before his first ask, steps by name, his own messages until answered', () => {
  const you = (id: string, at: string, read: string | null, answered: string | null) => ({
    id,
    from: { run: null, name: 'You' },
    to: { run: 'S12', name: 'Kiln' },
    kind: 'told',
    at,
    text: 'Use the slow cool',
    delivered: at,
    read,
    answered,
  });
  const c = conversationOf({
    session: { ...session, name: null, asking: { id: null, q: 'Fire again tonight?', effect: null, options: [{ label: 'Yes', value: 'Yes' }] } },
    total: 41,
    turns: [
      {
        n: 40,
        at: '2026-09-03T09:00:00Z',
        ask: null,
        more: [],
        work: { mins: 4, steps: 3, files: 0, failed: 0, groups: [{ key: 'run', label: 'Ran', count: 3, failed: 1, items: ['pnpm test', 'pnpm test (failed)'], more: 1 }], builders: [{ id: 'a1', name: 'Glaze builder', at: '2026-09-03T09:01:00Z', mins: 2, steps: 9, tokens: 400, report: null, state: 'running' }] },
        answer: { at: '2026-09-03T09:05:00Z', text: 'Done.' },
        cards: [
          { kind: 'shot', sha: null, caption: 'Kiln log', at: '2026-09-03T09:02:00Z' },
          { kind: 'page', slug: null, title: 'Glaze notes', type: 'recap', version: 1, at: '2026-09-03T09:03:00Z' },
          { kind: 'asks', id: null, q: 'Fire again tonight?', at: '2026-09-03T09:04:00Z' },
          { kind: 'relay', relay: you('IN8', '2026-09-03T09:04:30Z', '2026-09-03T09:04:40Z', null), at: '2026-09-03T09:04:30Z' },
        ],
        markers: [
          { kind: 'model', at: '2026-09-03T09:00:30Z', text: 'Model changed to Opus.' },
          { kind: 'error', at: '2026-09-03T09:04:50Z', text: 'The turn stopped on an error.' },
          { kind: 'end', at: '2026-09-03T09:06:00Z', text: 'The session ended.' },
        ],
      },
      {
        n: 41,
        at: '2026-09-03T10:00:00Z',
        ask: { text: 'Again', at: '2026-09-03T10:00:00Z', images: [], pictures: 2 },
        more: [],
        work: { mins: 0, steps: 0, files: 0, failed: 0, groups: [], builders: [] },
        answer: null,
        cards: [{ kind: 'relay', relay: you('IN9', '2026-09-03T10:01:00Z', null, null), at: '2026-09-03T10:01:00Z' }],
        markers: [],
      },
    ],
    sheet: { now: 'At work.', waits: 'Fire again tonight?', plan: [], changed: [], pages: [{ slug: null, title: 'Glaze notes', kind: 'recap', version: 1 }], tasks: [{ id: 'tasks#4', title: null, state: null }], builders: [], relay: [], size: { tokens: null, compactions: 0 } },
  });
  assert.ok(c);
  assert.equal(c.total, 41);
  assert.equal(c.session.name, 'Kiln', 'a session with no name of its own is its project’s');
  assert.deepEqual(c.session.asking, { id: '', q: 'Fire again tonight?', effect: '', options: [{ label: 'Yes', value: 'Yes' }] });
  const [first, second] = c.turns;
  assert.equal(first?.ask, null);
  assert.deepEqual(first?.work?.groups[0], { key: 'run', label: 'Ran', count: 3, failed: 1, items: ['pnpm test', 'pnpm test (failed)'], more: 1 });
  assert.equal(first?.work?.builders[0]?.state, 'running');
  assert.deepEqual(
    first?.cards.map((x) => x.kind),
    ['shot', 'page', 'asks'],
    'his message read at 09:04:40 was answered at 09:05, so it is not a card of its own',
  );
  assert.deepEqual(first?.cards[0], { kind: 'shot', sha: null, caption: 'Kiln log' });
  assert.deepEqual(first?.cards[1], { kind: 'page', slug: null, title: 'Glaze notes', pageKind: 'Recap', version: 1 });
  assert.deepEqual(first?.cards[2], { kind: 'asks', id: '', q: 'Fire again tonight?' });
  assert.deepEqual(first?.markers.map((m) => m.kind), ['model', 'error', 'end']);
  assert.equal(second?.ask?.pictures, 2);
  assert.equal(second?.cards[0]?.kind === 'relay' && second.cards[0].relay.from.run, null, 'his own message keeps no run and says You');
  assert.equal(c.sheet.waits, 1);
  assert.deepEqual(c.sheet.pages, [{ slug: null, title: 'Glaze notes', kind: 'Recap', version: 1 }]);
  assert.deepEqual(c.sheet.tasks, [{ id: 'tasks#4', title: 'A task', state: '' }]);
});

test('his message stops being a card once it is answered, on the thread or by the next answer after it was read', () => {
  const turnAt = (n: number, at: string, answer: string | null, cards: unknown[] = []) => ({ n, at, ask: { text: 'x', at, images: [] }, more: [], work: null, answer: answer ? { at: answer, text: 'ok' } : null, cards, markers: [] });
  const relay = (id: string, read: string | null, answered: string | null) => ({ kind: 'relay', relay: { id, from: { run: null, name: 'You' }, to: { run: 'S12', name: 'Kiln' }, kind: 'told', at: '2026-09-03T09:10:00Z', text: 'Go', delivered: '2026-09-03T09:10:00Z', read, answered } });
  const c = conversationOf({
    session,
    turns: [
      turnAt(1, '2026-09-03T09:00:00Z', '2026-09-03T09:05:00Z', [relay('IN1', null, '2026-09-03T09:11:00Z'), relay('IN2', '2026-09-03T09:10:30Z', null), relay('IN3', null, null)]),
      turnAt(2, '2026-09-03T09:11:00Z', '2026-09-03T09:20:00Z'),
    ],
    sheet: {},
  });
  assert.deepEqual(
    c?.turns[0]?.cards.map((x) => (x.kind === 'relay' ? x.relay.id : x.kind)),
    [],
    'answered on the thread, answered after it was read, and delivered with an answer after it are all asks now',
  );
  const open = conversationOf({ session, turns: [turnAt(1, '2026-09-03T09:00:00Z', '2026-09-03T09:05:00Z', [relay('IN4', '2026-09-03T09:10:30Z', null)])], sheet: {} });
  assert.deepEqual(open?.turns[0]?.cards.map((x) => (x.kind === 'relay' ? x.relay.id : x.kind)), ['IN4'], 'read and not answered yet: still on its way');
});

test('A MESSAGE TO A SESSION THAT WAS NOT THERE SAYS HOW IT STANDS, and a shape it does not know is dropped', () => {
  const base = { id: 'IN9', from: { run: null, name: 'You' }, to: { run: 'S2', name: 'Portage' }, kind: 'told', at: '2026-09-03T10:00:00Z', text: 'Made-up note', delivered: null, read: null, answered: null };
  assert.deepEqual(relayOf({ ...base, restart: { state: 'held', at: null, text: 'Held until the MacBook wakes' } })?.restart, { state: 'held', at: null, text: 'Held until the MacBook wakes' });
  assert.equal(relayOf({ ...base, restart: { state: 'asleep', text: 'x' } })?.restart, null);
  assert.equal(relayOf(base)?.restart, null);
  assert.equal(restartSaid({ state: 'started', at: '2026-09-03T10:02:00Z', text: 'Started it again' }, () => '10:02'), 'Started it again 10:02');
});

test('A RUN WITH NO PROJECT IS NAMED BY A SHORT TITLE, else by its folder, never by a home folder', () => {
  assert.equal(runNameOf('Claude on MacBook 2', '/Users/someone'), 'Claude on MacBook 2');
  assert.equal(runNameOf('Refining the plan page: new plan, checks and the rest', '/Users/someone/Developer/kite-wars'), 'kite-wars');
  assert.equal(runNameOf('Refining the plan page: new plan, checks and the rest', 'C:\\Users\\someone\\code\\kite'), 'kite');
  assert.equal(runNameOf('Refining the plan page: new plan, checks and the rest', '/Users/someone'), 'Refining the plan page: new plan, checks and the rest');
  assert.equal(runNameOf(null, '/home/someone/'), 'A session');
  assert.equal(sessionOf({ run: 'S4', name: 'A long title the client wrote for the work it did', where: { cwd: '/srv/kite' } })?.name, 'kite');
  assert.equal(sessionOf({ run: 'S4', name: 'A long title the client wrote for the work it did', project: { id: 'projects#1', name: 'Kite' } })?.name, 'Kite');
});

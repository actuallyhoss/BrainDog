/**
 * A plan's own kinds (`plan.ts`): every fault named, a decision kept under its number, and what changed between two
 * versions as the frame says it.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { pageChanges, pairBlocks, planAgainst, planFaults, planTexts } from './plan.ts';

const READ = { source: 'the price list', read_at: '2026-12-01' };
const decision = (n: number, call: string, extra: Record<string, unknown> = {}) => ({ n, call, says: 'Do it this way.', why: 'It is cheaper.', unless: 'It costs more later.', ...extra });
const stage = (name: string, on: string, extra: Record<string, unknown> = {}) => ({ name, on, marks: [{ text: 'Testers who finish', pass: 6, of: 10 }], ...extra });

test('a right block of each kind says no fault', () => {
  const right = [
    { kind: 'decisions', parts: [decision(1, 'Web first'), decision(2, 'One price', { ask: 'SG3', replaces: 1 })], show: 2 },
    { kind: 'stages', parts: [stage('Prototype', '2026-12-20', { state: 'running', marks: [{ text: 'You like it' }, { text: 'Load time', pass: 200, aim: 'less', unit: 'ms', stop: 400, reading: '{{runs-working}}' }] }), stage('Beta', '2027-01-30')], body: 'Every stage waits for the one before.' },
    { kind: 'costs', parts: [{ label: 'Prototype', low: 100, high: 400, on: '2026-12-20' }], whole: { label: 'All of it', low: 100, high: 400, was: { label: 'Last plan', low: 300, high: 900 } }, basis: READ, currency: 'USD' },
    { kind: 'risks', parts: [{ text: 'Nobody comes back', sign: 'Day two is empty', then: 'Stop and rethink.' }] },
    { kind: 'leftout', parts: ['A phone app', { text: 'Accounts', why: 'A link is enough to start.' }] },
    { kind: 'unknowns', parts: [{ text: 'Which price?', ask: 'SG4', by: '2027-01-10' }] },
    { kind: 'carried', parts: [{ how: 'moved', was: 'Beta in January', now: 'Beta in February', jump: 'road' }, { how: 'dropped', was: 'A desktop build' }, { how: 'added', now: 'A test with friends' }], also: ['The name'] },
  ];
  for (const b of right) assert.deepEqual(planFaults(b), [], String(b.kind));
});

test('every fault of a block is named at once', () => {
  const faults = planFaults({ kind: 'decisions', parts: [{ n: 1, call: 'A' }, { n: 1, call: 'B', says: 'x', why: 'y', unless: 'z', ask: 'tasks#1' }] });
  const at = faults.map((f) => f.at);
  for (const want of ['parts[0].says', 'parts[0].why', 'parts[0].unless', 'parts[1].n', 'parts[1].ask']) assert.ok(at.includes(want), want);
});

test('a stage passes on at least one measured mark, in the order of its days', () => {
  const none = planFaults({ kind: 'stages', parts: [{ name: 'A', on: '2026-12-20', marks: [] }] });
  assert.ok(none.some((f) => /passes on nothing/u.test(f.fix)));
  const calls = planFaults({ kind: 'stages', parts: [{ name: 'A', on: '2026-12-20', marks: ['You like it'] }] });
  assert.ok(calls.some((f) => /at least one measured mark/u.test(f.fix)));
  const order = planFaults({ kind: 'stages', parts: [stage('A', '2027-01-20'), stage('B', '2026-12-20')] });
  assert.ok(order.some((f) => f.at === 'parts[1].on'));
  const stop = planFaults({ kind: 'stages', parts: [stage('A', '2026-12-20', { marks: [{ text: 'x', pass: 5, stop: 9 }] })] });
  assert.ok(stop.some((f) => f.at === 'parts[0].marks[0].stop'));
});

test('a reading and a cost are bound or say where and when they were read', () => {
  const typed = planFaults({ kind: 'stages', parts: [stage('A', '2026-12-20', { marks: [{ text: 'x', pass: 5, reading: 3 }] })] });
  assert.ok(typed.some((f) => f.at === 'parts[0].marks[0].reading' && /nothing behind it/u.test(f.fix)));
  assert.deepEqual(planFaults({ kind: 'stages', parts: [stage('A', '2026-12-20', { marks: [{ text: 'x', pass: 5, reading: 3, ...READ }] })] }), []);
  const bare = planFaults({ kind: 'costs', parts: [{ label: 'A', low: 1, high: 2 }] });
  assert.deepEqual(bare.map((f) => f.at), ['parts[0].low', 'parts[0].high']);
  assert.deepEqual(planFaults({ kind: 'costs', parts: [{ label: 'A', low: '{{runs-working}}', high: 2, ...READ }] }), []);
  assert.deepEqual(planTexts({ kind: 'costs', parts: [{ label: 'A', low: '{{runs-working}}', high: 2 }] }), ['{{runs-working}}']);
});

test('a decision is superseded, never edited or dropped', () => {
  const live = [{ kind: 'decisions', parts: [decision(1, 'Web first'), decision(2, 'One price')] }];
  assert.deepEqual(planAgainst(live, live), []);
  const edited = planAgainst(live, [{ kind: 'decisions', parts: [decision(1, 'Phone first'), decision(2, 'One price')] }]);
  assert.equal(edited.length, 1);
  assert.match(edited[0]!.fix, /decision 1 says call differently.*write the new one as 3, with replaces: 1/u);
  const dropped = planAgainst(live, [{ kind: 'decisions', parts: [decision(2, 'One price')] }]);
  assert.match(dropped[0]!.fix, /decision 1 is on the live page and not in this one/u);
  assert.deepEqual(planAgainst(live, [{ kind: 'decisions', parts: [decision(2, 'One price'), decision(3, 'Phone first', { replaces: 1 })] }]), []);
});

test('what changed between two versions: blocks, decisions and stages moved', () => {
  const v1 = [
    { kind: 'lede', body: 'One.' },
    { kind: 'decisions', heading: 'Decisions', parts: [decision(1, 'Web first')] },
    { kind: 'stages', heading: 'The road', parts: [stage('Prototype', '2026-12-20'), stage('Beta', '2027-01-30')] },
    { kind: 'risks', heading: 'How it fails', parts: [{ text: 'a', sign: 'b', then: 'c' }] },
  ];
  const v2 = [
    { kind: 'lede', body: 'One.' },
    { kind: 'decisions', heading: 'Decisions', parts: [decision(2, 'Phone first', { replaces: 1 })] },
    { kind: 'stages', heading: 'The road', parts: [stage('Prototype', '2027-01-05'), stage('Launch', '2027-03-01')] },
    { kind: 'leftout', heading: 'Left out', parts: ['Accounts'] },
  ];
  const said = pageChanges(v1, v2).map((c) => `${c.how} ${c.on} ${'label' in c ? c.label : ''}`);
  assert.deepEqual(said, [
    'added decision Phone first',
    'moved stage Prototype',
    'added stage Launch',
    'dropped stage Beta',
    'dropped block How it fails',
    'added block Left out',
  ]);
  const pairs = pairBlocks(v1, v2);
  assert.deepEqual(
    pairs.map((p) => [p.id, p.before !== null, p.after !== null, p.same]),
    [
      ['lede:', true, true, true],
      ['decisions:decisions', true, true, false],
      ['stages:the road', true, true, false],
      ['risks:how it fails', true, false, false],
      ['leftout:left out', false, true, false],
    ],
  );
});

test('two stages with one key, and a decision number used twice, are refused when written and drawn when kept', () => {
  const twice = planFaults({ kind: 'stages', parts: [stage('Alpha', '2026-12-20', { key: 'beta' }), stage('Beta', '2027-01-20', { key: 'beta' }), stage('Gamma', '2027-02-20', { key: 'Not A Key' })] });
  assert.deepEqual(twice.map((f) => f.at), ['parts[1].key', 'parts[2].key']);
  assert.match(twice[0]?.fix ?? '', /another stage's key too/u);
  assert.match(twice[1]?.fix ?? '', /this stage's own key/u);
  assert.ok(!twice.some((f) => /key of the block it opens/u.test(f.fix)), 'a stage key is no block key');
  /* A KEPT PAGE THAT HOLDS ONE IS READ: its places are made its own when it is drawn. */
  assert.deepEqual(planFaults({ kind: 'stages', parts: [stage('Alpha', '2026-12-20', { key: 'beta' }), stage('Beta', '2027-01-20', { key: 'beta' })] }, false), []);
  assert.deepEqual(planFaults({ kind: 'decisions', parts: [decision(1, 'A'), decision(1, 'B')] }, false), []);
  assert.equal(planFaults({ kind: 'decisions', parts: [decision(1, 'A'), decision(1, 'B')] })[0]?.at, 'parts[1].n');
});

test('a plan moment says its zone, and its days are ones the calendar has', () => {
  const mark = (read_at: string) => planFaults({ kind: 'stages', parts: [stage('Alpha', '2026-12-20', { marks: [{ text: 'Testers', pass: 6, reading: 4, source: 'the sheet', read_at }] })] });
  assert.match(mark('2026-12-03T09:00').map((f) => f.fix).join(' '), /says no zone/u);
  assert.deepEqual(mark('2026-12-03T09:00Z'), []);
  assert.equal(planFaults({ kind: 'stages', parts: [stage('Alpha', '2026-02-30')] })[0]?.at, 'parts[0].on');
});

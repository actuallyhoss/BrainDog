import { test } from 'node:test';
import assert from 'node:assert/strict';

import { REGISTERS as SEED } from '@braindog/seed';

import type { Names } from '../record/remote.ts';
import type { Fields, RegisterDecl } from '../record/schema.ts';
import { shapeOf } from './board.ts';
import { projectSaid } from './capture.ts';
import { sortWork, type TaskRow } from './whose.ts';
import { chipsOf, countsOf, datesOf, laterOf, shortOf, sweepSaid, waitSaid, whenSaid } from './view.ts';

const shape = shapeOf(SEED.tasks as unknown as RegisterDecl);
const TODAY = '2026-12-02';
const names = new Map([
  ['things#1', 'Kiln'],
  ['things#2', 'Harbour.app'],
  ['things#3', 'Ox'],
]) as unknown as Names;

let next = 1;
const task = (fields: Fields, extra: Partial<TaskRow> = {}): TaskRow => ({ seq: next++, fields: { what: 'A thing to do', state: 'open', ...fields }, version: 1, ...extra });

test('a row says its day in a few letters', () => {
  assert.equal(whenSaid(TODAY, TODAY), 'today');
  assert.equal(whenSaid('2026-12-03', TODAY), 'tomorrow');
  assert.equal(whenSaid('2026-12-01', TODAY), 'a day over');
  assert.equal(whenSaid('2026-11-29', TODAY), '3 days over');
  assert.equal(whenSaid('2026-12-04', TODAY), 'Fri');
  assert.equal(whenSaid('2026-12-19', TODAY), '19 Dec');
  assert.equal(whenSaid('2027-01-04', TODAY), '4 Jan 2027');
  assert.equal(whenSaid('', TODAY), '');
});

test('a title that runs on is cut for its row, at a sentence where one ends early, else after a whole word', () => {
  assert.deepEqual(shortOf('Call the printer'), { short: 'Call the printer', cut: false });
  const long = 'Send the venue the final numbers. They asked for the dietary list, the arrival times and the parking passes by Friday';
  assert.deepEqual(shortOf(long), { short: 'Send the venue the final numbers', cut: true });
  const run = 'Go through every open invoice from the autumn and write down which of them were paid by card and which by transfer at the bank';
  const got = shortOf(run);
  assert.ok(got.cut && got.short.endsWith('…') && got.short.length <= 73, got.short);
  assert.ok(!/\s…$/u.test(got.short), 'no space before the cut');
});

test('waiting on somebody says when to look again, else how long it has been quiet', () => {
  assert.equal(waitSaid(task({ look_again: '2026-12-09' }), shape, TODAY), 'look again Wed 9 Dec');
  assert.equal(waitSaid(task({ look_again: TODAY }), shape, TODAY), 'look again today');
  assert.equal(waitSaid(task({}, { created: '2026-11-14T10:00:00Z' }), shape, TODAY), 'no answer in 18 days');
  assert.equal(waitSaid(task({}, { created: '2026-12-01T10:00:00Z' }), shape, TODAY), 'no answer in a day');
  assert.equal(waitSaid(task({}, { created: '2026-12-02T08:00:00Z' }), shape, TODAY), 'no answer yet');
  assert.equal(waitSaid(task({ look_again: '2026-11-20' }, { created: '2026-11-10T08:00:00Z' }), shape, TODAY), 'no answer in 22 days', 'a day gone by is not drawn');
});

test('the head counts every open task once, and the chips count them by project', () => {
  const tasks = [task({ by: TODAY, thing: 1 }), task({ thing: 1 }), task({ thing: 2, agent: 'claude' }), task({ waits: 9 }), task({ state: 'review', thing: 3 })];
  const counts = countsOf(sortWork(tasks, shape, { today: TODAY, me: new Set([1]), sessions: [] }));
  assert.deepEqual(counts, { yours: 2, agents: 1, waiting: 1, later: 1, all: 5 });
  assert.deepEqual(chipsOf(tasks, shape, names), [
    { seq: 1, name: 'Kiln', n: 2 },
    { seq: 2, name: 'Harbour.app', n: 1 },
    { seq: 3, name: 'Ox', n: 1 },
  ]);
});

test('Later folds by project, the fullest first and no project last', () => {
  const later = [task({ thing: 2, what: 'Old idea' }), task({ what: 'Loose end' }), task({ thing: 1, what: 'First' }), task({ thing: 1, what: 'Second' })];
  const got = laterOf(later, shape, names);
  assert.deepEqual(
    got.map((g) => [g.name, g.n, g.titles]),
    [
      ['Kiln', 2, ['Second', 'First']],
      ['Harbour.app', 1, ['Old idea']],
      ['No project', 1, ['Loose end']],
    ],
  );
});

test('Dates draws only real days from today on, by day, the reader first', () => {
  const mine = task({ by: '2026-12-04' });
  const theirs = task({ by: '2026-12-04', waits: 9 });
  const late = task({ by: '2026-11-30' });
  const none = task({});
  const soon = task({ by: TODAY, agent: 'claude' });
  const got = datesOf(
    [
      { task: theirs, section: 'waiting' },
      { task: mine, section: 'week' },
      { task: late, section: 'today' },
      { task: none, section: 'later' },
      { task: soon, section: 'agents' },
    ],
    shape,
    TODAY,
  );
  assert.deepEqual(
    got.map((g) => [g.name, g.date, g.items.map((i) => [i.task.seq, i.whose])]),
    [
      ['Today', 'Wed 2 Dec', [[soon.seq, 'agent']]],
      [
        'Fri',
        '4 Dec',
        [
          [mine.seq, 'you'],
          [theirs.seq, 'other'],
        ],
      ],
    ],
  );
});

test('a line files itself under a project it names in plain words', () => {
  const projects = [
    { seq: 1, name: 'Kiln' },
    { seq: 2, name: 'Harbour.app' },
    { seq: 3, name: 'Ox' },
  ];
  assert.equal(projectSaid('Fix the Kiln invoice', projects), 1);
  assert.equal(projectSaid('Ship the harbour release', projects), 2, 'a web name without its ending');
  assert.equal(projectSaid('Feed the ox', projects), null, 'a name under three letters is never read');
  assert.equal(projectSaid('Kilnworks visit', projects), null, 'only whole words');
  assert.equal(projectSaid('Move Kiln files to Harbour', projects), null, 'two projects named, neither filed');
});

test('the sort bar says how many are past their date, and how many are the reader\'s', () => {
  const p = (seq: number) => ({ task: { seq, fields: {} }, was: '2026-11-30', late: 2, fate: 'today' as const, why: '' });
  const at = new Map<number, 'today' | 'agents' | 'waiting'>([
    [1, 'today'],
    [2, 'agents'],
    [3, 'waiting'],
    [4, 'today'],
  ]);
  const of = (seq: number) => at.get(seq) ?? null;
  assert.equal(sweepSaid([], of), null);
  assert.deepEqual(sweepSaid([p(1), p(2), p(3), p(4)], of), { head: '4 tasks are past their date.', rest: 'Two are yours to do. The rest wait on agents or other people. One press offers a new day for each.' });
  assert.deepEqual(sweepSaid([p(1)], of), { head: '1 task is past its date.', rest: 'It is yours to do. One press offers a new day for each.' });
  assert.equal(sweepSaid([p(2), p(3)], of)!.rest.startsWith('None is yours'), true);
});

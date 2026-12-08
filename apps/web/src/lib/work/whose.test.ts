import { test } from 'node:test';
import assert from 'node:assert/strict';

import { REGISTERS as SEED } from '@braindog/seed';

import type { Fields, RegisterDecl } from '../record/schema.ts';
import { shapeOf } from './board.ts';
import { dropOf, fatesOf, movesOf, pastDue, rankAsks, sectionOf, sortSaid, sortWork, unsortedSaid, weekDay, weekEnd, type Ask, type SessionLine, type TaskRow, type WhoseContext } from './whose.ts';

const shape = shapeOf(SEED.tasks as unknown as RegisterDecl);
/* A WEDNESDAY. The reader is person 1; person 2 is somebody else. */
const TODAY = '2026-12-02';
const ME = new Set([1]);
const ctx = (sessions: SessionLine[] = []): WhoseContext => ({ today: TODAY, me: ME, sessions });

let next = 100;
const task = (fields: Fields, extra: Partial<TaskRow> = {}): TaskRow => ({ seq: next++, fields: { what: 'Something to do', state: 'open', ...fields }, version: 1, ...extra });
const session = (over: Partial<SessionLine>): SessionLine => ({ run: 'S1', name: 'A session', state: 'working', word: 'Working', task: null, project: null, ...over });

test('the tasks list says who a task waits on, when to look again, where it came from and what it is part of', () => {
  assert.deepEqual(shape.waitingOn, { field: 'waits', to: 'people' });
  assert.equal(shape.lookAgain, 'look_again');
  assert.equal(shape.cameFrom, 'came_from');
  assert.equal(shape.parent, 'parent');
  assert.equal(shape.due, 'by', 'look again is not the due day');
});

test('a list without them sorts with what it has', () => {
  const bare = shapeOf({ id: 'homework', name: 'Homework', one: 'piece', title: 'what', fields: [{ id: 'what', type: 'text' }, { id: 'due', type: 'day' }] } as unknown as RegisterDecl);
  assert.equal(bare.waitingOn, null);
  assert.equal(bare.lookAgain, null);
  assert.equal(bare.cameFrom, null);
  assert.equal(sectionOf({ seq: 1, fields: { what: 'Essay', due: TODAY } }, bare, ctx()), 'today');
  assert.equal(sectionOf({ seq: 2, fields: { what: 'Essay' } }, bare, ctx()), 'later');
});

test('each task is in exactly one section, by whose move it is', () => {
  const cases: [string, TaskRow, ReturnType<typeof sectionOf>][] = [
    ['handed back to check, nobody else holds it', task({ state: 'review' }), 'needs'],
    ['blocked and yours to unblock', task({ state: 'blocked', owner: 1 }), 'needs'],
    ['blocked on somebody', task({ state: 'blocked', waits: 2 }), 'waiting'],
    ['blocked and waiting on you', task({ state: 'blocked', waits: 1 }), 'needs'],
    ['waiting on you, due today', task({ waits: 1, by: TODAY }), 'today'],
    ['waiting on you, with no day', task({ waits: 1 }), 'later'],
    ['an agent took it', task({ agent: 'claude', by: TODAY }), 'agents'],
    ['waiting on a person, though late', task({ waits: 2, by: '2026-11-20' }), 'waiting'],
    ['assigned to somebody else', task({ owner: 2, by: TODAY }), 'waiting'],
    ['assigned to you, due today', task({ owner: 1, by: TODAY }), 'today'],
    ['past its day', task({ by: '2026-11-28' }), 'today'],
    ['due in three days', task({ by: '2026-12-05' }), 'week'],
    ['due on the seventh day', task({ by: weekEnd(TODAY) }), 'week'],
    ['due in a month', task({ by: '2027-01-02' }), 'later'],
    ['no day', task({}), 'later'],
    ['kept for later, though due', task({ state: 'backlog', by: TODAY }), 'later'],
    ['put off to next week, though late', task({ by: '2026-11-20', look_again: '2026-12-07' }), 'later'],
    ['put off until today, with no day', task({ look_again: TODAY }), 'today'],
    ['done', task({ state: 'done' }), null],
    ['dropped', task({ state: 'dropped' }), null],
  ];
  for (const [said, t, want] of cases) assert.equal(sectionOf(t, shape, ctx()), want, said);
});

test('a session that says it is on a task puts it with agents, asking first', () => {
  const t = task({ by: TODAY });
  const u = task({});
  const sessions = [session({ run: 'S2', task: u.seq, state: 'working' }), session({ run: 'S3', task: t.seq, state: 'needs_you' })];
  assert.equal(sectionOf(t, shape, ctx(sessions)), 'agents');
  const sorted = sortWork([u, t], shape, ctx(sessions));
  assert.deepEqual(sorted.agents.map((x) => x.seq), [t.seq, u.seq], 'the one asking first');
  assert.equal(sectionOf(t, shape, ctx([session({ task: t.seq, state: 'ended' })])), 'today', 'an ended session holds nothing');
});

test('sections are ordered: today\'s own first, by day and then priority, waiting by how long it has been quiet', () => {
  const a = task({ by: '2026-11-30' });
  const b = task({ by: TODAY, priority: 'low' });
  const c = task({ by: TODAY, priority: 'urgent' });
  const w1 = task({ waits: 2 }, { updated: '2026-11-10T09:00:00Z' });
  const w2 = task({ waits: 2 }, { updated: '2026-11-01T09:00:00Z' });
  const sorted = sortWork([b, w1, a, c, w2], shape, ctx());
  assert.deepEqual(sorted.today.map((t) => t.seq), [c.seq, b.seq, a.seq], "today's own first, then what slipped");
  const older = task({ by: '2026-11-20' });
  assert.deepEqual(sortWork([older, a, b], shape, ctx()).today.map((t) => t.seq), [b.seq, a.seq, older.seq], 'the nearest miss first');
  assert.deepEqual(sorted.waiting.map((t) => t.seq), [w2.seq, w1.seq]);
  const all = Object.values(sorted).flat();
  assert.equal(new Set(all.map((t) => t.seq)).size, all.length, 'no task twice');
});

test('Needs you is ranked by what each one holds up: an agent waiting, then tasks held up, then a near day', () => {
  const parent = task({ by: '2026-12-20' });
  const kids = [task({ parent: parent.seq }), task({ parent: parent.seq }), task({ parent: parent.seq, state: 'done' })];
  const dueToday = task({ by: TODAY });
  const tasks = new Map([parent, ...kids, dueToday].map((t) => [t.seq, t]));
  const asks: Ask[] = [
    { key: 'q:old', kind: 'asked', at: '2026-11-01T00:00:00Z', run: null, task: null, project: null },
    { key: 'q:kids', kind: 'asked', at: '2026-12-01T00:00:00Z', run: null, task: parent.seq, project: null },
    { key: 'q:agent', kind: 'asked', at: '2026-12-02T10:00:00Z', run: 'S9', task: null, project: null },
    { key: 't:today', kind: 'task', at: '2026-12-02T08:00:00Z', run: null, task: dueToday.seq, project: null },
    { key: 'q:new', kind: 'asked', at: '2026-12-02T11:00:00Z', run: null, task: null, project: null },
  ];
  const ranked = rankAsks(asks, tasks, shape, ctx([session({ run: 'S9', state: 'needs_you' })]));
  assert.deepEqual(ranked.map((a) => a.key), ['q:agent', 't:today', 'q:kids', 'q:old', 'q:new']);
  assert.equal(ranked[0]!.held.said, 'an agent waits on it');
  assert.equal(ranked[1]!.held.said, 'due today');
  assert.equal(ranked[2]!.held.said, 'holds up 2 tasks', 'a finished step holds nothing up');
  assert.equal(ranked[3]!.held.said, null, 'nothing held up says nothing');
  const check = task({ state: 'review', priority: 'urgent' });
  const even = rankAsks(
    [
      { key: 't:check', kind: 'task', at: '2026-11-01T00:00:00Z', run: null, task: check.seq, project: null },
      { key: 'q:new', kind: 'asked', at: '2026-12-02T11:00:00Z', run: null, task: null, project: null },
    ],
    new Map([[check.seq, check]]),
    shape,
    ctx(),
  );
  assert.deepEqual(even.map((a) => a.key), ['q:new', 't:check'], 'a question before a task when neither holds anything up');
});

test('the morning sort offers a day for every task past its day, and drops nothing by itself', () => {
  const urgent = task({ by: '2026-11-20', priority: 'urgent' });
  const yesterday = task({ by: '2026-12-01' });
  const slipping = task({ by: '2026-11-24' });
  const old = task({ by: '2026-10-01' });
  const theirs = task({ by: '2026-11-30', waits: 2 });
  const agents = task({ by: '2026-11-30', agent: 'claude' });
  const kept = task({ by: '2026-11-30', state: 'backlog' });
  const fine = task({ by: TODAY });
  const done = task({ by: '2026-11-01', state: 'done' });
  const putOff = task({ by: '2026-11-25', look_again: '2026-12-03' });
  const got = pastDue([urgent, yesterday, slipping, old, theirs, agents, kept, fine, done, putOff], shape, ctx());
  const fate = new Map(got.map((p) => [p.task.seq, p.fate]));
  assert.equal(got.length, 7, 'not today, not finished, not put off to a day to come');
  assert.equal(fate.get(urgent.seq), 'today');
  assert.equal(fate.get(yesterday.seq), 'today');
  assert.equal(fate.get(slipping.seq), 'week');
  assert.equal(fate.get(old.seq), 'later');
  assert.equal(fate.get(theirs.seq), 'week');
  assert.equal(fate.get(agents.seq), 'week');
  assert.equal(fate.get(kept.seq), 'later');
  assert.ok(![...fate.values()].includes('drop'));
  assert.equal(got[0]!.task.seq, yesterday.seq, 'the latest day first');
  assert.equal(got.find((p) => p.task.seq === slipping.seq)!.why, '8 days late');
});

test('accepting the sort writes one change a task, and says how to put each back', () => {
  const a = task({ by: '2026-11-20' });
  const b = task({ by: '2026-11-21', look_again: '2026-11-25' });
  const c = task({ by: '2026-11-22' });
  const d = task({ by: '2026-11-23' });
  const moves = movesOf(
    [
      { task: a, fate: 'today' },
      { task: b, fate: 'week' },
      { task: c, fate: 'later' },
      { task: d, fate: 'drop' },
    ],
    shape,
    TODAY,
  );
  assert.deepEqual(
    moves.map((m) => [m.seq, m.patch, m.back]),
    [
      [a.seq, { by: TODAY }, { by: '2026-11-20' }],
      [b.seq, { by: '2026-12-04', look_again: null }, { by: '2026-11-21', look_again: '2026-11-25' }],
      [c.seq, { by: null }, { by: '2026-11-22' }],
      [d.seq, { state: 'dropped' }, { state: 'open' }],
    ],
  );
});

test('this week lands on a Friday still to come', () => {
  assert.equal(weekDay('2026-11-30'), '2026-12-04', 'Monday');
  assert.equal(weekDay('2026-12-02'), '2026-12-04', 'Wednesday');
  assert.equal(weekDay('2026-12-04'), '2026-12-11', 'Friday goes to the next one');
  assert.equal(weekDay('2026-12-05'), '2026-12-11', 'Saturday');
  assert.equal(weekDay('2026-12-06'), '2026-12-11', 'Sunday');
  for (const d of ['2026-11-30', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06']) assert.ok(weekDay(d) <= weekEnd(d), `${d} lands inside This week`);
});

test('the sort says only what it moved: a task the record refused is not counted, and its sentence is said', () => {
  /* THREE CHOSEN, ONE REFUSED: the two that landed are the sentence. */
  assert.equal(sortSaid(['today', 'later']), 'Sorted the 2 past their date: 1 today, 1 later.');
  assert.equal(sortSaid(['week']), 'Sorted the 1 past its date: 1 this week.');
  assert.equal(unsortedSaid(1, 'The task changed while you were sorting.'), '1 could not be moved. The task changed while you were sorting.');
});

test('a list closed only as Done offers no Drop, and a drop chosen anyway writes nothing', () => {
  const doneOnly = { ...shape, done: ['done'], tickTo: 'done' };
  assert.equal(dropOf(shape), 'dropped');
  assert.equal(dropOf(doneOnly), null);
  assert.deepEqual(fatesOf(doneOnly), ['today', 'week', 'later']);
  assert.deepEqual(fatesOf(shape), ['today', 'week', 'later', 'drop']);
  assert.deepEqual(movesOf([{ task: task({ by: '2026-11-20' }), fate: 'drop' }], doneOnly, TODAY), [], 'never marked Done, where it would count as finished');
});

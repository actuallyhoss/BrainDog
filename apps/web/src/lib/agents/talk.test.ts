/**
 * ONE CONVERSATION, IN WORDS (`talk.ts`): the work under an ask folds to one line, opens to steps by kind, an answer is
 * read as plain blocks with its first lines first, a day or a long gap is marked between asks, and the reader moves
 * through his asks one at a time.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { Conversation, Session, Turn } from './convo-shape.ts';
import { beforeOf, blocksOf, headOf, introOf, isLive, namesOf, outcomeOf, positionSaid, sizeRows, spansOf, stepRows, stepsFoot, stepTo, workLine } from './talk.ts';

const turn = (over: Partial<Turn> = {}): Turn => ({
  n: 1,
  at: '2026-09-03T09:00:00Z',
  ask: { text: 'Fire the test tiles', at: '2026-09-03T09:00:00Z', images: [], pictures: 0 },
  more: [],
  work: { mins: 9, steps: 51, files: 1, failed: 2, groups: [], builders: [] },
  answer: { at: '2026-09-03T09:10:00Z', text: 'Done. All six came out even.' },
  cards: [],
  markers: [],
  ...over,
});

test('a step named with the row’s own verb is said by its name alone, and steps that start differently are kept whole', () => {
  assert.deepEqual(namesOf(['Read signup.ts']), ['signup.ts']);
  assert.deepEqual(namesOf(['Searched for loadPlans', 'Searched for plans']), ['loadPlans', 'plans']);
  assert.deepEqual(namesOf(['Searched the web for kiln temperatures']), ['kiln temperatures']);
  assert.deepEqual(namesOf(['Edited a.ts', 'Wrote b.ts']), ['Edited a.ts', 'Wrote b.ts']);
  assert.deepEqual(namesOf(['Builder: Find the slow query']), ['Find the slow query']);
  assert.deepEqual(namesOf(['notes']), ['notes']);
});

test('the folded line says the minutes, steps, builders and files, with the failures apart', () => {
  assert.deepEqual(workLine(turn(), false), { said: 'Worked 9 min · 51 steps · 1 file', failed: '2 failed' });
  const live = workLine(turn({ work: { mins: 3, steps: 4, files: 0, failed: 0, groups: [], builders: [{ name: 'b', at: null, mins: null, steps: null, report: null, state: null }] } }), true);
  assert.deepEqual(live, { said: 'Working 3 min so far · 4 steps · 1 builder', failed: null });
  assert.equal(workLine(turn({ work: { mins: 0, steps: 0, files: 0, failed: 0, groups: [], builders: [] } }), false), null);
  assert.equal(workLine(turn({ work: null }), false), null);
  assert.equal(workLine(turn({ cards: [{ kind: 'deploy', what: 'Site', at: null, ok: true }] }), false)?.said, 'Worked 9 min · 51 steps · 1 file · 1 shipped');
});

test('only the last ask, unanswered, of a working session is live', () => {
  const s: Pick<Session, 'state'> = { state: 'working' };
  assert.equal(isLive(turn({ answer: null }), s, true), true);
  assert.equal(isLive(turn({ answer: null }), s, false), false);
  assert.equal(isLive(turn(), s, true), false);
  assert.equal(isLive(turn({ answer: null }), { state: 'ready' }, true), false);
});

test('steps are said by kind, an unknown kind as steps, an empty kind left out', () => {
  const g = (key: string | null, label: string, count: number, failed = 0, items: string[] = [], more = 0) => ({ key, label, count, failed, items, more });
  const rows = stepRows([
    g('read', 'Read', 20, 0, ['tiles.ts', 'kiln.ts'], 4),
    g(null, 'Searched', 3),
    g('run', 'Ran', 1, 1, ['pnpm test']),
    g('web', 'Looked up', 2),
    g(null, 'Telepathy', 2),
    g('edit', 'Edited', 0),
    g('build', 'Builders', 1),
  ]);
  assert.deepEqual(rows.map((r) => [r.label, r.count, r.tail, r.failed, r.list, r.builders]), [
    ['Read', '20 reads', null, null, false, false],
    ['Searched', '3 searches', 'of the code', null, false, false],
    ['Ran', '1 command', null, '1 failed', true, false],
    ['Looked up', '2 look-ups', 'on the web', null, false, false],
    ['Telepathy', '2 steps', null, null, false, false],
    ['Builders', '1 builder', null, null, false, true],
  ]);
  assert.deepEqual([rows[0]!.items, rows[0]!.more], [['tiles.ts', 'kiln.ts'], 4]);
  assert.deepEqual(stepsFoot(turn(), 'Opus 4.5'), { said: '51 steps by the session · Opus 4.5', failed: '2 failed' });
});

test('an answer is plain blocks: paragraphs, lists, a heading, a fenced block, never markup', () => {
  const b = blocksOf('Done.\n\n- one\n- two\n\n## Next\n1. first\n2. second\n\n```\ncode <b>\n```\nAfter <i>x</i>');
  assert.deepEqual(b, [
    { kind: 'p', text: 'Done.' },
    { kind: 'ul', items: ['one', 'two'] },
    { kind: 'h', text: 'Next' },
    { kind: 'ol', items: ['first', 'second'] },
    { kind: 'code', text: 'code <b>' },
    { kind: 'p', text: 'After <i>x</i>' },
  ]);
  assert.deepEqual(spansOf('Run `pnpm test` then **ship**.'), [
    { kind: 'text', text: 'Run ' },
    { kind: 'code', text: 'pnpm test' },
    { kind: 'text', text: ' then ' },
    { kind: 'strong', text: 'ship' },
    { kind: 'text', text: '.' },
  ]);
});

test('the first lines of an answer are its first blocks, a long first block whole', () => {
  const long = 'x'.repeat(500);
  assert.deepEqual(headOf(blocksOf(`${long}\n\nmore`)), { head: [{ kind: 'p', text: long }], more: true });
  const short = blocksOf('one\n\ntwo');
  assert.deepEqual(headOf(short), { head: short, more: false });
});

test('the outcome is the answer’s first sentence on one line', () => {
  assert.equal(outcomeOf(turn()), 'Done.');
  assert.equal(outcomeOf(turn({ answer: null })), 'No answer yet.');
});

test('a new day is headed, a gap of two hours or more is marked, a short one is not', () => {
  assert.deepEqual(beforeOf(null, turn(), 'UTC'), { kind: 'day', text: 'Thursday 3 September' });
  const prev = turn();
  assert.deepEqual(beforeOf(prev, turn({ at: '2026-09-03T12:30:00Z' }), 'UTC'), { kind: 'gap', text: '3 h 20 min later' });
  assert.equal(beforeOf(prev, turn({ at: '2026-09-03T10:00:00Z' }), 'UTC'), null);
  assert.equal(beforeOf(prev, turn({ at: '2026-09-04T08:00:00Z' }), 'UTC')?.kind, 'day');
});

test('the reader moves one ask at a time and never past the ends', () => {
  assert.equal(stepTo(0, -1, 5), 0);
  assert.equal(stepTo(4, 1, 5), 4);
  assert.equal(stepTo(2, 1, 5), 3);
  assert.equal(positionSaid(2, 12), 'Ask 3 of 12');
  assert.equal(positionSaid(0, 0), 'Ask');
});

const session: Session = {
  run: 'S1',
  name: 'Kiln',
  project: null,
  state: 'ready',
  word: '',
  now: '',
  lastAsk: null,
  model: null,
  asks: 3,
  steps: 140,
  builders: null,
  tokens: 1_250_000,
  compactions: 0,
  lastAt: null,
  where: { host: null, cwd: null },
  asking: null,
};

test('the intro counts his messages and says plainly when only BrainDog’s are here', () => {
  const c: Conversation = { session, turns: [turn({ more: [{ text: 'and', at: '2026-09-03T09:01:00Z' }] }), turn()], total: 2, sheet: { now: '', waits: 0, plan: [], changed: [], pages: [], tasks: [], builders: [], relay: [], size: { tokens: null, compactions: null } }, thin: false };
  assert.equal(introOf(c, () => '09:00'), 'Started 09:00. 3 messages from you in 2 turns. Your words are shown as you typed them; answers show their first lines.');
  assert.match(introOf({ ...c, thin: true }, () => '09:00'), /Only what you sent from BrainDog is here/);
  assert.match(introOf({ ...c, turns: [], total: 0, thin: true }, () => '09:00'), /^Nothing you sent from BrainDog to this session yet\./);
});

test('the size rows leave out what was not counted', () => {
  assert.deepEqual(sizeRows(session, [turn()], 'Opus 4.5', () => '09:00'), [
    ['Messages from you', '3'],
    ['Steps', '140'],
    ['Tokens written', 'about 1.3M'],
    ['Context summarised', 'not yet'],
    ['Model', 'Opus 4.5'],
    ['Started', '09:00'],
  ]);
});

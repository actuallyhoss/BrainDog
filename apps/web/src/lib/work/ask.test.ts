import { test } from 'node:test';
import assert from 'node:assert/strict';

import type { QueueQuestion } from '@braindog/kernel';
import { REGISTERS as SEED } from '@braindog/seed';

import type { RegisterDecl } from '../record/schema.ts';
import { askOfMessage, askOfQuestion, askOfTask, questionOf, firstLine } from './ask.ts';
import { shapeOf } from './board.ts';

const shape = shapeOf(SEED.tasks as unknown as RegisterDecl);

const question = (over: Partial<QueueQuestion> = {}): QueueQuestion =>
  ({
    id: 'q1',
    who: 'agent',
    at: '2026-12-02T09:00:00Z',
    kind: 'decide',
    question: 'Ship the new sign-in page?',
    why: 'It is on staging.',
    cost: 'undo',
    options: [
      { key: 'no', label: 'Not yet', because: 'It stays on staging.', recommended: false },
      { key: 'yes', label: 'Ship it', because: 'It goes out with the next release.', recommended: true },
    ],
    ...over,
  }) as QueueQuestion;

test('a question puts the answer it would take first, and says what that does', () => {
  const item = askOfQuestion(question({ run: { id: 'S4', name: 'Sign-in work' } }), [{ run: 'S4', name: 'Kiln session', state: 'needs_you', word: 'Waits on your answer', task: null, project: 7 }], null, 'an agent waits on it');
  assert.deepEqual(
    item.answers.map((a) => [a.key, a.primary]),
    [
      ['yes', true],
      ['no', false],
    ],
  );
  assert.equal(item.effect, 'It goes out with the next release.');
  assert.deepEqual(item.from, { name: 'Kiln session', run: 'S4' });
  assert.equal(item.project, 7, 'the session says the project');
  assert.equal(item.held, 'an agent waits on it');
  assert.equal(item.you, null);
});

test('a question that cannot be taken back says so', () => {
  const item = askOfQuestion(question({ options: [{ key: 'go', label: 'Go', because: '', recommended: true, hard: true }] }), [], null, null);
  assert.equal(item.you, 'Hard to undo');
  assert.equal(item.answers[0]!.hard, true);
});

test('a message offers its quick answers and a line to say more', () => {
  const item = askOfMessage({ key: 'IN3', line: 'Merge the branch now?', who: 'Claude', agent: 'claude', project: null, quick: ['Yes', 'No'], about: 'Merge the branch now?' }, null, null, null);
  assert.deepEqual(
    item.answers.map((a) => [a.label, a.primary === true, a.typed === true]),
    [
      ['Yes', true, false],
      ['No', false, false],
      ['Say more', false, true],
    ],
  );
  assert.equal(item.effect, null, 'the line is not said twice');
});

test('a task handed back to check is done or sent back to the agent that had it', () => {
  const item = askOfTask({ seq: 12, fields: { what: 'Tidy the footer', state: 'review', agent: 'claude' }, version: 3 }, shape, null, 2)!;
  assert.equal(item.q, 'Tidy the footer: is it done?');
  assert.deepEqual(
    item.answers.map((a) => [a.label, a.patch]),
    [
      ['Looks done', { state: 'done' }],
      ['Send back', { state: 'doing' }],
    ],
  );
  assert.deepEqual(item.task, { seq: 12, version: 3, was: { state: 'review' } });
});

test('a blocked task is unblocked or dropped', () => {
  const item = askOfTask({ seq: 13, fields: { what: 'Pay the deposit', state: 'blocked' } }, shape, null, null)!;
  assert.equal(item.q, 'Pay the deposit: can it go ahead?');
  assert.deepEqual(
    item.answers.map((a) => [a.label, a.patch]),
    [
      ['Unblocked', { state: 'open' }],
      ['Drop', { state: 'dropped' }],
    ],
  );
});

test('a note says its first line, cut at a sentence', () => {
  assert.equal(firstLine('## Plan\n\nFirst do this. Then that.'), 'Plan');
  assert.equal(firstLine('\n\n**Bold** start'), 'Bold start');
  assert.equal(firstLine(null), null);
  const long = `${'Word '.repeat(20)}ends here. ${'More '.repeat(30)}`;
  assert.ok(firstLine(long)!.endsWith('ends here.'));
});

test('a question no session filed is said by who filed it', () => {
  assert.deepEqual(askOfQuestion(question(), [], null, null, 'Slash').from, { name: 'Slash', run: null });
  assert.equal(askOfQuestion(question(), [], null, null).from, null);
});

test('a question is asked in its first sentence, a sentence that only points at a link left out', () => {
  assert.deepEqual(questionOf('Ship the venue list? It goes out to all four caterers.'), { q: 'Ship the venue list?', rest: 'It goes out to all four caterers.' });
  assert.deepEqual(questionOf('Sam is waiting on a reply about the lease. Open it in mail: https://mail.example.com/x/1'), { q: 'Sam is waiting on a reply about the lease.', rest: null });
  assert.deepEqual(questionOf('See https://example.com/a'), { q: 'See', rest: null });
  assert.deepEqual(questionOf('Go for prod?'), { q: 'Go for prod?', rest: null });
});

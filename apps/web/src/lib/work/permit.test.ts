/** A tool permission as Needs you draws it (`permit.ts`). Every word here is made up. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { askOfPermit, type PermitOpen } from './permit.ts';

const one: PermitOpen = {
  key: 'a1b2c3d4e5f60718293a4b5c6d7e8f90',
  tool: 'Bash',
  label: 'Run pnpm test',
  always: true,
  at: '2026-12-02T10:00:00.000Z',
  runs: [{ run: 'S4', name: 'Tidy the signup form', project: null }],
};

test('A TOOL PERMISSION IS ITS OWN KIND: what it would do, who asks, and the four answers, allow once first', () => {
  const item = askOfPermit(one, 3);
  assert.equal(item.kind, 'permit');
  assert.equal(item.q, 'Run pnpm test');
  assert.deepEqual(item.from, { name: 'Tidy the signup form', run: 'S4' });
  assert.equal(item.you, 'Tool permission');
  assert.equal(item.project, 3);
  assert.deepEqual(
    item.answers.map((a) => [a.key, a.label, a.primary === true, a.typed === true]),
    [
      ['once', 'Allow once', true, false],
      ['always', 'Always in this project', false, false],
      ['say', 'Tell it what to do', false, true],
      ['deny', 'Deny', false, false],
    ],
  );
});

test('THE SAME ASK FROM THREE SESSIONS IS ONE CARD that names them, and always is left out where a session offered no rule', () => {
  const item = askOfPermit(
    {
      ...one,
      always: false,
      runs: [
        { run: 'S4', name: 'Tidy the signup form', project: null },
        { run: 'S7', name: 'Move the logos', project: null },
        { run: 'S9', name: 'Fix the footer', project: null },
      ],
    },
    null,
  );
  assert.deepEqual(item.from, { name: '3 sessions', run: null });
  assert.equal(item.effect, 'Tidy the signup form, Move the logos and Fix the footer each ask this. One answer goes to all of them.');
  assert.ok(!item.answers.some((a) => a.key === 'always'));
  assert.equal(item.note, null, 'a host that does not say why says nothing');
  assert.ok(!/S\d/u.test(`${item.q} ${item.effect ?? ''} ${item.from?.name ?? ''}`), 'a record id in visible text');
});

test('WHERE ALWAYS IS NOT OFFERED THE CARD SAYS WHY under its answers, in the record\'s words, and only then', () => {
  const why = 'No rule was offered to keep for this, so it can only be allowed once.';
  assert.equal(askOfPermit({ ...one, always: false, why }, null).note, why);
  assert.equal(askOfPermit({ ...one, why: null }, null).note, null);
});

/** A new row on a list narrowed to one linked row starts filed under it (`add-start.ts`). */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { startOf } from './add-start.ts';

const tasks = { fields: [{ id: 'what', type: 'text' }, { id: 'project', type: 'ref' }, { id: 'state', type: 'enum' }, { id: 'owner', type: 'ref' }] };

test('A LIST NARROWED TO ONE PROJECT BY NUMBER STARTS A NEW TASK UNDER IT', () => {
  assert.deepEqual(startOf(tasks, [{ field: 'project', op: 'is', values: ['3'] }]), { project: '3' });
  assert.deepEqual(startOf(tasks, [{ field: 'project', op: 'in', values: ['3'] }, { field: 'owner', op: 'is', values: ['12'] }]), { project: '3', owner: '12' });
});

test('SEVERAL, A NAME, A STATE, A NEGATION OR AN UNKNOWN FIELD START NOTHING', () => {
  assert.deepEqual(startOf(tasks, [{ field: 'project', op: 'in', values: ['3', '4'] }]), {});
  assert.deepEqual(startOf(tasks, [{ field: 'project', op: 'in', values: ['Kite'] }]), {});
  assert.deepEqual(startOf(tasks, [{ field: 'state', op: 'in', values: ['1'] }]), {});
  assert.deepEqual(startOf(tasks, [{ field: 'project', op: 'not-in', values: ['3'] }]), {});
  assert.deepEqual(startOf(tasks, [{ field: 'nope', op: 'is', values: ['3'] }]), {});
  assert.deepEqual(startOf(undefined, [{ field: 'project', op: 'is', values: ['3'] }]), {});
});

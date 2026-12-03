/**
 * Today's set draws each thing once (`today-set.ts`): a widget of the saved board that the set already draws, or that is
 * Money's to show, is left out under it, read by what it reads and never by its name. Made-up lists only.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { factsOf, moneyList, setDraws, setPartOf, type ListDecl, type SetRecord } from './today-set.ts';

const DECLS: ListDecl[] = [
  { id: 'tasks', pack: 'work', fields: [{ type: 'text' }, { type: 'day' }] },
  { id: 'ventures', pack: 'ventures', scopes: {}, fields: [{ type: 'text' }, { type: 'money' }] },
  { id: 'figures', pack: 'ventures', fields: [{ type: 'ref', to: 'ventures' }, { type: 'money' }] },
  { id: 'ledger', pack: 'money-core', fields: [{ type: 'money' }] },
  { id: 'deals', pack: 'money-core', fields: [{ type: 'text' }] },
  { id: 'jars', pack: 'savings', fields: [{ type: 'money' }, { type: 'text' }] },
  { id: 'jar_prices', pack: 'savings', fields: [{ type: 'money' }] },
  { id: 'orders', pack: 'shop', fields: [{ type: 'money' }] },
  { id: 'friends', pack: 'friends', meets: { self: 'me' }, fields: [{ type: 'money' }] },
  { id: 'recipes', pack: 'kitchen', fields: [{ type: 'text' }] },
];
const projects = DECLS.find((d) => d.scopes !== undefined)?.id ?? null;
const FORMATS: Record<string, string> = { 'cash-here': 'money', 'owed-later': 'money.GBP', 'open-tasks': 'int', visits: 'int' };

const record = (over: Partial<SetRecord> = {}): SetRecord => ({
  tasks: 'tasks',
  facts: (id) => {
    const d = DECLS.find((x) => x.id === id);
    return d ? factsOf(d, projects) : null;
  },
  pack: (id) => DECLS.find((x) => x.id === id)?.pack,
  format: (m) => FORMATS[m] ?? null,
  ...over,
});

test('what the set draws itself is drawn once, at the top', () => {
  const r = record();
  assert.equal(setPartOf({ key: 'w-q1', kind: 'queue', source: 'governance.open' }, r), 'needs');
  assert.equal(setPartOf({ key: 'w-k1', kind: 'kpis', source: 'kpis', for: 'today' }, r), 'numbers');
  assert.equal(setPartOf({ key: 'w-a1', kind: 'table', source: 'sessions.working' }, r), 'agents');
  assert.equal(setPartOf({ key: 'w-a2', kind: 'cards', source: 'sessions.live' }, r), 'agents');
  assert.equal(setPartOf({ key: 'w-c1', kind: 'timeline', source: 'deadlines' }, r), 'coming');
  assert.equal(setPartOf({ key: 'w-c2', kind: 'spec', source: 'deadlines' }, r), 'coming', 'the late bills are in Needs you');
});

test("Work's rows in any list of them are Needs you and Your day's: late, handed back, next up", () => {
  const r = record();
  for (const kind of ['todo', 'list', 'table'])
    assert.equal(setPartOf({ key: 'w-t1', kind, source: 'register.tasks' }, r), 'day', kind);
  assert.equal(setPartOf({ key: 'w-t2', kind: 'stat', source: 'register.tasks' }, r), null, 'a count of them is a figure of his own');
  assert.equal(setPartOf({ key: 'w-t3', kind: 'todo', source: 'register.tasks' }, record({ tasks: 'chores' })), null, 'only the list Work reads');
});

test('the projects are a place, so their cards are not on Today', () => {
  assert.equal(setPartOf({ key: 'w-p1', kind: 'cards', source: 'register.ventures' }, record()), 'projects');
  assert.equal(setPartOf({ key: 'w-p2', kind: 'bar', source: 'register.ventures' }, record()), null, 'a chart over them is his own');
});

test('a list is money where it holds money and no other place claims it', () => {
  const r = record();
  assert.equal(moneyList('ledger', r), true, "Money's own add-on");
  assert.equal(moneyList('deals', r), true, 'every list of it, money field or not');
  assert.equal(moneyList('jars', r), true, 'an add-on of its own that holds money');
  assert.equal(moneyList('jar_prices', r), true);
  assert.equal(moneyList('orders', r), false, "a shop's orders are the Shop's");
  assert.equal(moneyList('figures', r), false, "a project's figures are the project's");
  assert.equal(moneyList('ventures', r), false, 'the projects themselves');
  assert.equal(moneyList('friends', r), false, 'the people');
  assert.equal(moneyList('recipes', r), false);
  assert.equal(moneyList('unlearnt', r), false, 'a list not learnt yet is left where it is');
  assert.equal(moneyList('unlearnt', record({ pack: () => 'money-core' })), true, 'unless its add-on is Money');
});

test("money widgets are Money's to show: a table, a chart and a figure of money", () => {
  const r = record();
  assert.equal(setPartOf({ key: 'w-m1', kind: 'table', source: 'register.jars' }, r), 'money');
  assert.equal(setPartOf({ key: 'w-m2', kind: 'lines', source: 'register.jar_prices' }, r), 'money');
  assert.equal(setPartOf({ key: 'w-m3', kind: 'stat', metrics: [{ id: 'cash-here' }, { id: 'owed-later' }] }, r), 'money');
  assert.equal(setPartOf({ key: 'w-m4', kind: 'stat', cells: [{ metric: 'owed-later' }] }, r), 'money', 'declared cells too');
  assert.equal(setPartOf({ key: 'w-m5', kind: 'bar', source: 'metric.cash-here' }, r), 'money');
  assert.equal(setPartOf({ key: 'w-f1', kind: 'stat', metrics: [{ id: 'cash-here' }, { id: 'visits' }] }, r), null, 'one figure that is not money keeps it his');
  assert.equal(setPartOf({ key: 'w-f2', kind: 'stat', metrics: [{ id: 'not-known' }] }, r), null);
  assert.equal(setPartOf({ key: 'cash', kind: 'stat', metrics: [{ id: 'not-known' }] }, r), 'money', "Today's own cash tile before its figures are learnt");
});

test('a widget of his own that is neither stays, drawn under the set', () => {
  const r = record();
  assert.equal(setDraws({ key: 'w-r1', kind: 'table', source: 'register.recipes' }, r), false);
  assert.equal(setDraws({ key: 'w-o1', kind: 'table', source: 'register.orders' }, r), false);
  assert.equal(setDraws({ key: 'w-n1', kind: 'note' }, r), false);
  assert.equal(setDraws({ key: 'w-s1', kind: 'stat', metrics: [{ id: 'open-tasks' }] }, r), false);
});

test('the facts are the sidebar\'s: money, people, the projects and what links to them', () => {
  assert.deepEqual(factsOf(DECLS[2]!, projects), { pack: 'ventures', money: true, folk: false, projects: false, ofProjects: true });
  assert.deepEqual(factsOf(DECLS[1]!, projects), { pack: 'ventures', money: true, folk: false, projects: true, ofProjects: false });
  assert.deepEqual(factsOf(DECLS[8]!, projects), { pack: 'friends', money: true, folk: true, projects: false, ofProjects: false });
});

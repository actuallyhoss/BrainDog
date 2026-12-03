/**
 * The rail's places (the rewrite of 2 Dec): Today, Work, Agents, Pages, Projects, People and Money in that order, each
 * project under Projects, Work's views left to the Work screen, and every other section on the More page.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { WORK, arrange, flatNav, isHere, lifted, tabsOf } from '../nav.ts';
import { AGENTS_PAGE, AGENTS_SETTINGS, PAGES, agentsHref, placeKey, railOf } from './rail.ts';

type Entry = { title: string; href: string; icon: string; row?: true; place?: number };

const page = (title: string, href: string, row?: true): Entry => ({ title, href, icon: 'doc', ...(row ? { row } : {}) });

/** The gates' record as the rail reads it: the sections in the order the reader arranged them. */
const SECTIONS: [string, Entry[]][] = [
  ['Money', [page('Money', '/p/money')]],
  ['Work', [page('Work', '/p/work'), page('Board', '/p/work-board')]],
  ['Projects', [page('Overview', '/p/portfolio'), page('Kiln', '/p/kiln', true), page('Portage', '/p/portage', true)]],
  ['Agents', [page('Agents', '/p/agents')]],
  ['People', [page('People', '/p/people')]],
  ['Services', [page('Services', '/p/estate')]],
];

const WORDS = { today: 'Today', activity: 'Activity', decide: 'Needs you' };

test('the places are Today, Work, Agents, Pages, Projects, People and Money, in that order', () => {
  const rail = railOf(flatNav(SECTIONS, 3, WORDS, { work: WORK }));
  assert.deepEqual(rail.places.map((i) => i.label), ['Today', 'Work', 'Agents', 'Pages', 'Projects', 'People', 'Money']);
  assert.equal(rail.places.find((i) => i.key === 'pages')?.href, PAGES);
});

test('Needs you is no place, whatever waits: Work holds it now', () => {
  for (const open of [0, 3]) {
    const rail = railOf(flatNav(SECTIONS, open, WORDS, { work: WORK }));
    assert.ok(![...rail.places, ...rail.rest].some((i) => i.key === 'decide'));
  }
});

test('each project is under Projects, and Work page and Board are not in the rail at all', () => {
  const rail = railOf(flatNav(SECTIONS, 0, WORDS, { work: WORK }));
  assert.deepEqual(
    rail.things.map(([section, list]) => [section, list.map((e) => e.title)]),
    [['Projects', ['Kiln', 'Portage']]],
  );
  const everywhere = [...rail.places, ...rail.rest].map((i) => i.href);
  assert.ok(!everywhere.includes('/p/work-board'));
  assert.equal(new Set(everywhere).size, everywhere.length, 'no place twice');
});

test("on a project's page the project is here, and Projects is not here as well", () => {
  const rail = railOf(flatNav(SECTIONS, 0, WORDS, { work: WORK }));
  const projects = rail.places.find((i) => i.label === 'Projects');
  assert.ok(projects);
  assert.ok(!isHere(projects, '/p/kiln'));
  assert.ok(isHere(projects, '/p/portfolio'));
});

test('on Board, Work is here', () => {
  const rail = railOf(flatNav(SECTIONS, 0, WORDS, { work: WORK }));
  const work = rail.places.find((i) => i.label === 'Work');
  assert.ok(work);
  assert.ok(isHere(work, '/p/work-board'));
  assert.ok(isHere(work, WORK));
});

test('a section that is no place, and Activity, are on the More page', () => {
  const rail = railOf(flatNav(SECTIONS, 0, WORDS, { work: WORK }));
  assert.deepEqual(rail.rest.map((i) => i.label), ['Services', 'Activity']);
});

test('a record with fewer sections draws what it has, Agents and Pages always, and an unnamed section is on More', () => {
  const rail = railOf(flatNav([['Coursework', [page('Coursework', '/p/coursework')]], ['Money', [page('Money', '/p/money')]]], 0, WORDS));
  assert.deepEqual(rail.places.map((i) => i.label), ['Today', 'Agents', 'Pages', 'Money']);
  assert.equal(rail.places[1]?.href, AGENTS_SETTINGS, 'with no agents page, Agents opens where agents are connected');
  assert.deepEqual(rail.rest.map((i) => i.label), ['Coursework', 'Activity']);
  const held = railOf(flatNav([['Money', [page('Money', '/p/money')]]], 0, WORDS), [], { agents: AGENTS_PAGE });
  assert.equal(held.places.find((i) => i.label === 'Agents')?.href, AGENTS_PAGE);
});

test("Board is a view under Work, and the Work screen's own page is not a view of it", () => {
  const rail = railOf(flatNav(SECTIONS, 0, WORDS, { work: WORK }));
  assert.deepEqual(
    Object.entries(rail.views).map(([key, list]) => [key, list.map((e) => e.title)]),
    [['work', ['Board']]],
  );
});

test("a section's second page is a view under it, and a tabbed section's strip keeps its own", () => {
  type Tabbed = Entry & { tabs?: true };
  const team: [string, Tabbed[]][] = [
    ['Team', [page('Cycles', '/p/cycles'), page('Agent work', '/p/agent-work')]],
    ['Guide', [{ ...page('Guide', '/p/guide'), tabs: true }, { ...page('Steps', '/p/steps'), tabs: true }]],
  ];
  const rail = railOf(flatNav(team, 0, WORDS));
  assert.deepEqual(
    Object.entries(rail.views).map(([key, list]) => [key, list.map((e) => e.title)]),
    [['section:Team', ['Agent work']]],
  );
  const placed = rail.rest.find((i) => i.label === 'Team');
  assert.ok(placed && isHere(placed, '/p/agent-work'));
});

test('"2 working" opens the Agents place, wherever the rail put it, and the agents page on a record without one', () => {
  const rail = railOf(flatNav(SECTIONS, 3, WORDS, { work: WORK }));
  assert.equal(agentsHref([...rail.places, ...rail.rest]), '/p/agents');
  const renamed = [{ key: 'section:Agents', href: '/p/crew', label: 'Agents', icon: 'session', near: ['/p/crew'] }];
  assert.equal(agentsHref(renamed), '/p/crew', "the Agents place was passed over for the pack's page");
  assert.equal(agentsHref(rail.places.filter((i) => i.label !== 'Agents')), AGENTS_PAGE);
});

/* A SHOP'S RECORD AFTER SIGN-UP (use case 6): the rules gave Money and People, the shop use case its section, in the
   order they were made. The shop's section is Shop today and Orders once the use case folds; both rank the same. */
const shopOf = (name: string): [string, Entry[]] => [name, [page('Orders', '/p/orders'), page('Products', '/p/products')]];
const shop = (name: string): [string, Entry[]][] => [['Money', [page('Money', '/p/money')]], ['People', [page('People', '/p/people')]], shopOf(name)];

test("a shop's orders stand where Work would, on the rail and on the phone's bar", () => {
  for (const name of ['Orders', 'Shop']) {
    const rail = railOf(flatNav(shop(name), 0, WORDS));
    assert.deepEqual(rail.places.map((i) => i.label), ['Today', name, 'Agents', 'Pages', 'People', 'Money']);
    assert.equal(rail.places[1]?.href, '/p/orders', 'the place opens the Orders page, where the week offer is drawn');
    assert.deepEqual(tabsOf(rail.places).map((i) => i.label), ['Today', name, 'Agents', 'Pages']);
    assert.deepEqual(rail.rest.map((i) => i.label), ['Activity']);
  }
});

/* A RECORD AFTER SIGN-UP (use case 1): Services is a section whose list holds nothing yet. Which sections a record has
   is the shell's to say (`layoutOf` leaves out a page over a list with nothing in it), and the rail draws the sections
   it is handed and no others: it is told no counts, so it can neither keep an empty place nor drop one. */
const solo = (services: boolean): [string, Entry[]][] => [
  ['People', [page('People', '/p/people')]],
  ['Money', [page('Money', '/p/money')]],
  ...(services ? [['Services', [page('Renewals', '/p/estate')]] as [string, Entry[]]] : []),
  ['Dashboard', [page('Dashboard', '/p/dashboard')]],
];

test('a section the shell left out is nowhere, and it is on the More page once it is handed in', () => {
  const before = railOf(flatNav(solo(false), 0, WORDS));
  const drawn = [...before.places, ...before.rest];
  assert.deepEqual(drawn.map((i) => i.label), ['Today', 'Agents', 'Pages', 'People', 'Money', 'Dashboard', 'Activity']);
  assert.ok(!drawn.some((i) => i.href === '/p/estate'), 'the rail drew a place nobody handed it');
  assert.deepEqual(Object.keys(before.views), []);
  const after = railOf(flatNav(solo(true), 0, WORDS));
  assert.deepEqual([...after.places, ...after.rest].map((i) => i.label), ['Today', 'Agents', 'Pages', 'People', 'Money', 'Services', 'Dashboard', 'Activity']);
  assert.equal(after.rest.find((i) => i.label === 'Services')?.href, '/p/estate');
});

test("a starter's own sections are on the More page, in the order their pages declare, until he lifts one", () => {
  const placed = (title: string, href: string, place: number): Entry => ({ ...page(title, href), place });
  const sections: [string, Entry[]][] = [
    ['Dashboard', [placed('Dashboard', '/p/dashboard', 70)]],
    ['Money', [placed('Money', '/p/money', 40)]],
    ['Goals', [placed('Goals', '/p/goals', 20)]],
    ['Projects', [placed('Projects', '/p/projects', 30)]],
  ];
  const rail = railOf(flatNav(sections, 0, WORDS));
  assert.deepEqual(rail.places.map((i) => i.label), ['Today', 'Agents', 'Pages', 'Projects', 'Money']);
  assert.deepEqual(rail.rest.map((i) => i.label), ['Goals', 'Dashboard', 'Activity']);
  const named = railOf(flatNav(sections, 0, WORDS), ['section:Goals']);
  assert.deepEqual(named.places.map((i) => i.label), ['Today', 'Goals', 'Agents', 'Pages', 'Projects', 'Money']);
});

test("his own pick still wins on the phone's bar, after Today", () => {
  const rail = railOf(flatNav(SECTIONS, 3, WORDS, { work: WORK }));
  assert.deepEqual(tabsOf(rail.places, 5, ['/p/money', '/p/portfolio']).map((i) => i.label), ['Today', 'Money', 'Projects']);
});

test('HIS ORDER OF PLACES WINS ON THE RAIL (P1, 24 Nov): Projects above Work, and the phone bar keeps its four', () => {
  const order = ['section:Projects', 'section:Work', '/p/money'];
  const rail = railOf(flatNav(SECTIONS, 0, WORDS, { work: WORK }), order);
  assert.deepEqual(rail.places.map((i) => i.label), ['Today', 'Projects', 'Work', 'Agents', 'Pages', 'People', 'Money']);
  assert.deepEqual(tabsOf(rail.places).map((i) => i.label), ['Today', 'Work', 'Agents', 'Pages']);
  /* A PAGE ORDER ALONE MOVES NO PLACE. */
  const pages = railOf(flatNav(SECTIONS, 0, WORDS, { work: WORK }), ['/p/money']);
  assert.deepEqual(pages.places.map((i) => i.label), ['Today', 'Work', 'Agents', 'Pages', 'Projects', 'People', 'Money']);
});

test('A PAGE MADE A PLACE OF ITS OWN STANDS AFTER MONEY (P1), or where he put it, and a page named as a section stays in it', () => {
  const nav = [
    { title: 'Money', href: '/p/money', section: 'Money', icon: 'wallet', order: 1 },
    { title: 'Gold and investments', href: '/p/holdings', section: 'Money', icon: 'chart', order: 2 },
    { title: 'People', href: '/p/people', section: 'People', icon: 'people', order: 3 },
  ];
  const out = lifted(nav, ['/p/holdings', '/p/people']);
  assert.deepEqual(out.map((e) => [e.section, e.lifted ?? false]), [['Money', false], ['Gold and investments', true], ['People', false]]);
  const plain = railOf(flatNav(arrange(out, []), 0, WORDS));
  assert.deepEqual(plain.places.map((i) => i.label), ['Today', 'Agents', 'Pages', 'People', 'Money', 'Gold and investments']);
  /* AND IT KEEPS THE SECTION ITS PAGE CAME OUT OF, which the sidebar draws it under (`nestOf`). */
  assert.deepEqual(plain.places.map((i) => i.under ?? null), [null, null, null, null, null, 'Money']);
  const order = ['section:Gold and investments', 'section:Money'];
  const rail = railOf(flatNav(arrange(out, order), 0, WORDS), order);
  assert.deepEqual(rail.places.map((i) => i.label), ['Today', 'Gold and investments', 'Money', 'Agents', 'Pages', 'People']);
  assert.equal(rail.places[1]?.lifted, true);
  assert.equal(placeKey(rail.places[1]!), 'section:Gold and investments');
});

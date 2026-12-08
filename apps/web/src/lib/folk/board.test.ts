import { test } from 'node:test';
import assert from 'node:assert/strict';

import { REGISTERS as SEED } from '@braindog/seed';

import type { Names } from '../record/remote.ts';
import type { Entry, Fields, RegisterDecl } from '../record/schema.ts';
import { shapeOf } from '../work/board.ts';
import type { TaskRow, WhoseContext } from '../work/whose.ts';
import {
  betweenOf,
  companiesOf,
  countSaid,
  draftOf,
  firstSentence,
  folkOf,
  headLine,
  lineOf,
  metOf,
  names,
  namesFor,
  nextOf,
  peopleOf,
  personOf,
  shownOf,
  standSaid,
  touchSaid,
} from './board.ts';
import { peopleHomeOf } from './home.ts';
import { QUIET_MS, wayOf } from './kept.ts';

const PEOPLE = SEED.people as unknown as RegisterDecl;
const ORGS = SEED.organisations as unknown as RegisterDecl;
const folk = folkOf(PEOPLE, 'note')!;
const shape = shapeOf(SEED.tasks as unknown as RegisterDecl);
const TODAY = '2026-12-02';
/* The reader is person 1. */
const ctx: WhoseContext = { today: TODAY, me: new Set([1]), sessions: [] };

const named = (pairs: [string, string][]): Names => new Map(pairs) as unknown as Names;
const NAMES = named([
  ['organisations#4', 'Brightwell'],
  ['things#7', 'Kiln'],
  ['things#8', 'Portage'],
]);

let n = 10;
const entry = (fields: Fields, seq = n++): Entry => ({ seq, fields, version: 1, created: '2026-11-01T10:00:00Z', by: 'you' });
const task = (fields: Fields, created = '2026-11-14T09:00:00Z'): TaskRow => ({ seq: n++, fields: { what: 'Something', state: 'open', ...fields }, version: 1, created });

test('the people list is read by the roles it declares and by its own labels', () => {
  assert.equal(folk.list, PEOPLE.id);
  assert.equal(folk.note, 'note', 'the page names the field an agent reads');
  assert.equal(folk.relation, 'relation');
  assert.equal(folk.titles, 'titles');
  assert.equal(folk.city, 'city');
  assert.equal(folk.country, 'country');
  assert.equal(folk.orgTo, ORGS.id);
  assert.equal(folkOf({ ...PEOPLE, meets: undefined } as unknown as RegisterDecl), null, 'a list that does not say who people are is no people list');
});

test('a person reads as their titles, where they work, what they are to you and where they live', () => {
  const p = personOf(entry({ name: 'Jo Okonkwo', titles: ['Head of design'], org: 4, relation: 'mentor', city: 'Lagos', country: 'Nigeria', projects: [7] }), folk, NAMES);
  assert.equal(p.first, 'Jo');
  assert.equal(p.line, 'Head of design, Brightwell');
  assert.equal(headLine(p), 'Head of design, Brightwell · Mentor · Lagos, Nigeria');
  assert.deepEqual(p.org, { seq: 4, name: 'Brightwell' });
  assert.deepEqual(
    p.projects.map((x) => x.name),
    ['Kiln'],
  );
});

test('with no titles the line is the first sentence of their note, else what they do and where, else their projects', () => {
  assert.equal(lineOf({ titles: [], org: null, roleWord: null, note: 'Runs the studio and signs off releases. Prefers mail.', projects: [] }), 'Runs the studio and signs off releases.');
  assert.equal(lineOf({ titles: [], org: { name: 'Brightwell' }, roleWord: 'Contractor', note: 'Log', projects: [] }), 'Contractor at Brightwell');
  assert.equal(lineOf({ titles: [], org: null, roleWord: null, note: null, projects: [{ name: 'Kiln' }, { name: 'Portage' }] }), 'Kiln, Portage');
  assert.equal(lineOf({ titles: ['CPO at Brightwell'], org: { name: 'Brightwell' }, roleWord: null, note: null, projects: [] }), 'CPO at Brightwell', 'a title that names the company does not say it twice');
  assert.equal(lineOf({ titles: [], org: { name: 'Kiln' }, roleWord: null, note: null, projects: [{ name: 'Kiln' }] }), 'Kiln', 'a project named as the company is said once');
  assert.equal(firstSentence('Log\n- 2026-08-14: recorded'), null, 'a heading is not a sentence');
});

test('the list leaves out the reader and anyone folded into another, the most recently in touch first', () => {
  const rows = [
    entry({ name: 'Ada Brook', in_touch: '2026-11-02' }),
    entry({ name: 'You', self: true, in_touch: '2026-12-01' }),
    entry({ name: 'Old Ada', merged_into: 3 }),
    entry({ name: 'Cy Moss', in_touch: '2026-11-30' }),
    entry({ name: 'Never Met' }),
  ];
  assert.deepEqual(
    peopleOf(rows, folk, NAMES).map((p) => p.name),
    ['Cy Moss', 'Ada Brook', 'Never Met'],
  );
});

test('a task names a person by their whole name or a first name long enough to be theirs, as a whole word', () => {
  const said = namesFor({ name: 'Jo Okonkwo (Joanna)' }, ['jo@example.com', 'Joanna O']);
  assert.deepEqual(said, ['Jo Okonkwo', 'Joanna O']);
  assert.ok(names('Send Jo Okonkwo the draft', said));
  assert.ok(!names('Join the call', namesFor({ name: 'Jo' })), 'a name inside a word is not the name');
  assert.ok(names('Ask Cyril about it', namesFor({ name: 'Cyril Moss' })));
  /* A FIRST NAME THAT IS AN EVERYDAY WORD is not taken alone: "will" and "may" name nobody, the whole name still does. */
  assert.deepEqual(namesFor({ name: 'Will Archer' }), ['Will Archer']);
  assert.ok(!names('Will check the lease', namesFor({ name: 'Will Archer' })));
  assert.ok(!names('Pay rent in May', namesFor({ name: 'May Lindqvist' })));
  assert.ok(names('Send Will Archer the deck', namesFor({ name: 'Will Archer' })));
});

test('what is open between you: theirs is what they hold or what waits on them, yours is what you hold that names them', () => {
  const tasks = [
    task({ what: 'Countersign the lease', owner: 1, waits: 5 }, '2026-11-20T09:00:00Z'),
    task({ what: 'Review the Kiln contract', owner: 5 }),
    task({ what: 'Send Cyril the invoice', owner: 1, by: '2026-12-02' }),
    task({ what: 'Call Cyril back', owner: 1, by: '2026-12-20' }),
    task({ what: 'Ask Cyril for the keys', owner: 9 }),
    task({ what: 'Unrelated', owner: 1, by: '2026-12-02' }),
    task({ what: 'Send Cyril the old invoice', owner: 1, state: 'done' }),
  ];
  const b = betweenOf(tasks, shape, ctx, 5, namesFor({ name: 'Cyril Moss' }));
  assert.deepEqual(
    b.map((x) => [x.from, x.title]),
    [
      ['you', 'Send Cyril the invoice'],
      ['them', 'Review the Kiln contract'],
      ['them', 'Countersign the lease'],
      ['you', 'Call Cyril back'],
    ],
    "in Work's order: today, then waiting (the longest waiting first), then later; a task somebody else holds is not between the two of you",
  );
  assert.equal(b[0]!.when, 'today');
  assert.equal(b[1]!.when, 'since 14 Nov');
  assert.equal(standSaid(b), 'You owe them 2, 1 this week. They owe you 2, the oldest since 14 Nov.');
  assert.equal(standSaid([]), 'Nothing is open between you.');
  /* NEXT IS THE SOONEST DATED FROM TODAY ON, never a late one. */
  assert.deepEqual(nextOf(b, '2026-12-02'), { seq: b[0]!.seq, title: 'Send Cyril the invoice', when: 'today' });
  assert.deepEqual(nextOf(b, '2026-12-05')?.title, 'Call Cyril back');
  assert.equal(nextOf(b, '2026-12-21'), null);
});

test('the draft is his to send: a greeting, what he owes them and what he waits on, by title', () => {
  const d = draftOf('Cyril', [
    { seq: 1, from: 'you', title: 'Send the invoice', when: 'today', section: 'today', late: false, since: '2026-11-30', due: '2026-12-02' },
    { seq: 2, from: 'them', title: 'Review the contract', when: 'since 14 Nov', section: 'waiting', late: false, since: '2026-11-14', due: '' },
  ]);
  assert.equal(d, 'Hi Cyril,\n\nAn update on what I owe you:\n- Send the invoice\n\nAnd where are we on:\n- Review the contract\n');
});

test('where you met is dated lines, newest first, with no ids or addresses in the words', () => {
  const met = metOf(['2026-10-23 · commit 8b1e4d0 in portage', '2026-11-20 · mail from jo@example.com about the launch', 'Met at the fair']);
  assert.deepEqual(met, [
    { day: '2026-11-20', text: 'Mail from about the launch' },
    { day: '2026-10-23', text: 'Commit in portage' },
    { day: null, text: 'Met at the fair' },
  ]);
  assert.equal(touchSaid('2026-11-20', met, TODAY), '20 Nov, Mail from about the launch');
  assert.equal(touchSaid(TODAY, [], TODAY), 'Today');
  assert.deepEqual(metOf(['2026-12-02 · Arrived in mail jo@example.com, 2 Dec; a session']), [{ day: '2026-12-02', text: 'Arrived in mail, 2 Dec; a session' }], 'no space is left before the comma');
});

test('the companies are the ones a person is with or a project is under; the rest are counted as payees', () => {
  const people = peopleOf([entry({ name: 'Jo Okonkwo', org: 4 }), entry({ name: 'Cy Moss', org: 4 })], folk, NAMES);
  const orgs = [entry({ name: 'Brightwell', kind: 'client' }, 4), entry({ name: 'Ashgrove', projects: [8] }, 5), entry({ name: 'Corner Shop' }, 6), entry({ name: 'Gone', retired_on: '2026-01-01' }, 7)];
  const names2 = named([['things#8', 'Portage']]);
  const { companies, payees } = companiesOf(orgs, ORGS, people, names2);
  assert.deepEqual(
    companies.map((c) => [c.name, c.line]),
    [
      ['Brightwell', 'Client · 2 people'],
      ['Ashgrove', 'Portage'],
    ],
  );
  assert.equal(payees, 1, 'a retired one is neither');
  assert.equal(countSaid(31, 9), '31 people · 9 companies');
  assert.equal(countSaid(1, 0), '1 person');
});

test('the page the board draws is known by what it draws: its first list, drawn with faces, about no one row', () => {
  const list = `register.${PEOPLE.id}`;
  const cards = { kind: 'cards', source: list, columns: [{ field: 'name', as: 'who' }, { field: 'note', as: 'reply' }] };
  assert.deepEqual(peopleHomeOf({ page: { requires: [list] }, blocks: [{ kind: 'note' }, cards] }), { list: PEOPLE.id, note: 'note' });
  assert.equal(peopleHomeOf({ page: { requires: [list], param: { register: 'things', seq: 3 } }, blocks: [cards] }), null, "a row's page is the row's");
  assert.equal(peopleHomeOf({ page: { requires: ['register.things', list] }, blocks: [cards] }), null, 'a page that is about another list first');
  assert.equal(peopleHomeOf({ page: { requires: [list] }, blocks: [{ ...cards, columns: [{ field: 'name', as: 'title' }] }] }), null, 'cards with no faces');
});

test('who is shown stays the same person when a re-read sorts the list again', () => {
  const a = { seq: 1 };
  const b = { seq: 2 };
  const c = { seq: 3 };
  /* THE ONE ASKED FOR, whatever the order. */
  assert.equal(shownOf([a, b, c], 2, null, true), b);
  /* NONE ASKED, ON A LAPTOP: the first, then the same one after the list is sorted again, while still listed. */
  assert.equal(shownOf([a, b, c], null, null, true), a);
  assert.equal(shownOf([c, b, a], null, 1, true), a);
  /* GONE FROM THE LIST: the first of it now. */
  assert.equal(shownOf([c, b], null, 1, true), c);
  /* A PHONE ASKS FOR NOBODY AND SHOWS THE LIST. */
  assert.equal(shownOf([a, b], null, 1, false), null);
  assert.equal(shownOf([], null, null, true), null);
});

test('a move of the record reads a part again only when what it reads moved, Work at most once a quiet period', () => {
  const at = 1_000_000;
  const kept = { token: 'log 7', wrote: 0, at };
  /* NOTHING READ YET, or this tab wrote since: read. */
  assert.equal(wayOf(undefined, 'log 7', 0, at, 0), 'read');
  assert.equal(wayOf(kept, 'log 7', 1, at + 1, QUIET_MS), 'read');
  /* THE LOG SAYS ITS LIST DID NOT MOVE: kept, however long ago. */
  assert.equal(wayOf(kept, 'log 7', 0, at + 3_600_000, 0), 'kept');
  /* ITS LIST MOVED: the people are read again at once. */
  assert.equal(wayOf(kept, 'log 8', 0, at + 1, 0), 'read');
  /* WORK, KEPT BY THE VERSION: drawn as kept inside its quiet period, read again after it. */
  const work = { token: 'v 41', wrote: 0, at };
  assert.equal(wayOf(work, 'v 42', 0, at + 5_000, QUIET_MS), 'behind');
  assert.equal(wayOf(work, 'v 57', 0, at + QUIET_MS - 1, QUIET_MS), 'behind');
  assert.equal(wayOf(work, 'v 57', 0, at + QUIET_MS, QUIET_MS), 'read');
  /* A CLOCK THAT WENT BACK reads again rather than waiting. */
  assert.equal(wayOf(work, 'v 42', 0, at - 1, QUIET_MS), 'read');
});

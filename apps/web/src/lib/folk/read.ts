/**
 * Everything the People board draws, read in one go: the people list and its declaration, the companies list they point
 * at, and Work's own read of the open tasks (`readWork`), so what is open between the reader and a person is sorted
 * exactly as Work sorts it.
 *
 * THROUGH THE READS THE APP ALREADY HAS: the shared source for both lists (`data/record.ts`, refs turned into numbers
 * with their names and marks) and `readWork` for the tasks. A part refused is drawn as empty, never as a broken screen:
 * a guest may read People and not tasks.
 *
 * AND KEPT PART BY PART (`kept.ts`): a move of the record reads again only what it could have changed, so an agent at
 * work does not have the board walk every list again each time it writes.
 */

import { wrote } from '@braindog/client';

import { live } from '../data/live.svelte.ts';
import { keptToken } from '../data/local-tab.ts';
import { open, type Ask } from '../data/record.ts';
import { orgFieldOf } from '../record/folk.ts';
import type { Names } from '../record/remote.ts';
import type { Entry, RegisterDecl } from '../record/schema.ts';
import { recordToday } from '../record/zone.ts';
import { folkOf, readWork, type Folk, type WorkRead } from './board.ts';
import { QUIET_MS, wayOf, type Kept } from './kept.ts';

export type PeopleRead = {
  folk: Folk;
  people: Entry[];
  orgDecl: RegisterDecl | null;
  orgs: Entry[];
  names: Names;
  work: WorkRead | null;
  today: string;
  /** When Work's part, drawn as last read while the record keeps moving, is read again; `null` when it is current. */
  due: number | null;
  /** The people list stopped short: at the most a read walks (`most`), or at a page that failed (`failed`). */
  cut: 'most' | 'failed' | null;
  /** And the organisations' list. */
  orgsCut: 'most' | 'failed' | null;
};

/** What one board keeps between its reads, part by part (`kept.ts`). One a board, so nothing is kept across readers. */
export type PeopleKept = Map<string, Kept<unknown>>;

/** How many pages of one list a read walks: a hundred rows each. */
const PAGES = 20;

const EVERY: Ask = { filters: [], q: '' };

type Walked = { entries: Entry[]; names: Names; cut: PeopleRead['cut'] };

async function all(register: string): Promise<Walked | null> {
  const src = await open();
  const entries: Entry[] = [];
  let names: Names | null = null;
  let cursor: string | null = null;
  for (let i = 0; i < PAGES; i++) {
    const got = await src.page(register, EVERY, cursor);
    if (!got.ok) return names === null ? null : { entries, names, cut: 'failed' };
    entries.push(...got.value.entries);
    names = names === null ? got.value.names : joinNames(names, got.value.names);
    cursor = got.value.cursor;
    if (cursor === null) break;
  }
  return names === null ? null : { entries, names, cut: cursor === null ? null : 'most' };
}

/**
 * The token a part is kept under: the log's word on its lists where the tab's copy can say at once, else the version
 * the screens re-ask on (`live.version`), which is the move that asked.
 */
async function tokenOf(lists: readonly string[] | null): Promise<string> {
  const moved = `v ${String(live.version)}`;
  if (lists === null) return moved;
  const said = await Promise.race([keptToken(lists), new Promise<null>((done) => setTimeout(() => done(null), 0))]);
  return said !== null && said.startsWith('log ') ? said : moved;
}

/**
 * One part of the board, read again only when `wayOf` says so: what it last read otherwise, and a read that fails draws
 * what was last read rather than nothing. `lists` `null` keeps it by the record's version.
 */
async function part<T>(kept: PeopleKept | undefined, key: string, lists: readonly string[] | null, quiet: number, read: () => Promise<T | null>): Promise<{ value: T | null; due: number | null }> {
  const at = Date.now();
  const token = await tokenOf(lists);
  const w = wrote();
  const was = kept?.get(key) as Kept<T> | undefined;
  const way = wayOf(was, token, w, at, quiet);
  if (was !== undefined && way === 'kept') return { value: was.value, due: null };
  if (was !== undefined && way === 'behind') return { value: was.value, due: was.at + quiet };
  const value = await read().catch(() => null);
  if (value === null) return { value: was?.value ?? null, due: null };
  kept?.set(key, { token, wrote: w, at, value });
  return { value, due: null };
}

/** Two pages' names as one, the marks of both kept. */
function joinNames(a: Names, b: Names): Names {
  const out = new Map([...a, ...b]);
  const marks = new Map([...(a.marks ?? []), ...(b.marks ?? [])]);
  Object.defineProperty(out, 'marks', { value: marks, enumerable: false });
  return out as unknown as Names;
}

type Out = { ok: true; value: PeopleRead } | { ok: false; refusal: { code: string; fix: string } };

/** What the read says of a list that is not people, so the board hands the page back to its own blocks. */
export const NOT_PEOPLE = 'This list does not say who people are.';

/**
 * The board's read of one people list. `noteField` is the field the page draws as who a person is; `kept` is the
 * board's own keeping, so a move of the record reads again only the parts it could have changed (`kept.ts`).
 */
export async function readPeople(list: string, noteField: string | null, kept?: PeopleKept): Promise<Out> {
  const src = await open();
  const schema = await src.schema(list);
  if (!schema.ok) return { ok: false, refusal: { code: schema.refusal.code, fix: schema.refusal.fix } };
  const folk = folkOf(schema.value, noteField);
  if (!folk) return { ok: false, refusal: { code: 'SCHEMA_MISMATCH', fix: NOT_PEOPLE } };
  const orgList = orgFieldOf(schema.value)?.to ?? null;
  const today = recordToday(Date.now());
  const [people, orgSchema, orgs, work] = await Promise.all([
    part(kept, `people ${list}`, [list], 0, () => all(list)),
    orgList ? src.schema(orgList).catch(() => null) : Promise.resolve(null),
    orgList ? part(kept, `orgs ${orgList}`, [orgList], 0, () => all(orgList)) : Promise.resolve(null),
    part(kept, `work ${today}`, null, QUIET_MS, () => readWork(today)),
  ]);
  if (people.value === null) return { ok: false, refusal: { code: 'UNREACHABLE', fix: 'The people list could not be read.' } };
  const names = orgs?.value ? joinNames(people.value.names, orgs.value.names) : people.value.names;
  return {
    ok: true,
    value: {
      folk,
      people: people.value.entries,
      orgDecl: orgSchema?.ok ? orgSchema.value : null,
      orgs: orgs?.value?.entries ?? [],
      names,
      work: work.value,
      today,
      due: work.due,
      cut: people.value.cut,
      orgsCut: orgs?.value?.cut ?? null,
    },
  };
}

/**
 * Everything the People board draws, read in one go: the people list and its declaration, the companies list they point
 * at, and Work's own read of the open tasks (`readWork`), so what is open between the reader and a person is sorted
 * exactly as Work sorts it.
 *
 * THROUGH THE READS THE APP ALREADY HAS: the shared source for both lists (`data/record.ts`, refs turned into numbers
 * with their names and marks) and `readWork` for the tasks. A part refused is drawn as empty, never as a broken screen:
 * a guest may read People and not tasks.
 */

import { open, type Ask } from '../data/record.ts';
import { orgFieldOf } from '../record/folk.ts';
import type { Names } from '../record/remote.ts';
import type { Entry, RegisterDecl } from '../record/schema.ts';
import { recordToday } from '../record/zone.ts';
import { folkOf, readWork, type Folk, type WorkRead } from './board.ts';

export type PeopleRead = {
  folk: Folk;
  people: Entry[];
  orgDecl: RegisterDecl | null;
  orgs: Entry[];
  names: Names;
  work: WorkRead | null;
  today: string;
};

/** How many pages of one list a read walks: a hundred rows each. */
const PAGES = 20;

const EVERY: Ask = { filters: [], q: '' };

async function all(register: string): Promise<{ entries: Entry[]; names: Names } | null> {
  const src = await open();
  const entries: Entry[] = [];
  let names: Names | null = null;
  let cursor: string | null = null;
  for (let i = 0; i < PAGES; i++) {
    const got = await src.page(register, EVERY, cursor);
    if (!got.ok) return names === null ? null : { entries, names };
    entries.push(...got.value.entries);
    names = names === null ? got.value.names : joinNames(names, got.value.names);
    cursor = got.value.cursor;
    if (cursor === null) break;
  }
  return names === null ? null : { entries, names };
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

/** The board's read of one people list. `noteField` is the field the page draws as who a person is. */
export async function readPeople(list: string, noteField: string | null): Promise<Out> {
  const src = await open();
  const schema = await src.schema(list);
  if (!schema.ok) return { ok: false, refusal: { code: schema.refusal.code, fix: schema.refusal.fix } };
  const folk = folkOf(schema.value, noteField);
  if (!folk) return { ok: false, refusal: { code: 'SCHEMA_MISMATCH', fix: NOT_PEOPLE } };
  const orgList = orgFieldOf(schema.value)?.to ?? null;
  const today = recordToday(Date.now());
  const [people, orgSchema, orgs, work] = await Promise.all([
    all(list),
    orgList ? src.schema(orgList).catch(() => null) : Promise.resolve(null),
    orgList ? all(orgList).catch(() => null) : Promise.resolve(null),
    readWork(today).catch(() => null),
  ]);
  if (people === null) return { ok: false, refusal: { code: 'UNREACHABLE', fix: 'The people list could not be read.' } };
  const names = orgs ? joinNames(people.names, orgs.names) : people.names;
  return {
    ok: true,
    value: {
      folk,
      people: people.entries,
      orgDecl: orgSchema?.ok ? orgSchema.value : null,
      orgs: orgs?.entries ?? [],
      names,
      work,
      today,
    },
  };
}

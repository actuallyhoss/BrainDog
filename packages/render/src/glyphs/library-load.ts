/**
 * Fetching the library's icons: a name's directory to learn whether it is one and its place among the drawings, then
 * the shard that holds that place.
 *
 * REACHED ONLY THROUGH `loadLibrary` in `library.ts`, a dynamic import, so none of this is in the entry. It holds the
 * two tables of dynamic imports (`library/table.ts`), each directory and shard a file of its own that a bundler names by
 * its hash, so a page fetches only what it draws and a browser keeps each for good.
 *
 * A NAME IS WRITTEN ONCE, IN ITS DIRECTORY (or the catalog, for the picker), with its place: where it stands in the
 * catalog's order less the bundled names. A shard is the drawings of a run of places and holds no name, so a drawing is
 * found by its place, and whose it is by the name that was learnt there.
 *
 * ONE REQUEST A FILE, HOWEVER MANY ASK. A sidebar of twenty marks asks twenty times in one frame; each directory and
 * shard is fetched once and every caller waits on the same promise.
 */

import { DIRS, SHARDS, STARTS } from './library/table.ts';
import { GLYPH_NAMES } from './names.ts';
import { keepDrawings, learnLibrary, libraryHas, libraryPath, libraryShaped } from './library.ts';

/** Each name's place among the drawings, as the directories and the catalog have said, and the name at each place. */
const placeOf = new Map<string, number>();
const nameAt = new Map<number, string>();
/** The shards that have arrived, each its drawings in place order. */
const arrived = new Map<number, readonly string[]>();
const dirsAsked = new Map<string, Promise<void>>();
const shardsAsked = new Map<number, Promise<void>>();

const prefixOf = (name: string): string => /^tbf?-/u.exec(name)?.[0] ?? '';

const learnPlace = (name: string, place: number): void => {
  placeOf.set(name, place);
  nameAt.set(place, name);
};

/**
 * The directory a name is listed in: its set's prefix and the first two letters of the rest where the generator split a
 * letter that held too many, else the first one. `null` where no directory starts so, which is a name the library lacks.
 */
export function dirOf(name: string): string | null {
  const prefix = prefixOf(name);
  const two = prefix + name.slice(prefix.length, prefix.length + 2);
  if (Object.hasOwn(DIRS, two)) return two;
  const one = prefix + name.slice(prefix.length, prefix.length + 1);
  return Object.hasOwn(DIRS, one) ? one : null;
}

/** The shard that holds a place: the last whose run starts at or before it. */
export function shardAt(place: number): number {
  let lo = 0;
  let hi = STARTS.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (STARTS[mid]! <= place) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Keeps the drawing of each name whose place is known and whose shard has arrived. */
function keepArrived(names: Iterable<string>): void {
  const out: (readonly [string, string])[] = [];
  for (const name of names) {
    const place = placeOf.get(name);
    if (place === undefined) continue;
    const n = shardAt(place);
    const d = arrived.get(n)?.[place - STARTS[n]!];
    if (d !== undefined) out.push([name, d]);
  }
  keepDrawings(out);
}

function readDir(key: string): Promise<void> {
  let asked = dirsAsked.get(key);
  if (asked === undefined) {
    const prefix = prefixOf(key);
    asked = DIRS[key]!().then((m) => {
      for (const entry of m.default.split(' ')) {
        const colon = entry.lastIndexOf(':');
        learnPlace(prefix + entry.slice(0, colon), Number.parseInt(entry.slice(colon + 1), 36));
      }
    });
    /* A DIRECTORY THAT DID NOT ARRIVE IS ASKED AGAIN by the next name that needs it. */
    asked.catch(() => dirsAsked.delete(key));
    dirsAsked.set(key, asked);
  }
  return asked;
}

function readShard(n: number): Promise<void> {
  let asked = shardsAsked.get(n);
  if (asked === undefined) {
    asked = SHARDS[n]!().then((m) => {
      arrived.set(n, m.default);
      /* EVERY NAME KNOWN TO STAND IN IT IS DRAWN AT ONCE, as a shard always drew all it holds. */
      const names: string[] = [];
      for (let place = STARTS[n]!; place < STARTS[n]! + m.default.length; place++) {
        const name = nameAt.get(place);
        if (name !== undefined) names.push(name);
      }
      keepArrived(names);
    });
    asked.catch(() => shardsAsked.delete(n));
    shardsAsked.set(n, asked);
  }
  return asked;
}

/**
 * Learns the place of every name in the catalog without a directory: the catalog's order less the bundled names, which is
 * how the generator numbered the drawings. For the picker, which holds the catalog.
 */
export function indexCatalog(order: readonly string[]): void {
  let place = 0;
  for (const name of order) if (!GLYPH_NAMES.has(name)) learnPlace(name, place++);
}

/** A name's place among the drawings, where it is known. For the tests. */
export const placeFor = (name: string): number | undefined => placeOf.get(name);

/** The shard a name is drawn from, where its place is known. For the picker's tests. */
export const shardFor = (name: string): number | undefined => {
  const place = placeOf.get(name);
  return place === undefined ? undefined : shardAt(place);
};

const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];

/** See `loadLibrary` in `library.ts`. */
export async function load(names: readonly string[]): Promise<void> {
  const wanted = unique(names.filter((n) => libraryShaped(n) && !GLYPH_NAMES.has(n) && libraryHas(n) !== false && libraryPath(n) === undefined));
  if (wanted.length === 0) return;
  const dirs = unique(wanted.filter((n) => !placeOf.has(n)).flatMap((n) => dirOf(n) ?? []));
  const read = await Promise.allSettled(dirs.map(readDir));
  /* A NAME WHOSE DIRECTORY DID NOT ARRIVE IS NOT ANSWERED, so it is still asked for the next time it is drawn; one whose
     directory came and did not list it, or that no directory could list, is no icon. */
  const failed = new Set(dirs.filter((_, i) => read[i]!.status === 'rejected'));
  learnLibrary(wanted.flatMap((n): (readonly [string, boolean])[] => (placeOf.has(n) ? [[n, true]] : failed.has(dirOf(n) ?? '') ? [] : [[n, false]])));
  await Promise.allSettled(unique(wanted.flatMap((n) => shardFor(n) ?? [])).map(readShard));
  /* AND EACH ONE ASKED FOR, whose shard came before its name was learnt. */
  keepArrived(wanted);
}

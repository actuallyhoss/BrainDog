/**
 * Fetching the library's icons: a name's directory to learn whether it is one and which shard draws it, then the shard.
 *
 * REACHED ONLY THROUGH `loadLibrary` in `library.ts`, a dynamic import, so none of this is in the entry. It holds the
 * two tables of dynamic imports (`library/table.ts`), each directory and shard a file of its own that a bundler names by
 * its hash, so a page fetches only what it draws and a browser keeps each for good.
 *
 * ONE REQUEST A FILE, HOWEVER MANY ASK. A sidebar of twenty marks asks twenty times in one frame; each directory and
 * shard is fetched once and every caller waits on the same promise.
 */

import { DIRS, SHARDS } from './library/table.ts';
import { GLYPH_NAMES } from './names.ts';
import { keepDrawings, learnLibrary, libraryHas, libraryPath, libraryShaped } from './library.ts';

/** Which shard draws each name, as the directories and the catalog have said. */
const shardOf = new Map<string, number>();
const dirsAsked = new Map<string, Promise<void>>();
const shardsAsked = new Map<number, Promise<void>>();

const prefixOf = (name: string): string => /^tbf?-/u.exec(name)?.[0] ?? '';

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

function readDir(key: string): Promise<void> {
  let asked = dirsAsked.get(key);
  if (asked === undefined) {
    const prefix = prefixOf(key);
    asked = DIRS[key]!().then((m) => {
      for (const entry of m.default.split(' ')) {
        const colon = entry.lastIndexOf(':');
        shardOf.set(prefix + entry.slice(0, colon), Number.parseInt(entry.slice(colon + 1), 36));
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
    asked = SHARDS[n]!().then((m) => keepDrawings(m.default));
    asked.catch(() => shardsAsked.delete(n));
    shardsAsked.set(n, asked);
  }
  return asked;
}

/**
 * Learns which shard draws every name of the catalog without a directory: the catalog's order less the bundled names,
 * cut into runs of `counts`, which is how the generator cut the shards. For the picker, which holds the catalog.
 */
export function indexCatalog(order: readonly string[], counts: readonly number[]): void {
  let shard = 0;
  let left = counts[0] ?? 0;
  for (const name of order) {
    if (GLYPH_NAMES.has(name)) continue;
    while (left === 0 && shard < counts.length - 1) left = counts[++shard] ?? 0;
    shardOf.set(name, shard);
    left--;
  }
}

/** The shard a name is drawn from, where it is known. For the picker's tests. */
export const shardFor = (name: string): number | undefined => shardOf.get(name);

const unique = <T>(xs: readonly T[]): T[] => [...new Set(xs)];

/** See `loadLibrary` in `library.ts`. */
export async function load(names: readonly string[]): Promise<void> {
  const wanted = unique(names.filter((n) => libraryShaped(n) && !GLYPH_NAMES.has(n) && libraryHas(n) !== false && libraryPath(n) === undefined));
  if (wanted.length === 0) return;
  const dirs = unique(wanted.filter((n) => !shardOf.has(n)).flatMap((n) => dirOf(n) ?? []));
  const read = await Promise.allSettled(dirs.map(readDir));
  /* A NAME WHOSE DIRECTORY DID NOT ARRIVE IS NOT ANSWERED, so it is still asked for the next time it is drawn; one whose
     directory came and did not list it, or that no directory could list, is no icon. */
  const failed = new Set(dirs.filter((_, i) => read[i]!.status === 'rejected'));
  learnLibrary(wanted.flatMap((n): (readonly [string, boolean])[] => (shardOf.has(n) ? [[n, true]] : failed.has(dirOf(n) ?? '') ? [] : [[n, false]])));
  await Promise.allSettled(unique(wanted.flatMap((n) => shardOf.get(n) ?? [])).map(readShard));
}

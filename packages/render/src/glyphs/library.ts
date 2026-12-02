/**
 * `braindog-render/glyphs/library`: the rest of Lucide and all of Tabler, by name, beside the bundled set.
 *
 * NINE THOUSAND ICONS, NONE OF THEM IN THE ENTRY. The bundled set (`core.ts`, `set.ts`, the app's own) answers by name
 * at once from `GLYPH_NAMES`. Every other icon of the library is fetched on demand in small shards, and so is the
 * question of whether a name is one: `library-load.ts` asks a directory of a few hundred bytes for the name, then the
 * shard that draws it. This file holds what has been learnt and no name or path of its own, so it costs the entry
 * nothing it does not need.
 *
 * THREE KINDS OF HOST. One that never says otherwise knows the bundled set alone, and a name beyond it draws nothing, as
 * it always did. One that fetches (the app, `libraryLater`) has a name not yet learnt answer neither yes nor no:
 * `libraryHas` is `null` for a name shaped like one until its directory has answered, and a drawer treats it as a glyph
 * still arriving, an empty well for a moment, never a letter that becomes a picture or a picture that was a letter. One
 * that holds every name (the record, the picker) learns them all at once, and then nothing is ever `null`.
 *
 * Names: Lucide's as Lucide names them (`cake`), Tabler's outline icons as `tb-<name>` and its filled ones as
 * `tbf-<name>`, at most 32 characters, as an `icon:` is.
 *
 * Drawings from Lucide, ISC License, and from Tabler Icons, MIT License; see `NOTICE` beside this file.
 */

/** How a library name is written: a letter first, then letters, digits and single hyphens, at most 32 in all. */
const SHAPE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

/** Whether `name` is written the way a library name is. Not whether it is one. */
export const libraryShaped = (name: string): boolean => name.length <= 32 && SHAPE.test(name);

/** Whether `name` is one of Tabler's filled icons, which are drawn filled rather than stroked. */
export const isFilledGlyph = (name: string): boolean => name.trim().startsWith('tbf-');

/** Every name of the library, where a host has learnt them all. */
let whole: ReadonlySet<string> | null = null;
/** Whether this host fetches what it does not know (`libraryLater`), so a name not yet learnt is not yet no. */
let later = false;
/** What the directories answered, name by name. */
const said = new Map<string, boolean>();
/** The drawings fetched so far, one `d` each in the 24 box. */
const drawn = new Map<string, string>();
const told = new Set<() => void>();

/**
 * Whether `name` is an icon of the library, beyond the bundled set that `GLYPH_NAMES` answers for: `true`, `false`, or
 * `null` while its directory has not answered. A name not written as one is `false` at once.
 */
export function libraryHas(name: string): boolean | null {
  if (!libraryShaped(name)) return false;
  if (whole !== null) return whole.has(name);
  return said.get(name) ?? (later ? null : false);
}

/** Says this host fetches the library as it is drawn (`loadLibrary`), so a name it has not learnt yet may still be one. */
export function libraryLater(): void {
  later = true;
}

/** The drawing of a library icon, once its shard has arrived. */
export const libraryPath = (name: string): string | undefined => drawn.get(name);

/** Calls `fn` whenever names are learnt or drawings arrive, until the returned function is called. */
export function onLibrary(fn: () => void): () => void {
  told.add(fn);
  return () => told.delete(fn);
}

const tell = (): void => {
  for (const fn of told) fn();
};

/** Learns what a directory answered for each name. For `library-load.ts`. */
export function learnLibrary(answers: Iterable<readonly [string, boolean]>): void {
  let changed = false;
  for (const [name, yes] of answers) {
    if (said.get(name) === yes) continue;
    said.set(name, yes);
    changed = true;
  }
  if (changed) tell();
}

/** Learns every name of the library at once, for a host that holds them all: the record, or the picker's catalog. */
export function learnWholeLibrary(names: Iterable<string>): void {
  whole = new Set(names);
  tell();
}

/** Keeps the drawings a shard brought, each by its name. For `library-load.ts`. */
export function keepDrawings(drawings: Iterable<readonly [string, string]>): void {
  let changed = false;
  for (const [name, d] of drawings) {
    if (drawn.get(name) === d) continue;
    drawn.set(name, d);
    changed = true;
  }
  if (changed) tell();
}

/**
 * Fetches what drawing `names` takes: each one's directory where it is not yet known, then the shards that draw the
 * ones the library holds. Settles when every one is drawn or known to be none; never rejects.
 */
export const loadLibrary = (names: readonly string[]): Promise<void> =>
  import('./library-load.ts').then(
    (m) => m.load(names),
    () => learnLibrary(names.map((n) => [n, false] as const)),
  );

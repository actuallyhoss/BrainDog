/**
 * WHAT TODAY'S TILES LAST DREW, KEPT IN THE LOCAL COPY (3 Dec): on a reload, Needs you, Your day, Agents now, New to read
 * and Money stood titled and empty for a second between the kept picture and their reads, while the numbers and Coming
 * up, which Today's own copy holds, were drawn. Now each tile's last content is kept here, drawn as it was the moment the
 * tile is, and its own read swaps the fresh content in where it stands.
 *
 * ONLY WHAT THE TILES DRAW, never the reads behind them: Needs you's first rows as asked, Your day's first rows, the
 * sessions working, the pages and the money tile's figures. Under one answer of the local copy (`data/local.ts`), by the
 * record's address, so it is kept under the copy's rules: one owner at a time, wiped with the copy on a sign-out or
 * Settings' forget, never kept while seeing the record as somebody else, and `always`, drawn at once and read again,
 * never taken for current. It names no list (`DRAWN`), so the record moving since it was kept never drops it: it is the
 * last content as it was, and each tile's read replaces it.
 *
 * SEEDED ONCE A TAB, as Today's copy is looked in (`Home.svelte`), so a tile finds it before it draws.
 */

import type { AskItem } from '../work/ask.ts';
import type { Identity } from '../record/api.ts';
import type { AgentRow } from './today-top.ts';
import type { TodayMoney } from './today-money.ts';

/** A project as a row names it. */
export type KeptProject = { name: string; identity: Identity | null } | null;
/** Needs you as drawn: its first rows, the count it said and how many more were in Work. */
export type KeptNeeds = { rows: { key: string; id: string; item: AskItem; project: KeptProject }[]; total: number; more: number };
/** Your day as drawn: its first rows, how many in all and how many of them late. */
export type KeptDay = { rows: { seq: number; title: string; due: string; project: KeptProject }[]; n: number; late: number };
/** Agents now as drawn. */
export type KeptAgents = { rows: AgentRow[]; sent: string | null };
/** A page New to read draws from. */
export type KeptDoc = { slug: string; title: string; kind: string; project: string | null; written: string | null; waits: number; version: number };

/** What is kept. A part absent was never drawn on this device; `null` is a tile that had nothing to draw. */
export type KeptTiles = { needs?: KeptNeeds | null; day?: KeptDay | null; agents?: KeptAgents | null; read?: KeptDoc[]; money?: TodayMoney | null };

const NAME = 'TodayTiles';
/** Bump when a part's shape changes: a copy of another version is not drawn. */
const VERSION = 1;

/** What this tab holds of each record's, merged: a keep adds a part and writes the whole. */
const held = new Map<string, KeptTiles>();
/** What was written last, by record, so a read that answered the same writes nothing. */
const written = new Map<string, string>();
const seeding = new Map<string, Promise<KeptTiles | null>>();

/** What this tab holds for `base` now, without waiting: the copy once seeded, with what was drawn since. */
export const tilesHeld = (base: string): KeptTiles | null => held.get(base) ?? null;

/** Take what the copy kept for `base`, once a record a tab. What a tile drew in this tab already stands over it. */
export function seedTiles(base: string): Promise<KeptTiles | null> {
  let p = seeding.get(base);
  if (p) return p;
  p = import('$lib/data/local-tab.ts')
    .then(
      (m) =>
        new Promise<KeptTiles | null>((done) => {
          const take = (near: { value: unknown } | null): void => {
            const v = near?.value as { v?: unknown; tiles?: unknown } | null | undefined;
            if (v && v.v === VERSION && typeof v.tiles === 'object' && v.tiles !== null) held.set(base, { ...(v.tiles as KeptTiles), ...held.get(base) });
            done(held.get(base) ?? null);
          };
          void m.nearLocal<unknown>(NAME, base, base, take).then(take, () => done(held.get(base) ?? null));
        }),
    )
    .catch(() => held.get(base) ?? null);
  seeding.set(base, p);
  return p;
}

/** Keep what a tile just drew from its own read, beside what is kept for the others. */
export function keepTiles(part: KeptTiles, base: string): void {
  /* AS PLAIN JSON: what a tile holds are reactive proxies, which the copy would refuse. */
  const plain = JSON.parse(JSON.stringify(part)) as KeptTiles;
  held.set(base, { ...held.get(base), ...plain });
  void (async () => {
    await seedTiles(base);
    const next = { ...held.get(base), ...plain };
    held.set(base, next);
    const said = JSON.stringify(next);
    if (written.get(base) === said) return;
    written.set(base, said);
    const [tab, local] = await Promise.all([import('$lib/data/local-tab.ts'), import('$lib/data/local.ts')]);
    tab.keepLocal(NAME, base, [local.DRAWN], { v: VERSION, tiles: next }, tab.localTicket(), {}, { always: true });
  })().catch(() => undefined);
}

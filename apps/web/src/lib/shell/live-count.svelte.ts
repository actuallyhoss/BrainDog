/**
 * A PLACE'S COUNT AS ITS OWN PAGE COUNTS IT, so the sidebar and the phone's More never say one number beside a page that
 * says another (the owner, 3 Dec). Projects says how many are live (`liveOf` in `home/projects-board.ts`); People says how
 * many people the People page lists (`readFolk` in `side-read.ts`: never the reader, never one merged into another).
 *
 * TOLD BY THE PAGE AS IT COUNTS, OR BY THE QUIET READ (`live-read.ts`) on a device the page has not counted it on, and
 * kept on this device for the record and the person, as the sidebar keeps its other counts (`COUNTS_KEY`), with when it
 * was counted, so the next screen draws it at once and a count gone old is read again quietly. Until one of them has
 * counted it, the sidebar draws no number rather than another one.
 */

import { COUNTS_KEY, countsEntry, countsKept } from './side.ts';
import { keptPerson } from './side-copy.ts';

/** The live count's key among the sidebar's counts. */
const LIVE = 'live-count';
/** A people list's count's key. */
export const folkKey = (list: string): string => `folk:${list}`;
/** When a count was counted, in milliseconds, under its own key with this end. */
const AT = '@';
const atKey = (key: string): string => (key === LIVE ? 'live-at' : `${key}${AT}`);

/** What this tab was told, by record and then key. */
const heard = $state<Record<string, Record<string, number>>>({});
/** When this tab was told it: not drawn, so not a rune. */
const heardAt = new Map<string, number>();

const store = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** What is kept on this device for `base` and the person its shell was read for, or `null`. */
function keptOf(base: string): Record<string, number> | null {
  const s = store();
  if (!s) return null;
  try {
    return countsKept(s.getItem(COUNTS_KEY), base, keptPerson(base));
  } catch {
    return null;
  }
}

/** The count under `key` on the record at `base`, as its page last counted it; `null` before it has. */
export function countNow(base: string, key: string): number | null {
  return heard[base]?.[key] ?? keptOf(base)?.[key] ?? null;
}

/** Whether the count under `key` was counted within `ms` of `now`, in this tab or as kept on this device. */
export function countFresh(base: string, key: string, ms: number, now: number = Date.now()): boolean {
  const at = heardAt.get(`${base} ${key}`) ?? keptOf(base)?.[atKey(key)] ?? null;
  return at !== null && now >= at && now - at < ms;
}

/** A count told as its page counts it or the quiet read answers, and kept on this device for the next screen. */
export function heardCount(base: string, key: string, n: number, now: number = Date.now()): void {
  heardAt.set(`${base} ${key}`, now);
  if (heard[base]?.[key] !== n) heard[base] = { ...heard[base], [key]: n };
  const s = store();
  const person = keptPerson(base);
  if (!s || person === null) return;
  try {
    s.setItem(COUNTS_KEY, countsEntry(s.getItem(COUNTS_KEY), base, person, { [key]: n, [atKey(key)]: now }));
  } catch {
    /* A full or refused store keeps nothing; the page tells it again next time. */
  }
}

/** How many projects are live on the record at `base`, as the Projects page last counted them; `null` before it has. */
export const liveNow = (base: string): number | null => countNow(base, LIVE);
/** Whether the live count for `base` was counted within `ms` of `now`. */
export const liveFresh = (base: string, ms: number, now: number = Date.now()): boolean => countFresh(base, LIVE, ms, now);
/** The live count, told as the Projects page's board lands or the light read answers. */
export const heardLive = (base: string, n: number, now: number = Date.now()): void => heardCount(base, LIVE, n, now);

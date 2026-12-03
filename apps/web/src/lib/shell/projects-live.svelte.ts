/**
 * HOW MANY PROJECTS ARE LIVE, AS THE PROJECTS PAGE COUNTS THEM (`liveOf` in `home/projects-board.ts`): the sidebar's
 * Projects says this number, so it never says one number beside a page that says another (the owner, 3 Dec).
 *
 * TOLD BY THE PAGE WHEN ITS BOARD LANDS, and kept on this device for the record and the person (`COUNTS_KEY`, as the
 * sidebar keeps its other counts), so the next screen draws it at once. Live needs each project's week (its tasks, runs and
 * moves), which only the page reads: until it has been read, the sidebar draws no number rather than another one.
 */

import { COUNTS_KEY, countsEntry, countsKept } from './side.ts';
import { keptPerson } from './side-copy.ts';

/** The kept count's key among the sidebar's counts. */
const LIVE = 'projects-live';

const heard = $state<Record<string, number>>({});

const store = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** The count kept on this device for `base` and the person its shell was read for, or `null`. */
function kept(base: string): number | null {
  const s = store();
  if (!s) return null;
  try {
    return countsKept(s.getItem(COUNTS_KEY), base, keptPerson(base))?.[LIVE] ?? null;
  } catch {
    return null;
  }
}

/** How many projects are live on the record at `base`, as the Projects page last counted them; `null` before it has. */
export function liveNow(base: string): number | null {
  return heard[base] ?? kept(base);
}

/** The Projects page's count, told as its board lands, and kept on this device for the next screen. */
export function heardLive(base: string, n: number): void {
  if (heard[base] === n) return;
  heard[base] = n;
  const s = store();
  const person = keptPerson(base);
  if (!s || person === null) return;
  try {
    s.setItem(COUNTS_KEY, countsEntry(s.getItem(COUNTS_KEY), base, person, { [LIVE]: n }));
  } catch {
    /* A full or refused store keeps nothing; the page tells it again next time. */
  }
}

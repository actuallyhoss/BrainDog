/**
 * WHAT NEEDS YOU, AS WORK COUNTS IT (`needs.ts` `needsTotal`), held for the shell: the sidebar's Work badge, the phone's
 * tab and the dock say this number, so they never say 1 while Needs you lists 7. Today's tile and Work tell it as they
 * draw; on any other screen the shell counts it once the page is quiet (`needs-count.ts`). `null` until one is counted,
 * and no badge is drawn until then: `boot` counts the questions alone, and its number drawn first and then changed was
 * a wrong number on screen (the owner, 3 Dec: "1, then 7").
 *
 * THE NEWEST WORD WINS, NEVER THE LAST TO ARRIVE. Each count says when what it counts was asked of the record; one asked
 * before the count held now is dropped, so a slow read never sets an older number, and the shell never undoes what Work or
 * Today said as an answer was given there (they tell it with the moment they tell it, so it is the newest).
 */
import { untrack } from 'svelte';

const heard = $state<{ n: number | null; drawing: number }>({ n: null, drawing: 0 });
/* WHEN THE COUNT HELD NOW WAS ASKED. Plain: nothing draws it, and an effect that tells a count must not hear itself. */
let heardAt = Number.NEGATIVE_INFINITY;

/** The count Work last worked out, or `null` before one. */
export const needsHeard = (): number | null => heard.n;

/**
 * Told by whoever worked it out, with when what it counts was asked (`performance.now()`): a screen drawing it tells it
 * now. A count asked before the one held is dropped; `false` then.
 */
export function heardNeeds(n: number, asked: number = performance.now()): boolean {
  if (asked < heardAt) return false;
  heardAt = asked;
  heard.n = n;
  return true;
}

/** Whether a screen that counts it itself is drawn now, so the shell does not read Work twice. */
export const needsDrawn = (): boolean => heard.drawing > 0;

/**
 * Today's tile and Work hold this while drawn: `$effect(() => drawingNeeds())`. UNTRACKED: `+=` reads the count it
 * writes, so the effect that holds it depended on its own write and ran again without end (`effect_update_depth_exceeded`
 * on Today and Work).
 */
export function drawingNeeds(): () => void {
  untrack(() => (heard.drawing += 1));
  return () => untrack(() => (heard.drawing -= 1));
}

/** The shell counts at most once a minute on its own: Work's whole read is too much to ask on every move of a busy record. */
export const COUNT_EVERY = 60_000;
/** And never before the page is quiet. */
export const COUNT_QUIET = 1_200;

/** How long the shell waits before its next count, from when it last asked one. */
export const countWait = (last: number, now: number): number => Math.max(COUNT_QUIET, last + COUNT_EVERY - now);

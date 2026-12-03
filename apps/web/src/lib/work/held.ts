/**
 * WHAT WAS ANSWERED OR TICKED ON SCREEN, HELD ONLY UNTIL A READ CAN SHOW IT. Work and Today draw an answer at once and
 * keep its key, so the row stays answered while the record catches up. Kept for ever, the key hid the same task when an
 * agent handed it back again, and a task ticked here and opened again elsewhere stayed struck through.
 *
 * EACH KEY CARRIES WHEN ITS WRITE LANDED (`markNow`), or `OUT` while it is still going. A read asked after a write landed
 * shows that write itself, so when such a read lands the key is let go and the row is drawn as the record says; a read
 * asked before it, or a write still out, keeps the key.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it.
 */

/** A write still going: held whatever read lands. */
export const OUT = Number.POSITIVE_INFINITY;

/** The tab's own clock for these marks, which never runs back as the wall clock can. */
export const markNow = (): number => performance.now();

/**
 * What a read asked at `asked` may not show yet, of what is held by key: writes still out, and writes that landed after
 * it was asked. `markOf` reads each one's mark.
 */
export function stillHeld<K extends PropertyKey, V>(held: Readonly<Record<K, V>>, asked: number, markOf: (v: V) => number): Record<K, V> {
  const kept = {} as Record<K, V>;
  for (const [k, v] of Object.entries(held) as [K, V][]) if (markOf(v) >= asked) kept[k] = v;
  return kept;
}

/** The same for marks held as they are. */
export const marksHeld = <K extends PropertyKey>(marks: Readonly<Record<K, number>>, asked: number): Record<K, number> => stillHeld(marks, asked, (at) => at);

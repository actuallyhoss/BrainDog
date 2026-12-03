/**
 * WORK'S ROW CURSOR, WHICH IS ONLY EVER A ROW YOU CAN SEE. `j` and `k` walk the rows drawn now, in the order they are
 * drawn; `x`, Delete and Enter act on the row the cursor is on only while it is in view and holds the focus, so a key
 * never ticks or drops a task that is filtered out, scrolled away or was left behind by a click.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it. The screen hands it the rows by number (`data-task`).
 */

/**
 * Where `j` (`down`) or `k` goes: from the row the cursor is on to its neighbour, or with none on a row in view, to the
 * first row in view for `j` and the last for `k`, else the first row there is. `null` with no rows.
 */
export function stepTo(order: readonly number[], at: number | null, down: boolean, inView: readonly number[]): number | null {
  if (order.length === 0) return null;
  const i = at === null ? -1 : order.indexOf(at);
  if (i >= 0) return order[down ? Math.min(order.length - 1, i + 1) : Math.max(0, i - 1)]!;
  const seen = order.filter((s) => inView.includes(s));
  return (down ? seen[0] : seen.at(-1)) ?? order[0]!;
}

/** The row to move to once the cursor's row is gone (ticked off a board, dropped): the next, else the one before. */
export function nextAfter(order: readonly number[], gone: number): number | null {
  const i = order.indexOf(gone);
  if (i < 0) return null;
  return order[i + 1] ?? order[i - 1] ?? null;
}

/**
 * WHAT THE PEOPLE BOARD READS AGAIN WHEN THE RECORD MOVES. Every move the tab hears asks the board again, and the record
 * moves every few seconds while agents work, so each part keeps what it last read and is read again only when it could
 * have changed: the people and their organisations when their own list moved (by the log's word, or the record's version
 * where the tab's copy cannot say), and Work's read of the open tasks at most once a quiet period, since what it reads
 * (the tasks, who is at work, what waits on him) moves with nearly every move. A write this tab sent reads every part
 * again at once.
 *
 * PURE: `wayOf` decides, `read.ts` reads; `board.test.ts` holds each rule.
 */

/** How long Work's part stands while the record keeps moving. */
export const QUIET_MS = 30_000;

/** A part as last read: what it was read under (the lists' token, this tab's writes) and when. */
export type Kept<T> = { token: string; wrote: number; at: number; value: T };

/**
 * Whether a part is read now (`read`), drawn as kept because nothing it reads moved (`kept`), or drawn as kept until its
 * quiet period ends (`behind`, read again then).
 */
export function wayOf(kept: Omit<Kept<unknown>, 'value'> | undefined, token: string, wrote: number, now: number, quiet: number): 'read' | 'kept' | 'behind' {
  if (kept === undefined || kept.wrote !== wrote) return 'read';
  if (kept.token === token) return 'kept';
  return quiet > 0 && now >= kept.at && now - kept.at < quiet ? 'behind' : 'read';
}

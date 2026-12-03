/**
 * THE AGENTS BOARD, READ QUIETLY FOR THE RAIL (3 Dec): who is working is the board's Working group wherever the board
 * is shown to this reader (`home/board-working.ts`), so a screen that never reads the board still has its count told.
 * Read once the screen is at rest, again when `boot`'s runs move and every half minute while the tab is seen, as the
 * Agents page reads its own; never while a read is out, and never sooner than `WORKING_HELD_MS` after the last one,
 * whichever screen read it. A record that does not show this reader the board leaves `boot`'s list to say it.
 */

import { boardFresh, heardNoBoard, heardWorking } from '../home/waits.svelte.ts';

/** How long a board read is taken as current: the Agents page reads its own every 30 s. */
export const WORKING_HELD_MS = 20_000;

const out = new Set<string>();
/** The records that refused this tab the board: not asked again until the page is loaded again. */
const refused = new Set<string>();

/** Read the board for `base` where nothing read it within `held` ms, and tell the rail its Working sessions. */
export async function refreshWorking(base: string, held: number = WORKING_HELD_MS, now: number = Date.now()): Promise<void> {
  if (out.has(base) || refused.has(base) || boardFresh(base, held, now)) return;
  out.add(base);
  try {
    const [{ readBoard }, { boardWorking }] = await Promise.all([import('../record/conversation-live.ts'), import('../agents/working.ts')]);
    const got = await readBoard(base, now);
    if (got.ok) heardWorking(base, boardWorking(got.value.sessions));
    /* REFUSED IS AN ANSWER: this reader is not shown the board. A read that never landed says nothing. */
    else if (got.code !== undefined && got.code !== 'UNREACHABLE') {
      refused.add(base);
      heardNoBoard(base);
    }
  } catch {
    /* Nothing landed: the next move of the record reads it again. */
  } finally {
    out.delete(base);
  }
}

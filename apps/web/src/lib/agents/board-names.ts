/**
 * THE NAMES THE BOARD GAVE ITS SESSIONS, so a session's page says the name its row and its pill say ("Kiln (kiln-type)")
 * and not the bare one its conversation answers with ("Kiln"): two sessions of one project are told apart only beside
 * each other (`namesApart` in `convo-shape.ts`), which a page alone cannot see. Kept for the tab: the board fills it on
 * each read, and a page opened before the board reads the board once.
 *
 * PURE APART FROM THE TAB'S ONE MAP, so `board.test.ts` holds it.
 */

import type { Board, Conversation } from './convo-shape.ts';

const names = new Map<string, string>();
let heard = false;

/** What the board last named each session, by run. */
export function heardBoard(b: Pick<Board, 'sessions'>): void {
  names.clear();
  for (const s of b.sessions) names.set(s.run, s.name);
  heard = true;
}

/** Whether this tab has read the board yet. */
export const boardHeard = (): boolean => heard;

/** The name the board gives a run, or `null` where it gave none. */
export const boardName = (run: string): string | null => names.get(run) ?? null;

/** A conversation under the name the board gives its session, where it gives one. */
export function namedAs<T extends Pick<Conversation, 'session'>>(c: T | null, name: string | null): T | null {
  return c === null || name === null || c.session.name === name ? c : { ...c, session: { ...c.session, name } };
}

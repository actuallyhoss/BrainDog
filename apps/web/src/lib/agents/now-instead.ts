/**
 * A MESSAGE HELD FOR A SESSION'S NEXT STOP, SENT NOW INSTEAD, in the order that never loses it: sent again first, to be
 * read between two steps, and the held one taken back only once that send landed. A send that fails leaves the held
 * one as it was, its words with it, so nothing is lost; a take-back that fails (the session read the held one in the
 * meantime) leaves it listed, where its own steps say how far it got. A second press while the first is out does
 * nothing.
 *
 * PURE: the calls are handed in (`send.ts`), so `now-instead.test.ts` holds the order.
 */

/** What a send answers: its own success, or why not. */
export type Step<S extends { ok: true }> = S | { ok: false; fix: string };

/** The messages being sent now instead, by id. */
export type Going = { has(id: string): boolean; add(id: string): unknown; delete(id: string): unknown };

/** Send `id` now instead: `null` when a press for it is already out. */
export async function nowInstead<S extends { ok: true }>(
  id: string,
  going: Going,
  calls: { send: () => Promise<Step<S>>; takeBack: () => Promise<{ ok: boolean }>; drop: () => void },
): Promise<Step<S> | null> {
  if (going.has(id)) return null;
  going.add(id);
  try {
    const sent = await calls.send();
    if (!sent.ok) return sent;
    const back = await calls.takeBack().catch(() => ({ ok: false }));
    if (back.ok) calls.drop();
    return sent;
  } finally {
    going.delete(id);
  }
}

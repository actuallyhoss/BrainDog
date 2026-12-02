/**
 * WHICH DOCUMENT PAGES THIS READER HAS READ, and at which version: what makes a recap, a plan or a report "new for you"
 * on the Pages list and in the sidebar's count (`pagesNew`).
 *
 * KEPT ON THIS DEVICE, under `braindog.seen.doc.<slug>`, the prefix `byline.ts` keeps what was seen on each page under,
 * so signing out clears it with the rest (`record/signed-out.ts` `SIGNED_OUT_PREFIXES`). A page's address is small
 * letters, digits and dashes, so no page's own `braindog.seen.<slug>` is ever this key.
 *
 * NEW IS A PAGE WRITTEN IN THE LAST WEEK THAT THIS READER HAS NOT OPENED AT THE VERSION IT IS NOW. A page rewritten
 * since it was read is new again; an old page never opened is not, so the list does not shout about last month.
 */

import { storeOf, type Store } from './byline.ts';

/** How long a page that was never opened counts as new. */
export const NEW_FOR_MS = 7 * 86_400_000;

const KEY = (slug: string): string => `braindog.seen.doc.${slug}`;

/** The version of `slug` this reader last opened, or 0 for none. */
export function seenVersion(slug: string, store: Store | null = storeOf()): number {
  try {
    const raw = store?.getItem(KEY(slug));
    const v: unknown = raw ? JSON.parse(raw) : null;
    return typeof v === 'object' && v !== null && typeof (v as { version?: unknown }).version === 'number' ? (v as { version: number }).version : 0;
  } catch {
    return 0;
  }
}

/** Keeps that this reader opened `slug` at `version`. Never goes back: an older copy opened later leaves the mark. */
export function markSeen(slug: string, version: number, store: Store | null = storeOf()): void {
  if (version <= seenVersion(slug, store)) return;
  try {
    store?.setItem(KEY(slug), JSON.stringify({ version }));
  } catch {
    /* A FULL OR BLOCKED STORE: the page reads as new once more, and nothing else changes. */
  }
}

/** What a page needs to say whether it is new: its address, version and when it was written. */
export type Listed = { slug: string; version: number; written: string | null };

/** Whether `p` is new for this reader. */
export function isNew(p: Listed, store: Store | null = storeOf(), now: number = Date.now()): boolean {
  const read = seenVersion(p.slug, store);
  if (read > 0) return p.version > read;
  const at = p.written ? Date.parse(p.written) : Number.NaN;
  return Number.isFinite(at) && now - at <= NEW_FOR_MS;
}

/**
 * HOW MANY DOCUMENT PAGES ARE NEW FOR THIS READER, for the sidebar's "2 new" beside Pages. Asks the record for its
 * pages (`docPages`); a record that cannot be reached, or one on a build without the page write, has none new.
 */
export async function pagesNew(base: string, io?: typeof fetch): Promise<number> {
  const { createClient } = await import('@braindog/client');
  const out = await createClient({ base, ...(io ? { fetch: io } : {}) })
    .docPages()
    .catch(() => null);
  if (!out || !out.ok) return 0;
  const store = storeOf();
  return out.value.pages.filter((p) => isNew(p, store)).length;
}

/**
 * TODAY'S MONEY TILE (after-live, 3 Dec): cash now as Money's own page works it out, how old it is, what came in and went
 * out since the 1st, and the last six months as small bars, the way Money draws them. NOTHING IS ADDED UP HERE: cash is
 * the record's lead figure on Money's page (`money/board.ts` `cashOf`), and the months are the first book's own bars
 * (`monthsOf`), the book Money opens on. Two currencies are never put in one figure: a book kept in two is drawn in the
 * one cash is in, else its first.
 *
 * Read after Today's first paint, in its own chunk (`TodayTop.svelte` loads it), and only where the record has a Money
 * page; a part that cannot be read is left out, and with neither the tile is not drawn.
 */

import { createClient } from '@braindog/client';

import { cashOf, monthsOf, type BlockLike, type Cash, type Months } from '../money/board.ts';
import { readBooks } from '../money/books.ts';
import { findLedger } from '../money/read.ts';

/** What the tile draws: cash now, one book's months in one currency, and that book's name where there are two or more. */
export type TodayMoney = { cash: Cash | null; months: Months | null; book: string | null };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Money's own page, the one the rail opens. */
export const MONEY_PAGE = 'money';

/** One book's months to draw: the series in cash's currency, else the first; `null` where the book draws none. */
export function monthsFor(all: readonly Months[], currency: string | null): Months | null {
  const moved = all.filter((m) => m.months.length > 0);
  return moved.find((m) => m.unit === currency) ?? moved[0] ?? null;
}

async function blocksOf(client: ReturnType<typeof createClient>, slug: string): Promise<BlockLike[] | null> {
  const out = await client.page(slug).catch(() => null);
  if (!out?.ok || !isObj(out.value) || !Array.isArray(out.value.blocks)) return null;
  return out.value.blocks.filter(isObj) as BlockLike[];
}

/** The tile's parts, read: `null` where neither cash nor a month could be. */
export async function readTodayMoney(base: string, lists: readonly { id: string; kernel?: true }[]): Promise<TodayMoney | null> {
  const client = createClient({ base });
  const [home, ledger] = await Promise.all([blocksOf(client, MONEY_PAGE), findLedger(base, lists).catch(() => null)]);
  const cash = home ? cashOf(home) : null;
  let months: Months | null = null;
  let book: string | null = null;
  const of = ledger?.book ?? null;
  if (of) {
    const listed = await readBooks(base, of).catch(() => null);
    const rows = listed?.ok && isObj(listed.value) && Array.isArray((listed.value as { rows?: unknown }).rows) ? ((listed.value as { rows: unknown[] }).rows.filter(isObj) as { seq?: unknown; fields?: unknown }[]) : [];
    const named = rows.flatMap((r) => {
      const name = isObj(r.fields) ? r.fields[of.title] : undefined;
      return typeof r.seq === 'number' && typeof name === 'string' && name.trim() !== '' ? [{ seq: r.seq, name: name.trim() }] : [];
    });
    /* THE BOOK MONEY OPENS ON, its first; named on the tile only where there is another it could be. */
    const first = named[0];
    if (first) {
      const blocks = await blocksOf(client, `${of.list}#${first.seq}`);
      months = blocks ? monthsFor(monthsOf(blocks), cash?.now.currency ?? null) : null;
      if (named.length > 1 && months) book = first.name;
    }
  }
  return cash || months ? { cash, months, book } : null;
}

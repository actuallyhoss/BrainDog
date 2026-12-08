/**
 * THE MONTH BOARD, READ: the board the record works out (`kinds/month.ts`), asked as a page of one block so it rides the
 * screen's first wave of reads and is kept by the record's version (`@braindog/client`). What needs the reader is read
 * apart (`needs.ts`), so a screen that only lists the boards carries none of Work.
 */

import { createClient } from '@braindog/client';
import type { MonthBoard } from '@braindog/kernel';

import { apiBase } from '../at.ts';

/** The kind and the source a month is drawn by, as the record names both (`kinds/month.ts`). */
const MONTH = 'month';

/** What a read of the board answers: the board, held from this reader, or not read. */
export type MonthRead = { board: MonthBoard } | { held: true } | { failed: string };

/** One month's board: `about` a project's handle, or `null` for every project; `month` as `2026-12`, or `null` for this one. */
export async function readMonth(about: string | null, month: string | null, base: string = apiBase()): Promise<MonthRead> {
  const block = { kind: MONTH, source: MONTH, ...(about === null ? {} : { about }), ...(month === null ? {} : { month }) };
  const out = await createClient({ base })
    .call<{ blocks?: unknown }>('previewPage', { body: { page: 'month', title: 'Month', blocks: [block] } })
    .catch(() => null);
  if (out === null) return { failed: 'The record did not answer.' };
  if (!out.ok) return { failed: 'refusal' in out ? out.refusal.fix : 'The record did not answer.' };
  const b = (Array.isArray(out.value.blocks) ? out.value.blocks[0] : null) as { month_board?: unknown; refusals?: { fix?: unknown }[] } | null;
  if (b?.month_board && typeof b.month_board === 'object') return { board: b.month_board as MonthBoard };
  const why = b?.refusals?.find((r) => typeof r.fix === 'string')?.fix;
  return typeof why === 'string' ? { failed: why } : { held: true };
}

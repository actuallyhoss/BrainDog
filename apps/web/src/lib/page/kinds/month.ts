/**
 * A `month` block, from the record's answer: nothing in the dialect at all. The record works the month out
 * (the kernel's `kinds/month.ts`) and `BlockSlot.svelte` draws it whole (`$lib/month/MonthBoard.svelte`), its code
 * fetched as the block is drawn, so this answers no segments and no refusal, and is registered so the answer is kept
 * whole (`page-live.ts`).
 */

import type { KindDrawer } from './index.ts';

export const month: KindDrawer = {
  draw() {
    return { segments: [], refusal: null };
  },
};

/** The board a block answers, as the record sent it; `null` for another kind or a block with none. */
export function boardOf(block: { kind: string; answer?: unknown }): unknown {
  if (block.kind !== 'month' || typeof block.answer !== 'object' || block.answer === null) return null;
  const b = (block.answer as { month_board?: unknown }).month_board;
  return typeof b === 'object' && b !== null ? b : null;
}

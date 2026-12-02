/**
 * The ten kinds a recap, a plan or a report is written in, by name alone, for a caller that only asks whether a block
 * is one (`svelte/lazy.ts`, `svelte/Block.svelte`) and must not carry the plan that draws them (`src/recap.ts`).
 */

export const RECAP_DRAWN = ['lede', 'numbers', 'prose', 'asks', 'shipped', 'compare', 'shots', 'next', 'dates', 'provenance'] as const;
export type RecapDrawn = (typeof RECAP_DRAWN)[number];
const DRAWN: ReadonlySet<string> = new Set(RECAP_DRAWN);
export const isRecapKind = (kind: string): kind is RecapDrawn => DRAWN.has(kind);

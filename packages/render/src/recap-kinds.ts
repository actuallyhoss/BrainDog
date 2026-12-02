/**
 * The kinds a recap, a plan or a report is written in, by name alone, for a caller that only asks whether a block
 * is one (`svelte/lazy.ts`, `svelte/Block.svelte`) and must not carry the plan that draws them (`src/recap.ts`).
 */

/** The kinds only a plan is written in (the kernel's `kinds/plan.ts`), drawn by `src/plan.ts` in the recap's frame. */
export const PLAN_DRAWN = ['decisions', 'stages', 'costs', 'risks', 'leftout', 'unknowns', 'carried'] as const;
export type PlanDrawn = (typeof PLAN_DRAWN)[number];
const PLANS: ReadonlySet<string> = new Set(PLAN_DRAWN);
export const isPlanKind = (kind: string): kind is PlanDrawn => PLANS.has(kind);

export const RECAP_DRAWN = ['lede', 'numbers', 'prose', 'asks', 'shipped', 'compare', 'shots', 'next', 'dates', 'provenance', ...PLAN_DRAWN] as const;
export type RecapDrawn = (typeof RECAP_DRAWN)[number];
const DRAWN: ReadonlySet<string> = new Set(RECAP_DRAWN);
export const isRecapKind = (kind: string): kind is RecapDrawn => DRAWN.has(kind);

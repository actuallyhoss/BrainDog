/**
 * WHETHER MONEY'S OWN PAGE IS ONE THE MONEY BOARD DRAWS (`Board.svelte`): its lead figure walks ahead, which is cash
 * once there is an account to count. Before that the page draws its own blocks, the setup among them. Small and pure,
 * so the route asks it without loading the board.
 */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Whether a page's blocks lead with a figure the record walked ahead: as the record answers it (`readings`), or as the
 * page reader draws it (`metrics`, `record/page-live.ts`).
 */
export function leadsWithCash(blocks: readonly unknown[]): boolean {
  return blocks.some((b) => {
    if (!isObj(b) || b.kind !== 'stat') return false;
    const first: unknown = Array.isArray(b.readings) ? b.readings[0] : Array.isArray(b.metrics) ? b.metrics[0] : undefined;
    return isObj(first) && isObj(first.ahead);
  });
}

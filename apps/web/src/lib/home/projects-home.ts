/**
 * WHETHER A PAGE IS THE PROJECTS PAGE, AND WHAT ITS BOARD IS DRAWN FROM (the rewrite of 2 Dec): a page with a cards block
 * over a list keyed `board` that has projects in it leads with the board, its own head and all (`ProjectsBoard.svelte`),
 * as Agents, People and Money lead with theirs. Every cards block over the same list hands its rows in too, so the parked
 * and the finished are a press away on the board's switch.
 *
 * A PAGE WITH NO PROJECT IN PLAY IS NOT TAKEN: its own blocks say there is none yet and offer the first. NOR A BOARD OVER
 * A LIST THAT IS NOT A LIST OF PROJECTS (`isProjects`, `isProject` of its declaration, as a page's block draws its
 * project cards only over one): a page of people cards keyed `board` kept its own blocks there and lost them here.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it.
 */

type Block = { kind?: unknown; key?: unknown; source?: unknown; where?: unknown; drawn?: unknown; entries?: unknown };
type Row = { seq?: unknown; id?: unknown; fields?: Record<string, unknown> };

export type ProjectsHome = { list: string; entries: Row[] };

const listOf = (b: Block): string | null => {
  const m = typeof b.source === 'string' ? /^register\.([a-z][a-z0-9_]*)$/u.exec(b.source) : null;
  return m ? m[1]! : null;
};
const rowsOf = (b: Block): Row[] => (Array.isArray(b.entries) ? (b.entries as Row[]).filter((r) => typeof r === 'object' && r !== null) : []);

/** The list and the rows the Projects board is drawn from, or `null` where the page is not the Projects page. */
export function projectsHomeOf(page: { page: object; blocks: readonly object[] }, isProjects: (list: string) => boolean): ProjectsHome | null {
  if ((page.page as { param?: unknown }).param) return null;
  const blocks = page.blocks as readonly Block[];
  const board = blocks.find((b) => b.kind === 'cards' && b.key === 'board' && b.drawn !== false && listOf(b) !== null);
  if (!board) return null;
  const list = listOf(board)!;
  if (!isProjects(list)) return null;
  if (rowsOf(board).length === 0) return null;
  /* EVERY ROW OF THE LIST THE PAGE HOLDS, ONCE: the board's own, then the parked and finished blocks under it. */
  const seen = new Set<string>();
  const entries: Row[] = [];
  for (const b of blocks) {
    if (b.kind !== 'cards' || listOf(b) !== list || b.drawn === false) continue;
    if (typeof b.where === 'string' && b.where.includes('{{')) continue;
    for (const r of rowsOf(b)) {
      const k = String(r.seq ?? r.id ?? '');
      if (k === '' || seen.has(k)) continue;
      seen.add(k);
      entries.push(r);
    }
  }
  return { list, entries };
}

/**
 * WHICH DECLARED PAGE THE PEOPLE BOARD DRAWS (the rewrite of 2 Dec), known by what it draws and never by its slug,
 * which is a pack's word: a page about no one row, whose first list is the one its cards draw with faces (a `who`
 * column). The board reads the list's declaration before it draws, and gives the page back to its own blocks when the
 * list does not say who people are (`meets:`).
 *
 * Its "who they are" column, where the page draws one, is the field the board shows as what an agent reads about them.
 *
 * PURE, so `home.test.ts` holds it.
 */

type Column = { as?: unknown; field?: unknown };
type Block = { kind?: unknown; source?: unknown; where?: unknown; columns?: unknown };

/** The people list a page draws as its own, and its "who they are" field, or `null` for any other page. */
export function peopleHomeOf(page: { page: object; blocks: readonly object[] }): { list: string; note: string | null } | null {
  const decl = page.page as { param?: unknown; requires?: unknown };
  if (decl.param) return null;
  /* THE PAGE IS THE LIST'S OWN: the first list it asks for. A dashboard that shows a few people among its other tiles is not. */
  const first = Array.isArray(decl.requires) && typeof decl.requires[0] === 'string' ? decl.requires[0] : null;
  for (const b of page.blocks as Block[]) {
    if (b.kind !== 'cards' || typeof b.source !== 'string') continue;
    const at = /^register\.([a-z][a-z0-9_]*)$/u.exec(b.source);
    if (!at || b.source !== first) continue;
    /* A PAGE ABOUT ONE ROW FILLS ITS CARDS FROM THAT ROW (`{{it}}`), and is that row's page, not the list's. */
    if (typeof b.where === 'string' && b.where.includes('{{')) continue;
    const columns = (Array.isArray(b.columns) ? b.columns : []) as Column[];
    if (!columns.some((c) => c.as === 'who')) continue;
    const note = columns.find((c) => c.as === 'reply' && typeof c.field === 'string')?.field as string | undefined;
    return { list: at[1]!, note: note ?? null };
  }
  return null;
}

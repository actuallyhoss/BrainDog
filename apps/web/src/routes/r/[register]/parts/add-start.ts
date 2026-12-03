/**
 * WHAT A NEW ROW STARTS WITH ON A NARROWED LIST (review of 3 Dec): a link that opens a list narrowed to one row of another
 * list, `/r/tasks?f=project:is:3&new=1`, opens the new-row form already filed under it, as a project's "New task" means.
 * The form started empty and the task was filed under no project.
 *
 * ONLY A LINK BY NUMBER, ONE VALUE, ON A FIELD THAT LINKS: a chip naming one row (`is` or `in`, a number) is the row the
 * new one belongs to. A chip of several, a state or a day narrows what is shown and says nothing a new row should be.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it.
 */

type Chip = { field: string; op: string; values: readonly string[] };
type Decl = { fields: readonly { id: string; type: string }[] } | undefined;

export function startOf(decl: Decl, chips: readonly Chip[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of chips) {
    if ((c.op !== 'is' && c.op !== 'in') || c.values.length !== 1 || !/^[1-9]\d*$/u.test(c.values[0]!)) continue;
    if (decl?.fields.find((f) => f.id === c.field)?.type !== 'ref') continue;
    out[c.field] = c.values[0]!;
  }
  return out;
}

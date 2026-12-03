/**
 * WHO WROTE A PAGE, AS THIS READER MAY READ IT. A recap, plan or report is stamped with the session that wrote it
 * (`page-write.ts` `made`): the kind of agent, the client it ran in, its model and the run's own name, which is the work
 * it was doing. The owner reads all of it. Anybody else the page is shared with reads the kind of agent ("Claude Code")
 * and that a session wrote it, never which run, what it was working on, or the model and client behind it.
 *
 * THE RECORD'S OWN PAGE KEEPS ITS NAME, BrainDog, which names no session.
 */

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What a page or a page's answer holds, with its `doc` held for this reader: the owner's whole, anybody else's less the run. */
export function heldDoc<T>(page: T, owner: boolean): T {
  if (owner || !isObject(page) || !isObject(page.doc) || !isObject(page.doc.made)) return page;
  const { name, model: _model, client: _client, ...rest } = page.doc.made;
  return { ...page, doc: { ...page.doc, made: { ...rest, ...(rest.record === true && name !== undefined ? { name } : {}) } } } as T;
}

/** The name a page's maker goes by in the list of pages, as `heldDoc` leaves it: `null` where this reader reads none. */
export function madeName(made: Raw | null, owner: boolean): string | null {
  if (made === null || typeof made.name !== 'string') return null;
  return owner || made.record === true ? made.name : null;
}

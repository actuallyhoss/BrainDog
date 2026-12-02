/**
 * The route rows for a reader and a plan (`packages/record/src/methods/page-read.ts`): READ+ to read how far they have
 * read it and what changed since, DATA for a person to mark a version read and to answer one decision.
 */

import type { Route } from '../index.ts';

export const ROUTES: readonly Route[] = [
  { name: 'pagePlan', group: 'READ+', writes: false, what: 'A plan as you stand with it: the live version, the one you last read and what changed since, your answers to its decisions, and every version with its blocks.', takes: { page: 'text' } },
  { name: 'pageRead', group: 'DATA', writes: true, what: 'You read this version of a page, with the decisions answered as you read it. A person only, and not an event.' },
  { name: 'planAnswer', group: 'DATA', writes: true, what: "Your answer to one decision on a plan: agree, or change with what it should be instead, sent to the session that wrote it; or undo. The owner's, in BrainDog." },
];

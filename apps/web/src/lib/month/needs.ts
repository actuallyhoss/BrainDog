/**
 * WHAT NEEDS THE READER ON A MONTH BOARD, by Work's own rule (`work/needs.ts`): for one project as its page reads it,
 * for every project as Work does.
 *
 * NEVER A SECOND RULE FOR WHAT NEEDS YOU. The board's Needs you strip and its red marks are Work's asks, so the two
 * never disagree.
 */

import { TASKS } from '../work/list.ts';
import { needsOf, type Need } from '../work/needs.ts';
import { readWorkOrNeeds, taskOfQuestion } from '../work/read.ts';
import { sortWork, type WhoseContext } from '../work/whose.ts';
import { needsHere, type ProjectAt } from '../page/project-sheet.ts';

/** What needs the reader on the board, and the rows of the work list that wait on them, by handle. */
export type MonthNeeds = { needs: Need[]; his: Set<string> };

/** The handles of the tasks Work says wait on the reader: a task handed back to them, or one a question is about. */
function hisOf(needs: readonly Need[], questions: readonly { id: string; about?: string | null; list?: string | null }[]): Set<string> {
  const his = new Set<string>();
  const about = new Map(questions.map((q) => [`q:${q.id}`, q]));
  for (const n of needs) {
    if (n.item.kind === 'task' && /^[a-z][a-z0-9_]*#\d+$/u.test(n.id)) his.add(n.id);
    const q = about.get(n.key);
    const task = q === undefined ? null : taskOfQuestion(q as never);
    if (task !== null) his.add(`${TASKS}#${task}`);
  }
  return his;
}

/**
 * WHAT NEEDS THE READER, BY WORK'S RULE: on one project's board, its own read narrowed to it as its page narrows it
 * (`needsHere`); on every project's, Work's own count of what can need the reader (`readWorkOrNeeds`).
 */
export async function readNeeds(at: ProjectAt | null, today: string): Promise<MonthNeeds> {
  if (at !== null) {
    const { readProjectWork } = await import('../work/for-project.ts');
    const work = await readProjectWork(at).catch(() => null);
    if (work === null) return { needs: [], his: new Set() };
    const ctx: WhoseContext = { today, me: work.me, sessions: work.sessions };
    const needs = needsHere(needsOf(work, work.open, sortWork(work.open, work.shape, ctx), ctx), work.questions, at);
    return { needs, his: hisOf(needs, work.questions) };
  }
  const work = await readWorkOrNeeds(today, true).catch(() => null);
  if (work === null) return { needs: [], his: new Set() };
  const ctx: WhoseContext = { today, me: work.me, sessions: work.sessions };
  const needs = needsOf(work, work.open, sortWork(work.open, work.shape, ctx), ctx);
  return { needs, his: hisOf(needs, work.questions) };
}

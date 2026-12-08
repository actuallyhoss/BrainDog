/**
 * WHAT NEEDS THE READER ON A MONTH BOARD, by Work's own rules: what waits on them (`work/needs.ts`, Work's Needs you),
 * then their own tasks due today or past their day (Work's Today, `sectionOf` in `work/whose.ts`). For one project as
 * its page reads it, for every project as Work does.
 *
 * NEVER A SECOND RULE FOR WHAT NEEDS YOU. The board's Needs you strip and its red marks are Work's Needs you and Work's
 * Today, so the board, Work and the project's page never disagree.
 */

import { TASKS } from '../work/list.ts';
import { needsOf, type Need } from '../work/needs.ts';
import { readWorkOrNeeds, taskOfQuestion } from '../work/read.ts';
import { projectOfTask } from '../work/view.ts';
import { dueOf, sortWork, type TaskRow, type WhoseContext } from '../work/whose.ts';
import type { Shape } from '../work/board.ts';
import { needsHere, type ProjectAt } from '../page/project-sheet.ts';
import { needSaid } from './month.ts';

/** One card of Needs you: its title and why it is the reader's, `waiting on you`, `due today` or `late since 5 Dec`. */
export type NeedCard = { key: string; ref: string | null; title: string; line: string };

/** What needs the reader on the board, and the rows of the work list that wait on them, by handle. */
export type MonthNeeds = { cards: NeedCard[]; his: Set<string> };

const HANDLE = /^[a-z][a-z0-9_]*#\d+$/u;

/** The handles of the tasks Work says wait on the reader: a task handed back to them, or one a question is about. */
function hisOf(needs: readonly Need[], questions: readonly { id: string; about?: string | null; list?: string | null }[]): Set<string> {
  const his = new Set<string>();
  const about = new Map(questions.map((q) => [`q:${q.id}`, q]));
  for (const n of needs) {
    if (n.item.kind === 'task' && HANDLE.test(n.id)) his.add(n.id);
    const q = about.get(n.key);
    const task = q === undefined ? null : taskOfQuestion(q as never);
    if (task !== null) his.add(`${TASKS}#${task}`);
  }
  return his;
}

/** Work's Needs you, then Work's Today, as cards: one card a thing, in Work's order. */
function cardsOf(needs: readonly Need[], today: readonly TaskRow[], shape: Shape, day: string, his: Set<string>): MonthNeeds {
  const cards: NeedCard[] = needs.map((n) => ({ key: n.key, ref: HANDLE.test(n.id) ? n.id : null, title: n.item.q, line: needSaid(null, day) }));
  const seen = new Set(cards.map((c) => c.ref).filter((r): r is string => r !== null));
  for (const t of today) {
    const ref = `${TASKS}#${t.seq}`;
    his.add(ref);
    if (seen.has(ref)) continue;
    seen.add(ref);
    cards.push({ key: ref, ref, title: String(t.fields[shape.title] ?? '').trim() || ref, line: needSaid(dueOf(t, shape) || day, day) });
  }
  return { cards, his };
}

/**
 * WHAT NEEDS THE READER, BY WORK'S RULES: on one project's board, its own read narrowed to it as its page narrows it
 * (`needsHere`, and its tasks by `projectOfTask`); on every project's, Work's own read.
 */
export async function readNeeds(at: ProjectAt | null, today: string): Promise<MonthNeeds> {
  if (at !== null) {
    const { readProjectWork } = await import('../work/for-project.ts');
    const work = await readProjectWork(at).catch(() => null);
    if (work === null) return { cards: [], his: new Set() };
    const ctx: WhoseContext = { today, me: work.me, sessions: work.sessions };
    const needs = needsHere(needsOf(work, work.open, sortWork(work.open, work.shape, ctx), ctx), work.questions, at);
    const ours = work.shape.project?.to === at.register;
    const mine = ours ? work.open.filter((t) => projectOfTask(t, work.shape) === at.seq) : [];
    return cardsOf(needs, sortWork(mine, work.shape, ctx).today, work.shape, today, hisOf(needs, work.questions));
  }
  const work = await readWorkOrNeeds(today).catch(() => null);
  if (work === null) return { cards: [], his: new Set() };
  const ctx: WhoseContext = { today, me: work.me, sessions: work.sessions };
  const sorted = sortWork(work.open, work.shape, ctx);
  const needs = needsOf(work, work.open, sorted, ctx);
  return cardsOf(needs, sorted.today, work.shape, today, hisOf(needs, work.questions));
}

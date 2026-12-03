/**
 * NEEDS YOU, WORKED OUT ONCE: everything waiting on the reader's word, ranked by what each one holds up, in the shape
 * `AskRow` answers in place. Work draws all of it across its top; Today draws the first three, so the two never
 * disagree on what waits or in which order (the rewrite of 2 Dec: one store and one name for what waits on you).
 *
 * FOUR KINDS: the questions and decisions the record holds (`governance.open`), the tool permissions a session waits on,
 * what an agent sent back that needs the reader, and tasks handed back to check or blocked on them (`whose.ts`
 * `sectionOf` puts those in `needs`).
 *
 * PURE, AND NO SVELTE, so `node --test` reads it.
 */

import type { QueueQuestion } from '@braindog/kernel';

import { askerOf } from '../decide/card.ts';
import { toldNeedOf } from '../record/told-live.ts';
import { askOfMessage, askOfQuestion, askOfTask, type AskItem } from './ask.ts';
import { askOfPermit } from './permit.ts';
import { TASKS } from './list.ts';
import { projectOfHandle, taskOfQuestion, type WorkRead } from './read.ts';
import { shortOf, projectOfTask } from './view.ts';
import { rankAsks, sessionOf, type Ask, type Sorted, type TaskRow, type WhoseContext } from './whose.ts';

/** The name Work's read is kept under for the tab (`kept.ts`), so Today's read of it opens Work at once, and Work's Today. */
export const WORK_KEPT = 'whose-move';

/** One thing waiting on the reader: its key across kinds, the record's id it is answered by, the row, and its project. */
export type Need = { key: string; id: string; item: AskItem; project: number | null };

/**
 * What Today's top is handed to draw Needs you round: whether it is still read, what could not be read (`all`, or the
 * `list` of tasks on a record that holds some), so the tile never says nothing needs you when it does not know, how
 * many, and the rows themselves.
 */
export type NeedsView = {
  reading: boolean;
  failed: 'all' | 'list' | null;
  total: number;
  drawn: number;
  more: number;
  rows: import('svelte').Snippet;
  /** Drawn as it was last time (`home/tiles-kept.ts`) while Work is read again. */
  kept?: boolean;
};

/** YOUR DAY, as Today's top draws it: Work's own Today rows (`whose.ts`), the first few, ticked where they stand. */
export type DayView = { n: number; late: number; drawn: number; rows: import('svelte').Snippet; kept?: boolean };

/**
 * HOW MANY NEED YOU, as Work's header says it: every ask and task `needsOf` lists, and the questions the queue holds past
 * the ones it sent. The one number the sidebar's Work badge, the phone's tab, the dock and Today say (`needs-heard`).
 */
export const needsTotal = (read: Pick<WorkRead, 'asked' | 'questions'>, needs: readonly unknown[]): number => needs.length + Math.max(0, read.asked - read.questions.length);

/** A task's number from what an agent's message names, `tasks#12`. */
const taskNoOf = (said: string): number | null => {
  const m = /#(\d+)$/u.exec(said);
  return m ? Number(m[1]) : null;
};

/**
 * Every ask, the one that holds up most first. `rows` are the open tasks as the screen draws them (writes laid over),
 * `sorted` their sections, and `skip` the keys answered here and not yet read back.
 */
export function needsOf<T extends TaskRow>(read: WorkRead, rows: readonly T[], sorted: Sorted<T>, ctx: WhoseContext, skip: (key: string, task?: T) => boolean = () => false): Need[] {
  const s = read.shape;
  const tasks = new Map<number, TaskRow>(rows.map((r) => [r.seq, r]));
  const to = s.project?.to ?? null;
  const asks: (Ask & { make: (held: string | null) => Need | null })[] = [];
  for (const q of read.questions) {
    const key = `q:${q.id}`;
    if (skip(key)) continue;
    const task = taskOfQuestion(q);
    const on = task === null ? null : (tasks.get(task) ?? null);
    const session = q.run?.id ? (ctx.sessions.find((x) => x.run === q.run?.id) ?? null) : null;
    const project = on ? projectOfTask(on, s) : (session?.project ?? null);
    asks.push({ key, kind: 'asked', at: q.at, run: q.run?.id ?? null, task, project, make: (held) => ({ key, id: q.id, item: askOfQuestion(q as QueueQuestion, ctx.sessions, project, held, askerOf(q).name), project }) });
  }
  /* A TOOL PERMISSION A SESSION WAITS ON (`permit.ts`): its own kind, answered to the session's hook. */
  for (const p of read.permits ?? []) {
    const key = `p:${p.key}:${p.at}`;
    if (skip(key)) continue;
    const run = p.runs[0]?.run ?? null;
    const project = run === null ? null : (ctx.sessions.find((x) => x.run === run)?.project ?? null);
    asks.push({ key, kind: 'permit', at: p.at, run, task: null, project, make: () => ({ key, id: p.key, item: askOfPermit(p, project), project }) });
  }
  for (const t of read.told?.needs ?? []) {
    const key = `m:${t.id}`;
    if (skip(key)) continue;
    const need = toldNeedOf(t, read.told?.agents ?? {});
    const task = t.task ? taskNoOf(t.task) : null;
    const project = projectOfHandle(t.project, read.names, to);
    asks.push({ key, kind: 'told', at: t.updated_at || t.at, run: t.taken_by, task, project, make: (held) => ({ key, id: t.id, item: askOfMessage(need, t.updated_at || t.at, project, held), project }) });
  }
  for (const t of sorted.needs) {
    const key = `t:${t.seq}`;
    if (skip(key, t)) continue;
    const project = projectOfTask(t, s);
    const session = sessionOf(t, ctx.sessions);
    asks.push({
      key,
      kind: 'task',
      at: t.created ?? '',
      run: session?.run ?? null,
      task: t.seq,
      project,
      make: (held) => {
        const item = askOfTask(t, s, held, project);
        return item ? { key, id: `${TASKS}#${t.seq}`, item: { ...item, q: item.q.replace(/: (.*)$/u, (_, x: string) => `: ${shortOf(x, 70).short}`) }, project } : null;
      },
    });
  }
  const made = new Map(asks.map((a) => [a.key, a.make]));
  return rankAsks(asks, tasks, s, ctx)
    .map((a) => made.get(a.key)!(a.held.said))
    .filter((n): n is Need => n !== null);
}

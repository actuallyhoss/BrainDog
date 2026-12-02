/**
 * What the Work screen says about its tasks, in words and groups, worked out with no network and no runes.
 *
 * `whose.ts` decides which section a task is in; this says each one: a short title for a row (the long text goes to the
 * panel), when it is due in a row's few letters, how long somebody else has had it, the project chips, Later folded by
 * project, the days of the Dates view and the counts in the head.
 *
 * PURE, so `view.test.ts` holds each.
 */

import type { Names } from '../record/remote.ts';
import { addDays, daySaid, daysBetween, dayIn, weekdayOf, type Shape } from './board.ts';
import { dueOf, lookAgainOf, refNo, type Proposal, type Section, type Sorted, type TaskRow } from './whose.ts';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `3 Dec`, with the year where it is not this one. */
export function dateSaid(day: string, today: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return `${d} ${MONTHS[m - 1]}${String(y) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

/** A row's due day in its few letters: "today", "2 days over", "Fri", "9 Dec". */
export function whenSaid(day: string, today: string): string {
  if (day === '') return '';
  const n = daysBetween(today, day);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'a day over';
  if (n < 0) return `${-n} days over`;
  if (n < 7) return DAYS[weekdayOf(day)]!;
  return dateSaid(day, today);
}

/** The longest a row's title runs before it is cut to its first sentence or its first words: one line of a row. */
export const SHORT_MOST = 72;

/**
 * A title short enough for a row, and whether it was cut. A title that runs on is cut at the end of its first sentence or
 * clause where that comes early enough, else after its last whole word that fits; the panel draws it whole.
 */
export function shortOf(title: string, most = SHORT_MOST): { short: string; cut: boolean } {
  const t = title.replace(/\s+/gu, ' ').trim();
  if (t.length <= most) return { short: t, cut: false };
  const head = t.slice(0, most);
  const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf(': '), head.lastIndexOf('; '));
  if (stop >= 24) return { short: head.slice(0, stop + (head[stop] === '?' ? 1 : 0)).trim(), cut: true };
  const word = head.replace(/\s+\S*$/u, '').replace(/[,;:\s]+$/u, '');
  return { short: `${word}…`, cut: true };
}

/** A task's project, by number, where its list files tasks under one. */
export const projectOfTask = (t: TaskRow, s: Shape): number | null => (s.project ? refNo(t.fields[s.project.field]) : null);

/** A project's name as the read named it, or `null`. */
export const projectName = (seq: number | null, s: Shape, names: Names): string | null => (seq === null || !s.project ? null : (names.get(`${s.project.to}#${seq}`) ?? null));

/** When a task somebody else holds was handed over: `since 18 Nov`. */
export function sinceSaid(t: TaskRow, today: string): string | null {
  const day = dayIn(t.created ?? '');
  return day === '' ? null : `since ${dateSaid(day, today)}`;
}

/**
 * What a task waiting on somebody else says at the end of its row: the day it is looked at again where one is set,
 * else how long it has gone without an answer.
 */
export function waitSaid(t: TaskRow, s: Shape, today: string): string {
  const again = lookAgainOf(t, s);
  if (again !== '' && again >= today) return again === today ? 'look again today' : `look again ${daySaid(again)}`;
  const day = dayIn(t.created ?? '');
  if (day === '') return 'no answer yet';
  const n = daysBetween(day, today);
  if (n <= 0) return 'no answer yet';
  return n === 1 ? 'no answer in a day' : `no answer in ${n} days`;
}

/** The head's line: what is the reader's, what agents have, what waits on others. */
export type Counts = { yours: number; agents: number; waiting: number; later: number; all: number };

export function countsOf(sorted: Sorted): Counts {
  const yours = sorted.needs.length + sorted.today.length + sorted.week.length;
  return { yours, agents: sorted.agents.length, waiting: sorted.waiting.length, later: sorted.later.length, all: yours + sorted.agents.length + sorted.waiting.length + sorted.later.length };
}

/** One project chip: the project, its name and how many open tasks it holds. */
export type Chip = { seq: number; name: string; n: number };

/** The projects the open tasks are filed under, the fullest first; a task under no project is in All alone. */
export function chipsOf(tasks: readonly TaskRow[], s: Shape, names: Names): Chip[] {
  const n = new Map<number, number>();
  for (const t of tasks) {
    const p = projectOfTask(t, s);
    if (p !== null) n.set(p, (n.get(p) ?? 0) + 1);
  }
  return [...n]
    .map(([seq, count]) => ({ seq, name: projectName(seq, s, names) ?? '', n: count }))
    .filter((c) => c.name !== '')
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

/** Later, folded by project: each project's count and its newest titles. */
export type LaterGroup = { project: number | null; name: string; n: number; titles: string[] };

export function laterOf(later: readonly TaskRow[], s: Shape, names: Names): LaterGroup[] {
  const by = new Map<number | null, TaskRow[]>();
  for (const t of later) {
    const p = projectOfTask(t, s);
    by.set(p, [...(by.get(p) ?? []), t]);
  }
  return [...by]
    .map(([project, rows]) => ({
      project,
      name: projectName(project, s, names) ?? 'No project',
      n: rows.length,
      titles: [...rows]
        .sort((a, b) => b.seq - a.seq)
        .slice(0, 2)
        .map((t) => shortOf(String(t.fields[s.title] ?? ''), 48).short),
    }))
    .sort((a, b) => (a.project === null ? 1 : 0) - (b.project === null ? 1 : 0) || b.n - a.n || a.name.localeCompare(b.name));
}

/** Whose move a task is, as a mark says it in Dates and on the board. */
export type Whose = 'you' | 'agent' | 'other';

export const whoseOf = (section: Section): Whose => (section === 'agents' ? 'agent' : section === 'waiting' ? 'other' : 'you');

/** One day of the Dates view: its name, its date and what falls on it. */
export type DateGroup = { day: string; name: string; date: string; items: { task: TaskRow; whose: Whose }[] };

/**
 * Every task with a real day from today on, by day. A task with no day is not drawn here, and one past its day is the
 * morning sort's, so nothing here is late.
 */
export function datesOf(placed: readonly { task: TaskRow; section: Section }[], s: Shape, today: string, most = 60): DateGroup[] {
  const days = new Map<string, { task: TaskRow; whose: Whose }[]>();
  for (const { task, section } of placed) {
    const due = dueOf(task, s);
    if (due === '' || due < today) continue;
    days.set(due, [...(days.get(due) ?? []), { task, whose: whoseOf(section) }]);
  }
  return [...days]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .slice(0, most)
    .map(([day, items]) => ({
      day,
      name: day === today ? 'Today' : day === addDays(today, 1) ? 'Tomorrow' : DAYS[weekdayOf(day)]!,
      date: day === today || day === addDays(today, 1) ? `${DAYS[weekdayOf(day)]} ${dateSaid(day, today)}` : dateSaid(day, today),
      items: items.sort((a, b) => (a.whose === b.whose ? b.task.seq - a.task.seq : a.whose === 'you' ? -1 : b.whose === 'you' ? 1 : 0)),
    }));
}

/** Whether a task is filed under the chosen project; `null` is All. */
export const inPick = (t: TaskRow, s: Shape, pick: number | null): boolean => pick === null || projectOfTask(t, s) === pick;

/** "1 task", "3 tasks". */
export const tasksSaid = (n: number): string => (n === 1 ? '1 task' : `${n} tasks`);

const WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const numberWord = (n: number): string => WORDS[n] ?? String(n);

/**
 * The morning sort's bar: how many are past their day, and how many of those are the reader's to do. `null` when none
 * is, and the bar is not drawn.
 */
export function sweepSaid(proposals: readonly Proposal[], sectionOfTask: (seq: number) => Section | null): { head: string; rest: string } | null {
  const n = proposals.length;
  if (n === 0) return null;
  const mine = proposals.filter((p) => {
    const at = sectionOfTask(p.task.seq);
    return at !== 'agents' && at !== 'waiting';
  }).length;
  const head = n === 1 ? '1 task is past its date.' : `${n} tasks are past their date.`;
  const rest =
    mine === n
      ? n === 1
        ? 'It is yours to do.'
        : 'All of them are yours to do.'
      : mine === 0
        ? 'None is yours to do: they wait on agents or other people.'
        : `${numberWord(mine)} ${mine === 1 ? 'is' : 'are'} yours to do. The rest wait on agents or other people.`;
  return { head, rest: `${rest} One press offers a new day for each.` };
}

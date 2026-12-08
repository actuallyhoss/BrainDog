/**
 * Whose move it is: the Work screen's one sorting rule, with no network and no runes.
 *
 * WORK SORTS BY WHOSE MOVE IT IS, NOT BY DATE (the rewrite of 2 December). Sorting by date put other people's delays in
 * the reader's face as "Late"; whose move says what to do. Six sections, top to bottom:
 *
 *   needs    Needs you: the questions and decisions waiting on the reader, what an agent asked them, and the tasks
 *            handed back to check or blocked that are theirs to unblock. Ranked by what each one holds up.
 *   today    Theirs, due today or past its day.
 *   week     Theirs, due in the next seven days.
 *   agents   With agents: an agent holds it, or a session says it is working on it.
 *   waiting  Waiting on others: somebody else owes the next move, or holds it.
 *   later    Kept for later, with no day, due further off, or put off until a day still to come.
 *
 * A TASK IS IN EXACTLY ONE SECTION, and the first rule that takes it wins, in the order `sectionOf` reads them. Finished
 * work is in none.
 *
 * READ FROM THE LIST'S SHAPE (`shapeOf` in `board.ts`), never from a field id written here: a list without Waiting on or
 * Look again sorts with what it has.
 *
 * PURE: `whose.test.ts` holds every rule.
 */

import type { Fields } from '../record/schema.ts';
import { addDays, dayIn, daysBetween, weekdayOf, type Shape } from './board.ts';

export type Section = 'needs' | 'today' | 'week' | 'agents' | 'waiting' | 'later';
export const SECTIONS: readonly Section[] = ['needs', 'today', 'week', 'agents', 'waiting', 'later'];

/** A task as the list answers it. */
export type TaskRow = { seq: number; fields: Fields; version?: number; created?: string; updated?: string; by?: string };

/** What a session says of itself, as much as Work reads. */
export type SessionState = 'needs_you' | 'working' | 'ready' | 'check' | 'silent' | 'stopped' | 'ended';
export type SessionLine = {
  /** The run, as it is said: `S883`. */
  run: string;
  /** What the session is called where it has a name of its own ("Atlas session"), else its project's or its agent's. */
  name: string;
  state: SessionState;
  /** The state in a few words for a row: "Working, 14 min in", "Waits on your answer". */
  word: string;
  /** The task it says it is on, by number. */
  task: number | null;
  /** Its project, by number. */
  project: number | null;
};

/** What decides whose a task is, beside the list's shape. */
export type WhoseContext = {
  /** The reader's day, `YYYY-MM-DD`. */
  today: string;
  /** The People rows that are the reader (`self`), by number: a task assigned to one of these is theirs. */
  me: ReadonlySet<number>;
  /** The sessions open now, each with the task it says it is on. */
  sessions: readonly SessionLine[];
};

const text = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
/** A link's row number, or `null`. */
export const refNo = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : null);

const stateOf = (t: TaskRow, s: Shape): string => (s.state ? text(t.fields[s.state]) : '');
/** Whether the task is finished, by the list's own terminal states. */
export const finished = (t: TaskRow, s: Shape): boolean => s.done.includes(stateOf(t, s));
/** Its due day, `YYYY-MM-DD`, or `''`. */
export const dueOf = (t: TaskRow, s: Shape): string => (s.due ? dayIn(t.fields[s.due]) : '');
/** The day it is put off until, or `''`. */
export const lookAgainOf = (t: TaskRow, s: Shape): string => (s.lookAgain ? dayIn(t.fields[s.lookAgain]) : '');
/** The agent holding it, by the name it signs with, or `''`. */
export const agentOf = (t: TaskRow, s: Shape): string => (s.agent ? text(t.fields[s.agent]).trim() : '');
/** The person it waits on, by number, or `null`. */
export const waitingOnOf = (t: TaskRow, s: Shape): number | null => (s.waitingOn ? refNo(t.fields[s.waitingOn.field]) : null);
/** The person it is assigned to, by number, or `null`. */
export const ownerOf = (t: TaskRow, s: Shape): number | null => (s.owner ? refNo(t.fields[s.owner.field]) : null);

/** Whether somebody other than the reader holds it: assigned to a person who is not one of the reader's own rows. */
export function heldByOther(t: TaskRow, s: Shape, me: ReadonlySet<number>): boolean {
  const owner = ownerOf(t, s);
  return owner !== null && !me.has(owner);
}

/**
 * Whether it waits on somebody other than the reader. WAITING ON THE READER'S OWN ROW IS THEIR MOVE, not somebody
 * else's: it is never drawn as waiting on others with a Nudge to send themselves.
 */
export function waitsOnOther(t: TaskRow, s: Shape, me: ReadonlySet<number>): boolean {
  const on = waitingOnOf(t, s);
  return on !== null && !me.has(on);
}

/** The open session that says it is on this task, the one asking first, then the one working. */
export function sessionOf(t: TaskRow, sessions: readonly SessionLine[]): SessionLine | null {
  const on = sessions.filter((x) => x.task === t.seq && x.state !== 'ended');
  const rank = (x: SessionLine): number => ['needs_you', 'working', 'check', 'ready', 'silent', 'stopped', 'ended'].indexOf(x.state);
  return on.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

/** Whether the task is one the reader must check or unblock: handed back to check, or blocked, and nobody else's move. */
export function asksTheReader(t: TaskRow, s: Shape, me: ReadonlySet<number>): boolean {
  const state = stateOf(t, s);
  if (!s.waiting.includes(state)) return false;
  return !waitsOnOther(t, s, me) && !heldByOther(t, s, me);
}

/** The last day of the seven the week section holds: today and the six after it, and the seventh, as Work always read it. */
export const weekEnd = (today: string): string => addDays(today, 7);

/**
 * The section a task is in, or `null` when it is finished.
 *
 * IN THIS ORDER: what the reader must check or unblock asks them first; an agent or a session holding it is with
 * agents; somebody else owing the next move is waiting on others; put off to a day still to come, kept for later or with
 * no day is later; then the day says today, this week or later.
 */
export function sectionOf(t: TaskRow, s: Shape, ctx: WhoseContext): Section | null {
  if (finished(t, s)) return null;
  if (asksTheReader(t, s, ctx.me)) return 'needs';
  if (agentOf(t, s) !== '' || sessionOf(t, ctx.sessions) !== null) return 'agents';
  if (waitsOnOther(t, s, ctx.me) || heldByOther(t, s, ctx.me)) return 'waiting';
  const again = lookAgainOf(t, s);
  if (again !== '' && again > ctx.today) return 'later';
  if (s.later !== null && stateOf(t, s) === s.later) return 'later';
  const due = dueOf(t, s);
  /* PUT OFF UNTIL A DAY THAT HAS COME, IT IS BACK TODAY, whatever day it was due. */
  if (again !== '' && (due === '' || due > ctx.today)) return 'today';
  if (due === '') return 'later';
  if (due <= ctx.today) return 'today';
  if (due <= weekEnd(ctx.today)) return 'week';
  return 'later';
}

/** Each section's tasks, in the order the section draws them. */
export type Sorted<T extends TaskRow = TaskRow> = Record<Section, T[]>;

/** Soonest due first, then the most urgent, then the newest. */
function byDay(s: Shape): (a: TaskRow, b: TaskRow) => number {
  const p = (t: TaskRow): number => {
    if (!s.priority) return 99;
    const i = s.priority.values.indexOf(text(t.fields[s.priority.field]));
    return i < 0 ? 99 : i;
  };
  return (a, b) => {
    const da = dueOf(a, s);
    const db = dueOf(b, s);
    if (da !== db) return da === '' ? 1 : db === '' ? -1 : da < db ? -1 : 1;
    if (p(a) !== p(b)) return p(a) - p(b);
    return b.seq - a.seq;
  };
}

/** The longest waiting first: what has gone quiet longest is the one to chase. */
const byQuiet = (a: TaskRow, b: TaskRow): number => (a.updated ?? a.created ?? '').localeCompare(b.updated ?? b.created ?? '') || a.seq - b.seq;

/** Every open task in its one section. */
export function sortWork<T extends TaskRow>(tasks: readonly T[], s: Shape, ctx: WhoseContext): Sorted<T> {
  const out: Sorted<T> = { needs: [], today: [], week: [], agents: [], waiting: [], later: [] };
  for (const t of tasks) {
    const at = sectionOf(t, s, ctx);
    if (at !== null) out[at].push(t);
  }
  const day = byDay(s);
  /* TODAY'S OWN FIRST, THEN WHAT SLIPPED, the nearest miss first: the oldest at the top made Today a pile of late. */
  const due = (t: TaskRow): string => dueOf(t, s) || ctx.today;
  out.today.sort((a, b) => {
    const da = due(a);
    const db = due(b);
    if ((da === ctx.today) !== (db === ctx.today)) return da === ctx.today ? -1 : 1;
    return da === db ? day(a, b) : da > db ? -1 : 1;
  });
  out.week.sort(day);
  out.later.sort(day);
  out.waiting.sort(byQuiet);
  /* AN AGENT'S WORK BY WHAT ITS SESSION NEEDS: asking first, then working, then the rest by day. */
  const live = (t: TaskRow): number => {
    const x = sessionOf(t, ctx.sessions);
    return x === null ? 9 : ['needs_you', 'working', 'check', 'ready', 'silent', 'stopped', 'ended'].indexOf(x.state);
  };
  out.agents.sort((a, b) => live(a) - live(b) || day(a, b));
  out.needs.sort(day);
  return out;
}

/* ── Needs you: one list, ranked by what each one holds up ─────────────── */

/** Something waiting on the reader's word: a question or a decision, a message an agent sent, or a task to check. */
export type Ask = {
  /** Unique across kinds: `q:<id>`, `m:<id>`, `t:<seq>`, `p:<key>`. */
  key: string;
  kind: 'asked' | 'told' | 'task' | 'permit';
  /** When it was asked, as an instant. */
  at: string;
  /** The session run that asked, when one did and waits on the answer. */
  run: string | null;
  /** The task it is about, by number. */
  task: number | null;
  /** Its project, by number. */
  project: number | null;
};

/** What an ask holds up, worked out: a number to rank by, and the words that say it. */
export type Held = { score: number; said: string | null };

/**
 * What one ask holds up: an agent stopped on it, the tasks under the one it is about, and how soon and how much that task
 * matters. THE WORDS SAY THE BIGGEST THING ONLY ("an agent waits on it", "holds up 3 tasks", "due today").
 */
export function heldBy(ask: Ask, tasks: ReadonlyMap<number, TaskRow>, s: Shape, ctx: WhoseContext): Held {
  let score = 0;
  const said: [number, string][] = [];
  const asking = ask.run === null ? null : (ctx.sessions.find((x) => x.run === ask.run) ?? null);
  /* A TOOL PERMISSION HOLDS A SESSION UP THIS MINUTE, and only for a short while before its terminal asks instead. */
  if (ask.kind === 'permit') {
    score += 200;
    said.push([200, 'a session is stopped on it']);
  } else if (asking !== null && asking.state === 'needs_you') {
    score += 100;
    said.push([100, 'an agent waits on it']);
  } else if (ask.run !== null) {
    score += 30;
  }
  const task = ask.task === null ? null : (tasks.get(ask.task) ?? null);
  if (task !== null) {
    const under = s.parent === null ? 0 : [...tasks.values()].filter((c) => !finished(c, s) && refNo(c.fields[s.parent!]) === task.seq).length;
    if (under > 0) {
      score += 12 * under;
      said.push([12 * under, under === 1 ? 'holds up 1 task' : `holds up ${under} tasks`]);
    }
    const due = dueOf(task, s);
    if (due !== '') {
      const n = daysBetween(ctx.today, due);
      if (n <= 0) {
        score += 40;
        said.push([40, n === 0 ? 'due today' : 'past its day']);
      } else if (n <= 3) {
        score += 20;
        said.push([20, n === 1 ? 'due tomorrow' : `due in ${n} days`]);
      }
    }
  }
  said.sort((a, b) => b[0] - a[0]);
  return { score, said: said[0]?.[1] ?? null };
}

/** On a tie, a question or a decision before a message, and a message before a task to check. */
const KIND_FIRST: Record<Ask['kind'], number> = { permit: -1, asked: 0, told: 1, task: 2 };

/** The asks, the one that holds up most first; then a question before a task, and the longest waiting. */
export function rankAsks(asks: readonly Ask[], tasks: ReadonlyMap<number, TaskRow>, s: Shape, ctx: WhoseContext): (Ask & { held: Held })[] {
  /* PRIORITY ONLY BREAKS A TIE: how much a task matters is not what an answer holds up. */
  const rank = (a: Ask): number => {
    const t = a.task === null ? null : tasks.get(a.task);
    if (!t || !s.priority) return 99;
    const i = s.priority.values.indexOf(text(t.fields[s.priority.field]));
    return i < 0 ? 99 : i;
  };
  return asks
    .map((a) => ({ ...a, held: heldBy(a, tasks, s, ctx) }))
    .sort((a, b) => b.held.score - a.held.score || KIND_FIRST[a.kind] - KIND_FIRST[b.kind] || rank(a) - rank(b) || a.at.localeCompare(b.at) || a.key.localeCompare(b.key));
}

/* ── The morning sort: every task past its day, with a new day for each ── */

export type Fate = 'today' | 'week' | 'later' | 'drop';
export const FATES: readonly Fate[] = ['today', 'week', 'later', 'drop'];

/**
 * The state a dropped task is left in: the list's closed state that is not Done, or `null` on a list whose only closed
 * state is Done. There a drop would count as finished work, so it is not offered.
 */
export const dropOf = (s: Pick<Shape, 'done' | 'tickTo'>): string | null => s.done.find((v) => v !== s.tickTo) ?? null;

/** The fates the sort offers on a list: Drop only where the list has a state for it. */
export const fatesOf = (s: Pick<Shape, 'done' | 'tickTo'>): readonly Fate[] => (dropOf(s) === null ? FATES.filter((f) => f !== 'drop') : FATES);

/** A task past its day, with the fate offered for it and why. */
export type Proposal<T extends TaskRow = TaskRow> = { task: T; was: string; late: number; fate: Fate; why: string };

/** Every open task whose due day has passed, the latest first, each with a fate to accept or change. */
export function pastDue<T extends TaskRow>(tasks: readonly T[], s: Shape, ctx: WhoseContext): Proposal<T>[] {
  if (!s.due) return [];
  return tasks
    /* PUT OFF TO A DAY STILL TO COME, IT WAS SORTED ALREADY: it comes back on that day. */
    .filter((t) => !finished(t, s) && !(lookAgainOf(t, s) > ctx.today))
    .map((t) => ({ t, due: dueOf(t, s) }))
    .filter(({ due }) => due !== '' && due < ctx.today)
    .sort((a, b) => (a.due === b.due ? b.t.seq - a.t.seq : a.due < b.due ? 1 : -1))
    .map(({ t, due }) => {
      const late = daysBetween(due, ctx.today);
      const [fate, why] = fateOf(t, s, ctx, late);
      return { task: t, was: due, late, fate, why };
    });
}

/**
 * The fate offered for one task past its day.
 *
 * YOURS AND PRESSING IS TODAY: urgent or high, or only a day or two late. YOURS AND SLIPPING IS THIS WEEK: up to two weeks
 * late. Somebody else's, or an agent's, is looked at again this week. Kept for later, or a month gone by, is later. NEVER
 * DROPPED BY DEFAULT: that is the reader's to say.
 */
function fateOf(t: TaskRow, s: Shape, ctx: WhoseContext, late: number): [Fate, string] {
  if (s.later !== null && stateOf(t, s) === s.later) return ['later', 'It was kept for later'];
  if (agentOf(t, s) !== '' || sessionOf(t, ctx.sessions) !== null) return ['week', 'An agent has it'];
  if (waitsOnOther(t, s, ctx.me) || heldByOther(t, s, ctx.me)) return ['week', 'Waiting on someone else'];
  const p = s.priority ? s.priority.values.indexOf(text(t.fields[s.priority.field])) : -1;
  if (p === 0 || (p === 1 && (s.priority?.values.length ?? 0) >= 3)) return ['today', `${s.priority!.said[s.priority!.values[p]!]}, ${lateSaid(late)}`];
  if (late <= 2) return ['today', lateSaid(late)];
  if (late <= 14) return ['week', lateSaid(late)];
  return ['later', lateSaid(late)];
}

const lateSaid = (n: number): string => (n === 1 ? '1 day late' : `${n} days late`);

/** What the sort says it did, from the fates of the tasks it moved and only those: "Sorted the 3 past their date: 2 today, 1 later." */
export function sortSaid(moved: readonly Fate[]): string {
  const n = moved.length;
  const of = (f: Fate): number => moved.filter((x) => x === f).length;
  const parts = [
    of('today') ? `${of('today')} today` : '',
    of('week') ? `${of('week')} this week` : '',
    of('later') ? `${of('later')} later` : '',
    of('drop') ? `${of('drop')} dropped` : '',
  ].filter(Boolean);
  return `Sorted ${n === 1 ? 'the 1' : `the ${n}`} past ${n === 1 ? 'its' : 'their'} date: ${parts.join(', ')}.`;
}

/** What the sort says of the ones the record would not move, with its own sentence. */
export const unsortedSaid = (n: number, fix: string): string => `${n === 1 ? '1 could' : `${n} could`} not be moved. ${fix}`.trim();

/** The Friday a task moved to "this week" lands on: this week's, or next week's from Friday on. */
export function weekDay(today: string): string {
  const toFriday = (5 - weekdayOf(today) + 7) % 7;
  return addDays(today, toFriday || 7);
}

/** The change one fate writes on one task, and what to write back to take it back. */
export type Move = { seq: number; version?: number | undefined; patch: Fields; back: Fields };

/** What accepting the sort writes: one change a task, none where the fate changes nothing. */
export function movesOf(chosen: readonly { task: TaskRow; fate: Fate }[], s: Shape, today: string): Move[] {
  const out: Move[] = [];
  for (const { task, fate } of chosen) {
    const patch: Fields = {};
    if (fate === 'drop') {
      const dropped = dropOf(s);
      if (!s.state || !dropped) continue;
      patch[s.state] = dropped;
    } else if (s.due) {
      patch[s.due] = fate === 'today' ? today : fate === 'week' ? weekDay(today) : null;
      /* A DAY IT WAS PUT OFF TO IS SPENT: the new day is the one to read. */
      if (s.lookAgain && lookAgainOf(task, s) !== '') patch[s.lookAgain] = null;
    }
    if (Object.keys(patch).length === 0) continue;
    const back: Fields = {};
    for (const k of Object.keys(patch)) back[k] = task.fields[k] ?? null;
    out.push({ seq: task.seq, version: task.version, patch, back });
  }
  return out;
}

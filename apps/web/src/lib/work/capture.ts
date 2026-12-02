/**
 * One typed line, read as a task: a light syntax that is never required.
 *
 * "Chase Halden tomorrow !urgent #kiln" is a task called "Chase Halden", due tomorrow, marked urgent and filed under
 * the project whose name starts with Kiln. Typed without any of it, the line is the task's words and nothing else.
 *
 * WHAT IS READ, AND WHERE:
 *   `#name`   anywhere: a project, by the start of its name or of any word in it. A `#` naming no project stays text.
 *   `!word`   anywhere: a priority, by the start of its value or its word (`!u`, `!urgent`, `!high`).
 *   `@name`   anywhere: the agent that holds it, by the name it signs with.
 *   a day     AT THE END ONLY, optionally after "by", "due" or "on": today, tomorrow, a weekday, next week,
 *             "in 3 days", "in 2 weeks", or `2026-10-04`. Only at the end, so "Write the Monday newsletter" keeps its
 *             Monday and "Call mum tomorrow" is due tomorrow.
 *
 * A LINE THAT WOULD BE LEFT EMPTY IS NOT READ AT ALL: "Tomorrow" alone is a task called Tomorrow.
 *
 * PURE: the day and the projects are handed in, so `capture.test.ts` drives every rule.
 */

import type { Fields } from '../record/schema.ts';
import { addDays, daySaid, nextMonday, weekdayOf, type Shape } from './board.ts';

export type CaptureContext = {
  /** The reader's day, `YYYY-MM-DD`. */
  today: string;
  /** The projects a task can be filed under, by number. Empty when the list has no project. */
  projects: readonly { seq: number; name: string }[];
  /** The priorities, most first, with their words; `null` when the list has none. */
  priorities: readonly { value: string; said: string }[] | null;
  /** Whether the list has a due day, and an agent. */
  due: boolean;
  agent: boolean;
};

export type Capture = {
  /** The task's words, with what was read taken out. */
  text: string;
  project: number | null;
  due: string | null;
  priority: string | null;
  agent: string | null;
};

const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** The project a `#word` names: its whole name, then the start of its name, then the start of any word in it. */
export function projectNamed(word: string, projects: CaptureContext['projects']): number | null {
  const w = plain(word);
  if (w === '') return null;
  const exact = projects.find((p) => plain(p.name) === w);
  if (exact) return exact.seq;
  const lead = projects.find((p) => plain(p.name).startsWith(w));
  if (lead) return lead.seq;
  const inner = projects.find((p) => p.name.split(/\s+/).some((part) => plain(part).startsWith(w)));
  return inner ? inner.seq : null;
}

/** A web name's ending, which a person leaves off when they say the name: "Acme" for acme.io. */
const ENDING = /\.(?:gg|app|com|io|ai|xyz|co|net|org|dev|lol|my|link)$/iu;

/**
 * The project a line names in plain words, with no `#`: its name, its web ending left off, as whole words of the line
 * ("Fix the Kiln invoice" files under Kiln). A name shorter than three letters is never read, and a line naming two
 * projects is filed under neither. The words stay in the task's words: they are what it is about.
 */
export function projectSaid(typed: string, projects: CaptureContext['projects']): number | null {
  const words = ` ${typed.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const found = projects.filter((p) => {
    const name = p.name.trim().replace(ENDING, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return name.replace(/\s/gu, '').length >= 3 && words.includes(` ${name} `);
  });
  return found.length === 1 ? found[0]!.seq : null;
}

function priorityNamed(word: string, priorities: CaptureContext['priorities']): string | null {
  const w = word.toLowerCase();
  if (!priorities || w === '') return null;
  return priorities.find((p) => p.value.toLowerCase().startsWith(w) || p.said.toLowerCase().startsWith(w))?.value ?? null;
}

const WEEKDAYS: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10 };

/** The day that `n` trailing words name, or `null`. `words` are lower-cased. */
function dayNamed(words: readonly string[], today: string): string | null {
  const [a, b, c] = words;
  if (words.length === 1 && a !== undefined) {
    if (a === 'today' || a === 'tonight') return today;
    if (a === 'tomorrow' || a === 'tmrw' || a === 'tmr') return addDays(today, 1);
    if (/^\d{4}-\d{2}-\d{2}$/.test(a)) return a;
    const w = WEEKDAYS[a];
    if (w !== undefined) return addDays(today, (w - weekdayOf(today) + 7) % 7);
    return null;
  }
  if (words.length === 2 && a === 'next' && b !== undefined) {
    if (b === 'week') return nextMonday(today);
    const w = WEEKDAYS[b];
    if (w !== undefined) return addDays(today, ((w - weekdayOf(today) + 7) % 7) || 7);
    return null;
  }
  if (words.length === 2 && a === 'this' && b === 'weekend') return addDays(today, (6 - weekdayOf(today) + 7) % 7);
  if (words.length === 3 && a === 'in' && b !== undefined && c !== undefined) {
    const n = /^\d+$/.test(b) ? Number(b) : NUMBERS[b];
    if (n === undefined || n > 400) return null;
    if (c === 'day' || c === 'days') return addDays(today, n);
    if (c === 'week' || c === 'weeks') return addDays(today, n * 7);
    return null;
  }
  return null;
}

const LEADS = new Set(['by', 'due', 'on']);

/** One typed line, read. */
export function captureOf(typed: string, ctx: CaptureContext): Capture {
  const bare: Capture = { text: typed.trim(), project: null, due: null, priority: null, agent: null };
  const out: Capture = { ...bare };
  const kept: string[] = [];
  for (const token of typed.trim().split(/\s+/)) {
    if (token.length > 1 && token.startsWith('#') && ctx.projects.length > 0) {
      const p = projectNamed(token.slice(1), ctx.projects);
      if (p !== null && out.project === null) {
        out.project = p;
        continue;
      }
    }
    if (token.length > 1 && token.startsWith('!') && ctx.priorities) {
      const p = priorityNamed(token.slice(1), ctx.priorities);
      if (p !== null && out.priority === null) {
        out.priority = p;
        continue;
      }
    }
    if (ctx.agent && /^@[\p{L}][\p{L}\p{N}_-]*$/u.test(token) && out.agent === null) {
      out.agent = token.slice(1).toLowerCase();
      continue;
    }
    kept.push(token);
  }

  if (ctx.due) {
    /* THE LONGEST DAY AT THE END FIRST, so "in 2 weeks" is not read as a task ending "in 2" due in some weeks. */
    for (const n of [3, 2, 1]) {
      if (kept.length <= n) continue;
      const tail = kept.slice(-n).map((w) => w.toLowerCase().replace(/[.,;]$/, ''));
      const day = dayNamed(tail, ctx.today);
      if (day === null) continue;
      kept.splice(-n, n);
      if (kept.length > 1 && LEADS.has(kept[kept.length - 1]!.toLowerCase())) kept.pop();
      out.due = day;
      break;
    }
  }

  out.text = kept.join(' ').trim();
  return out.text === '' ? bare : out;
}

/** What was read off the line, as a short line under the field: `Due Wed 30 Sep · Kiln · Urgent · Claude`. */
export function captureSaid(c: Capture, ctx: CaptureContext): string[] {
  const out: string[] = [];
  if (c.due) out.push(`Due ${daySaid(c.due)}`);
  if (c.project !== null) out.push(ctx.projects.find((p) => p.seq === c.project)?.name ?? 'Unnamed project');
  if (c.priority) out.push(ctx.priorities?.find((p) => p.value === c.priority)?.said ?? c.priority);
  if (c.agent) out.push(c.agent.charAt(0).toUpperCase() + c.agent.slice(1));
  return out;
}

/* THE WORDS A QUESTION OPENS WITH, by how sure each is alone. `who` and `why` ask whatever follows; the others ask only
   with the word after them, since "When back, call mum", "When I'm home, call mum" and "Do expenses" are things to do. */
const ASKS = new Set(['who', 'whom', 'whose', 'why']);
const WH = new Set(['what', 'when', 'where', 'which', 'how']);
const AUX = new Set('is are am was were do does did can could should would will shall has have had may might must'.split(' '));
const BE = new Set(['is', 'are', 'am', 'was', 'were']);
/* WHO OR WHAT IS ASKED ABOUT: after a verb above, a person or "there" makes it a question ("Have I paid"). */
const SUBJECT = new Set(['i', 'you', 'we', 'they', 'he', 'she', 'it', 'there']);
/* AND AFTER A FORM OF "BE", a thing pointed at too ("Is the rent paid"); "Have the car serviced" stays a task. */
const POINTED = new Set(['this', 'that', 'these', 'those', 'the', 'my', 'our', 'your', 'his', 'her', 'its', 'their']);
const HOW = new Set(['much', 'many', 'long', 'far', 'often', 'old', 'soon']);
/* THE TWO THAT ARE ALSO THINGS TO DO WITH "IT" AFTER THEM: "Do it today", "Have it fixed". */
const DOING = new Set(['do', 'have']);

/**
 * Whether a typed line is a question rather than a thing to do: it ends with a question mark, or opens the way a
 * question does, with a question word and the word a question puts after it. "What is due this week" and "Have I paid
 * rent" ask; "Chase Halden on the invoice", "Do expenses" and "Have the car serviced" are tasks. A line that is not
 * sure is a task, since a task is undone with one press and a question sent away is not filed at all.
 */
export function isQuestion(typed: string): boolean {
  const t = typed.trim();
  if (t === '') return false;
  if (t.endsWith('?')) return true;
  const [first = '', next = ''] = t
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.replace(/[^a-z']/g, ''));
  /* "WHAT'S DUE", "WHO'S IN": a question word with its verb joined on. */
  const [stem = '', joined] = first.split("'");
  if (joined !== undefined) return ASKS.has(stem) || WH.has(stem);
  if (ASKS.has(first)) return true;
  if (WH.has(first)) return AUX.has(next) || (first === 'how' && HOW.has(next));
  if (AUX.has(first)) return (SUBJECT.has(next) && !(DOING.has(first) && next === 'it')) || (BE.has(first) && POINTED.has(next));
  return false;
}

/**
 * The fields a new task is written with: its words, the list's state for new work, and what the line said, the
 * project filter standing in for a project the line did not name. A part the list lacks is never written.
 */
export function freshFields(c: Capture, s: Shape, filed: number | null): Fields {
  const out: Fields = { [s.title]: c.text };
  if (s.state && s.fresh) out[s.state] = s.fresh;
  const project = c.project ?? filed;
  if (s.project && project !== null) out[s.project.field] = project;
  if (s.due && c.due) out[s.due] = c.due;
  if (s.priority && c.priority) out[s.priority.field] = c.priority;
  if (s.agent && c.agent) out[s.agent] = c.agent;
  return out;
}

/** What the line can be read against, from the list's shape, the reader's day and the projects. */
export function contextOf(s: Shape, today: string, projects: CaptureContext['projects']): CaptureContext {
  const p = s.priority;
  return {
    today,
    projects: s.project ? projects : [],
    priorities: p ? p.values.map((value) => ({ value, said: p.said[value] ?? value })) : null,
    due: s.due !== null,
    agent: s.agent !== null,
  };
}

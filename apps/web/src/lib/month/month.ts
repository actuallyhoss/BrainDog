/**
 * THE MONTH BOARD'S WORDS AND PLACES, worked out from the board the record answers (`kinds/month.ts` in the kernel): the
 * days of the month as the band draws them, the one sentence at the top, the week columns' names, and where each dated
 * label goes so none sits on another.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it.
 */

import type { MonthBoard, ShipDay, Stage } from '@braindog/kernel';

/** The four steps a piece of work goes through, in the order the track draws them. */
export const TRACK: readonly Stage[] = ['planned', 'building', 'check', 'live'];

/** Each step as the board says it. */
export const STAGE_WORD: Readonly<Record<Stage, string>> = { planned: 'Planned', building: 'Building', check: 'To check', live: 'Live' };

/** The steps in the order the key under the bar says them: what is done first. */
export const KEY_ORDER: readonly Stage[] = ['live', 'check', 'building', 'planned'];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_MS = 86_400_000;

const utc = (day: string): number => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
/** Monday 0 to Sunday 6. */
const weekdayOf = (day: string): number => (new Date(utc(day)).getUTCDay() + 6) % 7;
const addDays = (day: string, n: number): string => new Date(utc(day) + n * DAY_MS).toISOString().slice(0, 10);

/** One day of the band: its date, its weekday's letter, and whether it is a weekend, today or gone. */
export type DayCell = { day: string; date: number; letter: string; weekday: string; weekend: boolean; today: boolean; past: boolean };

/** Every day of `month`, as the band draws them. */
export function daysOf(month: string, today: string): DayCell[] {
  const first = `${month}-01`;
  const out: DayCell[] = [];
  for (let d = first; d.slice(0, 7) === month; d = addDays(d, 1)) {
    const wd = weekdayOf(d);
    out.push({ day: d, date: Number(d.slice(8, 10)), letter: WEEKDAYS[wd]!.slice(0, 1), weekday: WEEKDAYS[wd]!, weekend: wd >= 5, today: d === today, past: d < today });
  }
  return out;
}

/** The blank days before the first of the month in a week that starts on Monday, for the phone's calendar. */
export const leadBlanks = (month: string): number => weekdayOf(`${month}-01`);

/** A day as the board says it: `Fri 11`. */
export const daySaid = (day: string): string => `${WEEKDAYS[weekdayOf(day)]} ${Number(day.slice(8, 10))}`;

/** A day with its month, for a day outside the month on show: `3 Dec`. */
export const dateSaid = (day: string): string => `${Number(day.slice(8, 10))} ${SHORT_MONTHS[Number(day.slice(5, 7)) - 1]}`;

export { monthSaid } from './words.ts';

/** The month before or after: `2026-12` and -1 is `2026-11`. */
export function monthMoved(month: string, n: number): string {
  const at = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + n, 1));
  return at.toISOString().slice(0, 7);
}

/** Whole days from `today` to `day`. */
export const daysTo = (today: string, day: string): number => Math.round((utc(day) - utc(today)) / DAY_MS);

/**
 * THE ONE SENTENCE AT THE TOP: what shipped and what waits to be checked, then the next day something goes out.
 * "4 shipped, 2 to check. Next ship day in 3 days, Fri 11."
 */
export function ledeOf(b: Pick<MonthBoard, 'counts' | 'next_ship' | 'today' | 'current'>): string {
  /* A PART THAT IS NOTHING IS LEFT OUT: "0 to check" said only what the bar already shows. */
  const parts = [b.counts.live > 0 ? `${b.counts.live} shipped` : '', b.current && b.counts.check > 0 ? `${b.counts.check} to check` : ''].filter((x) => x !== '');
  const first = parts.length > 0 ? `${parts.join(', ')}.` : '';
  if (!b.current || b.next_ship === null) return first;
  const n = daysTo(b.today, b.next_ship);
  const when = n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
  return `${first} Next ship day ${when}, ${daySaid(b.next_ship)}.`.trim();
}

/** Why a card of Needs you is the reader's: `waiting on you` for what Work says waits on them (no day), else its day. */
export function needSaid(due: string | null, today: string): string {
  if (due === null) return 'waiting on you';
  return due < today ? `late since ${dateSaid(due)}` : 'due today';
}

/** A week column's name. */
export function columnSaid(key: 'this' | 'next' | 'week' | 'later', from: string | null): string {
  if (key === 'this') return 'This week';
  if (key === 'next') return 'Next week';
  if (key === 'week' && from !== null) return `Week of ${dateSaid(from)}`;
  return 'Later';
}

/** What a ship day's second line says: where a deploy went, or what is on its way there. */
export function shipLabel(s: ShipDay): string {
  if (s.ahead) return s.label === 'check' ? 'To prod' : 'Due';
  return s.n > 1 ? `${s.n} deploys` : cut(s.label, 32);
}

/** Words cut to `most` characters, at a word where one is near. */
export function cut(words: string, most: number): string {
  const t = words.trim().replace(/\s+/gu, ' ');
  if ([...t].length <= most) return t;
  const head = [...t].slice(0, most - 1).join('');
  const space = head.lastIndexOf(' ');
  return `${space > most * 0.6 ? head.slice(0, space) : head}…`;
}

/**
 * LABELS LAID IN LANES ALONG THE MONTH, NONE ON ANOTHER: each takes `span` days from its own, in the first lane that is
 * free there, and one that finds none is counted on its day instead (`over`). ONE NEAR THE MONTH'S END ENDS ON ITS DAY
 * (`end`), reaching back, so it is never cut to a sliver at the edge.
 */
export function laneOf<T extends { day: string }>(
  items: readonly T[],
  month: string,
  lanes: number,
  span: number,
): { placed: (T & { lane: number; col: number; from: number; end: boolean })[]; over: Map<string, number> } {
  const days = daysOf(month, `${month}-01`).length;
  const ends = Array.from({ length: lanes }, () => -1);
  const placed: (T & { lane: number; col: number; from: number; end: boolean })[] = [];
  const over = new Map<string, number>();
  for (const it of [...items].sort((a, b) => a.day.localeCompare(b.day))) {
    if (it.day.slice(0, 7) !== month) continue;
    const col = Number(it.day.slice(8, 10)) - 1;
    const end = col + span > days;
    const from = end ? Math.max(0, col - span + 1) : col;
    const lane = ends.findIndex((e) => e < from);
    if (lane < 0) {
      over.set(it.day, (over.get(it.day) ?? 0) + 1);
      continue;
    }
    ends[lane] = end ? col : col + span - 1;
    placed.push({ ...it, lane, col, from, end });
  }
  return { placed, over };
}

/** Where a row of the record opens: its page or its screen. */
export const refPath = (ref: string): string => {
  const m = /^([a-z][a-z0-9_]*)#(\d+)$/u.exec(ref);
  return m ? `/r/${m[1]}/${m[2]}` : '/';
};

/** A project's own page. */
export const projectPath = (ref: string): string => `/p/${encodeURIComponent(ref)}`;

export { boardPath } from './path.ts';

/** The share of the bar each step takes, and the steps with none left out. */
export function barOf(counts: Readonly<Record<Stage, number>>): { stage: Stage; n: number; share: number }[] {
  const total = KEY_ORDER.reduce((s, k) => s + counts[k], 0);
  return KEY_ORDER.filter((k) => counts[k] > 0).map((k) => ({ stage: k, n: counts[k], share: total === 0 ? 0 : counts[k] / total }));
}

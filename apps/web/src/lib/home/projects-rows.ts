/**
 * ONE PROJECT AS A ROW (the rewrite of 2 Dec): how it is doing in one word, the status that ages under it, ONE short line
 * of where it is, and one short figure at the row's end, each read off what `projects-board.ts` worked out and nothing
 * more.
 *
 * THE WORD IS WORKED OUT FROM ITS NUMBERS, ITS TASKS AND ITS SESSIONS, then checked against its written status, which
 * wins: a project said to be at risk is at risk whatever its numbers do. Then work past its day, a feed gone quiet, a
 * question for him, and only then which way its number moved, and whether anything happened this week.
 *
 * THE LINE IS TWO FACTS AT MOST: its key number and how it moved (or since when no numbers came), then the one thing that
 * waits (late work, a question, a day due, its runs today, a renewal). Its written next step only where nothing better
 * says it, cut to its first sentence; then its open work and its runs this week. Never a figure the record does not hold,
 * and never a record's id.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it (`projects-rows.test.ts`).
 */

import type { BoardRow } from './projects-board.ts';

export type RowTone = 'good' | 'bad' | 'warn' | 'info' | 'mute';

/** How a project is doing, in one word and its tone. */
export type Health = { word: string; tone: RowTone };

const QUESTION = /\b(question|decision)s?\b/iu;

/**
 * WHAT THE WORD IS WORKED OUT FROM, a row of the board or a project's own page (`project-sheet.ts`): its written health,
 * the one thing that waits (late, its numbers stopped, a question, a day due), its key number and how it moved, whether
 * anything happened this week, and whether it is new.
 */
export type HealthIn = {
  health: string;
  chip: { tone: 'late' | 'warn' | 'plain'; text: string } | null;
  /** Its key number: whether it went stale, how it moved in words, and whether that move was the good way (`k.good`). */
  number: { kind: 'kpi'; stale: boolean; sub: string; tone?: 'good' | 'warn' | null | undefined } | { kind: 'aim' | 'none' };
  moving: boolean;
  facts?: { fresh: boolean } | undefined;
};

/**
 * WHAT WAITS ON A PROJECT, ONE ORDER FOR ITS ROW ON PROJECTS AND ITS OWN PAGE (review of 3 Dec): work past its day, then
 * its numbers stopped, then a question for him, then a day due, then a renewal. The board put a day due ahead of a feed
 * that stopped and of a question, and the page did not, so one project was "Due soon" on the board and "Waits on you" on
 * its page. Each says the one it gets in its own words.
 */
export type Cause = 'late' | 'stopped' | 'asks' | 'due' | 'renews';
export type Causes = { late: boolean; stopped: boolean; asks: number; due: boolean; renews: boolean };
export function causeOf(c: Causes): Cause | null {
  if (c.late) return 'late';
  if (c.stopped) return 'stopped';
  if (c.asks > 0) return 'asks';
  if (c.due) return 'due';
  if (c.renews) return 'renews';
  return null;
}

/** The words a moved number gives a project, each the good way or not as the number itself says which way is good. */
export const MOVED_WORDS: ReadonlySet<string> = new Set(['Growing', 'Improving', 'Slipping', 'Dipping']);

/** The one word a project's row says of how it is going. */
export function healthOf(r: HealthIn): Health {
  if (r.health === 'off_track') return { word: 'Off track', tone: 'bad' };
  if (r.health === 'at_risk') return { word: 'At risk', tone: 'bad' };
  if (r.chip?.tone === 'late') return { word: 'Late', tone: 'bad' };
  if ((r.number.kind === 'kpi' && r.number.stale) || (r.chip?.tone === 'warn' && /^numbers /u.test(r.chip.text))) return { word: 'Feed down', tone: 'warn' };
  if (r.chip?.tone === 'plain' && QUESTION.test(r.chip.text)) return { word: 'Waits on you', tone: 'bad' };
  /* WHICH WAY IS GOOD IS THE NUMBER'S OWN (`k.good`, as the renderer tones its change): a cost that rises is slipping,
     never growing, and one that falls is improving. A move with no tone says no word. */
  if (r.number.kind === 'kpi' && r.number.tone) {
    const up = /^up\b/iu.test(r.number.sub);
    if (up || /^down\b/iu.test(r.number.sub)) return r.number.tone === 'good' ? { word: up ? 'Growing' : 'Improving', tone: 'good' } : { word: up ? 'Slipping' : 'Dipping', tone: 'warn' };
  }
  if (r.chip?.tone === 'plain') return { word: 'Due soon', tone: 'info' };
  if (r.facts?.fresh) return { word: 'New', tone: 'info' };
  if (r.moving) return { word: 'Busy', tone: 'info' };
  /* SAID TO BE ON TRACK, AND NOTHING ABOVE SAYS OTHERWISE. */
  if (r.health === 'on_track') return { word: 'Steady', tone: 'good' };
  return { word: 'Quiet', tone: 'mute' };
}

/** The status that ages, under the word: how old its numbers are once its feed went quiet ("65 days old"); else nothing. */
export function ageOf(r: Pick<BoardRow, 'facts'>): { said: string; tone: 'warn' } | null {
  return r.facts.quiet && r.facts.quietDays > 0 ? { said: `${plural(r.facts.quietDays, 'day', 'days')} old`, tone: 'warn' } : null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayMonth = (day: string): string => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1] ?? ''}`.trim();
const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
const sentence = (s: string): string => {
  const t = s.trim();
  return t === '' || /[.!?…]$/u.test(t) ? t : `${t}.`;
};
/** A label said mid-sentence: "Servers" is "servers", and "MRR" stays "MRR". */
const lower = (s: string): string => (/^[A-Z][a-z]/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** A record's id said in a written line ("tasks#586", "(things#3)") is taken out: a person reads names, never ids. */
export const idless = (s: string): string =>
  s
    .replace(/\s*\((?:[a-z][a-z0-9_]*#\d+(?:,\s*)?)+\)/gu, '')
    .replace(/\b[a-z][a-z0-9_]*#\d+\b/gu, '')
    .replace(/\s{2,}/gu, ' ')
    .replace(/\s+([.,;:])/gu, '$1')
    .replace(/[,;:]+([.!?])/gu, '$1')
    .trim();
/** How long a written line may run before it is cut at a word. */
const LINE_MOST = 96;
/** The first sentence of a written line, cut at a word under `LINE_MOST`. */
function firstSentence(s: string): string {
  const t = idless(s).replace(/\s+/gu, ' ').trim();
  if (t === '') return '';
  const end = /^(.+?[.!?])(?:\s|$)/u.exec(t);
  const one = end ? end[1]! : t;
  if (one.length <= LINE_MOST) return sentence(one.replace(/[;,:]$/u, ''));
  const cut = one.slice(0, LINE_MOST);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).replace(/[\s,;:–-]+$/u, '')}…`;
}

/** Its key number as the line says it: "611 sign-ups, up 24% since 2 Nov", or since when no numbers came. */
function numberSaid(r: Pick<BoardRow, 'number' | 'facts' | 'name'>): string | null {
  const n = r.number;
  if (n.kind === 'kpi' && n.stale) {
    const since = n.since ?? r.facts.feedSince;
    return since ? `No numbers since ${dayMonth(since)}` : null;
  }
  if (n.kind !== 'kpi') return r.facts.quiet && r.facts.feedSince ? `No numbers since ${dayMonth(r.facts.feedSince)}` : null;
  /* THE LABEL AS IT READS AFTER ITS FIGURE: the project's own name off its front, and "last 30 days" said as a period. */
  const own = r.name.trim();
  const bare = own !== '' && n.label.toLowerCase().startsWith(`${own.toLowerCase()} `) ? n.label.slice(own.length + 1) : n.label;
  const label = lower(bare.trim()).replace(/,\s*(last \d+ days)$/iu, ' in the $1');
  const head = `${n.figure}${label === '' ? '' : ` ${label}`}`;
  if (n.move) return `${head}, ${n.move.charAt(0).toLowerCase()}${n.move.slice(1)}`;
  if (n.when === 'secured') return `${head}, secured`;
  return n.when !== '' ? `${head} in ${n.when}` : head;
}

/** The one thing that waits, the most pressing first; `weak` are the counts said only where nothing written says more. */
function waitSaid(r: Pick<BoardRow, 'facts' | 'chip' | 'due'>): { strong: string | null; weak: string | null } {
  const f = r.facts;
  const many = f.called.many;
  const one = f.called.one;
  let strong: string | null = null;
  if (f.late > 0)
    strong =
      f.open > f.late
        ? `${plural(f.late, `${one} late`, `${many} late`)}, ${f.open.toLocaleString('en-GB')} open`
        : f.late === 1
          ? `1 ${one} ${plural(f.lateDays, 'day', 'days')} late`
          : `${plural(f.late, one, many)} late, the oldest by ${plural(f.lateDays, 'day', 'days')}`;
  else if (f.asks === 1 && f.ask && f.ask.length <= 72) strong = `Waits on you: ${idless(f.ask)}`;
  else if (f.asks > 0) strong = `${plural(f.asks, 'question waits', 'questions wait')} on you`;
  else if (f.due) strong = `Due ${r.due && r.chip ? r.chip.text : dayMonth(f.due.day)}: ${firstSentence(f.due.text).replace(/[.]$/u, '')}`;
  else if (f.runsToday > 0) strong = `${plural(f.runsToday, 'run', 'runs')} today`;
  else if (f.renews) strong = `${idless(f.renews.name)} renews ${dayMonth(f.renews.day)}`;
  const weak = f.open > 0 ? `${plural(f.open, `open ${one}`, `open ${many}`)}` : f.runsWeek > 0 ? `${plural(f.runsWeek, 'run', 'runs')} this week` : null;
  return { strong, weak };
}

/** The row's one line: its number, then what waits; else its written next step; else its open work. Empty where none says anything. */
export function lineOf(r: Pick<BoardRow, 'number' | 'facts' | 'name' | 'next' | 'chip' | 'due'>): string {
  const num = numberSaid(r);
  const wait = waitSaid(r);
  const said = [num, wait.strong].filter((x): x is string => !!x).map(sentence);
  if (said.length > 0) return said.join(' ');
  const next = firstSentence(r.next);
  if (next !== '') return next;
  return wait.weak ? sentence(wait.weak) : '';
}

/**
 * The short figure at the row's end where it draws no chart: its runs today, its open work, what waits on him, its runs this
 * week. Never its key number, which its line already says.
 */
export function rightOf(r: Pick<BoardRow, 'facts'>): string | null {
  const f = r.facts;
  if (f.runsToday > 0) return plural(f.runsToday, 'run', 'runs');
  if (f.open > 0) return `${f.open.toLocaleString('en-GB')} open`;
  if (f.asks > 0) return `${f.asks.toLocaleString('en-GB')} to answer`;
  if (f.runsWeek > 0) return plural(f.runsWeek, 'run', 'runs');
  return null;
}

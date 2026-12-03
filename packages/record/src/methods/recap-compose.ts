/**
 * A recap the record writes itself, as typed blocks, from what it holds and nothing else: no model, no words of its own
 * beyond the few that say a count. The pure half: the week, when one is due, whether two went unread, and the page.
 * `recaps.ts` reads the facts and writes the page through the page tool's own checks.
 *
 * THE SAME SHAPE EVERY WEEK. The same parts, in the same order, under the same headings: the lede, the week in numbers,
 * what waits on him, what shipped, what is next, and where it was read. A part with nothing in it is its heading and
 * one line that says so, never a part left out, so a week with nothing shipped reads like every other week.
 *
 * NO PROOF, IT SAYS SO. A shipped line is a release (a deploy that ran, linked to the session it ran in), a page that
 * was written (linked), or a task done with a link on it. Anything else reads "Not checked", by name, in its own block
 * and again on the sources. Every number says where it was read and when.
 */

import { dayStart } from './conversation-turns.ts';

/** The local hour on Monday the weekly recap is written, in the record's own zone. */
export const RECAP_HOUR = 8;
/** How many weekly recaps go unread before the next is not written. */
export const UNREAD_OFF = 2;
/** The most areas a recap names one block each; the rest of what was not checked is one block of lines. */
export const SHIPPED_BLOCKS_MOST = 10;
/** The most lines a block of what was not checked holds. */
export const UNCHECKED_LINES_MOST = 24;
/** The most key numbers beside the record's own three. */
export const KEY_NUMBERS_MOST = 3;
/** The most steps the next part names, the agents' and the rest together. */
export const NEXT_MOST = 12;
/** The most sessions the sources name one line each. */
export const SESSIONS_NAMED_MOST = 8;

/* ── the week ──────────────────────────────────────────────────────────── */

const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/u;

/** A zone the clock can read, or UTC. */
function zoneOf(tz: string): string {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/** The local date, weekday (Monday 1 to Sunday 7) and hour of an instant in `tz`. */
export function localOf(ms: number, tz: string): { date: string; weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zoneOf(tz), year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
  const at = (t: string): string => parts.find((p) => p.type === t)?.value ?? '';
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(at('weekday')) + 1;
  return { date: `${at('year')}-${at('month')}-${at('day')}`, weekday, hour: Number(at('hour')) % 24 };
}

/** A local date moved by whole days. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS).toISOString().slice(0, 10);
}

/** The Monday of the week an instant falls in, as a local date. */
export function weekOf(ms: number, tz: string): string {
  const here = localOf(ms, tz);
  return addDays(here.date, 1 - here.weekday);
}

/** How far `tz`'s clock is ahead of UTC at an instant, in ms: west of Greenwich it is behind, and this is below nought. */
function offsetAt(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
  const n = (t: string): number => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(ms / 1000) * 1000;
}

/**
 * The instant a local date begins in `tz`: its first moment, midnight, or the first hour there is where a clock skips
 * midnight (Cairo's spring). FROM THE DATE'S OWN NOON IN THAT ZONE, which is inside the date in every zone, and back to
 * where the date began (`dayStart`). Noon UTC was taken for it once, and from UTC+13 east that is already the next day:
 * Auckland's week ran Tuesday to Tuesday.
 */
export function startOf(date: string, tz: string): number {
  const zone = zoneOf(tz);
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const noon = Date.UTC(y, m - 1, d, 12);
  return Date.parse(dayStart(noon - offsetAt(noon, zone), zone));
}

/**
 * THE WEEK WHOSE RECAP IS DUE NOW, or `null`: the week before this one, once this Monday reached `RECAP_HOUR` in the
 * record's zone, and only when it was not written already (`done`, the last week written). A week the record slept
 * through is not written late: by the next Monday it is two weeks back, and the week before is the one due.
 */
export function weeklyDue(nowMs: number, tz: string, done: string | null): string | null {
  const here = localOf(nowMs, tz);
  if (here.weekday === 1 && here.hour < RECAP_HOUR) return null;
  const due = addDays(weekOf(nowMs, tz), -7);
  return done !== null && done >= due ? null : due;
}

/** When the next weekly recap is written: the coming Monday, as a local date. */
export function nextWeekly(nowMs: number, tz: string): string {
  const here = localOf(nowMs, tz);
  const monday = weekOf(nowMs, tz);
  return here.weekday === 1 && here.hour < RECAP_HOUR ? monday : addDays(monday, 7);
}

/** `Week of 31 Aug`: a week's page's title, from its Monday. */
export function weekTitle(monday: string): string {
  const [y, m, d] = monday.split('-').map(Number) as [number, number, number];
  const month = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short' }).format(new Date(Date.UTC(y, m - 1, d)));
  return `Week of ${d} ${month}`;
}

/**
 * The address of a project's page for one week: `recap-<name>-<mark>-week-<monday>`, at most 63 characters, such as
 * `recap-marlow-co-2-week-2026-08-31`. THE WORD `week` IS WHAT KEEPS IT APART FROM A SESSION'S OWN: the page tool names an
 * agent's recap `recap-<project>-<day>`, so an agent writing on a Monday would otherwise take the record's address for
 * that week, and neither writes over the other.
 *
 * `mark` IS THE PROJECT ITSELF, never its name: its row number on the projects list, or its row's id when it lives on
 * another (`recaps.ts`). Two projects whose names read alike, cut alike at forty letters, differ only by case or
 * punctuation, or are written in a script the address has no letters for, were one address and one page. The name
 * stays for the reader, cut to the room the mark leaves; the mark holds no dash, so the address says which project
 * it is whatever the name holds.
 */
export function recapSlug(project: string, mark: string, monday: string): string {
  const room = Math.max(1, 63 - 'recap-'.length - '-week-'.length - monday.length - mark.length - 1);
  const stem =
    project
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gu, '-')
      .replace(/^-+|-+$/gu, '')
      .slice(0, Math.min(40, room))
      .replace(/-+$/u, '') || 'project'.slice(0, room);
  return `recap-${stem}-${mark}-week-${monday}`;
}

/* ── unread ────────────────────────────────────────────────────────────── */

/** One weekly recap the record wrote: its page and when. */
export type Written = { week: string; slug: string; at: string };

/**
 * WHETHER THE LAST `UNREAD_OFF` WEEKLY RECAPS WENT UNREAD: each one's page not opened by the owner on or after the day
 * it was written. `opened` is the days the owner opened each page (`page.render`, a UTC day). A day is as fine as the
 * record counts opens, so a page opened earlier on the day it was written counts as read: the rule leans towards
 * keeping the recaps, never towards stopping them.
 */
export function unreadRun(written: readonly Written[], opened: (slug: string) => readonly string[]): boolean {
  const last = [...written].sort((a, b) => a.week.localeCompare(b.week)).slice(-UNREAD_OFF);
  if (last.length < UNREAD_OFF) return false;
  return last.every((w) => !opened(w.slug).some((day) => day >= w.at.slice(0, 10)));
}

/* ── the page ──────────────────────────────────────────────────────────── */

/** One session that touched the project in the week, as its sources line says it. */
export type SessionFact = { run: string; name: string | null; asks: number; steps: number; builders: number };
/** One shipped thing with its proof, or with none. */
export type ShippedFact =
  | { kind: 'deploy'; what: string; at: string; run: string; session: string | null }
  | { kind: 'page'; title: string; slug: string | null; at: string; run: string }
  | { kind: 'task'; title: string; at: string; link: string | null };
/** One key number: now, and what it was when the week began, with when it was last read. */
export type NumberFact = { label: string; now: number | string; then: number | string | null; read_at: string; unit: string | null };

/** Everything a recap is written from. Plain facts the record read, none of them words of a model. */
export type RecapFacts = {
  project: { ref: string | null; name: string };
  /** The week's Monday and the last day the page covers: Sunday for the weekly recap, today for a session's end. */
  week: string;
  upTo: string;
  nowIso: string;
  /** When the next weekly recap is written, a local date. */
  nextAt: string;
  sessions: SessionFact[];
  shipped: ShippedFact[];
  /** Questions still waiting on him, by their ids (`SG12`). */
  asks: string[];
  /** Live tasks by handle: the ones a session is on, and the rest. */
  next: { agents: string[]; open: string[] };
  numbers: NumberFact[];
  /** Recaps the project's own sessions wrote this week, which this page names and never restates. */
  theirs: { slug: string; title: string; by: string | null }[];
};

export type ComposedRecap = { title: string; period: { from: string; to: string }; blocks: Record<string, unknown>[] };

const clip = (s: string, n: number): string => {
  const t = s.replace(/\s+/gu, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Whether a shipped thing has proof: a release, a page, or a link. */
export const proven = (s: ShippedFact): boolean => s.kind === 'deploy' || (s.kind === 'page' && s.slug !== null) || (s.kind === 'task' && s.link !== null);

/** The words a shipped thing is named by. */
const nameOf = (s: ShippedFact): string => (s.kind === 'deploy' ? s.what : s.title);

/** One shipped area with its proof, as a block. */
function shippedBlock(s: ShippedFact, i: number): Record<string, unknown> {
  const base = { kind: 'shipped', key: `shipped-${i + 1}`, heading: clip(nameOf(s), 80), since: s.at };
  if (s.kind === 'deploy') {
    const where = `/agents/${s.run}`;
    return {
      ...base,
      state: { word: 'Released', tone: 'good' },
      refs: [{ label: s.session === null ? 'The session' : clip(s.session, 40), href: where }],
      proof: [{ ok: true, text: 'The deploy ran and finished without an error.', href: where }],
    };
  }
  if (s.kind === 'page') return { ...base, state: { word: 'Written', tone: 'info' }, at: `/p/${s.slug}`, proof: [{ ok: true, text: 'The page is in the record.', href: `/p/${s.slug}` }] };
  return { ...base, state: { word: 'Done', tone: 'good' }, at: s.link };
}

/**
 * THE RECAP, as the blocks the page tool takes (`writePage`): a lede first and the sources last, every block in a kind
 * the kernel checks. Nothing here reads the record; the same facts give the same page.
 */
export function composeRecap(f: RecapFacts): ComposedRecap {
  /* A NAME WITH A STOP AND A SPACE IN IT ("St. Ives") READS AS TWO SENTENCES, and the lede holds three. */
  const name = f.project.name.replace(/([.!?])\s+/gu, '$1');
  const proved = f.shipped.filter(proven);
  const unchecked = f.shipped.filter((s) => !proven(s));
  const shown = proved.slice(0, SHIPPED_BLOCKS_MOST);
  const more = proved.slice(SHIPPED_BLOCKS_MOST);
  const blocks: Record<string, unknown>[] = [];

  /* THE LEDE: three counts, said plainly. */
  const sessions = f.sessions.length === 0 ? `No session worked on ${name}.` : `${plural(f.sessions.length, 'session', 'sessions')} worked on ${name}.`;
  const shipped =
    f.shipped.length === 0
      ? 'Nothing shipped.'
      : unchecked.length === 0
        ? `${plural(f.shipped.length, 'area', 'areas')} shipped, ${f.shipped.length === 1 ? 'with its proof' : 'each with its proof'}.`
        : proved.length === 0
          ? `${plural(f.shipped.length, 'area', 'areas')} shipped, none of them checked.`
          : `${plural(f.shipped.length, 'area', 'areas')} shipped, ${unchecked.length} not checked.`;
  const waits = f.asks.length === 0 ? 'Nothing waits on you.' : `${plural(f.asks.length, 'question waits', 'questions wait')} on you.`;
  blocks.push({ kind: 'lede', body: `${sessions} ${shipped} ${waits}` });

  /* THE WEEK IN NUMBERS: the record's own three, then the project's key numbers, then and now, each with its age. */
  const dots = [...proved.map(() => 'good'), ...unchecked.map(() => 'warn')].slice(0, 24);
  const parts: Record<string, unknown>[] = [
    {
      label: 'Shipped',
      icon: 'circle-check',
      value: f.shipped.length,
      ...(dots.length > 0 ? { chart: 'dots', dots } : {}),
      line: f.shipped.length === 0 ? 'Nothing this week' : unchecked.length === 0 ? 'Each with its proof' : `${proved.length} with proof, ${unchecked.length} not checked`,
      ...(unchecked.length > 0 ? { tone: 'warn' } : f.shipped.length > 0 ? { tone: 'good' } : {}),
      source: 'the sessions and tasks',
      read_at: f.nowIso,
    },
    { label: 'Sessions', icon: 'session', value: f.sessions.length, line: `${plural(f.sessions.reduce((n, s) => n + s.steps, 0), 'step', 'steps')} between them`, source: 'the record', read_at: f.nowIso },
    { label: 'Waiting on you', icon: 'ask', value: f.asks.length, ...(f.asks.length > 0 ? { tone: 'warn' } : {}), source: 'the questions', read_at: f.nowIso },
  ];
  for (const n of f.numbers.slice(0, KEY_NUMBERS_MOST)) {
    const both = typeof n.now === 'number' && typeof n.then === 'number';
    parts.push({
      label: clip(n.label, 48),
      icon: 'chart-line',
      value: n.now,
      ...(n.then === null ? {} : { from: n.then }),
      ...(n.unit === null ? {} : { unit: n.unit.slice(0, 12) }),
      ...(both ? { chart: 'two' } : {}),
      line: n.then === null ? 'No reading from before the week' : 'When the week began, and now',
      source: 'its readings',
      read_at: n.read_at,
    });
  }
  blocks.push({ kind: 'numbers', key: 'numbers', heading: 'The week in numbers', parts });

  /* WHAT WAITS ON HIM, answered here or on Work. */
  blocks.push(
    f.asks.length > 0
      ? { kind: 'asks', key: 'yours', heading: 'Yours first', body: 'Answer here and Work settles too.', parts: f.asks.slice(0, 24) }
      : { kind: 'section', key: 'yours', heading: 'Yours first', body: 'Nothing waits on you.' },
  );

  /* WHAT SHIPPED, each with its proof; what has none is one block that says so. */
  blocks.push({
    kind: 'section',
    key: 'shipped',
    heading: 'What shipped',
    body:
      f.shipped.length === 0
        ? 'Nothing shipped this week.'
        : unchecked.length === 0
          ? 'Each one with its proof.'
          : `Each one with its proof. ${plural(unchecked.length, 'area has', 'areas have')} no release, picture, number or link, so ${unchecked.length === 1 ? 'it is' : 'they are'} not checked.`,
  });
  shown.forEach((s, i) => blocks.push(shippedBlock(s, i)));
  /* PAST TEN, THE REST WITH PROOF ARE ONE BLOCK, each still linked to where its proof is. */
  if (more.length > 0)
    blocks.push({
      kind: 'shipped',
      key: 'shipped-more',
      heading: `And ${more.length} more`,
      state: { word: 'Shipped', tone: 'good' },
      lines: more.slice(0, UNCHECKED_LINES_MOST).map((s) => clip(nameOf(s), 200)),
      refs: more.slice(0, 24).map((s, i) => ({ label: `${i + 1}`, href: s.kind === 'deploy' ? `/agents/${s.run}` : s.kind === 'page' ? `/p/${s.slug}` : (s.link as string) })),
    });
  if (unchecked.length > 0)
    blocks.push({
      kind: 'shipped',
      key: 'no-proof',
      heading: 'Not checked',
      state: { word: 'No proof', tone: 'warn' },
      lines: unchecked.slice(0, UNCHECKED_LINES_MOST).map((s) => clip(nameOf(s), 200)),
      /* THE PAGE SAYS "Not checked yet." BEFORE A CHECK THAT WAS NOT MADE, so this says only why. */
      proof: [{ ok: false, text: `Nothing shows ${unchecked.length === 1 ? 'it works' : 'these work'}: no release, picture, number or link.` }],
    });

  /* WHAT IS NEXT: the live tasks, the ones a session is on first. */
  const agents = f.next.agents.slice(0, NEXT_MOST);
  const open = f.next.open.filter((t) => !agents.includes(t)).slice(0, Math.max(0, NEXT_MOST - agents.length));
  const groups = [
    ...(agents.length > 0 ? [{ title: 'Agents on it', who: 'agents', parts: agents }] : []),
    ...(open.length > 0 ? [{ title: 'Open', who: 'you', parts: open }] : []),
  ];
  blocks.push(groups.length > 0 ? { kind: 'next', key: 'next', heading: 'What’s next', parts: groups } : { kind: 'section', key: 'next', heading: 'What’s next', body: `No open tasks for ${name}.` });

  /* WHERE IT WAS READ: each session with its counts, the recaps its sessions wrote, and what was not checked. */
  const read: Record<string, unknown>[] = f.sessions.slice(0, SESSIONS_NAMED_MOST).map((s) => ({
    text: `${s.name === null ? 'A session' : clip(s.name, 80)}: ${
      s.asks + s.steps + s.builders === 0 ? 'no conversation kept' : `${plural(s.asks, 'ask', 'asks')}, ${plural(s.steps, 'step', 'steps')}, ${plural(s.builders, 'builder', 'builders')}`
    }`,
    href: `/agents/${s.run}`,
  }));
  if (f.sessions.length > SESSIONS_NAMED_MOST) read.push({ text: `And ${plural(f.sessions.length - SESSIONS_NAMED_MOST, 'more session', 'more sessions')}` });
  for (const t of f.theirs) read.push({ text: `Its session wrote its own recap: ${clip(t.title, 80)}`, href: `/p/${t.slug}` });
  read.push({ text: `The tasks and questions of ${name}` });
  if (f.numbers.length > 0) read.push({ text: `${plural(f.numbers.length, 'key number', 'key numbers')} of ${name}` });
  blocks.push({
    kind: 'provenance',
    key: 'sources',
    heading: 'Sources',
    read,
    unchecked: unchecked.slice(0, UNCHECKED_LINES_MOST).map((s) => clip(nameOf(s), 200)),
    read_at: f.nowIso,
    read_from: 'the record',
    next_at: f.nextAt,
  });

  return { title: weekTitle(f.week), period: { from: f.week, to: f.upTo }, blocks };
}

/** Whether a string is a local date, as the facts carry them. */
export const isDate = (v: unknown): v is string => typeof v === 'string' && DATE.test(v);

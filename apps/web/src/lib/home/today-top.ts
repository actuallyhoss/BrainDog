/**
 * THE TOP OF TODAY (the rewrite of 2 Dec): his numbers as tiles, each with where it came from and how old it is, the
 * sessions open now with their state word, and the pages new to read. What each says is worked out here.
 *
 * A NUMBER NEVER STANDS ALONE: its tile says the figure, how it moved over the stretch its chart draws, where it came
 * from and when, and a number whose feed has gone quiet says "No reading since 11 Nov" with its chart dimmed and a
 * dashed line to today, and offers the fix.
 *
 * WHERE A NUMBER CAME FROM is read off what the record says of it, never named here: the site its readings are fed from
 * where its measure says one ("from api.example.com"), else the script that feeds it, else how its values arrive.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it (`today-top.test.ts`).
 */

import { dayIn, exponentOf, kpiView, readAmount } from 'braindog-render';

import { kpiInputOf, type KpiAnswered } from '../page/kpis-in.ts';
import { isGlyph } from '../ui/icons.ts';
import { whereFrom } from '../kpis/where-from.ts';
import { groupOf, toneOf, wordOf, type Tone } from '../agents/board.ts';
import { recordZone } from '../record/zone.ts';
import type { Board, Session } from '../agents/convo-shape.ts';

const DAY = 86_400_000;
const MINUS = '−';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ── the numbers ───────────────────────────────────────────────────────────────────────────────────────────── */

/** A key number as Today reads it: the record's answer, with its project's mark and colour and how its feed is doing. */
export type TodayKpi = KpiAnswered & {
  mark?: string | null;
  hue?: number | null;
  stale?: { stale?: boolean; days?: number } | null;
};

/** One answer as Today takes it, or `null` for one it cannot draw: `kpiInputOf`, and what the row says of its feed. */
export function todayKpiOf(v: unknown): TodayKpi | null {
  const k = kpiInputOf(v);
  if (k === null) return null;
  const a = v as Record<string, unknown>;
  const st = a.stale !== null && typeof a.stale === 'object' ? (a.stale as Record<string, unknown>) : null;
  return {
    ...k,
    mark: typeof a.mark === 'string' && a.mark.trim() !== '' ? a.mark.trim() : null,
    hue: typeof a.hue === 'number' && Number.isFinite(a.hue) ? a.hue : null,
    stale: st ? { stale: st.stale === true, ...(typeof st.days === 'number' ? { days: st.days } : {}) } : null,
  };
}

/** One number's tile. */
export type NumberTile = {
  key: string;
  /** "Shop revenue": the project, then the number's own name, without the stretch it is counted over. */
  label: string;
  /** The glyph beside it, for what it counts: money, servers, plays, people; else its own mark where it is a glyph. */
  icon: string;
  /** The figure as every screen writes it ("$3,138", "2,501"). */
  figure: string;
  /** How it moved over the chart's stretch ("+1.4% since 2 Nov"), or how long it has been quiet. */
  moved: { said: string; tone: 'good' | 'bad' | 'warn' | null } | null;
  /** Where it came from and how old it is ("Last 30 days · api.example.com · 1 Dec", "shop-numbers · silent 21 days"). */
  from: string;
  stale: boolean;
  sparkline: Sparkline | null;
  kpi: TodayKpi;
};

/** The small chart in a `0 0 200 44` box: the line, the area under it, the last point (as shares of the box), and a quiet feed's stretch to today. */
export type Sparkline = { line: string; area: string; end: { x: number; y: number }; gap: string | null };

const W = 200;
const H = 44;
const PAD = 4;

/** A day, `YYYY-MM-DD`, as a person says it, "2 Nov", with the year when it is not today's. */
export function daySaid(day: string, today: string): string {
  const [y = '', m = '', d = ''] = day.split('-');
  return `${String(Number(d))} ${MONTHS[Number(m) - 1] ?? ''}${y === today.slice(0, 4) ? '' : ` ${y}`}`;
}

/** Whole days from one day to another. */
const daysFrom = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/u;
const instant = (at: string): number => Date.parse(DAY_ONLY.test(at) ? `${at}T00:00:00Z` : at);

/** A reading's number, in whole units for money. */
export function pointValue(p: { value?: number | null | undefined; amount?: string | null | undefined }, unit: string | undefined): number | null {
  if (typeof p.value === 'number' && Number.isFinite(p.value)) return p.value;
  if (typeof p.amount !== 'string') return null;
  const a = readAmount(p.amount);
  if (a === null || (unit !== undefined && /^[A-Z]{3}$/u.test(unit) && a.currency !== unit)) return null;
  return Number(a.minor) / 10 ** exponentOf(a.currency);
}

/** How far back a tile's chart looks, by how often the number is read: a month of days, a quarter of weeks, a year of months. */
export const windowDays = (every: string | undefined): number => (every === '1m' ? 365 : every === '1w' ? 91 : 30);

/** Where a number came from (`where-from.ts`), said the same on a project's Numbers. */
export { whereFrom };

/** The stretch a number is counted over, when its name ends with one: "Revenue, last 30 days". */
const WINDOW = /, ((?:last|past|this) [a-z0-9 ]+)$/iu;

/** The project's name, then the number's own without its stretch: "Shop revenue", lowering only a plain first word. */
export function labelOf(k: Pick<TodayKpi, 'name' | 'project'>): string {
  const name = k.name.trim().replace(WINDOW, '');
  if (!k.project) return name;
  const plainFirst = /^[A-Z][a-z]/u.test(name) && !/^[A-Z][a-z]+[A-Z]/u.test(name);
  return `${k.project} ${plainFirst ? name.charAt(0).toLowerCase() + name.slice(1) : name}`;
}

/** "Last 30 days", from a name that ends with its stretch; else nothing. */
export const windowOf = (name: string): string | null => {
  const m = WINDOW.exec(name.trim());
  return m ? m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1) : null;
};

const isMoney = (unit: string | undefined): boolean => typeof unit === 'string' && /^[A-Z]{3}$/u.test(unit);

const count = (n: number): string => new Intl.NumberFormat('en-GB', { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 1 }).format(Math.abs(n));

/** What a number counts, as a glyph: money by its unit, the rest by the words of its name. */
export function iconOf(k: Pick<TodayKpi, 'name' | 'unit' | 'mark'>): string {
  const said = `${k.name} ${k.unit ?? ''}`.toLowerCase();
  if (isMoney(k.unit)) return 'money';
  if (/\bservers?\b/u.test(said)) return 'server';
  if (/\bplays?\b|\bgames?\b/u.test(said)) return 'play';
  if (/\b(players?|users?|members?|sign-?ups?|people|fans?|accounts?)\b/u.test(said)) return 'user';
  return k.mark && isGlyph(k.mark) ? k.mark : 'gauge';
}

/** The small chart over the window, the quiet stretch to today dashed. `null` under three readings. */
export function sparklineOf(points: readonly { t: number; n: number }[], from: number, now: number, quiet = false): Sparkline | null {
  if (points.length < 3) return null;
  const ns = points.map((p) => p.n);
  const min = Math.min(...ns);
  const max = Math.max(...ns);
  const span = max - min || 1;
  const x = (t: number): number => ((t - from) / Math.max(1, now - from)) * W;
  const y = (n: number): number => PAD + (H - 2 * PAD) * (1 - (n - min) / span);
  const xy = points.map((p) => [Math.max(0, Math.min(W, x(p.t))), y(p.n)] as const);
  const line = xy.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join('');
  const [lx, ly] = xy[xy.length - 1]!;
  const area = `${line}L${lx.toFixed(1)} ${String(H)}L${xy[0]![0].toFixed(1)} ${String(H)}Z`;
  /* ONLY A FEED GONE QUIET DRAWS ITS SILENCE, dashed to today: a reading a day old is not news. */
  const gap = quiet && lx < W - 1 ? `M${lx.toFixed(1)} ${ly.toFixed(1)}H${String(W)}` : null;
  return { line, area, end: { x: (lx / W) * 100, y: (ly / H) * 100 }, gap };
}

/**
 * One number's tile, from the record's answer. ITS DAYS ARE THE RECORD'S (`zone`): a reading's day and today on its wall,
 * so "No reading since" and "silent N days" are not a day out near midnight. A reading kept as a day is that day.
 */
export function tileOf(k: TodayKpi, now: number, home: string | null, zone: string = recordZone()): NumberTile {
  const v = kpiView(k, { now, home });
  const unit = k.unit;
  const today = dayIn(now, zone);
  const read = k.points
    .map((p) => {
      const t = instant(p.at);
      return { t, n: pointValue(p, unit), day: DAY_ONLY.test(p.at) ? p.at : Number.isFinite(t) ? dayIn(t, zone) : '' };
    })
    .filter((p): p is { t: number; n: number; day: string } => Number.isFinite(p.t) && p.n !== null)
    .sort((a, b) => a.t - b.t);
  const last = read[read.length - 1] ?? null;
  const from = now - windowDays(k.every ?? undefined) * DAY;
  const shown = read.filter((p) => p.t >= from);
  const series = shown.length >= 3 ? shown : read.slice(-Math.max(3, shown.length));
  const start = series.length > 0 ? Math.min(series[0]!.t, from) : from;
  const quiet = k.stale?.stale === true;
  const where = whereFrom(k);
  const days = k.stale?.days ?? (last ? daysFrom(last.day, today) : null);
  const from$ = quiet
    ? `${where.feed ?? where.said} · ${days === null ? 'no reading yet' : `silent ${String(days)} ${days === 1 ? 'day' : 'days'}`}`
    : [windowOf(k.name), where.said, last ? daySaid(last.day, today) : null].filter(Boolean).join(' \u00b7 ');
  let moved: NumberTile['moved'] = null;
  if (quiet && last) moved = { said: `No reading since ${daySaid(last.day, today)}`, tone: 'warn' };
  else if (series.length >= 2 && last) {
    const first = series[0]!;
    const diff = last.n - first.n;
    const up = diff > 0;
    const good = (k.good ?? 'up') === 'up' ? up : !up;
    const since = `since ${daySaid(first.day, today)}`;
    if (diff === 0) moved = { said: `No change ${since}`, tone: null };
    else if (isMoney(unit) || first.n === 0) {
      const pct = first.n === 0 ? null : Math.abs(diff / first.n) * 100;
      moved = { said: `${up ? '+' : MINUS}${pct === null ? count(diff) : `${pct >= 10 ? Math.round(pct) : Math.round(pct * 10) / 10}%`} ${since}`, tone: good ? 'good' : 'bad' };
    } else moved = { said: `${up ? '+' : MINUS}${count(diff)} ${since}`, tone: good ? 'good' : 'bad' };
  }
  return {
    key: k.kpi ?? `${k.project ?? ''}:${k.name}`,
    label: labelOf(k),
    icon: iconOf(k),
    figure: v.figure ? `${v.figure.before ? `${v.figure.before} ` : ''}${v.figure.main}` : 'No reading yet',
    moved,
    from: from$,
    stale: quiet,
    sparkline: sparklineOf(series, start, now, quiet),
    kpi: k,
  };
}

/** How many tiles the row holds: past it the rest are a press away on Projects. */
export const TILES_MOST = 6;

/** Every number's tile, in the record's order, the ones it says are quiet kept where they stand. */
export const tilesOf = (kpis: readonly TodayKpi[], now: number, home: string | null, zone: string = recordZone()): NumberTile[] => kpis.slice(0, TILES_MOST).map((k) => tileOf(k, now, home, zone));

/* ── agents now ─────────────────────────────────────────────────────────────────────────────────────────────── */

/** One open session as Today lists it. */
export type AgentRow = { run: string; name: string; now: string; word: string; tone: Tone; href: string; project: Session['project'] };

/** What counts as open: everything but a session that ended or was stopped. */
export const isOpen = (s: Pick<Session, 'state'>): boolean => s.state !== 'ended' && s.state !== 'stopped';

const GROUP_RANK: Readonly<Record<string, number>> = { asks: 0, working: 1, ready: 2, earlier: 3 };

/** The open sessions, the one that needs him first, then working, then ready, the newest first in each. */
export function agentRows(board: Pick<Board, 'sessions'>, href: (run: string) => string): AgentRow[] {
  return board.sessions
    .filter(isOpen)
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (GROUP_RANK[groupOf(a.s)] ?? 9) - (GROUP_RANK[groupOf(b.s)] ?? 9) || (b.s.lastAt ?? '').localeCompare(a.s.lastAt ?? '') || a.i - b.i)
    .map(({ s }) => ({ run: s.run, name: s.name, now: s.now.trim() || s.lastAsk?.text?.trim() || '', word: wordOf(s), tone: toneOf(s), href: href(s.run), project: s.project }));
}

/** "Today you sent 77 messages. They took 12,075 steps." Only what the record counted; `null` before the first message. */
export function dayLine(today: Pick<Board['today'], 'asks' | 'steps'>): string | null {
  const n = (x: number): string => x.toLocaleString('en-GB');
  const sent = today.asks === null || today.asks === 0 ? null : `Today you sent ${today.asks === 1 ? '1 message' : `${n(today.asks)} messages`}.`;
  const took = today.steps === null || today.asks === null || today.asks === 0 ? null : ` ${today.asks === 1 ? 'It' : 'They'} took ${today.steps === 1 ? '1 step' : `${n(today.steps)} steps`}.`;
  return sent === null ? null : `${sent}${took ?? ''}`;
}

/* ── new to read ────────────────────────────────────────────────────────────────────────────────────────────── */

/** A page as Today lists it. */
export type ReadRow = { slug: string; title: string; kind: string; sub: string; fresh: boolean };

/** The pages to list: the new ones first, newest first, then the latest read ones, `most` in all. */
export function readRows<P extends { slug: string; title: string; kind: string; project: string | null; written: string | null; waits: number }>(
  pages: readonly P[],
  fresh: (p: P) => boolean,
  when: (p: P) => string,
  most = 3,
): ReadRow[] {
  const kind = (k: string): string => (k === 'recap' ? 'Recap' : k === 'plan' ? 'Plan' : 'Report');
  const sorted = [...pages].map((p) => ({ p, f: fresh(p) })).sort((a, b) => Number(b.f) - Number(a.f) || (b.p.written ?? '').localeCompare(a.p.written ?? ''));
  return sorted.slice(0, most).map(({ p, f }) => {
    const titled = p.project && !p.title.toLowerCase().includes(p.project.toLowerCase()) ? `${p.project}: ${p.title}` : p.title;
    const waits = p.waits > 0 ? `${String(p.waits)} ${p.waits === 1 ? 'waits' : 'wait'} on you` : '';
    return { slug: p.slug, title: titled, kind: p.kind, sub: [kind(p.kind), when(p), waits].filter(Boolean).join(' · '), fresh: f };
  });
}

/* ── coming up ──────────────────────────────────────────────────────────────────────────────────────────────── */

/** How far ahead Coming up looks, and the most rows it draws (the mockup's six). */
export const COMING_DAYS = 30;
export const COMING_MOST = 6;

/** A day ahead as Coming up draws it: when, what, how much and which way, the row it is, and the list it is in. */
export type ComingRow = { key: string; day: string; title: string; amount: { minor: number; currency: string } | null; out: boolean; href: string | null; list: string | null };

const isBag = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const said = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

/**
 * WHAT FALLS DUE IN THE NEXT 30 DAYS, from the rows Today's own Coming up already read (`source: deadlines`), by the
 * fields that source answers with (`default-home.ts` declares the same): the day, what it is, the amount and the way it
 * goes, and the row it comes from (`list#seq`). Today first, soonest first, the most `most`; a day gone is not ahead.
 */
export function comingRows(entries: readonly unknown[], today: string, most = COMING_MOST, days = COMING_DAYS): ComingRow[] {
  const last = new Date(Date.parse(`${today}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
  return entries
    .flatMap((e, i): (ComingRow & { on: string })[] => {
      const fields = isBag(e) && isBag(e.fields) ? e.fields : {};
      const on = said(fields.day);
      const title = said(fields.title);
      if (on === null || title === null || !DAY_ONLY.test(on) || on < today || on > last) return [];
      const money = isBag(fields.amount) ? fields.amount : null;
      const minor = typeof money?.amount === 'number' && Number.isFinite(money.amount) ? money.amount : null;
      const currency = said(money?.currency);
      const row = said(fields.row);
      const from = row !== null && /^[a-z][a-z0-9_]*#\d+$/u.test(row) ? row : null;
      return [
        {
          key: isBag(e) && typeof e.id === 'string' ? e.id : `${on}:${i}`,
          on,
          day: on === today ? 'Today' : daySaid(on, today),
          title,
          amount: minor !== null && currency !== null ? { minor: Math.abs(minor), currency } : null,
          out: fields.direction === 'out',
          href: from ? `/r/${from.replace('#', '/')}` : null,
          list: from ? from.slice(0, from.indexOf('#')) : said(fields.list),
        },
      ];
    })
    .sort((a, b) => a.on.localeCompare(b.on))
    .slice(0, most)
    .map(({ on: _on, ...r }) => r);
}

/* ── the foot ───────────────────────────────────────────────────────────────────────────────────────────────── */

/** The newest thing that landed: when, who brought it, how many, and into which list. */
export type LastChange = { at: string; who: string; n: number; to: string };

/**
 * "Built from your record and 4 open sessions. Last change 12 min ago: Claude wrote 6 lines to Tasks." The mockup's
 * line, saying only what the record says: the sessions where they were read, and the newest thing that landed since he
 * last looked, where something did, its time first; with neither, no line.
 */
export function footSaid(sessions: number | null, last: LastChange | null): string | null {
  if ((sessions === null || sessions === 0) && last === null) return null;
  const open = sessions !== null && sessions > 0 ? ` and ${sessions === 1 ? '1 open session' : `${String(sessions)} open sessions`}` : '';
  const lines = last ? (last.n === 1 ? '1 line' : `${last.n.toLocaleString('en-GB')} lines`) : '';
  const landed = last ? ` Last change ${last.at}: ${last.who} wrote ${lines} to ${last.to}.` : '';
  return `Built from your record${open}.${landed}`;
}

/** A month's short name, `2026-11` as `Nov`. */
export const monthSaid = (key: string): string => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;

/**
 * HOW OLD MONEY'S CASH IS, from the oldest balance it counts (`asOf`), said as an age and never a bare date: "Counted
 * today", "Counted 3 days ago", and from a week on it reads as old, in the warning ink. WHERE IT COUNTS TWO ACCOUNTS
 * OR MORE THE AGE IS THE OLDEST ONE'S, AND SAYS SO ("Oldest count 66 days ago"), as Money says "the oldest from 28
 * Sep": "Counted 66 days ago" read as if the whole figure were that old while most of it was counted that week.
 */
export function ageOf(asOf: string | null, today: string, accounts: number | null = null): { said: string; old: boolean } | null {
  if (asOf === null || !DAY_ONLY.test(asOf) || !DAY_ONLY.test(today)) return null;
  const days = Math.max(0, daysFrom(asOf, today));
  const ago = days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days.toLocaleString('en-GB')} days ago`;
  return { said: days > 0 && accounts !== null && accounts > 1 ? `Oldest count ${ago}` : `Counted ${ago}`, old: days >= 7 };
}

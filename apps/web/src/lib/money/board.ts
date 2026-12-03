/**
 * THE MONEY BOARD'S READING OF WHAT THE RECORD ALREADY WORKED OUT (the rewrite of 2 Dec, decision 24): Money's own page and
 * each book's page, as the record answered them, read for the tiles the board draws. Nothing here adds money up: every
 * figure is the record's, with where it came from and how old it is, and two currencies are never put in one sum here.
 *
 * KNOWN BY WHAT THEY ARE, NEVER BY NAME. The core does not know what an add-on called a figure, a list or a field, so a
 * block is found by its shape: the lead figure is the one that walks ahead, the accounts are the cards over the ledger's
 * account list, the plans are the progress block whose cells are grouped figures, what is coming is the timeline that
 * looks a number of days ahead, and the months are the series drawn as bars. A record whose pages draw none of them
 * gives the board nothing for that tile, and the tile says so.
 *
 * PURE, so `node --test` reads it; `board.test.ts` holds each rule.
 */

import { exponentOf, inline, text, type Inline } from 'braindog-render';

import { agoOf, measureWords, type Measure } from '../record/measures.ts';
import { namedResolverOf } from '../record/page-live.ts';

/** An amount in one currency, in its minor units. */
export type Amount = { minor: number; currency: string };

/* ── the shapes read, narrowed from the answer ─────────────────────────── */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u;

/** A block of a page as the board reads it: only what it reads, every part optional. */
export type BlockLike = Obj & { kind?: unknown; readings?: unknown; rows?: unknown };

const readingsOf = (b: BlockLike): Obj[] => arr(b.readings).filter(isObj);
const readingOf = (r: Obj): Obj => (isObj(r.reading) ? r.reading : {});
const amountOf = (value: unknown, unit: unknown): Amount | null => {
  const minor = num(value);
  const currency = str(unit);
  return minor === null || currency === null ? null : { minor, currency };
};
/** A money value a row holds, `{ amount, currency }`. */
const heldAmount = (v: unknown): Amount | null => (isObj(v) ? amountOf(v.amount, v.currency) : null);

/** A day a figure answered as a count of days since 1970, as its ISO day. */
export const dayOfCount = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);

/**
 * A cell's note with its figures filled, as the page would say it, and its links left out: the board draws the doors
 * it offers itself. "Lasts until 10 Mar (98 days). 60% up on a month ago."
 */
export function noteSaid(note: unknown, values: unknown, unnamed: unknown): string | null {
  const said = str(note);
  if (said === null) return null;
  const resolve = namedResolverOf(isObj(values) ? values : undefined, Array.isArray(unnamed) ? (unnamed as string[]) : undefined);
  const nodes: Inline[] = inline(said, { resolve }).filter((n) => n.type !== 'link');
  const out = text(nodes)
    .replace(/\s*·\s*$/u, '')
    .replace(/\s+/gu, ' ')
    .trim();
  return out === '' ? null : out;
}

/* ── cash now, and ahead ───────────────────────────────────────────────── */

/** One figure beside cash: what arrives or leaves in the next weeks, as the page labels it. */
export type Beside = { label: string; amount: Amount; out: boolean };

/** Cash now as the record works it out, its walk behind and ahead, and where it came from. */
export type Cash = {
  label: string;
  now: Amount;
  /** The walk ahead day by day, today first (`ahead:` on the lead's cell): where the cash goes, not where it was. */
  trend: number[];
  /** The lowest day of the walk ahead, when the record walked one. */
  low: { day: string; amount: Amount } | null;
  /** How many accounts the figure counts. */
  accounts: number | null;
  /** The oldest balance it counts, a day. */
  asOf: string | null;
  /** The rates it converted at: one currency to the figure's, each. */
  rates: { from: string; rate: number }[];
  note: string | null;
  beside: Beside[];
};

/**
 * A rate as a person reads it: two places from 1 up, and three figures that count below it, so a yen at 0.0052 of a
 * pound is not said as 0.01 and a rate of 0.79 still reads 0.79.
 */
export function rateSaid(rate: number): string {
  if (!Number.isFinite(rate)) return String(rate);
  if (Math.abs(rate) >= 1) return rate.toFixed(2);
  return String(Number(rate.toPrecision(3)));
}

/** The page's lead figure that walks ahead: cash now. `null` when the page draws none. */
export function cashOf(blocks: readonly BlockLike[]): Cash | null {
  for (const b of blocks) {
    if (b.kind !== 'stat' || b.lead !== true) continue;
    const rs = readingsOf(b);
    const lead = rs[0];
    if (!lead || !isObj(lead.ahead)) continue;
    const r = readingOf(lead);
    const now = amountOf(r.value, r.unit);
    if (now === null) continue;
    const ahead = lead.ahead;
    const low = isObj(ahead.low) && str(ahead.low.day) !== null && num(ahead.low.value) !== null ? { day: String(ahead.low.day), amount: { minor: Number(ahead.low.value), currency: str(ahead.currency) ?? now.currency } } : null;
    const fx = isObj(r.fx) ? r.fx : {};
    const rates = arr(fx.pairs)
      .filter(isObj)
      .flatMap((p) => (str(p.from) !== null && num(p.rate) !== null ? [{ from: String(p.from), rate: Number(p.rate) }] : []));
    const cells = arr(b.cells).filter(isObj);
    const beside = rs.slice(1).flatMap((x, i): Beside[] => {
      const amount = amountOf(readingOf(x).value, readingOf(x).unit);
      const label = str(x.label) ?? str(cells[i + 1]?.label);
      return amount && label ? [{ label, amount, out: (x.sign ?? cells[i + 1]?.sign) === 'out' }] : [];
    });
    return {
      label: str(lead.label) ?? str(cells[0]?.label) ?? '',
      now,
      trend: arr(lead.trend).filter((n): n is number => num(n) !== null),
      low,
      accounts: num(r.rows),
      asOf: str(r.as_of),
      rates,
      note: noteSaid(lead.note ?? cells[0]?.note, b.values, b.unnamed),
      beside,
    };
  }
  return null;
}

/* ── accounts, by book ─────────────────────────────────────────────────── */

/** One account as its book's page draws it, with what its lines add up to beside what it says it holds. */
export type Account = {
  seq: number;
  name: string;
  /** What the account says it holds, as last confirmed: the figure Cash now counts. */
  says: Amount | null;
  kind: string | null;
  /** The day it was last confirmed. */
  confirmed: string | null;
  /** Whether that is older than the page lets a balance go. */
  stale: boolean;
};

/** Days in a span the page writes as `7d`, `2w`. */
const spanDays = (v: unknown): number | null => {
  const m = /^(\d+)([dw])$/u.exec(str(v) ?? '');
  return m ? Number(m[1]) * (m[2] === 'w' ? 7 : 1) : null;
};

const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * The accounts one book's page draws: the cards over the account list, read by the roles their columns are drawn as
 * (`title`, `figure`, `when`), with the kind as the list words it. The figure is the balance the account was last
 * confirmed at, which Cash now counts: a sum of its lines starts from no opening balance and is not what it holds.
 */
export function accountsOf(blocks: readonly BlockLike[], accountList: string, today: string, kindSaid: (v: string) => string = (v) => v): Account[] {
  const cards = blocks.find((b) => b.kind === 'cards' && b.source === `register.${accountList}`);
  if (!cards) return [];
  const columns = arr(cards.columns).filter(isObj);
  const role = (as: string): string | null => str(columns.find((c) => c.as === as)?.field);
  const title = role('title');
  const figure = role('figure');
  const when = role('when');
  const fact = str(columns.find((c) => c.as === 'fact')?.field);
  const stale = isObj(cards.stale) ? spanDays(cards.stale.after) : null;
  return arr(cards.rows)
    .filter(isObj)
    .flatMap((row): Account[] => {
      const fields = isObj(row.fields) ? row.fields : {};
      const seq = num(row.seq);
      const name = title ? str(fields[title]) : null;
      if (seq === null || name === null) return [];
      const confirmed = when ? str(fields[when]) : null;
      const day = confirmed !== null && ISO_DAY.test(confirmed) ? confirmed : null;
      const kind = fact ? str(fields[fact]) : null;
      return [
        {
          seq,
          name,
          says: figure ? heldAmount(fields[figure]) : null,
          kind: kind === null ? null : kindSaid(kind),
          confirmed: day,
          stale: day !== null && stale !== null && daysBetween(day, today) > stale,
        },
      ];
    });
}

/* ── one book, month by month ──────────────────────────────────────────── */

/** One month of a book: money in and out, in the book's currency, and whether the month is still running. */
export type Month = { key: string; in: number; out: number; running: boolean };

/** A book's months in one currency as its page draws them in bars, the currency, and this month so far. */
export type Months = { unit: string; months: Month[]; now: Month | null };

/**
 * The last `most` months of the series a book's page draws in bars of in and out, one entry a currency. A book whose
 * money is in more than one currency the record could not add up in one is drawn one chart a currency (`bars.split`),
 * so each currency here is its own, never added to another and never left out. Empty when the page draws none.
 */
export function monthsOf(blocks: readonly BlockLike[], most = 6): Months[] {
  for (const b of blocks) {
    if (b.kind !== 'series' || !isObj(b.bars)) continue;
    const bars = b.bars;
    const keys = arr(bars.keys).map(String);
    if (keys.length === 0) continue;
    const states = arr(bars.states).map(String);
    const split = arr(bars.split)
      .filter(isObj)
      .map((t) => ({ unit: str(t.unit), values: arr(t.values) }));
    const each = split.length > 0 ? split : [{ unit: str(bars.unit), values: arr(bars.values) }];
    const out = each.flatMap(({ unit, values }): Months[] => {
      const [ins, outs] = values.map(arr);
      if (!unit || !ins) return [];
      const all = keys.map((key, i): Month => ({ key, in: num(ins[i]) ?? 0, out: Math.abs(num(outs?.[i]) ?? 0), running: states[i] === 'partial' || key === bars.current }));
      /* FROM THE FIRST MONTH ANYTHING MOVED, so a book begun in June is not drawn with five empty months before it. */
      const first = all.findIndex((m) => m.in !== 0 || m.out !== 0);
      const moved = first === -1 ? [] : all.slice(first);
      return [{ unit, months: moved.slice(-most), now: all.find((m) => m.key === bars.current) ?? null }];
    });
    if (out.length > 0) return out;
  }
  return [];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A month's short name, `2026-11` as `Nov`. */
export const monthSaid = (key: string): string => MONTHS[Number(key.slice(5, 7)) - 1] ?? key;

/** A day as a person says it: `4 Dec`, with the year only when it is not this one. */
export function daySaid(day: string, today: string): string {
  if (!ISO_DAY.test(day)) return day;
  const said = `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
  return day.slice(0, 4) === today.slice(0, 4) ? said : `${said} ${day.slice(0, 4)}`;
}

/* ── plans paid in parts ───────────────────────────────────────────────── */

/** A plan paid in parts: how many are paid of how many, what is left, the next part and when. */
export type Plan = { name: string; paid: number; parts: number; left: Amount | null; next: Amount | null; nextDue: string | null; lastDue: string | null };

/**
 * The plans the page's progress block draws, one figure a cell, each grouped by plan. The cells are read by what each
 * figure is and in the order the page declares them: the counts paid and in all, the days next and last due, the money
 * left and left after the next part (so the next part is the one less the other).
 */
export function plansOf(blocks: readonly BlockLike[]): Plan[] {
  for (const b of blocks) {
    if (b.kind !== 'progress' || b.source !== undefined) continue;
    const rs = readingsOf(b).filter((r) => Array.isArray(readingOf(r).groups));
    if (rs.length < 2) continue;
    const by = (format: string) => rs.filter((r) => r.format === format);
    const [paid, parts] = by('int');
    const [nextDue, lastDue] = by('day');
    const [left, after] = by('money');
    if (!paid || !parts) continue;
    const group = (r: Obj | undefined, key: string): Obj | null => (r ? (arr(readingOf(r).groups).filter(isObj).find((g) => g.key === key) ?? null) : null);
    const value = (r: Obj | undefined, key: string): number | null => num(group(r, key)?.value);
    const money = (r: Obj | undefined, key: string): Amount | null => {
      const g = group(r, key);
      if (!g || !r) return null;
      const parted = arr(g.parts).filter(isObj).map(heldAmount);
      if (parted.length === 1 && parted[0]) return parted[0];
      return amountOf(g.value, readingOf(r).unit);
    };
    const day = (r: Obj | undefined, key: string): string | null => {
      const n = value(r, key);
      return n === null ? null : dayOfCount(n);
    };
    const names = arr(readingOf(parts).groups)
      .filter(isObj)
      .map((g) => String(g.key));
    return names
      .map((name): Plan => {
        const l = money(left, name);
        const a = money(after, name);
        return {
          name,
          paid: value(paid, name) ?? 0,
          parts: value(parts, name) ?? 0,
          left: l,
          next: l && a && a.currency === l.currency ? { minor: l.minor - a.minor, currency: l.currency } : null,
          nextDue: day(nextDue, name),
          lastDue: day(lastDue, name),
        };
      })
      .sort((x, y) => (x.nextDue ?? '9999').localeCompare(y.nextDue ?? '9999'));
  }
  return [];
}

/* ── what is coming ────────────────────────────────────────────────────── */

/** One thing coming: the day, what, how much and which way, and the row it comes from. */
export type Coming = { key: string; day: string; title: string; amount: Amount | null; out: boolean; href: string | null };

/** The page's timeline that looks a number of days ahead, as declared, so it can be asked again further ahead. */
export const aheadOf = (blocks: readonly BlockLike[]): BlockLike | null => blocks.find((b) => b.kind === 'timeline' && num(b.horizon) !== null) ?? null;

/**
 * What a timeline that looks ahead draws, read by its columns: the first is the day, the next the title, and the one
 * with a sign the amount, out where the sign's field says its minus word. A row that names the row it comes from
 * (`list#seq`) links to it.
 */
export function comingOf(block: BlockLike | null): Coming[] {
  if (!block) return [];
  const columns = arr(block.columns).filter(isObj);
  const fieldAt = (i: number): string | null => str(columns[i]?.field);
  const signed = columns.find((c) => isObj(c.sign));
  const dayField = fieldAt(0);
  const titleField = fieldAt(1);
  const amountField = str(signed?.field);
  const sign = isObj(signed?.sign) ? signed.sign : null;
  if (!dayField || !titleField) return [];
  return arr(block.rows)
    .filter(isObj)
    .flatMap((row, i): Coming[] => {
      const fields = isObj(row.fields) ? row.fields : {};
      const day = str(fields[dayField]);
      const title = str(fields[titleField]);
      if (!day || !title) return [];
      const from = Object.values(fields).find((v): v is string => typeof v === 'string' && /^[a-z][a-z0-9_]*#\d+$/u.test(v)) ?? null;
      return [
        {
          key: `${str(row.id) ?? i}`,
          day,
          title,
          amount: amountField ? heldAmount(fields[amountField]) : null,
          out: sign !== null && str(sign.field) !== null && fields[String(sign.field)] === sign.minus,
          href: from ? `/r/${from.replace('#', '/')}` : null,
        },
      ];
    });
}

/* ── what you own ──────────────────────────────────────────────────────── */

/** A figure the page draws over time: its label, its note, now, and its walk behind. */
export type OverTime = { metric: string; label: string; note: string | null; now: Amount; trend: number[] };

/** The page's figure drawn over the last weeks (a stat that is not the lead, with a walk behind it). */
export function overTimeOf(blocks: readonly BlockLike[]): OverTime | null {
  for (const b of blocks) {
    if (b.kind !== 'stat' || b.lead === true) continue;
    const r = readingsOf(b)[0];
    if (!r || !Array.isArray(r.trend)) continue;
    const now = amountOf(readingOf(r).value, readingOf(r).unit);
    const metric = str(r.metric);
    if (!now || !metric) continue;
    return { metric, label: str(r.label) ?? '', note: noteSaid(r.note, b.values, b.unnamed), now, trend: arr(r.trend).filter((n): n is number => num(n) !== null) };
  }
  return null;
}

/** A figure beside it, as a book's page draws them together: label, note and amount. */
export type Held = { metric: string; label: string; note: string | null; amount: Amount };

/** The figures a book's page draws beside the one over time (what is held beyond cash, and the like), that one left out. */
export function besideOf(blocks: readonly BlockLike[], metric: string): Held[] {
  for (const b of blocks) {
    if (b.kind !== 'stat') continue;
    const rs = readingsOf(b);
    if (!rs.some((r) => r.metric === metric)) continue;
    return rs.flatMap((r): Held[] => {
      const amount = amountOf(readingOf(r).value, readingOf(r).unit);
      const m = str(r.metric);
      return amount && m && m !== metric ? [{ metric: m, label: str(r.label) ?? '', note: noteSaid(r.note, b.values, b.unnamed), amount }] : [];
    });
  }
  return [];
}

/* ── investments and gold ──────────────────────────────────────────────── */

/**
 * THE PAGES OF HIS OWN PLACES THAT SIT UNDER A PLACE: each of his places (`nav.places`) whose page is in the section the
 * place's page is in, by their slugs in his order. The sidebar draws those under the place (`nestOf`), and Money reads
 * them beside its own, so a page of his kept under Money is on Money too. Its own page, and a page about one row, are not.
 */
export function placesUnder(nav: readonly { id: string; href: string; section: string; row?: true | undefined }[], places: readonly string[], slug: string): string[] {
  const section = nav.find((n) => n.id === slug)?.section;
  if (section === undefined || section === '') return [];
  return places.flatMap((href) => {
    const n = nav.find((e) => e.href === href);
    return n && n.section === section && n.id !== slug && !n.row ? [n.id] : [];
  });
}

/** A figure the investments page leads with: an amount, or a share of one (`pct`), under the page's own label. */
/** A figure beside the lead, with its own note filled where the page says one ("on 2 of 3"). */
export type HeldFigure = { label: string; amount: Amount | null; share: number | null; note: string | null };

/** A day of a price line and the price on it. */
export type PricePoint = { day: string; amount: Amount };

/** A price over days: its label, each day's price oldest first, the first and last, and the move against some days back. */
export type PriceLine = { label: string; trend: number[]; first: PricePoint; last: PricePoint; change: number | null; against: string | null };

/**
 * What the investments page worked out, as Money's tile draws it: what it is all worth now and the figures beside it, the
 * price its line follows, and where it sits. Every figure the record's; one currency a figure, never added across two.
 */
export type Holdings = {
  /** The page's own name, which the tile is called. */
  title: string;
  lead: { label: string; amount: Amount } | null;
  beside: HeldFigure[];
  /** The price line (a gold price a gram), its days' prices oldest first, and how it moved against some days back. */
  price: PriceLine | null;
  /** Where it sits: each part's amount and share of the whole, in one currency. */
  split: { label: string; parts: { key: string; label: string; amount: Amount; share: number }[] } | null;
};

/** Whether a block was drawn: a block whose condition was not met answers `drawn: false`, and says nothing. */
const drawn = (b: BlockLike): boolean => b.drawn !== false;

/** A price a measure answered, in its unit's major units, as minor units where its unit is a currency. */
const priceOf = (value: number, unit: string): Amount | null => {
  try {
    return { minor: Math.round(value * 10 ** exponentOf(unit)), currency: unit };
  } catch {
    return null;
  }
};

/**
 * THE INVESTMENTS PAGE, READ FOR MONEY'S TILE, known by what its blocks are: the lead `stat` (its first amount is what it
 * is all worth, the rest stand beside it), the `lines` of a price in a currency, and the `split` of where it sits. `null`
 * where the page draws none of them (nothing held yet).
 */
export function holdingsOf(title: string, blocks: readonly BlockLike[]): Holdings | null {
  const stat = blocks.find((b) => b.kind === 'stat' && b.lead === true && drawn(b) && readingsOf(b).length > 0);
  const figures = stat
    ? readingsOf(stat).flatMap((r): HeldFigure[] => {
        const label = str(r.label) ?? '';
        const v = num(readingOf(r).value);
        if (v === null) return [];
        const note = noteSaid(r.note, stat!.values, stat!.unnamed);
        if (r.format === 'pct') return [{ label, amount: null, share: v, note }];
        const amount = amountOf(v, readingOf(r).unit);
        return amount ? [{ label, amount, share: null, note }] : [];
      })
    : [];
  const first = figures.findIndex((f) => f.amount !== null);
  const lead = first < 0 ? null : { label: figures[first]!.label, amount: figures[first]!.amount! };
  const beside = figures.filter((_, i) => i !== first);

  const lines = blocks.find((b) => b.kind === 'lines' && drawn(b) && arr(b.measures).some(isObj));
  const m = lines ? (arr(lines.measures).find(isObj) as (Obj & Measure) | undefined) : undefined;
  let price: PriceLine | null = null;
  if (lines && m && Array.isArray(m.keys) && Array.isArray(m.now) && typeof m.unit === 'string') {
    const points = m.now.flatMap((v, i): { day: string; value: number }[] => (num(v) !== null && typeof m.keys[i] === 'string' ? [{ day: m.keys[i] as string, value: v as number }] : []));
    const at = (p: { day: string; value: number } | undefined): PricePoint | null => {
      const amount = p ? priceOf(p.value, m.unit as string) : null;
      return p && amount ? { day: p.day, amount } : null;
    };
    const from = at(points[0]);
    const to = at(points.at(-1));
    if (from && to && points.length > 0) {
      const back = num(lines.against);
      const ago = back !== null && Array.isArray(m.was) ? agoOf(m, back) : null;
      const last = m.now.findLastIndex((v) => num(v) !== null);
      const then = ago ? num(ago.cells[last]) : null;
      const change = then !== null && then !== 0 ? (points.at(-1)!.value - then) / Math.abs(then) : null;
      price = { label: str(lines.heading) ?? str(m.name) ?? '', trend: points.map((p) => p.value), first: from, last: to, change, against: change !== null && ago ? measureWords.ago(ago.days) : null };
    }
  }

  const sb = blocks.find((b) => b.kind === 'split' && drawn(b) && readingsOf(b).length > 0);
  const sr = sb ? readingOf(readingsOf(sb)[0]!) : null;
  const unit = sr ? str(sr.unit) : null;
  const groups = sr ? arr(sr.groups).filter(isObj) : [];
  const total = groups.reduce((n, g) => n + Math.max(0, num(g.value) ?? 0), 0);
  const parts =
    unit && total > 0
      ? groups.flatMap((g) => {
          const v = num(g.value);
          const key = str(g.key) ?? '';
          return v !== null && v > 0 ? [{ key, label: str(g.label) ?? key, amount: { minor: v, currency: unit }, share: v / total }] : [];
        })
      : [];
  const split = sb && parts.length > 0 ? { label: str(sb.heading) ?? '', parts } : null;

  return lead === null && price === null && split === null ? null : { title, lead, beside, price, split };
}

/** A share as the tile says it: a sign where it moved, one place under ten. "+3.2%", "−12%". */
export function shareSaid(share: number, signed = false): string {
  const pct = share * 100;
  const size = Math.abs(pct);
  const n = (size < 10 ? Math.round(size * 10) / 10 : Math.round(size)).toLocaleString('en-GB', { maximumFractionDigits: 1 });
  if (n === '0') return '0%';
  return `${pct < 0 ? '−' : signed ? '+' : ''}${n}%`;
}

/* ── questions about money ─────────────────────────────────────────────── */

/** Whether a question is about money: it names an amount, or it is about one of the lists Money draws. */
export const aboutMoney = (q: { money?: readonly unknown[] | undefined; list?: string | null | undefined }, lists: ReadonlySet<string>): boolean =>
  (q.money?.length ?? 0) > 0 || (typeof q.list === 'string' && lists.has(q.list));

/** The lists a page reads, from its `requires`. */
export const listsOf = (requires: readonly string[] | undefined): Set<string> => new Set((requires ?? []).filter((r) => r.startsWith('register.')).map((r) => r.slice('register.'.length)));

/** The head's sentence: how many proposals wait on his word. */
export const waitingSaid = (n: number): string => (n === 0 ? 'Nothing waiting on your word' : n === 1 ? '1 proposal waiting' : `${n} proposals waiting`);

/* ── what agents may do with money ─────────────────────────────────────── */

/** One rung of the money ladder: what it covers and what an agent does there. */
export type Rung = { what: string; does: 'Alone' | 'Ask me' | 'Never' };

/**
 * WHAT AGENTS MAY DO WITH MONEY, as the record holds it today: the one switch in Settings > Agents, and the ladder of
 * kinds each agent was lifted on. Filing a line is the ledger's kind: alone where the switch is on or an agent was
 * lifted on changing the ledger, else it asks. Amounts always ask unless the switch is on. Moving or paying money is
 * never an agent's: BrainDog holds no door to a bank, and paying stays in Billing.
 */
export function ladderOf(bypass: boolean, lifted: readonly string[], ledgerWords: readonly string[]): Rung[] {
  const words = ledgerWords.map((w) => w.toLowerCase()).filter((w) => w.length >= 3);
  const files = bypass || lifted.some((k) => words.some((w) => k.toLowerCase().includes(w)));
  return [
    { what: 'Filing and tagging lines', does: files ? 'Alone' : 'Ask me' },
    { what: 'Amounts, refunds, plan changes', does: bypass ? 'Alone' : 'Ask me' },
    { what: 'Moving or paying money', does: 'Never' },
  ];
}

/** The ladder in one line: "file alone · amounts ask · moving money never". */
export function ladderSaid(rungs: readonly Rung[]): string {
  const word = (r: Rung): string => (r.does === 'Alone' ? 'alone' : r.does === 'Ask me' ? 'ask' : 'never');
  const [file, amounts, move] = rungs;
  return [file && `file ${word(file)}`, amounts && `amounts ${word(amounts)}`, move && `moving money ${word(move)}`].filter(Boolean).join(' · ');
}

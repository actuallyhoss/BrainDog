/**
 * THE DRAWING OF A RECAP'S BLOCKS, decided once for both renderers: every word, width, date and fold is planned here,
 * and `recapHTML` below and `svelte/Recap.svelte` lay the plan out as one tree (`parity.test.ts`).
 *
 * WHAT AN AGENT SENT IS DATA, checked by the kernel (`kinds/recap.ts`), and this file is BrainDog's drawing of it: the
 * charts, the slider, the folds and the dates are chosen here, never in what was sent. The block rides on the drawn
 * segment as `recap` (the app's `lib/page/kinds/recap.ts` puts it there), as a form's spec rides as `form_spec`, and is
 * read as anything from the network is: narrowed, never trusted.
 *
 * THE LOOK IS THE RECAP PAGE OF THE 2 DEC MOCKUP in BrainDog's tokens (`packages/skin/kinds/recap.css`): a heading over
 * each part, solid tiles, figures with a real small chart, a numbered tile for each area that shipped, its proof beside
 * it, and what was not checked said as plainly as what was.
 */

import { blockLink, inline, text, type BlockLink, type InlineOptions } from './inline.ts';
import { MISSING } from './format.ts';

/* ── what rides on the segment ─────────────────────────────────────────── */

export { RECAP_DRAWN, isRecapKind, type RecapDrawn } from './recap-kinds.ts';
import { isRecapKind } from './recap-kinds.ts';

export type Raw = Readonly<Record<string, unknown>>;
export type Tone = 'good' | 'warn' | 'bad' | 'info';
const TONES: ReadonlySet<string> = new Set(['good', 'warn', 'bad', 'info']);

const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const toneOf = (v: unknown): Tone | null => (typeof v === 'string' && TONES.has(v) ? (v as Tone) : null);

/** The block as it rides on the segment, or `null` when there is none to draw. */
export const recapOf = (block: object): Raw | null => {
  const r = (block as { recap?: unknown }).recap;
  return isObject(r) ? r : null;
};

/** A task a reader ticks from a recap, by the row the record answered for it. */
export type RecapRow = { register: string; seq: number; version: number };

/**
 * WHAT THE HOST HANDS A RECAP beyond the render options. Every member is optional: with none, a recap is the page as
 * printed, its answers and ticks drawn and nothing pressable, which is what the mirror and a preview draw.
 */
export type RecapHost = {
  /** The address a stored picture is served at, by its sha256, or `null` where the host serves none. */
  picture?: (sha256: string) => string | null;
  /** Where Work opens, for "Open Work" over the next steps. */
  work?: string | null;
  /** Where a task named on the page opens, by its handle (`chores#3`). */
  task?: (ref: string) => string | null;
  /** Answers a question named on the page with one of its options. Resolves true when the record took it. */
  answer?: (ref: string, key: string) => Promise<boolean>;
  /** Ticks or unticks a task named on the page. Resolves true when the record took it. */
  tick?: (ref: string, row: RecapRow, done: boolean) => Promise<boolean>;
  /**
   * Answers one decision of a plan (`src/plan.ts`): agree, change with his words, or `null` to take the answer back.
   * `ask` is the question the decision is, with the way his answer picks, where it is one; `block` the decisions block's
   * own place on the page, since two blocks may number a decision the same. Resolves true when kept.
   */
  decide?: (n: number, word: 'agree' | 'change' | null, said: string | null, ask: { ref: string; key: string } | null, block: string | null) => Promise<boolean>;
};

export type RecapOptions = InlineOptions & { recap?: RecapHost; href?: (path: string) => string };

/** A block link's address as the host serves it (`RenderOptions.href`), as a link in a sentence is (`hrefFor`). */
export const linkHref = (o: { href?: ((path: string) => string) | undefined }, href: string): string => (o.href ? o.href(href) : href);

/* ── words ─────────────────────────────────────────────────────────────── */

export const RECAP_WORDS = {
  before: 'Before',
  after: 'After',
  now: 'Now',
  slider: 'Slider',
  side: 'Side by side',
  flip: 'Flip',
  whole: 'Whole screen',
  hold: 'Hold to flip',
  holdWide: 'Hold the picture to flip',
  drag: 'Drag to compare before and after',
  modes: 'How to compare',
  pairs: 'Which pair',
  which: 'Before or after',
  fewer: 'Show fewer',
  answer: 'Answer',
  openWork: 'Open Work',
  openInWork: 'Open in Work',
  seeBelow: 'See it below',
  read: 'Read for this page',
  unchecked: 'Not checked yet',
  uncheckedLead: 'Not checked yet.',
  nothingUnchecked: 'Nothing was left unchecked.',
  today: 'Today',
  who: 'Who has to act',
  done: 'Done',
  notDone: 'Not done',
  /** A step's tick as a toggle, named by its task, its state said by the toggle: "Post the beta, done". */
  tickOf: (title: string): string => `${title}, done`,
  /* AN ASK ONCE ANSWERED IS DECIDED, the word Decide, search and Activity give a question that was answered. */
  decided: 'Decided',
  allDecided: 'all decided',
  yourCall: 'Your call',
  yourSignOff: 'Your sign-off',
  yours: 'Yours, from this',
  notYours: 'An ask here is not yours to see.',
  missing: 'A task here is gone or not yours to see.',
  close: 'Close',
  previous: 'Previous',
  next: 'Next',
} as const;

const WHO_LABEL = { you: 'You', agents: 'Agents', others: 'Others' } as const;
export type Who = keyof typeof WHO_LABEL;

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
export const moreChanges = (n: number): string => plural(n, 'more change', 'more changes');
export const morePictures = (n: number): string => `${n} more`;
export const openCount = (n: number): string => (n === 0 ? RECAP_WORDS.allDecided : `${n} open`);

/* ── numbers and days ──────────────────────────────────────────────────── */

const NUMBER = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
const fixed = (n: number): string => String(Math.round(n * 10) / 10);

/** A value as it is drawn: a number with its thousands, a figure in braces as the record answered it. */
export function valueText(v: unknown, o: InlineOptions): string {
  if (typeof v === 'number') return Number.isFinite(v) ? NUMBER.format(v) : MISSING;
  if (typeof v === 'string') return text(inline(v, o)).trim() || MISSING;
  return MISSING;
}

/** The number a drawn value says, for a chart's length: `4,400` is 4400, `22.3` is 22.3, a hole is nothing. */
export function valueNumber(v: unknown, o: InlineOptions): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = /-?\d[\d,]*(?:\.\d+)?/u.exec(valueText(v, o));
  return m ? Number(m[0].replaceAll(',', '')) : null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
/** A moment written without a zone: `2026-12-03T16:00`, `2026-12-03 16:00:30.5`. */
const WALL = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/u;

/** How far `zone`'s clock is ahead of UTC at `ms`, in ms. */
function aheadOf(ms: number, zone: string): number {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second)) - Math.floor(ms / 1000) * 1000;
}

/**
 * THE INSTANT A DAY OR A MOMENT ON A PAGE NAMES, the same on every reader's clock. A day is its noon in UTC; a moment
 * with its zone is that instant. A MOMENT KEPT WITHOUT ONE (the kernel refuses them now, and a page kept before may hold
 * one) is the record's own time, `o.zone`, as everything else on the page is drawn in, and never the browser's: the same
 * "16:00" read as three hours on clocks in Cairo, London and Los Angeles.
 */
export function momentMs(iso: string, o: Pick<InlineOptions, 'zone'>): number {
  if (DAY.test(iso)) return Date.parse(`${iso}T12:00:00Z`);
  const m = WALL.exec(iso);
  if (m === null) return Date.parse(iso);
  const wall = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0));
  const day = new Date(wall);
  if (day.getUTCDate() !== Number(m[3]) || Number(m[4]) > 23 || Number(m[5]) > 59) return Number.NaN;
  try {
    const zone = o.zone ?? 'UTC';
    const first = wall - aheadOf(wall, zone);
    return wall - aheadOf(first, zone);
  } catch {
    return wall;
  }
}

const msOf = (iso: string, o: InlineOptions): number => momentMs(iso, o);
const zoneFor = (iso: string, o: InlineOptions): string => (DAY.test(iso) ? 'UTC' : (o.zone ?? 'UTC'));

function partsOf(iso: string, o: InlineOptions): Record<string, string> | null {
  const ms = msOf(iso, o);
  if (Number.isNaN(ms)) return null;
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: zoneFor(iso, o),
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  return Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, p.value]));
}

/** The day a moment falls on in the reader's zone, `2026-12-02`. */
function dayKey(at: string | number, o: InlineOptions): string {
  const zone = typeof at === 'string' ? zoneFor(at, o) : (o.zone ?? 'UTC');
  const ms = typeof at === 'number' ? at : msOf(at, o);
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
}

const todayKey = (o: InlineOptions): string | null => (typeof o.now === 'number' ? dayKey(o.now, o) : null);
const daysApart = (a: string, b: string): number => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

/** `Tue 1 Dec`, or `today`, `yesterday`, `tomorrow` against the host's now; another year says its year. */
export function dayWords(iso: string, o: InlineOptions, capital = false): string {
  const p = partsOf(iso, o);
  if (!p) return iso;
  const today = todayKey(o);
  if (today !== null) {
    const diff = daysApart(dayKey(iso, o), today);
    const said = diff === 0 ? 'today' : diff === -1 ? 'yesterday' : diff === 1 ? 'tomorrow' : null;
    if (said) return capital ? said[0]!.toUpperCase() + said.slice(1) : said;
  }
  const year = today !== null && today.slice(0, 4) !== dayKey(iso, o).slice(0, 4) ? ` ${p.year}` : '';
  return `${p.weekday} ${p.day} ${p.month}${year}`;
}

/** `Tue 1 Dec, 15:33`, or `15:33 today`; a day alone is its day. */
export function momentWords(iso: string, o: InlineOptions): string {
  if (DAY.test(iso)) return dayWords(iso, o);
  const p = partsOf(iso, o);
  if (!p) return iso;
  const day = dayWords(iso, o);
  return day === 'today' ? `${p.hour}:${p.minute} today` : `${day}, ${p.hour}:${p.minute}`;
}

/** `16:00` for a moment today, else its day and time: when a page was read from live. */
export function readWords(iso: string, o: InlineOptions): string {
  if (DAY.test(iso)) return dayWords(iso, o);
  const p = partsOf(iso, o);
  if (!p) return iso;
  const day = dayWords(iso, o);
  return day === 'today' ? `${p.hour}:${p.minute}` : `${day}, ${p.hour}:${p.minute}`;
}

/* ── the parts every block shares ──────────────────────────────────────── */

/** A part's heading over its tile: the words, a count beside them, a link at the end, a line under them. */
export type RecapHead = { heading: string; count: string | null; body: string | null; work: string | null } | null;

export function headOf(r: Raw, count: string | null = null, work: string | null = null): RecapHead {
  const heading = str(r.heading);
  return heading === null ? null : { heading, count, body: str(r.body), work };
}

const anchorSafe = (s: string): string => s.replaceAll(/[^A-Za-z0-9_-]/gu, '-');

/** The anchor a block is jumped to at: `pg-<key>`, which the page sets for every block it draws. */
export const anchorOf = (r: Raw): string | null => {
  const a = str(r.anchor) ?? str(r.key);
  return a === null ? null : `pg-${anchorSafe(a)}`;
};

/** Where a jump inside the page goes: `#pg-<key>`. */
export const jumpTo = (key: string): string => `#pg-${anchorSafe(key)}`;

/* ── pictures ──────────────────────────────────────────────────────────── */

export type Shape = 'phone' | 'wide';
export type Shot = { src: string | null; alt: string; label: string | null; caption: string | null; ratio: string };

const SHAPE_RATIO: Record<Shape, string> = { phone: '9/16', wide: '16/10' };

export function shotOf(v: unknown, o: RecapOptions, shape: Shape, label: unknown = null, caption: unknown = null): Shot | null {
  if (!isObject(v) || typeof v.sha256 !== 'string' || !/^[0-9a-f]{64}$/u.test(v.sha256)) return null;
  const w = typeof v.width === 'number' && v.width > 0 ? Math.round(v.width) : 0;
  const h = typeof v.height === 'number' && v.height > 0 ? Math.round(v.height) : 0;
  /* A CAPTION THAT ONLY REPEATS ITS LABEL IS SAID ONCE: "Before" over "Before" reads as a stutter. */
  const said = str(caption);
  const cap = said !== null && said.toLowerCase() === (str(label) ?? '').toLowerCase() ? null : said;
  return {
    src: o.recap?.picture?.(v.sha256) ?? null,
    alt: cap ?? (typeof v.name === 'string' ? v.name : ''),
    label: str(label),
    caption: cap,
    ratio: w && h ? `${w}/${h}` : SHAPE_RATIO[shape],
  };
}

export type ShotsPlan = { shape: Shape; shown: Shot[]; rest: Shot[]; more: string; note: string | null };

/** How many pictures show before the rest fold: four phones, two wide ones, unless the block says. */
const SHOW: Record<Shape, number> = { phone: 4, wide: 2 };

export function shotsPlan(parts: unknown, shape: unknown, show: unknown, o: RecapOptions, note: unknown = null): ShotsPlan {
  /* A GROUP THAT SAYS NO SHAPE TAKES ITS FIRST PICTURE'S: a screen wider than it is tall is drawn wide, so a laptop's
     screenshot is never cut into a phone's frame. */
  const first = list(parts).map((i) => (isObject(i) && isObject(i.picture) ? i.picture : null)).find((p) => p !== null);
  const wider = first !== undefined && first !== null && typeof first.width === 'number' && typeof first.height === 'number' && first.width > first.height;
  const s: Shape = shape === 'wide' || (shape !== 'phone' && wider) ? 'wide' : 'phone';
  const all = list(parts)
    .map((i) => (isObject(i) ? shotOf(i.picture, o, s, i.label, i.caption) : null))
    .filter((x): x is Shot => x !== null);
  const cut = typeof show === 'number' && show > 0 ? Math.floor(show) : SHOW[s];
  /* ONE MORE THAN FITS IS SHOWN, never folded: a fold that hides one picture costs a press for nothing. */
  const shown = all.length <= cut + 1 ? all : all.slice(0, cut);
  const rest = all.slice(shown.length);
  return { shape: s, shown, rest, more: morePictures(rest.length), note: str(note) };
}

export type Pair = { label: string; before: Shot; after: Shot };
export type CompareMode = 'slider' | 'side' | 'flip';
export type ComparePlan = { shape: Shape; like: boolean; pairs: Pair[]; mode: CompareMode };

export function comparePlan(parts: unknown, shape: unknown, like: unknown, o: RecapOptions): ComparePlan {
  const s: Shape = shape === 'phone' ? 'phone' : 'wide';
  const pairs = list(parts).flatMap((p, i): Pair[] => {
    if (!isObject(p) || !isObject(p.before) || !isObject(p.after)) return [];
    const before = shotOf(p.before.picture, o, s, RECAP_WORDS.before, p.before.caption);
    const after = shotOf(p.after.picture, o, s, RECAP_WORDS.after, p.after.caption);
    return before && after ? [{ label: str(p.label) ?? String(i + 1), before, after }] : [];
  });
  /* SIDE BY SIDE UNLESS THE TWO ARE ONE SCREEN, said by `like`: a slider across two different screens lines up nothing. */
  return { shape: s, like: like === true, pairs, mode: like === true ? 'slider' : 'side' };
}

/* ── numbers ───────────────────────────────────────────────────────────── */

export type Dot = { x: string; r: string; tone: Tone };
export type Chart =
  | { type: 'dots'; width: number; dots: Dot[] }
  | { type: 'two' | 'bars'; rows: { label: string; value: string; width: string; tone: Tone | 'mute' }[] }
  | { type: 'range'; from: string; to: string; dots: { x: string; end: 'from' | 'to' | null }[] }
  | { type: 'share'; height: number; dots: { x: string; y: string; on: boolean }[]; tone: Tone };

export type NumberTile = {
  label: string;
  icon: string | null;
  jump: string | null;
  from: string | null;
  value: string;
  unit: string | null;
  of: string | null;
  tone: Tone | null;
  line: string | null;
  chart: Chart | null;
  source: string | null;
};

/** The most dots a share draws, eight rows of forty-five; past it each dot stands for more than one. */
export const SHARE_CELLS = 360;
const SHARE_ROW = 45;

const pct = (n: number, of: number): string => `${of <= 0 ? 0 : Math.max(2, Math.min(100, Math.round((n / of) * 1000) / 10))}%`;

function chartOf(f: Raw, o: InlineOptions, tone: Tone | null): Chart | null {
  switch (f.chart) {
    case 'dots': {
      const dots = list(f.dots).map((d, k): Dot => {
        const t = toneOf(d) ?? 'good';
        return { x: fixed(k * 18 + 6), r: t === 'good' || t === 'info' ? '6' : '4.6', tone: t };
      });
      return { type: 'dots', width: Math.max(12, dots.length * 18 - 6), dots };
    }
    case 'two': {
      const a = valueNumber(f.from, o);
      const b = valueNumber(f.value, o);
      if (a === null || b === null) return null;
      const top = Math.max(a, b, 1);
      return {
        type: 'two',
        rows: [
          { label: RECAP_WORDS.before, value: valueText(f.from, o), width: pct(a, top), tone: 'mute' },
          { label: RECAP_WORDS.now, value: valueText(f.value, o), width: pct(b, top), tone: tone ?? 'good' },
        ],
      };
    }
    case 'range':
      return {
        type: 'range',
        from: valueText(f.from, o),
        to: valueText(f.value, o),
        dots: Array.from({ length: 10 }, (_, i) => ({ x: fixed(8 + i * (184 / 9)), end: i === 0 ? 'from' : i === 9 ? 'to' : null })),
      };
    case 'bars': {
      const rows = list(f.bars).flatMap((b) => (isObject(b) ? [{ label: String(b.label ?? ''), n: valueNumber(b.value, o) ?? 0, value: valueText(b.value, o) }] : []));
      const top = Math.max(1, ...rows.map((r) => r.n));
      return { type: 'bars', rows: rows.map((r) => ({ label: r.label, value: r.value, width: pct(r.n, top), tone: 'info' })) };
    }
    case 'share': {
      const on = valueNumber(f.value, o);
      const of = valueNumber(f.of, o);
      if (on === null || of === null || of <= 0) return null;
      const each = Math.max(1, Math.ceil(of / SHARE_CELLS));
      const cells = Math.ceil(of / each);
      const lit = Math.min(cells, Math.round(on / each));
      return {
        type: 'share',
        tone: tone ?? 'bad',
        height: Math.ceil(cells / SHARE_ROW) * 4,
        dots: Array.from({ length: cells }, (_, i) => ({ x: String((i % SHARE_ROW) * 4 + 2), y: String(Math.floor(i / SHARE_ROW) * 4 + 2), on: i < lit })),
      };
    }
    default:
      return null;
  }
}

/** Where a figure was read and when: `the deploy log, today`. */
function sourceLine(src: unknown, at: unknown, o: InlineOptions): string | null {
  const s = str(src);
  if (s === null) return null;
  const a = str(at);
  return a === null ? s : `${s}, ${dayWords(a, o)}`;
}

export function numbersPlan(r: Raw, o: InlineOptions): { head: RecapHead; tiles: NumberTile[] } {
  return {
    head: headOf(r),
    tiles: list(r.parts).flatMap((f): NumberTile[] => {
      if (!isObject(f)) return [];
      const tone = toneOf(f.tone);
      return [
        {
          label: String(f.label ?? ''),
          icon: str(f.icon),
          jump: str(f.jump),
          from: f.from === undefined ? null : valueText(f.from, o),
          value: valueText(f.value, o),
          unit: str(f.unit),
          of: f.of === undefined ? null : `of ${valueText(f.of, o)}`,
          tone,
          line: str(f.line),
          chart: chartOf(f, o, tone),
          source: sourceLine(f.source, f.read_at, o),
        },
      ];
    }),
  };
}

/* ── lines, asks, steps ────────────────────────────────────────────────── */

export type Line = { text: string; jump: string | null; link: BlockLink | null };

const lineOf = (v: unknown, o: Pick<InlineOptions, 'links'>): Line | null => {
  if (typeof v === 'string') return v.trim() === '' ? null : { text: v, jump: null, link: null };
  if (isObject(v) && typeof v.text === 'string') return { text: v.text, jump: str(v.jump), link: blockLink(v.text, v.href, o) };
  return null;
};
const linesOf = (v: unknown, o: Pick<InlineOptions, 'links'> = {}): Line[] => list(v).flatMap((l) => lineOf(l, o) ?? []);

export function prosePlan(r: Raw): { head: RecapHead; lines: Line[] } {
  return { head: headOf(r), lines: linesOf(r.parts) };
}

/** What each task and question named on the page is now, as the kernel answered it for this reader (`resolved`). */
const resolvedOf = (r: Raw): Readonly<Record<string, Raw>> => (isObject(r.resolved) ? (r.resolved as Record<string, Raw>) : {});

export type Ask = {
  ref: string;
  anchor: string;
  title: string;
  whose: string;
  when: string | null;
  effect: string | null;
  open: boolean;
  options: { key: string; label: string; pri: boolean }[];
};

export const askAnchor = (ref: string): string => `pg-ask-${anchorSafe(ref)}`;

export function askOf(ref: string, x: Raw | undefined, o: InlineOptions): Ask | null {
  if (!x || x.kind !== 'ask') return null;
  const options = list(x.options).flatMap((p) => (isObject(p) && typeof p.key === 'string' ? [{ key: p.key, label: String(p.label ?? p.key), rec: p.recommended === true }] : []));
  /* ONE WAY IS THE RED ONE: the recommended, else the first, as Work draws an ask. */
  const pri = Math.max(0, options.findIndex((p) => p.rec));
  return {
    ref,
    anchor: askAnchor(ref),
    title: String(x.title ?? ref),
    whose: x.asks === 'change' ? RECAP_WORDS.yourSignOff : RECAP_WORDS.yourCall,
    when: str(x.at) ? `since ${momentWords(String(x.at), o)}` : null,
    effect: str(x.effect),
    open: x.open !== false,
    options: options.map((p, i) => ({ key: p.key, label: p.label, pri: i === pri })),
  };
}

const refsOf = (v: unknown): string[] => list(v).filter((x): x is string => typeof x === 'string');

export function asksPlan(r: Raw, o: InlineOptions): { head: RecapHead; asks: Ask[]; hidden: boolean } {
  const resolved = resolvedOf(r);
  /* EACH QUESTION ONCE, at its own place: a kept page that names one twice draws it once. */
  const refs = [...new Set(refsOf(r.parts))];
  const asks = refs.map((ref) => askOf(ref, resolved[ref], o)).filter((a): a is Ask => a !== null);
  return { head: headOf(r, openCount(asks.filter((a) => a.open).length)), asks, hidden: asks.length < refs.length };
}

/** The questions a block names that are open now, by handle: what "N wait on you" counts. */
export function openAsks(r: Raw): string[] {
  const resolved = resolvedOf(r);
  const refs = [...refsOf(r.parts), ...refsOf(r.asks), ...list(r.parts).flatMap((g) => (isObject(g) ? refsOf(g.parts) : []))];
  return [...new Set(refs)].filter((ref) => resolved[ref]?.kind === 'ask' && resolved[ref]?.open !== false);
}

export type Step =
  | { kind: 'task'; ref: string; title: string; state: string | null; due: string | null; late: boolean; done: boolean; href: string | null; row: RecapRow }
  | { kind: 'ask'; ref: string; title: string; done: boolean }
  | { kind: 'text'; title: string; due: string | null; late: boolean };

export type StepGroup = { who: Who; title: string; steps: Step[] };
export type NextPlan = { head: RecapHead; whos: { who: Who; label: string; count: number }[]; groups: StepGroup[]; first: Who; missing: boolean };

/** When a step falls due, said short (`today`, `Fri 4 Dec`), and whether that day has passed. */
function dueOf(due: unknown, o: InlineOptions): { due: string | null; late: boolean } {
  const d = str(due);
  /* WHAT DOES NOT READ AS A DAY IS NO DUE DAY: "next week" in a field marked as a deadline would throw on the way to one. */
  if (d === null || Number.isNaN(msOf(d, o))) return { due: null, late: false };
  const today = todayKey(o);
  return { due: dayWords(d, o), late: today !== null && dayKey(d, o) < today };
}

export function nextPlan(r: Raw, o: RecapOptions): NextPlan {
  const resolved = resolvedOf(r);
  let missing = false;
  const groups = list(r.parts).flatMap((g): StepGroup[] => {
    if (!isObject(g)) return [];
    const who: Who = g.who === 'agents' || g.who === 'others' ? g.who : 'you';
    const steps = list(g.parts).flatMap((s): Step[] => {
      if (typeof s === 'string') {
        const x = resolved[s];
        if (x?.kind === 'ask') return [{ kind: 'ask', ref: s, title: String(x.title ?? s), done: x.open === false }];
        if (x?.kind === 'task' && isObject(x.row)) {
          const due = dueOf(x.due, o);
          const done = x.done === true;
          return [
            {
              kind: 'task',
              ref: s,
              title: String(x.title ?? s),
              state: str(x.state),
              due: due.due,
              late: due.late && !done,
              done,
              href: o.recap?.task?.(s) ?? null,
              row: { register: String(x.row.register), seq: Number(x.row.seq), version: Number(x.row.version) },
            },
          ];
        }
        missing = true;
        return [];
      }
      if (isObject(s) && typeof s.text === 'string') return [{ kind: 'text', title: s.text, ...dueOf(s.due, o) }];
      return [];
    });
    return [{ who, title: String(g.title ?? ''), steps }];
  });
  const open = (s: Step): boolean => s.kind === 'text' || !s.done;
  const whos = (['you', 'agents', 'others'] as const)
    .filter((who) => groups.some((g) => g.who === who))
    .map((who) => ({ who, label: WHO_LABEL[who], count: groups.filter((g) => g.who === who).reduce((n, g) => n + g.steps.filter(open).length, 0) }));
  return { head: headOf(r, null, o.recap?.work ?? null), whos, groups, first: whos[0]?.who ?? 'you', missing };
}

/* ── shipped ───────────────────────────────────────────────────────────── */

export type AreaChart = {
  heading: string | null;
  bars: { label: string; value: string; note: string | null; width: string; tone: 'mute' | 'info' }[];
  split: { heading: string | null; parts: { label: string; value: string; grow: string; slot: number }[] } | null;
  source: string | null;
};

export type ShippedPlan = {
  anchor: string | null;
  n: number | null;
  title: string;
  state: { word: string; tone: Tone } | null;
  since: string | null;
  at: { text: string; link: BlockLink | null } | null;
  refs: { label: string; link: BlockLink | null }[];
  what: string | null;
  shown: string[];
  rest: string[];
  more: string;
  chart: AreaChart | null;
  side: boolean;
  shots: ShotsPlan | null;
  compare: ComparePlan | null;
  proof: { ok: boolean; text: string; link: BlockLink | null }[];
  asks: Ask[];
};

/**
 * Where an area is live: drawn without its scheme, opened at its https address, or a path of this record. Opened only
 * by the rule a link in a sentence keeps (`blockLink`), so `//evil.example`, which starts with a slash, is words.
 */
function atOf(v: unknown, o: Pick<InlineOptions, 'links'>): { text: string; link: BlockLink | null } | null {
  const at = str(v);
  if (at === null) return null;
  if (at.startsWith('/')) return { text: at, link: blockLink(at, at, o) };
  const bare = at.replace(/^https:\/\//u, '');
  const text = bare.replace(/\/$/u, '');
  return { text, link: /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/iu.test(bare) ? blockLink(text, `https://${bare}`, o) : null };
}

/**
 * A proof line's link, in the words a link that leaves says it with: the host it goes to, the record's own words ("Open
 * in Work") only for a path of this record, and "See it below" for a place on the page.
 */
function proofLink(v: unknown, o: Pick<InlineOptions, 'links'>): BlockLink | null {
  const link = blockLink('', v, o);
  if (link === null) return null;
  if (link.away) return { ...link, words: link.host ?? link.href, host: null };
  return { ...link, words: link.href.startsWith('#') ? RECAP_WORDS.seeBelow : RECAP_WORDS.openInWork };
}

function areaChartOf(v: unknown, o: InlineOptions): AreaChart | null {
  if (!isObject(v)) return null;
  const bars = list(v.bars).flatMap((b) => (isObject(b) && typeof b.value === 'number' ? [{ label: String(b.label ?? ''), n: b.value, note: str(b.note) }] : []));
  const top = Math.max(1, ...bars.map((b) => b.n));
  const split = isObject(v.split) ? v.split : null;
  const parts = split ? list(split.parts).flatMap((p) => (isObject(p) && typeof p.value === 'number' && p.value > 0 ? [{ label: String(p.label ?? ''), n: p.value }] : [])) : [];
  return {
    heading: str(v.heading),
    bars: bars.map((b, i) => ({ label: b.label, value: NUMBER.format(b.n), note: b.note, width: pct(b.n, top), tone: i === 0 ? 'mute' : 'info' })),
    split: split && parts.length > 0 ? { heading: str(split.heading), parts: parts.map((p, i) => ({ label: p.label, value: NUMBER.format(p.n), grow: String(p.n), slot: (i % 4) + 1 })) } : null,
    source: sourceLine(v.source, v.read_at, o),
  };
}

/** How many of an area's lines show before the rest fold: three, or two under a line that says what it is. */
const LINES_SHOWN = 3;

export function shippedPlan(r: Raw, o: RecapOptions): ShippedPlan {
  const resolved = resolvedOf(r);
  const lines = linesOf(r.lines).map((l) => l.text);
  const what = str(r.body);
  const cut = what === null ? LINES_SHOWN : LINES_SHOWN - 1;
  const shown = lines.length <= cut + 1 ? lines : lines.slice(0, cut);
  const rest = lines.slice(shown.length);
  const state = isObject(r.state) && str(r.state.word) ? { word: String(r.state.word), tone: toneOf(r.state.tone) ?? 'info' } : null;
  /* PROOF THAT CAME TO NOTHING IS NOT DRAWN: a group whose pictures were none of them readable and says nothing, or
     pairs none of which held two, leave no frame behind them. */
  const group = shotsPlan(r.shots, r.shape, null, o, r.shots_note);
  const shots = group.shown.length > 0 || group.note !== null ? group : null;
  const pairs = comparePlan(r.compare, 'wide', r.like, o);
  const compare = pairs.pairs.length > 0 ? pairs : null;
  return {
    anchor: anchorOf(r),
    n: typeof r.n === 'number' ? r.n : null,
    title: String(r.heading ?? ''),
    state,
    since: str(r.since) ? momentWords(String(r.since), o) : null,
    at: atOf(r.at, o),
    refs: list(r.refs).flatMap((x) => (typeof x === 'string' ? [{ label: x, link: null }] : isObject(x) && typeof x.label === 'string' ? [{ label: x.label, link: blockLink(x.label, x.href, o) }] : [])),
    what,
    shown,
    rest,
    more: moreChanges(rest.length),
    chart: areaChartOf(r.chart, o),
    side: r.side === true && compare !== null,
    shots,
    compare,
    proof: list(r.proof).flatMap((c) => (isObject(c) && typeof c.text === 'string' ? [{ ok: c.ok === true, text: c.text, link: proofLink(c.href, o) }] : [])),
    asks: [...new Set(refsOf(r.asks))]
      .map((ref) => askOf(ref, resolved[ref], o))
      .filter((a): a is Ask => a !== null),
  };
}

/* ── dates ─────────────────────────────────────────────────────────────── */

export type DatesPlan = {
  head: RecapHead;
  events: { day: string; weekday: string; text: string; left: string; now: boolean }[];
  marks: { label: string; left: string; end: boolean }[];
};

/** The most months a time axis marks one by one (`datesPlan`, the road of `stagesPlan`): ten years. */
export const MONTHS_MOST = 120;

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const LONG_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const WEEKDAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short' });

/**
 * KEY DATES TO SCALE: each day placed by when it falls between the first and the last, today's filled, the first and
 * the last days and every first of a month labelled on the axis. The list under it says each one, today's as Today.
 */
export function datesPlan(r: Raw, o: InlineOptions): DatesPlan {
  const parts = list(r.parts)
    .flatMap((e) => (isObject(e) && typeof e.on === 'string' && DAY.test(e.on) && typeof e.text === 'string' ? [{ on: e.on, text: e.text }] : []))
    .sort((a, b) => a.on.localeCompare(b.on));
  const today = todayKey(o);
  const ms = (d: string): number => Date.parse(`${d}T00:00:00Z`);
  const lo = parts.length ? ms(parts[0]!.on) : 0;
  const hi = parts.length ? Math.max(ms(parts.at(-1)!.on), lo + 86_400_000) : 1;
  const left = (t: number): string => `${Math.round(((t - lo) / (hi - lo)) * 1000) / 10}%`;
  const marks: DatesPlan['marks'] = [];
  if (parts.length) {
    marks.push({ label: SHORT_DAY.format(lo), left: '0%', end: false });
    const first = new Date(lo);
    /* A SPAN PAST `MONTHS_MOST` MONTHS IS SAID BY ITS ENDS ALONE: a month a mark across centuries is no axis. */
    if (hi - lo <= MONTHS_MOST * 31 * 86_400_000)
    for (let t = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1); t < hi; t = Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 1))
      /* A MONTH TOO CLOSE TO EITHER END WOULD SIT ON ITS LABEL, and is left to the rows. */
      if ((t - lo) / (hi - lo) > 0.14 && (hi - t) / (hi - lo) > 0.14) marks.push({ label: new Date(t).getUTCMonth() === 0 ? LONG_DAY.format(t) : SHORT_DAY.format(t), left: left(t), end: false });
    marks.push({ label: SHORT_DAY.format(hi), left: '100%', end: true });
  }
  return {
    head: headOf(r, parts.length ? String(parts.length) : null),
    events: parts.map((e) => ({ day: SHORT_DAY.format(ms(e.on)), weekday: e.on === today ? RECAP_WORDS.today : WEEKDAY.format(ms(e.on)), text: e.text, left: left(ms(e.on)), now: e.on === today })),
    marks,
  };
}

/* ── provenance ────────────────────────────────────────────────────────── */

export type ProvenancePlan = { head: RecapHead; read: Line[]; unchecked: Line[]; readAt: string | null; readFrom: string | null; next: string | null };

export function provenancePlan(r: Raw, o: InlineOptions): ProvenancePlan {
  return {
    head: headOf(r),
    read: linesOf(r.read, o),
    unchecked: linesOf(r.unchecked, o),
    readAt: str(r.read_at) ? readWords(String(r.read_at), o) : null,
    readFrom: str(r.read_from),
    next: str(r.next_at) ? dayWords(String(r.next_at), o) : null,
  };
}

/* ── the HTML twin ─────────────────────────────────────────────────────── */

/** What `recapHTML` is handed by `html.ts`: its escape, its inline writer and its glyph slot. */
export type HtmlKit = {
  escape: (s: string) => string;
  /** A sentence with its inline marks, as `Text.svelte` draws it. */
  words: (s: string) => string;
  /** A glyph's drawing, or nothing where the host has none. */
  glyph: (name: string) => string;
};

/** The glyph each part of a recap wears, by name in the house set. */
export const RECAP_GLYPHS = {
  jump: 'arrow-right',
  open: 'chevron-right',
  fold: 'chevron-down',
  left: 'chevron-left',
  right: 'chevron-right',
  live: 'globe',
  refs: 'git-branch',
  ok: 'check',
  wait: 'clock',
  none: 'image',
  zoom: 'search',
  hand: 'user-check',
  agent: 'bot',
  other: 'clock',
} as const;

const attrTone = (t: Tone | 'mute' | null): string => (t ? ` data-tone="${t}"` : '');
const idAttr = (k: HtmlKit, id: string | null): string => (id ? ` id="${k.escape(id)}"` : '');
const gl = (k: HtmlKit, name: string, cls = 'pg-gl'): string => `<span class="${cls}" aria-hidden="true">${k.glyph(name)}</span>`;

export function headHTML(h: RecapHead, k: HtmlKit): string {
  if (h === null) return '';
  const count = h.count ? `<span class="n">${k.escape(h.count)}</span>` : '';
  const work = h.work ? `<a class="pg-hl" href="${k.escape(h.work)}">${k.escape(RECAP_WORDS.openWork)}${gl(k, RECAP_GLYPHS.open)}</a>` : '';
  return `<div class="pg-h"><div class="pg-hr"><h2>${k.words(h.heading)}</h2>${count}${work}</div>${h.body ? `<p>${k.words(h.body)}</p>` : ''}</div>`;
}

export function chartHTML(c: Chart, k: HtmlKit): string {
  switch (c.type) {
    case 'dots':
      return `<svg class="pg-svg pg-sdots" viewBox="0 0 ${c.width} 12" style="--w:${c.width}" aria-hidden="true">${c.dots.map((d) => `<circle cx="${d.x}" cy="6" r="${d.r}" data-tone="${d.tone}"></circle>`).join('')}</svg>`;
    case 'two':
    case 'bars':
      return `<span class="pg-mini"${c.type === 'bars' ? ' data-wide=""' : ''}>${c.rows
        .map((r) => `<span class="r"><em>${k.escape(r.label)}</em><span class="pg-bar"><i style="--w:${r.width}" data-tone="${r.tone}"></i></span><b>${k.escape(r.value)}</b></span>`)
        .join('')}</span>`;
    case 'range':
      return `<svg class="pg-svg pg-srange" viewBox="0 0 200 30" aria-hidden="true"><path d="M8 9H192"></path>${c.dots
        .map((d) => `<circle cx="${d.x}" cy="9" r="${d.end ? '5' : '2.6'}"${d.end ? ` data-end="${d.end}"` : ''}></circle>`)
        .join('')}<text x="2" y="28">${k.escape(c.from)}</text><text x="198" y="28" text-anchor="end">${k.escape(c.to)}</text></svg>`;
    case 'share':
      return `<svg class="pg-svg pg-sshare" viewBox="0 0 180 ${c.height}" data-tone="${c.tone}" aria-hidden="true">${c.dots
        .map((d) => `<circle cx="${d.x}" cy="${d.y}" r="${d.on ? '1.35' : '1.9'}"${d.on ? ' data-on=""' : ''}></circle>`)
        .join('')}</svg>`;
  }
}

function numbersHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = numbersPlan(r, o);
  const tile = (t: NumberTile): string => {
    const inner =
      `<span class="pg-ntl">${t.icon ? gl(k, t.icon) : ''}<span>${k.escape(t.label)}</span></span>` +
      `<span class="pg-fig">${t.from !== null ? `<s>${k.escape(t.from)}</s>${gl(k, RECAP_GLYPHS.jump)}` : ''}<b>${k.escape(t.value)}${t.unit ? `<small> ${k.escape(t.unit)}</small>` : ''}</b>${
        t.of !== null ? `<em>${k.escape(t.of)}</em>` : ''
      }</span>` +
      (t.line ? `<span class="pg-dl"${attrTone(t.tone)}>${k.words(t.line)}</span>` : '') +
      (t.chart ? `<span class="pg-chw">${chartHTML(t.chart, k)}</span>` : '') +
      (t.source ? `<span class="pg-src">${k.escape(t.source)}</span>` : '');
    return t.jump ? `<a class="pg-tile pg-nt" href="${k.escape(jumpTo(t.jump))}">${inner}</a>` : `<div class="pg-tile pg-nt">${inner}</div>`;
  };
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<div class="pg-nums">${p.tiles.map(tile).join('')}</div></div>`;
}

function proseHTML(r: Raw, k: HtmlKit): string {
  const p = prosePlan(r);
  const li = (l: Line): string =>
    `<li><span>${k.words(l.text)}</span>${l.jump ? `<a class="pg-go" href="${k.escape(jumpTo(l.jump))}" aria-label="${k.escape(RECAP_WORDS.seeBelow)}">${k.glyph(RECAP_GLYPHS.jump)}</a>` : ''}</li>`;
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-short"><ul>${p.lines.map(li).join('')}</ul></section></div>`;
}

/** One ask as the page prints it: the question, whose call it is and since when, what answering does, its ways. */
export function askHTML(a: Ask, k: HtmlKit): string {
  if (!a.open)
    return `<div class="pg-ask" id="${k.escape(a.anchor)}" data-done=""><p class="pg-askq">${k.escape(a.title)}</p><p class="pg-askd">${gl(k, RECAP_GLYPHS.ok)}<span>${k.escape(RECAP_WORDS.decided)}</span></p></div>`;
  return `<div class="pg-ask" id="${k.escape(a.anchor)}"><p class="pg-askq">${k.escape(a.title)}</p><p class="pg-askm"><span class="pg-you">${k.escape(a.whose)}</span>${
    a.when ? `<span class="sep" aria-hidden="true">·</span><span>${k.escape(a.when)}</span>` : ''
  }</p>${a.effect ? `<p class="pg-eff">${k.escape(a.effect)}</p>` : ''}${
    a.options.length ? `<p class="pg-ca">${a.options.map((w) => `<span class="pg-cap"${w.pri ? ' data-pri=""' : ''}>${k.escape(w.label)}</span>`).join('')}</p>` : ''
  }</div>`;
}

function asksHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = asksPlan(r, o);
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-asks">${p.asks.map((a) => askHTML(a, k)).join('')}${
    p.hidden ? `<p class="pg-none">${k.escape(RECAP_WORDS.notYours)}</p>` : ''
  }</section></div>`;
}

function shotHTML(s: Shot, shape: Shape, k: HtmlKit): string {
  const inner = `${s.src ? `<img src="${k.escape(s.src)}" alt="${k.escape(s.alt)}" loading="lazy" decoding="async">` : ''}${s.label ? `<span class="pg-tag">${k.escape(s.label)}</span>` : ''}`;
  const th = s.src ? `<a class="pg-th" data-shape="${shape}" href="${k.escape(s.src)}">${inner}</a>` : `<span class="pg-th" data-shape="${shape}">${inner}</span>`;
  return `<figure class="pg-shot">${th}${s.caption ? `<figcaption>${k.escape(s.caption)}</figcaption>` : ''}</figure>`;
}

export function foldHTML(label: string, body: string, k: HtmlKit): string {
  return `<details class="pg-fold"><summary class="pg-more">${gl(k, RECAP_GLYPHS.fold)}<span class="pg-ml">${k.escape(label)}</span><span class="pg-fl">${k.escape(RECAP_WORDS.fewer)}</span></summary>${body}</details>`;
}

export function shotsHTML(s: ShotsPlan, k: HtmlKit): string {
  const note = s.note ? `<p class="pg-none">${gl(k, RECAP_GLYPHS.none)}<span>${k.escape(s.note)}</span></p>` : '';
  const strip = (shots: Shot[]): string => (shots.length ? `<div class="pg-strip" data-shape="${s.shape}">${shots.map((x) => shotHTML(x, s.shape, k)).join('')}</div>` : '');
  return `${note}${strip(s.shown)}${s.rest.length ? foldHTML(s.more, strip(s.rest), k) : ''}`;
}

/** A pair as a page without a host starts it: the pair's switch, the mode's switch, and the mode the plan chose. */
export function compareHTML(c: ComparePlan, k: HtmlKit): string {
  const p = c.pairs[0];
  if (!p) return '';
  const seg = (items: { label: string; on: boolean }[], label: string): string =>
    `<div class="pg-seg" role="group" aria-label="${k.escape(label)}">${items.map((i) => `<button type="button" aria-pressed="${i.on}">${k.escape(i.label)}</button>`).join('')}</div>`;
  const pairs = c.pairs.length > 1 ? `<div class="pg-pairsw">${seg(c.pairs.map((x, i) => ({ label: x.label, on: i === 0 })), RECAP_WORDS.pairs)}</div>` : '';
  const modes = seg(
    (['slider', 'side', 'flip'] as const).map((m) => ({ label: RECAP_WORDS[m], on: m === c.mode })),
    RECAP_WORDS.modes,
  );
  const zoom = p.after.src ? `<a class="pg-q" href="${k.escape(p.after.src)}">${gl(k, RECAP_GLYPHS.zoom)}${k.escape(RECAP_WORDS.whole)}</a>` : '';
  const img = (s: Shot): string => (s.src ? `<img class="pg-ba-i" src="${k.escape(s.src)}" alt="${k.escape(s.alt)}" decoding="async" draggable="false">` : '');
  const caps = `<p class="pg-bacap"><span><b>${k.escape(RECAP_WORDS.before)}</b>${k.escape(p.before.caption ?? '')}</span><span><b>${k.escape(RECAP_WORDS.after)}</b>${k.escape(p.after.caption ?? '')}</span></p>`;
  const body =
    c.mode === 'slider'
      ? `<div class="pg-ba pg-ba-s" role="presentation" data-shape="${c.shape}" style="aspect-ratio:${p.after.ratio};--p:50%">${img(p.before)}<span class="pg-ba-top">${img(p.after)}</span><span class="pg-tag" data-side="l">${k.escape(
          RECAP_WORDS.before,
        )}</span><span class="pg-tag" data-side="r">${k.escape(RECAP_WORDS.after)}</span><span class="pg-ba-line"><span class="pg-ba-h" role="slider" tabindex="0" aria-label="${k.escape(
          RECAP_WORDS.drag,
        )}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">${gl(k, RECAP_GLYPHS.left)}${gl(k, RECAP_GLYPHS.right)}</span></span></div>${caps}`
      : `<div class="pg-ba2" data-shape="${c.shape}">${[p.before, p.after]
          .map(
            (s, i) =>
              `<figure>${s.src ? `<a class="pg-ba" href="${k.escape(s.src)}" style="aspect-ratio:${s.ratio}">${img(s)}</a>` : `<span class="pg-ba" style="aspect-ratio:${s.ratio}"></span>`}<figcaption><b>${k.escape(
                i === 0 ? RECAP_WORDS.before : RECAP_WORDS.after,
              )}</b>${k.escape(s.caption ?? '')}</figcaption></figure>`,
          )
          .join('')}</div>`;
  return `<div class="pg-cmp" data-shape="${c.shape}">${pairs}<div class="pg-bac">${modes}${zoom}</div>${body}</div>`;
}

function areaChartHTML(c: AreaChart, k: HtmlKit): string {
  const bars = c.bars.length
    ? `${c.heading ? `<p class="pg-cht">${k.escape(c.heading)}</p>` : ''}${c.bars
        .map(
          (b) =>
            `<div class="pg-hb"><span class="k">${k.escape(b.label)}</span><span class="pg-bar" data-big=""><i style="--w:${b.width}" data-tone="${b.tone}"></i></span><span class="v"><b>${k.escape(b.value)}</b>${
              b.note ? ` ${k.escape(b.note)}` : ''
            }</span></div>`,
        )
        .join('')}`
    : '';
  const split = c.split
    ? `${c.split.heading ? `<p class="pg-cht" data-sub="">${k.escape(c.split.heading)}</p>` : ''}<div class="pg-stack" aria-hidden="true">${c.split.parts
        .map((p) => `<i style="--g:${p.grow}" data-slot="${p.slot}"></i>`)
        .join('')}</div><p class="pg-leg">${c.split.parts.map((p) => `<span><i data-slot="${p.slot}"></i>${k.escape(p.label)} <b>${k.escape(p.value)}</b></span>`).join('')}</p>`
    : '';
  return `<div class="pg-chart">${bars}${split}${c.source ? `<p class="pg-chn">${k.escape(c.source)}</p>` : ''}</div>`;
}

/** A block's link as `BlockLink.svelte` draws it: its words, `rel` where it leaves, and the host after it where they do not say it. */
function linkHTML(l: BlockLink, words: string, k: HtmlKit, o: RecapOptions): string {
  return `<a href="${k.escape(linkHref(o, l.href))}"${l.away ? ' rel="noreferrer"' : ''}>${words}</a>${l.host ? ` (${k.escape(l.host)})` : ''}`;
}

function shippedHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = shippedPlan(r, o);
  const head = `<header class="pg-ah">${p.n !== null ? `<span class="pg-n">${p.n}</span>` : ''}<div class="pg-aht"><h3>${k.escape(p.title)}</h3>${
    p.state || p.since
      ? `<p class="pg-am">${p.state ? `<span class="pg-hw"${attrTone(p.state.tone)}><i></i>${k.escape(p.state.word)}</span>` : ''}${p.since ? `<span>${k.escape(p.since)}</span>` : ''}</p>`
      : ''
  }</div></header>`;
  const refs =
    p.at || p.refs.length
      ? `<p class="pg-refs">${p.at ? `<span>${gl(k, RECAP_GLYPHS.live)}${p.at.link ? linkHTML(p.at.link, k.escape(p.at.link.words), k, o) : k.escape(p.at.text)}</span>` : ''}${
          p.refs.length ? `<span>${gl(k, RECAP_GLYPHS.refs)}${p.refs.map((x) => (x.link ? linkHTML(x.link, k.escape(x.link.words), k, o) : k.escape(x.label))).join(', ')}</span>` : ''
        }</p>`
      : '';
  const li = (l: string): string => `<li>${k.words(l)}</li>`;
  const text = `<div class="pg-atext">${p.what ? `<p class="pg-what">${k.words(p.what)}</p>` : ''}${p.shown.length ? `<ul class="pg-lines">${p.shown.map(li).join('')}</ul>` : ''}${
    p.rest.length ? foldHTML(p.more, `<ul class="pg-lines">${p.rest.map(li).join('')}</ul>`, k) : ''
  }${p.chart ? areaChartHTML(p.chart, k) : ''}</div>`;
  const side = p.compare ? compareHTML(p.compare, k) : '';
  const below = p.shots ? shotsHTML(p.shots, k) : '';
  const body = p.side
    ? `<div class="pg-acols">${text}<div class="pg-aside">${side}</div></div>${below ? `<div class="pg-proof">${below}</div>` : ''}`
    : `${text}${side || below ? `<div class="pg-proof">${side}${below}</div>` : ''}`;
  const proof = p.proof.length
    ? `<ul class="pg-proof">${p.proof
        .map(
          (c) =>
            `<li class="pg-ck"${c.ok ? '' : ' data-no=""'}>${gl(k, c.ok ? RECAP_GLYPHS.ok : RECAP_GLYPHS.wait)}<span>${c.ok ? '' : `<b>${k.escape(RECAP_WORDS.uncheckedLead)}</b> `}${k.words(c.text)}${
              c.link ? ` ${linkHTML(c.link, k.escape(c.link.words), k, o)}` : ''
            }</span></li>`,
        )
        .join('')}</ul>`
    : '';
  const asks = p.asks.length ? `<div class="pg-aasks"><p class="pg-aasksh">${gl(k, RECAP_GLYPHS.hand)}${k.escape(RECAP_WORDS.yours)}</p>${p.asks.map((a) => askHTML(a, k)).join('')}</div>` : '';
  return `<article class="pg-tile pg-area"${idAttr(k, p.anchor)}>${head}${refs}${body}${proof}${asks}</article>`;
}

function stepHTML(s: Step, who: Who, k: HtmlKit): string {
  const due = (d: string | null, late: boolean): string => (d ? `<span class="pg-due"${late ? ' data-tone="bad"' : ''}>${k.escape(d)}</span>` : '');
  if (s.kind === 'task') {
    const go = s.href ? `<a class="pg-stgo" href="${k.escape(s.href)}" aria-label="${k.escape(RECAP_WORDS.openInWork)}">${k.glyph(RECAP_GLYPHS.open)}</a>` : '';
    if (who !== 'you')
      return `<div class="pg-st"${s.done ? ' data-done=""' : ''}>${gl(k, who === 'agents' ? RECAP_GLYPHS.agent : RECAP_GLYPHS.other, 'pg-sti')}<span class="pg-rm"><span class="pg-rt">${k.escape(
        s.title,
      )}</span>${s.state ? `<span class="pg-rs">${k.escape(s.state)}</span>` : ''}</span>${go}</div>`;
    return `<div class="pg-st"${s.done ? ' data-done=""' : ''}><span class="pg-chk" role="img" aria-label="${k.escape(s.done ? RECAP_WORDS.done : RECAP_WORDS.notDone)}"${s.done ? ' data-on=""' : ''}>${k.glyph(
      RECAP_GLYPHS.ok,
    )}</span><span class="pg-rm"><span class="pg-rt">${k.escape(s.title)}</span></span>${due(s.due, s.late)}${go}</div>`;
  }
  if (s.kind === 'ask')
    return `<div class="pg-st"${s.done ? ' data-done=""' : ''}>${gl(k, s.done ? RECAP_GLYPHS.ok : RECAP_GLYPHS.hand, 'pg-sti')}<span class="pg-rm"><span class="pg-rt">${k.escape(s.title)}</span></span>${
      s.done ? `<span class="pg-due" data-tone="good">${k.escape(RECAP_WORDS.decided)}</span>` : `<a class="pg-cap" data-sm="" href="#${k.escape(askAnchor(s.ref))}">${k.escape(RECAP_WORDS.answer)}</a>`
    }</div>`;
  return `<div class="pg-st"><span class="pg-sti" aria-hidden="true"><span class="pg-dot"></span></span><span class="pg-rm"><span class="pg-rt">${k.escape(s.title)}</span></span>${due(s.due, s.late)}</div>`;
}

function nextHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = nextPlan(r, o);
  const who =
    p.whos.length > 1
      ? `<div class="pg-seg pg-who" role="group" aria-label="${k.escape(RECAP_WORDS.who)}">${p.whos
          .map((w) => `<button type="button" aria-pressed="${w.who === p.first}">${k.escape(w.label)}<span class="n">${w.count}</span></button>`)
          .join('')}</div>`
      : '';
  const groups = p.groups
    .map(
      (g) =>
        `<div class="pg-grp" data-who="${g.who}"${((w) => (w ? ` data-whose="${k.escape(w.label)}"` : ''))(p.whos.find((w) => w.who === g.who))}${g.who === p.first ? '' : ' hidden=""'}><p class="pg-grph"><span>${k.escape(g.title)}</span><span class="n">${g.steps.length}</span></p>${g.steps
          .map((s) => stepHTML(s, g.who, k))
          .join('')}</div>`,
    )
    .join('');
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-next">${who}${groups}${p.missing ? `<p class="pg-none">${k.escape(RECAP_WORDS.missing)}</p>` : ''}</section></div>`;
}

function datesHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = datesPlan(r, o);
  const scale = `<div class="pg-tls" aria-hidden="true"><span class="pg-ax"></span>${p.events.map((e) => `<i style="--x:${e.left}"${e.now ? ' data-now=""' : ''}></i>`).join('')}${p.marks
    .map((m) => `<span class="pg-m" style="--x:${m.left}"${m.end ? ' data-end=""' : ''}>${k.escape(m.label)}</span>`)
    .join('')}</div>`;
  const rows = `<ol class="pg-tlrows">${p.events
    .map((e) => `<li class="pg-tlr"${e.now ? ' data-now=""' : ''}><span class="d"><b>${k.escape(e.day)}</b><i>${k.escape(e.weekday)}</i></span><span class="pg-pt" aria-hidden="true"></span><span class="t">${k.words(e.text)}</span></li>`)
    .join('')}</ol>`;
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-tl">${scale}${rows}</section></div>`;
}

function provenanceHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = provenancePlan(r, o);
  const li = (l: Line): string => `<li>${l.link ? linkHTML(l.link, k.words(l.link.words), k, o) : k.words(l.text)}</li>`;
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-prov"><div><p class="pg-pvh">${gl(k, RECAP_GLYPHS.ok)}${k.escape(RECAP_WORDS.read)}</p><ul>${p.read
    .map(li)
    .join('')}</ul></div><div data-no=""><p class="pg-pvh">${gl(k, RECAP_GLYPHS.wait)}${k.escape(RECAP_WORDS.unchecked)}</p>${
    p.unchecked.length ? `<ul>${p.unchecked.map(li).join('')}</ul>` : `<p class="pg-none">${k.escape(RECAP_WORDS.nothingUnchecked)}</p>`
  }</div></section></div>`;
}

/** A recap block's body as HTML, the twin of `svelte/Recap.svelte`. */
export function recapHTML(kind: string, block: object, k: HtmlKit, o: RecapOptions): string {
  const r = recapOf(block);
  if (r === null || !isRecapKind(kind)) return '';
  switch (kind) {
    case 'lede':
      return `<p class="pg-lede"${idAttr(k, anchorOf(r))}>${k.words(String(r.body ?? ''))}</p>`;
    case 'numbers':
      return numbersHTML(r, k, o);
    case 'prose':
      return proseHTML(r, k);
    case 'asks':
      return asksHTML(r, k, o);
    case 'shipped':
      return shippedHTML(r, k, o);
    case 'compare':
      return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(headOf(r), k)}<section class="pg-tile pg-cmpt">${compareHTML(comparePlan(r.parts, r.shape, r.like, o), k)}</section></div>`;
    case 'shots':
      return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(headOf(r), k)}<section class="pg-tile pg-shots">${shotsHTML(shotsPlan(r.parts, r.shape, r.show, o), k)}</section></div>`;
    case 'next':
      return nextHTML(r, k, o);
    case 'dates':
      return datesHTML(r, k, o);
    case 'provenance':
      return provenanceHTML(r, k, o);
    default:
      /* A plan's own kinds are drawn by `plan.ts` (`html.ts` sends them there). */
      return '';
  }
}

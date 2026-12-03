/**
 * THE DRAWING OF A PLAN'S OWN BLOCKS, decided once for both renderers as a recap's are (`recap.ts`): the decision
 * ledger, the roadmap to scale with its stage cards, the cost range bars, the ways it fails, what is left out, what is
 * still open, and what carried over. `planHTML` below and `svelte/Plan.svelte` lay each plan out as one tree
 * (`recap-parity.test.ts`).
 *
 * WHAT AN AGENT SENT IS DATA, checked by the kernel (`kinds/plan.ts`). Every width, day, word and fold is chosen here.
 *
 * A PASS MARK IS DRAWN AS A TARGET, NEVER AS PROGRESS, until the record reads it: the bar shows where the mark is set
 * and where the stage stops, and only a reading bound to the record puts today's number on it.
 *
 * THE LOOK IS THE PLAN PAGE OF THE 2 DEC MOCKUP in BrainDog's tokens (`packages/skin/kinds/plan.css`).
 */

import {
  RECAP_GLYPHS,
  anchorOf,
  askOf,
  dayWords,
  foldHTML,
  headHTML,
  headOf,
  jumpTo,
  MONTHS_MOST,
  shotOf,
  valueNumber,
  valueText,
  type Ask,
  type HtmlKit,
  type Raw,
  type RecapHead,
  type RecapOptions,
  type Shot,
} from './recap.ts';
import { isPlanKind, type PlanDrawn } from './recap-kinds.ts';

export { PLAN_DRAWN, isPlanKind, type PlanDrawn } from './recap-kinds.ts';

const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const whole = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pct = (n: number): string => `${Math.round(Math.max(0, Math.min(100, n)) * 10) / 10}%`;

/* ── words ─────────────────────────────────────────────────────────────── */

export const PLAN_WORDS = {
  agree: 'Agree',
  change: 'Change',
  agreed: 'Agreed',
  changeAsked: 'Change asked',
  decided: 'Decided',
  replaced: 'Replaced',
  agreedLine: 'Agreed. It stays as written.',
  decidedLine: 'Decided in Work.',
  /* HIS WORDS AS HE WROTE THEM, closed by his own stop where he gave one. */
  changeLine: (said: string) => `Your change went to the session that wrote this: “${said}”${/[.!?]$/u.test(said.trim()) ? '' : '.'} It rewrites the plan and shows you what else moves.`,
  replacedLine: (n: number) => `Replaced by decision ${n}. It stays here as it was.`,
  replaces: (n: number) => `Replaces decision ${n}`,
  undo: 'Undo',
  instead: 'What should it be instead?',
  send: 'Send',
  cancel: 'Cancel',
  why: 'Why',
  unless: 'What would change it',
  agreeAll: (n: number, all: boolean) => (all ? `Agree to all ${n}` : `Agree to the other ${n}`),
  moreDecisions: (n: number) => (n === 1 ? '1 more decision' : `${n} more decisions`),
  nAgreed: 'agreed',
  nChange: 'to change',
  nLeft: 'left',
  today: 'Today',
  passesWhen: 'Passes when',
  targetsOnly: 'Targets, set by this plan. Nothing is measured yet.',
  someRead: 'A reading is today’s, from the record. A mark with none is a target only.',
  readNow: (v: string) => `Now ${v}`,
  orMore: 'or more',
  orLess: 'or less',
  stopUnder: (v: string) => `stop under ${v}`,
  stopOver: (v: string) => `stop over ${v}`,
  answer: 'Answer',
  settled: 'Decided',
  stage: { planned: 'Not started', running: 'Under way', done: 'Passed its marks', stopped: 'Stopped' } as Readonly<Record<string, string>>,
  gate: (day: string) => `The go-or-stop day, ${day}`,
  scale: (v: string) => `scale to ${v}`,
  about: (v: string) => `About ${v}`,
  span: (a: string, b: string) => `${a} to ${b}`,
  atLeast: 'at least',
  upTo: 'up to',
  thisPlan: 'this plan',
  earlier: 'earlier',
  against: (a: string, b: string) => `${a}, against ${b}`,
  riskCols: ['What goes wrong', 'The first sign', 'What happens then'] as const,
  firstSign: 'First sign',
  then: 'Then',
  moreRisks: (n: number) => (n === 1 ? '1 more way it fails' : `${n} more ways it fails`),
  waiting: 'Waiting on you',
  by: (day: string) => `By ${day}`,
  how: { changed: 'Changed', moved: 'Moved', dropped: 'Dropped', kept: 'Kept', added: 'New' } as Readonly<Record<string, string>>,
  carriedCols: ['Before', 'Now'] as const,
  carriedWhich: 'What happened',
  seeIt: 'See it on the page',
  also: 'The same as before',
} as const;

/** The glyph each part of a plan wears, by name in the house set. */
export const PLAN_GLYPHS = {
  chev: 'chevron-right',
  ok: 'check',
  change: 'pencil',
  cost: 'coins',
  fail: 'triangle-alert',
  target: 'clock',
  left: 'circle-minus',
  open: 'circle-dashed',
  jump: 'arrow-right',
  send: 'send',
} as const;

/** The tone each stage state and each carried row is said in. */
const STAGE_TONE: Readonly<Record<string, string | null>> = { planned: null, running: 'info', done: 'good', stopped: 'bad' };
const HOW_TONE: Readonly<Record<string, string | null>> = { changed: 'info', moved: 'warn', dropped: 'bad', kept: null, added: 'good' };
const HOW_ORDER = ['changed', 'moved', 'dropped', 'added', 'kept'] as const;

/* ── days ──────────────────────────────────────────────────────────────── */

const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const dayN = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const isoOf = (n: number): string => new Date(n * 86_400_000).toISOString().slice(0, 10);
const todayOf = (o: RecapOptions): string | null =>
  typeof o.now === 'number' ? new Intl.DateTimeFormat('en-CA', { timeZone: o.zone ?? 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(o.now) : null;
const MONTH = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long' });
const MONTH_SHORT = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short' });
const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const shortDay = (iso: string): string => SHORT_DAY.format(Date.parse(`${iso}T00:00:00Z`));

/* ── what every plan block shares ──────────────────────────────────────── */

const resolvedOf = (r: Raw): Readonly<Record<string, Raw>> => (isObject(r.resolved) ? (r.resolved as Record<string, Raw>) : {});

/** The ask a part names, as the reader may see it, or `null`. */
const askNamed = (r: Raw, ref: unknown, o: RecapOptions): Ask | null => (typeof ref === 'string' ? askOf(ref, resolvedOf(r)[ref], o) : null);

/** The questions a plan block names that are open now: what "N wait on you" counts beside a recap's (`openAsks`). */
export function planOpenAsks(r: Raw): string[] {
  const resolved = resolvedOf(r);
  const refs: unknown[] = [];
  for (const p of list(r.parts)) {
    if (!isObject(p)) continue;
    refs.push(p.ask);
    for (const m of list(p.marks)) if (isObject(m)) refs.push(m.ask);
  }
  return [...new Set(refs.filter((x): x is string => typeof x === 'string'))].filter((ref) => resolved[ref]?.kind === 'ask' && resolved[ref]?.open !== false);
}

/* ── places on the page ────────────────────────────────────────────────── */

/**
 * EACH PART'S PLACE IN A BLOCK MADE ITS OWN: the first keeps its name and a repeat is `-2`, `-3`, never one the block
 * itself holds. The kernel refuses a key or a number used twice when a page is written, and a page kept from before it did
 * is still drawn: a place said twice was an element id twice and a keyed each that threw, so the page drew nothing.
 */
export function ownPlaces(names: readonly string[], taken: readonly (string | null)[] = []): string[] {
  const seen = new Set<string>(taken.filter((t): t is string => t !== null));
  return names.map((name) => {
    let id = name;
    for (let k = 2; seen.has(id); k++) id = `${name}-${k}`;
    seen.add(id);
    return id;
  });
}

/**
 * Where a decision of this block is on the page: under the block's own place, so two decisions blocks that both number
 * from 1 never share one (`pg-calls-d-1`), and `pg-d-1` for a block drawn without a place of its own.
 */
export const decisionPlace = (r: Raw, n: number): string => `${anchorOf(r) ?? 'pg'}-d-${n}`;

/** Where each stage of this block is on the page: its own key (`pg-beta`), else its place under the block's. */
export const stagePlaces = (r: Raw): string[] =>
  ownPlaces(
    list(r.parts)
      .filter(isObject)
      .map((s, i) => (str(s.key) !== null ? jumpTo(String(s.key)).slice(1) : `${anchorOf(r) ?? 'pg'}-st-${i + 1}`)),
    [anchorOf(r)],
  );

/* ── decisions ─────────────────────────────────────────────────────────── */

export type DecisionState = 'agreed' | 'change' | 'decided' | 'replaced' | null;

export type Decision = {
  n: number;
  anchor: string;
  call: string;
  says: string;
  why: string;
  unless: string;
  replaces: number | null;
  replacedBy: number | null;
  /** His words on a change. */
  said: string | null;
  state: DecisionState;
  open: boolean;
  /** The question the decision is, with the way Agree picks and the way Change picks, where it is one. */
  ask: { ref: string; agree: string | null; change: string | null } | null;
};

export type DecisionsPlan = {
  head: RecapHead;
  shown: Decision[];
  rest: Decision[];
  more: string;
  agreed: number;
  change: number;
  left: number;
};

/** A decision's answer as the page keeps it (`replies`, which the frame lays on the block from the reader's memory). */
function answerOf(r: Raw, n: number): { word: 'agree' | 'change'; said: string | null } | null {
  const a = isObject(r.replies) ? r.replies[String(n)] : undefined;
  if (!isObject(a) || (a.word !== 'agree' && a.word !== 'change')) return null;
  return { word: a.word, said: str(a.said) };
}

export function decisionsPlan(r: Raw, o: RecapOptions): DecisionsPlan {
  const rows = list(r.parts).filter(isObject);
  const replacedBy = new Map<number, number>();
  for (const d of rows) {
    const by = whole(d.n);
    const was = whole(d.replaces);
    if (by !== null && was !== null) replacedBy.set(was, by);
  }
  const numbered = rows.flatMap((d) => (whole(d.n) === null ? [] : [d]));
  const places = ownPlaces(numbered.map((d) => decisionPlace(r, whole(d.n)!)), [anchorOf(r)]);
  const all: Decision[] = numbered.flatMap((d, i) => {
    const n = whole(d.n);
    if (n === null) return [];
    const ask = askNamed(r, d.ask, o);
    const answer = answerOf(r, n);
    const by = replacedBy.get(n) ?? null;
    const state: DecisionState = by !== null ? 'replaced' : answer?.word === 'agree' ? 'agreed' : answer?.word === 'change' ? 'change' : ask !== null && !ask.open ? 'decided' : null;
    /* AGREE PICKS THE WAY THE QUESTION RECOMMENDS, and Change the other one where there are two; with more, Change
       leaves the question open and only his words go. */
    const pri = ask?.options.find((w) => w.pri) ?? null;
    const other = ask !== null && ask.options.length === 2 ? (ask.options.find((w) => !w.pri) ?? null) : null;
    return [
      {
        n,
        anchor: places[i]!,
        call: String(d.call ?? ''),
        says: String(d.says ?? ''),
        why: String(d.why ?? ''),
        unless: String(d.unless ?? ''),
        replaces: whole(d.replaces),
        replacedBy: by,
        said: answer?.said ?? null,
        state,
        open: state === null,
        ask: ask === null ? null : { ref: ask.ref, agree: pri?.key ?? null, change: other?.key ?? null },
      },
    ];
  });
  const live = all.filter((d) => d.state !== 'replaced');
  const show = whole(r.show) ?? 3;
  const shown = all.slice(0, show);
  const rest = all.slice(show);
  const agreed = live.filter((d) => d.state === 'agreed' || d.state === 'decided').length;
  const change = live.filter((d) => d.state === 'change').length;
  return { head: headOf(r, String(live.length)), shown, rest, more: PLAN_WORDS.moreDecisions(rest.length), agreed, change, left: live.length - agreed - change };
}

/** How many decisions a block holds and how many of them are answered: the rail's "N of M decisions answered". */
export function decisionsCount(r: Raw, o: RecapOptions): { answered: number; of: number } {
  const p = decisionsPlan(r, o);
  return { answered: p.agreed + p.change, of: p.agreed + p.change + p.left };
}

/** The word on a decision's head, and its tone. */
export function decisionWord(d: Decision): { word: string; tone: string | null } | null {
  switch (d.state) {
    case 'agreed':
      return { word: PLAN_WORDS.agreed, tone: 'good' };
    case 'decided':
      return { word: PLAN_WORDS.decided, tone: 'good' };
    case 'change':
      return { word: PLAN_WORDS.changeAsked, tone: 'info' };
    case 'replaced':
      return { word: PLAN_WORDS.replaced, tone: null };
    default:
      return null;
  }
}

/** The line a decision ends with once it is answered, its glyph and its tone; `null` while it waits. */
export function decisionDone(d: Decision): { glyph: string; text: string; tone: string | null } | null {
  switch (d.state) {
    case 'agreed':
      return { glyph: PLAN_GLYPHS.ok, text: PLAN_WORDS.agreedLine, tone: 'good' };
    case 'decided':
      return { glyph: PLAN_GLYPHS.ok, text: PLAN_WORDS.decidedLine, tone: 'good' };
    case 'change':
      return { glyph: PLAN_GLYPHS.change, text: PLAN_WORDS.changeLine(d.said ?? ''), tone: 'info' };
    case 'replaced':
      return { glyph: PLAN_GLYPHS.jump, text: PLAN_WORDS.replacedLine(d.replacedBy ?? 0), tone: null };
    default:
      return null;
  }
}

/* ── stages ────────────────────────────────────────────────────────────── */

export type Seg = { n: number; name: string; flex: number; gap: number; href: string; state: string };
export type Tick = { left: string; label: string; cls: string | null };
export type Month = { flex: number; label: string };

export type Mark =
  | { type: 'call'; text: string; done: boolean; ask: Ask | null }
  | {
      type: 'num';
      text: string;
      note: string | null;
      target: string;
      stop: string | null;
      reading: string | null;
      met: boolean | null;
      chart:
        | { type: 'dots'; dots: { need: boolean; have: boolean }[] }
        | { type: 'bullet'; zones: { zone: 'ok' | 'mid' | 'bad'; left: string; width: string }[]; pass: string; now: string | null };
    };

export type Stage = {
  n: number;
  anchor: string;
  name: string;
  day: string;
  state: string;
  word: string;
  tone: string | null;
  open: boolean;
  what: string | null;
  picture: Shot | null;
  marks: Mark[];
  note: string;
  fail: string | null;
};

export type StagesPlan = {
  head: RecapHead;
  /** `over`: today falls on the stages themselves, so it is drawn as a line through the bar and not a dot beside it. */
  road: { segs: Seg[]; lead: number; now: string | null; over: boolean; gate: string; ticks: Tick[]; months: Month[] } | null;
  stages: Stage[];
};

const numberSaid = (n: number, unit: string | null): string => `${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 }).format(n)}${unit ? ` ${unit}` : ''}`;

function markOf(r: Raw, m: unknown, o: RecapOptions): Mark | null {
  if (typeof m === 'string') return { type: 'call', text: m, done: false, ask: null };
  if (!isObject(m)) return null;
  const text = String(m.text ?? '');
  const pass = num(m.pass);
  if (pass === null) {
    const ask = askNamed(r, m.ask, o);
    return { type: 'call', text, done: ask !== null && !ask.open, ask };
  }
  const unit = str(m.unit);
  const of = num(m.of);
  const less = m.aim === 'less';
  const stop = num(m.stop);
  const now = m.reading === undefined ? null : valueNumber(m.reading, o);
  const met = now === null ? null : less ? now <= pass : now >= pass;
  const target = of !== null && unit === null ? `${numberSaid(pass, null)} of ${numberSaid(of, null)}` : `${numberSaid(pass, unit)} ${less ? PLAN_WORDS.orLess : PLAN_WORDS.orMore}`;
  const reading = now === null ? null : PLAN_WORDS.readNow(unit ? `${valueText(m.reading, o)} ${unit}` : valueText(m.reading, o));
  /* DOTS FOR A FEW OF A FEW, one a person: "6 of 10" is ten dots and six to fill. Anything else is a bullet to scale. */
  if (of !== null && unit === null && stop === null && of <= 12 && Number.isInteger(of)) {
    const have = now === null ? 0 : Math.max(0, Math.min(of, Math.round(now)));
    return { type: 'num', text, note: str(m.note), target, stop: null, reading, met, chart: { type: 'dots', dots: Array.from({ length: of }, (_, i) => ({ need: i < pass, have: i < have })) } };
  }
  const top = of ?? Math.max(pass * (less ? 2 : 1.5), stop ?? 0, now ?? 0) * (of === null ? 1.1 : 1);
  const at = (v: number): number => (v / top) * 100;
  const zones: { zone: 'ok' | 'mid' | 'bad'; left: string; width: string }[] = [];
  if (less) {
    zones.push({ zone: 'ok', left: '0%', width: pct(at(pass)) });
    if (stop !== null) {
      zones.push({ zone: 'mid', left: pct(at(pass)), width: pct(at(stop - pass)) });
      zones.push({ zone: 'bad', left: pct(at(stop)), width: pct(100 - at(stop)) });
    }
  } else {
    if (stop !== null) {
      zones.push({ zone: 'bad', left: '0%', width: pct(at(stop)) });
      zones.push({ zone: 'mid', left: pct(at(stop)), width: pct(at(pass - stop)) });
    }
    zones.push({ zone: 'ok', left: pct(Math.min(at(pass), 94)), width: pct(Math.max(100 - at(pass), 6)) });
  }
  const stopWords = stop === null ? null : less ? PLAN_WORDS.stopOver(numberSaid(stop, unit)) : PLAN_WORDS.stopUnder(numberSaid(stop, unit));
  return {
    type: 'num',
    text,
    note: str(m.note),
    target,
    stop: stopWords,
    reading,
    met,
    chart: { type: 'bullet', zones, pass: pct(Math.min(at(pass), 98.5)), now: now === null ? null : pct(Math.min(at(now), 99)) },
  };
}

export function stagesPlan(r: Raw, o: RecapOptions): StagesPlan {
  const rows = list(r.parts).filter(isObject);
  const today = todayOf(o);
  /* THE ONE OPEN STAGE: the one under way, else the first not begun. */
  const states = rows.map((s) => (typeof s.state === 'string' && Object.hasOwn(STAGE_TONE, s.state) ? s.state : 'planned'));
  const places = stagePlaces(r);
  const running = states.indexOf('running');
  const openAt = running >= 0 ? running : states.indexOf('planned');
  const stages: Stage[] = rows.map((s, i) => {
    const marks = list(s.marks).flatMap((m) => markOf(r, m, o) ?? []);
    const read = marks.some((m) => m.type === 'num' && m.reading !== null);
    return {
      n: i + 1,
      anchor: places[i]!,
      name: String(s.name ?? ''),
      /* A DAY THAT DOES NOT READ IS NEVER PLACED: the stage is drawn, with no day and off the road. */
      day: typeof s.on === 'string' && DAY.test(s.on) ? dayWords(s.on, o, true) : '',
      state: states[i]!,
      word: PLAN_WORDS.stage[states[i]!] ?? '',
      tone: STAGE_TONE[states[i]!] ?? null,
      open: i === openAt,
      what: str(s.what),
      picture: shotOf(s.picture, o, 'wide'),
      marks,
      note: read ? PLAN_WORDS.someRead : PLAN_WORDS.targetsOnly,
      fail: str(s.fail),
    };
  });
  const placed = rows.flatMap((s, i) => (typeof s.on === 'string' && DAY.test(s.on) ? [{ s, i, on: dayN(s.on) }] : []));
  let road: StagesPlan['road'] = null;
  if (placed.length > 0) {
    const first = placed[0]!;
    const begin = typeof first.s.start === 'string' && DAY.test(first.s.start) ? Math.min(dayN(first.s.start), first.on) : first.on;
    const start = Math.min(begin, today === null ? Infinity : dayN(today));
    const end = Math.max(...placed.map((p) => p.on));
    const span = Math.max(1, end - start);
    let prev = begin;
    const segs: Seg[] = placed.map(({ s, i, on }) => {
      const from = typeof s.start === 'string' && DAY.test(s.start) ? Math.max(prev, dayN(s.start)) : prev;
      const seg = { n: i + 1, name: String(s.name ?? ''), flex: Math.max(1, on - from), gap: Math.max(0, from - prev), href: `#${stages[i]!.anchor}`, state: stages[i]!.state };
      prev = Math.max(prev, on);
      return seg;
    });
    const x = (d: number): number => ((d - start) / span) * 100;
    const nowX = today === null ? null : Math.max(0, Math.min(100, x(dayN(today))));
    /* THE DAYS ON THE AXIS: today, then each stage's go-or-stop day. A day that would sit on the one before it is not
       said, except the last, which always is: it takes the place of the one in its way. */
    const room = 8;
    const ticks: Tick[] = [];
    const cand = [
      ...(nowX === null ? [] : [{ at: nowX, label: PLAN_WORDS.today, now: true, last: false }]),
      ...placed.map((p, k) => ({ at: x(p.on), label: shortDay(isoOf(p.on)), now: false, last: k === placed.length - 1 })),
    ];
    const kept: (typeof cand)[number][] = [];
    for (const t of cand) {
      const before = kept.at(-1);
      if (before && t.at - before.at < room) {
        if (!t.last) continue;
        kept.pop();
      }
      kept.push(t);
    }
    /* ON A PHONE THE ROAD IS A THIRD AS WIDE, so a day closer than `narrow` to the one said before it is said only from
       a tablet up (`tight`, which the phone's layout leaves out); today and the last day are always said. */
    const narrow = 15;
    const tight = new Set<(typeof kept)[number]>();
    let said: (typeof kept)[number] | null = null;
    for (const t of kept) {
      if (said && t.at - said.at < narrow) {
        if (!t.last) {
          tight.add(t);
          continue;
        }
        if (!said.now) tight.add(said);
      }
      said = t;
    }
    for (const t of kept)
      ticks.push({ left: pct(t.at), label: t.label, cls: [t.now ? 'now' : '', t.at < 4 ? 'first' : '', t.last ? 'last' : '', tight.has(t) ? 'tight' : ''].filter(Boolean).join(' ') || null });
    /* THE MONTHS UNDER IT, each as wide as the days of it the road crosses, named long where there is room. */
    const months: Month[] = [];
    /* A ROAD PAST `MONTHS_MOST` MONTHS GOES UNDER ONE UNNAMED SPAN: its stages and its ends say the days. */
    if (end - start > MONTHS_MOST * 31) months.push({ flex: end - start + 1, label: '' });
    else for (let d = start; d <= end; ) {
      const iso = isoOf(d);
      const next = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 1) / 86_400_000;
      const stop = Math.min(next, end + 1);
      const days = stop - d;
      const at = Date.parse(`${iso}T00:00:00Z`);
      months.push({ flex: days, label: days >= 14 ? MONTH.format(at) : days >= 6 ? MONTH_SHORT.format(at) : '' });
      d = stop;
    }
    const over = today !== null && dayN(today) > begin && dayN(today) < end;
    road = { segs, lead: Math.max(0, begin - start), now: nowX === null ? null : pct(nowX), over, gate: PLAN_WORDS.gate(dayWords(isoOf(end), o)), ticks, months };
  }
  return { head: headOf(r), road, stages };
}

/* ── costs ─────────────────────────────────────────────────────────────── */

export type CostRow = { label: string; sub: string | null; low: string; width: string; value: string; line: string | null; was: boolean };
export type CostsPlan = {
  head: RecapHead;
  scale: string;
  rows: CostRow[];
  whole: { title: string; scale: string; rows: CostRow[] } | null;
};

/** A round number at or over `n`, to two figures: the scale a set of bars is drawn against. */
const scaleOf = (n: number): number => {
  if (!(n > 0)) return 1;
  const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.ceil(n / step) * step;
};

export function costsPlan(r: Raw, o: RecapOptions): CostsPlan {
  const currency = typeof r.currency === 'string' && /^[A-Z]{3}$/u.test(r.currency) ? r.currency : null;
  const money = (n: number): string =>
    currency === null ? new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(n) : new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n);
  const said = (v: unknown): string => (typeof v === 'number' ? money(v) : valueText(v, o));
  const amount = (v: unknown): number => (typeof v === 'number' ? v : (valueNumber(v, o) ?? 0));
  const rowOf = (c: Raw, top: number, sub: string | null, was = false): CostRow => {
    const lo = amount(c.low);
    const hi = Math.max(lo, amount(c.high));
    const same = said(c.low) === said(c.high);
    return {
      label: String(c.label ?? ''),
      sub,
      low: pct((lo / top) * 100),
      width: pct((Math.max(hi - lo, top * 0.006) / top) * 100),
      value: same ? PLAN_WORDS.about(said(c.low)) : PLAN_WORDS.span(said(c.low), said(c.high)),
      line: str(c.line),
      was,
    };
  };
  const parts = list(r.parts).filter(isObject);
  const top = scaleOf(Math.max(0, ...parts.map((c) => amount(c.high))));
  const rows = parts.map((c) => rowOf(c, top, typeof c.on === 'string' && DAY.test(c.on) ? shortDay(c.on) : null));
  let whole: CostsPlan['whole'] = null;
  if (isObject(r.whole)) {
    const w = r.whole;
    const was = isObject(w.was) ? w.was : null;
    const wtop = scaleOf(Math.max(amount(w.high), was === null ? 0 : amount(was.high)));
    whole = {
      title: was === null ? String(w.label ?? '') : PLAN_WORDS.against(String(w.label ?? ''), String(was.label ?? '')),
      scale: PLAN_WORDS.scale(money(wtop)),
      rows: [rowOf({ ...w, label: w.label, line: undefined }, wtop, PLAN_WORDS.thisPlan), ...(was === null ? [] : [rowOf({ ...was, line: undefined }, wtop, PLAN_WORDS.earlier, true)])],
    };
  }
  return { head: headOf(r), scale: PLAN_WORDS.scale(money(top)), rows, whole };
}

/* ── risks, what is left out, what is still open ───────────────────────── */

export type Risk = { text: string; sign: string; then: string };
export type RisksPlan = { head: RecapHead; shown: Risk[]; rest: Risk[]; more: string };

export function risksPlan(r: Raw): RisksPlan {
  const rows = list(r.parts).flatMap((x) => (isObject(x) ? [{ text: String(x.text ?? ''), sign: String(x.sign ?? ''), then: String(x.then ?? '') }] : []));
  const show = whole(r.show) ?? 4;
  const rest = rows.length > show + 1 ? rows.slice(show) : [];
  return { head: headOf(r, String(rows.length)), shown: rows.slice(0, rows.length - rest.length), rest, more: PLAN_WORDS.moreRisks(rest.length) };
}

export type Line = { text: string; why: string | null };
const linesOf = (v: unknown): Line[] => list(v).flatMap((x) => (typeof x === 'string' ? [{ text: x, why: null }] : isObject(x) ? [{ text: String(x.text ?? ''), why: str(x.why) }] : []));

export function leftoutPlan(r: Raw): { head: RecapHead; rows: Line[] } {
  return { head: headOf(r), rows: linesOf(r.parts) };
}

export type Unknown = Line & { meta: string | null; tone: string | null };

export function unknownsPlan(r: Raw, o: RecapOptions): { head: RecapHead; rows: Unknown[] } {
  const rows = list(r.parts).flatMap((x): Unknown[] => {
    if (typeof x === 'string') return [{ text: x, why: null, meta: null, tone: null }];
    if (!isObject(x)) return [];
    const ask = askNamed(r, x.ask, o);
    const meta = ask !== null ? (ask.open ? PLAN_WORDS.waiting : PLAN_WORDS.decided) : typeof x.by === 'string' && DAY.test(x.by) ? PLAN_WORDS.by(dayWords(x.by, o)) : null;
    return [{ text: String(x.text ?? ''), why: str(x.why), meta, tone: ask === null ? null : ask.open ? 'warn' : 'good' }];
  });
  return { head: headOf(r, String(rows.length)), rows };
}

/* ── carried over ──────────────────────────────────────────────────────── */

export type Carried = { was: string | null; now: string | null; href: string | null };
export type CarriedGroup = { how: string; word: string; tone: string | null; rows: Carried[] };
export type CarriedPlan = { head: RecapHead; groups: CarriedGroup[]; also: string[] };

export function carriedPlan(r: Raw): CarriedPlan {
  const rows = list(r.parts).filter(isObject);
  /* A ROW WHOSE `how` DOES NOT READ IS SAID AS CHANGED, never dropped. */
  const howOf = (x: Raw): string => (typeof x.how === 'string' && (HOW_ORDER as readonly string[]).includes(x.how) ? x.how : 'changed');
  const groups = HOW_ORDER.flatMap((how) => {
    const mine = rows.filter((x) => howOf(x) === how);
    return mine.length === 0
      ? []
      : [{ how, word: PLAN_WORDS.how[how] ?? how, tone: HOW_TONE[how] ?? null, rows: mine.map((x) => ({ was: str(x.was), now: str(x.now), href: str(x.jump) === null ? null : `#pg-${String(x.jump)}` })) }];
  });
  return { head: headOf(r), groups, also: list(r.also).filter((x): x is string => typeof x === 'string' && x.trim() !== '') };
}

/* ── the HTML twin ─────────────────────────────────────────────────────── */

const idAttr = (k: HtmlKit, id: string | null): string => (id ? ` id="${k.escape(id)}"` : '');
const gl = (k: HtmlKit, name: string, cls = 'pg-gl'): string => `<span class="${cls}" aria-hidden="true">${k.glyph(name)}</span>`;
const toneAttr = (t: string | null): string => (t ? ` data-tone="${t}"` : '');
const word = (k: HtmlKit, w: { word: string; tone: string | null } | null): string => (w ? `<span class="pg-hw"${toneAttr(w.tone)}><i></i>${k.escape(w.word)}</span>` : '');

export function decisionHTML(d: Decision, k: HtmlKit): string {
  const w = decisionWord(d);
  const done = decisionDone(d);
  /* NO WAY TO ANSWER IS DRAWN HERE: this twin answers nothing, and a reader who may not answer is offered nothing. */
  const tail = done ? `<p class="pg-done"${toneAttr(done.tone)}>${gl(k, done.glyph)}<span>${k.escape(done.text)}</span></p>` : '';
  return `<details class="pg-dec" id="${k.escape(d.anchor)}"${d.state ? ` data-state="${d.state}"` : ''}${d.open ? ' open=""' : ''}><summary class="pg-dech"><span class="pg-n">${d.n}</span><span class="pg-dect"><b>${k.escape(d.call)}</b><span>${k.words(d.says)}</span>${
    d.replaces !== null ? `<i>${k.escape(PLAN_WORDS.replaces(d.replaces))}</i>` : ''
  }</span>${w ? `<span class="pg-kw"${toneAttr(w.tone)}>${k.escape(w.word)}</span>` : ''}${gl(k, PLAN_GLYPHS.chev, 'pg-gl pg-chev')}</summary><div class="pg-decb"><div class="pg-dw"><span class="k">${k.escape(PLAN_WORDS.why)}</span><span>${k.words(d.why)}</span></div><div class="pg-dw"><span class="k">${k.escape(
    PLAN_WORDS.unless,
  )}</span><span>${k.words(d.unless)}</span></div>${tail}</div></details>`;
}

export function decisionsProgressHTML(p: DecisionsPlan, k: HtmlKit): string {
  return `<div class="pg-dprog"><span class="pg-dbar" aria-hidden="true"><i data-tone="good" style="flex:${p.agreed}"></i><i data-tone="info" style="flex:${p.change}"></i><i style="flex:${p.left}"></i></span><span><b>${p.agreed}</b> ${k.escape(
    PLAN_WORDS.nAgreed,
  )}</span><span><b>${p.change}</b> ${k.escape(PLAN_WORDS.nChange)}</span><span><b>${p.left}</b> ${k.escape(PLAN_WORDS.nLeft)}</span></div>`;
}

function decisionsHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = decisionsPlan(r, o);
  const rows = (ds: Decision[]): string => ds.map((d) => decisionHTML(d, k)).join('');
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-decs">${decisionsProgressHTML(p, k)}${rows(p.shown)}${p.rest.length ? foldHTML(p.more, rows(p.rest), k) : ''}</section></div>`;
}

export function markHTML(m: Mark, k: HtmlKit): string {
  if (m.type === 'call')
    return `<div class="pg-mk"><span class="pg-mkc"${m.done ? ' data-on=""' : ''}>${m.done ? k.glyph(PLAN_GLYPHS.ok) : ''}</span><span class="pg-mkt">${k.escape(m.text)}</span>${
      m.ask
        ? m.ask.open
          ? `<a class="pg-cap" data-sm="" href="#${k.escape(m.ask.anchor)}">${k.escape(PLAN_WORDS.answer)}</a>`
          : `<span class="pg-mkv" data-tone="good">${k.escape(PLAN_WORDS.settled)}</span>`
        : ''
    }</div>`;
  const chart =
    m.chart.type === 'dots'
      ? `<span class="pg-mdots" aria-hidden="true">${m.chart.dots.map((d) => `<i${d.need ? ' data-need=""' : ''}${d.have ? ' data-have=""' : ''}></i>`).join('')}</span>`
      : `<span class="pg-bul" aria-hidden="true">${m.chart.zones.map((z) => `<i data-zone="${z.zone}" style="left:${z.left};width:${z.width}"></i>`).join('')}<b style="left:${m.chart.pass}"></b>${
          m.chart.now ? `<em style="left:${m.chart.now}"></em>` : ''
        }</span>`;
  return `<div class="pg-mk pg-num"${m.met === null ? '' : ` data-met="${m.met ? 'yes' : 'no'}"`}><span class="pg-mkt">${k.escape(m.text)}${m.note ? `<i>${k.escape(m.note)}</i>` : ''}${
    m.reading ? `<i class="pg-mkr">${k.escape(m.reading)}</i>` : ''
  }</span>${chart}<span class="pg-mkv"><b>${k.escape(m.target)}</b>${m.stop ? `<i>${k.escape(m.stop)}</i>` : ''}</span></div>`;
}

export function stageHTML(s: Stage, k: HtmlKit): string {
  const pic = s.picture
    ? s.picture.src
      ? `<a class="pg-th pg-stfig" href="${k.escape(s.picture.src)}" style="aspect-ratio:${s.picture.ratio}"><img src="${k.escape(s.picture.src)}" alt="${k.escape(s.picture.alt)}" loading="lazy" decoding="async"></a>`
      : `<span class="pg-th pg-stfig" style="aspect-ratio:${s.picture.ratio}"></span>`
    : '';
  return `<details class="pg-tile pg-stage" id="${k.escape(s.anchor)}" data-state="${s.state}"${s.open ? ' open=""' : ''}><summary class="pg-sth"><span class="pg-n">${s.n}</span><span class="pg-stt"><b>${k.escape(s.name)}</b>${word(k, { word: s.word, tone: s.tone })}</span><span class="pg-std">${k.escape(
    s.day,
  )}</span>${gl(k, PLAN_GLYPHS.chev, 'pg-gl pg-chev')}</summary><div class="pg-stb">${s.what || pic ? `<div class="pg-stbt">${s.what ? `<p>${k.words(s.what)}</p>` : ''}${pic}</div>` : ''}<p class="pg-mkh">${k.escape(PLAN_WORDS.passesWhen)}</p><div class="pg-mks">${s.marks
    .map((m) => markHTML(m, k))
    .join('')}</div><p class="pg-mkn">${gl(k, PLAN_GLYPHS.target)}<span>${k.escape(s.note)}</span></p>${s.fail ? `<p class="pg-fail">${gl(k, PLAN_GLYPHS.fail)}<span>${k.words(s.fail)}</span></p>` : ''}</div></details>`;
}

export function roadHTML(road: NonNullable<StagesPlan['road']>, k: HtmlKit): string {
  const segs = road.segs
    .map(
      (s) =>
        `${s.gap > 0 ? `<span class="pg-rdgap" style="flex:${s.gap}"></span>` : ''}<a class="pg-rdseg" href="${k.escape(s.href)}" style="flex:${s.flex}" data-state="${s.state}" title="${k.escape(s.name)}"><span class="w">${k.escape(s.name)}</span><span class="p">${s.n}</span></a>`,
    )
    .join('');
  return `<div class="pg-rdw"><div class="pg-rdbar">${road.lead > 0 ? `<span class="pg-rdgap" style="flex:${road.lead}"></span>` : ''}${segs}${road.now ? `<span class="pg-rdnow"${road.over ? ' data-over=""' : ''} style="left:${road.now}" title="${k.escape(PLAN_WORDS.today)}"></span>` : ''}<span class="pg-rdgate" title="${k.escape(
    road.gate,
  )}"></span></div><div class="pg-rdax">${road.ticks.map((t) => `<span${t.cls ? ` class="${t.cls}"` : ''} style="left:${t.left}">${k.escape(t.label)}</span>`).join('')}</div><div class="pg-rdmo" aria-hidden="true">${road.months
    .map((m) => `<span style="flex:${m.flex}">${k.escape(m.label)}</span>`)
    .join('')}</div></div>`;
}

function stagesHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = stagesPlan(r, o);
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}${
    p.road ? `<section class="pg-tile pg-road">${roadHTML(p.road, k)}</section>` : ''
  }<div class="pg-stages">${p.stages.map((s) => stageHTML(s, k)).join('')}</div></div>`;
}

export function costRowHTML(c: CostRow, k: HtmlKit): string {
  return `<div class="pg-cr"${c.was ? ' data-was=""' : ''}><div class="pg-crk"><b>${k.escape(c.label)}</b>${c.sub ? `<span>${k.escape(c.sub)}</span>` : ''}</div><span class="pg-rng" aria-hidden="true"><i style="width:${c.low}"></i><i data-hi="" style="left:${c.low};width:${c.width}"></i></span><div class="pg-crv">${k.escape(
    c.value,
  )}</div>${c.line ? `<p>${k.words(c.line)}</p>` : ''}</div>`;
}

const legendHTML = (k: HtmlKit): string => `<p class="pg-leg2"><span><i></i>${k.escape(PLAN_WORDS.atLeast)}</span><span><i data-hi=""></i>${k.escape(PLAN_WORDS.upTo)}</span></p>`;

function costsHTML(r: Raw, k: HtmlKit, o: RecapOptions): string {
  const p = costsPlan(r, o);
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-cost"><p class="pg-cth">${gl(k, PLAN_GLYPHS.cost)}<span>${k.escape(p.scale)}</span></p>${p.rows.map((c) => costRowHTML(c, k)).join('')}${
    p.whole
      ? `<div class="pg-tot"><p class="pg-toth"><b>${k.escape(p.whole.title)}</b><span class="n">${k.escape(p.whole.scale)}</span></p>${p.whole.rows.map((c) => costRowHTML(c, k)).join('')}</div>`
      : ''
  }${legendHTML(k)}</section></div>`;
}

export function riskHTML(x: Risk, k: HtmlKit): string {
  return `<div class="pg-rr"><span class="k">${k.escape(x.text)}</span><span><em>${k.escape(PLAN_WORDS.firstSign)}</em>${k.words(x.sign)}</span><span><em>${k.escape(PLAN_WORDS.then)}</em>${k.words(x.then)}</span></div>`;
}

function risksHTML(r: Raw, k: HtmlKit): string {
  const p = risksPlan(r);
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-risk"><div class="pg-rr" data-hd="">${PLAN_WORDS.riskCols.map((c) => `<span>${k.escape(c)}</span>`).join('')}</div>${p.shown
    .map((x) => riskHTML(x, k))
    .join('')}${p.rest.length ? foldHTML(p.more, p.rest.map((x) => riskHTML(x, k)).join(''), k) : ''}</section></div>`;
}

function linesHTML(r: Raw, k: HtmlKit, cls: string, glyph: string, rows: (Line & { meta?: string | null; tone?: string | null })[], head: RecapHead): string {
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(head, k)}<section class="pg-tile ${cls}"><ul>${rows
    .map(
      (l) =>
        `<li>${gl(k, glyph)}<span class="t"><b>${k.escape(l.text)}</b>${l.why ? `<span>${k.words(l.why)}</span>` : ''}</span>${l.meta ? `<span class="pg-lom"${toneAttr(l.tone ?? null)}>${k.escape(l.meta)}</span>` : ''}</li>`,
    )
    .join('')}</ul></section></div>`;
}

export function carriedGroupHTML(g: CarriedGroup, shown: boolean, k: HtmlKit): string {
  return `<div class="pg-cvg" data-how="${g.how}"${shown ? '' : ' hidden=""'}>${g.rows
    .map(
      (c) =>
        `<div class="pg-cv"><span class="was">${c.was ? k.words(c.was) : ''}</span><span class="now"><span class="pg-kw"${toneAttr(g.tone)}>${k.escape(g.word)}</span>${c.now ? k.words(c.now) : ''}</span>${
          c.href ? `<a class="pg-go" href="${k.escape(c.href)}" aria-label="${k.escape(PLAN_WORDS.seeIt)}">${k.glyph(PLAN_GLYPHS.jump)}</a>` : ''
        }</div>`,
    )
    .join('')}</div>`;
}

function carriedHTML(r: Raw, k: HtmlKit): string {
  const p = carriedPlan(r);
  const first = p.groups[0];
  if (!first) return '';
  return `<div class="pg-b"${idAttr(k, anchorOf(r))}>${headHTML(p.head, k)}<section class="pg-tile pg-carry"><div class="pg-seg pg-who" role="group" aria-label="${k.escape(PLAN_WORDS.carriedWhich)}">${p.groups
    .map((g) => `<button type="button" aria-pressed="${g === first}">${k.escape(g.word)}<span class="n">${g.rows.length}</span></button>`)
    .join('')}</div><div class="pg-cv" data-hd=""><span>${k.escape(PLAN_WORDS.carriedCols[0])}</span><span>${k.escape(PLAN_WORDS.carriedCols[1])}</span></div>${p.groups
    .map((g) => carriedGroupHTML(g, g === first, k))
    .join('')}${
    p.also.length ? `<div class="pg-also"><p>${k.escape(PLAN_WORDS.also)}</p><ul>${p.also.map((a) => `<li>${k.words(a)}</li>`).join('')}</ul></div>` : ''
  }</section></div>`;
}

/** One block of a plan's own kinds, as the mirror and a print draw it. */
export function planHTML(kind: string, block: object, k: HtmlKit, o: RecapOptions): string {
  const r = (block as { recap?: unknown }).recap;
  if (!isObject(r) || !isPlanKind(kind)) return '';
  switch (kind as PlanDrawn) {
    case 'decisions':
      return decisionsHTML(r, k, o);
    case 'stages':
      return stagesHTML(r, k, o);
    case 'costs':
      return costsHTML(r, k, o);
    case 'risks':
      return risksHTML(r, k);
    case 'leftout': {
      const p = leftoutPlan(r);
      return linesHTML(r, k, 'pg-lo', PLAN_GLYPHS.left, p.rows, p.head);
    }
    case 'unknowns': {
      const p = unknownsPlan(r, o);
      return linesHTML(r, k, 'pg-lo pg-unk', PLAN_GLYPHS.open, p.rows, p.head);
    }
    case 'carried':
      return carriedHTML(r, k);
  }
  return '';
}

/** Re-exported for the frame: a block's anchor and the glyphs every plan part wears. */
export { RECAP_GLYPHS, anchorOf };

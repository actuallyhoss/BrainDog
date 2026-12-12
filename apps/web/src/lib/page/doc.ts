/**
 * A PAGE WRITTEN AS A DOCUMENT: a recap, a plan or a report an agent sent through the page write
 * (`packages/record/src/methods/page-write.ts`) as typed blocks. Its `doc:` says what it is, for which project, over
 * which days, and which session wrote it; BrainDog draws the rest (`DocView.svelte`).
 *
 * WHAT THE FRAME WORKS OUT, here and not in the view, so it is tested without a browser: the head's words, the blocks
 * laid out with their places to jump to and the shipped areas numbered, the outline the rail and the phone's sheet
 * draw, what waits on the reader, and what the agent sent, block by block, for "Show what the agent wrote".
 */

import { RECAP_DRAWN, dayWords, isPlanKind, jumpTo, momentMs, openAsks, ownPlaces, planOpenAsks, readWords, type RecapOptions } from 'braindog-render';

type Raw = Readonly<Record<string, unknown>>;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);

/** The three things a page is written as. */
export type DocKind = 'recap' | 'plan' | 'report';

/** A document page's `doc:`, narrowed: a record on another build is read, never trusted. */
export type DocHead = {
  kind: DocKind;
  project: { ref: string | null; name: string } | null;
  period: { from: string; to: string } | null;
  /** The session that wrote it, by its spoken id (`S12`), or null where a person wrote it. */
  by: string | null;
  written: string | null;
  made: {
    name: string | null;
    agent: string | null;
    client: string | null;
    model: string | null;
    /** How many rows the session read for the page, and how many it changed, when the record stamps them. */
    rows_read?: number | null;
    rows_changed?: number | null;
  };
};

const KINDS: readonly DocKind[] = ['recap', 'plan', 'report'];

/**
 * WHETHER THE RECORD WROTE THE PAGE ITSELF (the recaps that write themselves): a name on it and no session behind it. The
 * page tool names a page only from the run that sends it, so a name with no run is BrainDog's own.
 */
export const byRecord = (head: Pick<DocHead, 'by' | 'made'> | null): boolean => head !== null && head.by === null && head.made.name !== null;

/** The page's `doc:`, or null when the page is not a document. */
export function docOf(page: unknown): DocHead | null {
  if (!isObject(page) || !isObject(page.doc)) return null;
  const d = page.doc;
  if (!KINDS.includes(d.kind as DocKind)) return null;
  const p = d.project;
  const project = typeof p === 'string' && p.trim() !== '' ? { ref: null, name: p.trim() } : isObject(p) && str(p.name) ? { ref: str(p.ref), name: str(p.name)! } : null;
  const period = isObject(d.period) && str(d.period.from) && str(d.period.to) ? { from: str(d.period.from)!, to: str(d.period.to)! } : null;
  const m = isObject(d.made) ? d.made : {};
  return {
    kind: d.kind as DocKind,
    project,
    period,
    by: str(d.by),
    written: str(d.written),
    made: { name: str(m.name), agent: str(m.agent), client: str(m.client), model: str(m.model), rows_read: count(m.rows_read), rows_changed: count(m.rows_changed) },
  };
}

/* ── words ─────────────────────────────────────────────────────────────── */

export const DOC_WORDS = {
  crumb: 'Pages',
  kind: { recap: 'Recap', plan: 'Plan', report: 'Report' } as Record<DocKind, string>,
  /** "the Checkout session", "a session", or "you". */
  session: (name: string | null): string => (name ? `${name} session` : 'session'),
  writtenBy: 'Written by the',
  writtenByYou: 'Written by you',
  /** A page Claude Duet wrote names it, never "the … session": it is one agent that checks in, not a session he started. */
  duet: 'Claude Duet',
  writtenByAgent: 'Written by',
  rowsRead: (n: number): string => `read ${n.toLocaleString('en-GB')} ${n === 1 ? 'row' : 'rows'}`,
  rowsChanged: (n: number): string => (n === 0 ? 'changed nothing' : `changed ${n.toLocaleString('en-GB')} ${n === 1 ? 'row' : 'rows'}`),
  showDuetWrote: 'Show what Duet wrote',
  openDuetDay: 'Open Duet’s day',
  duetSent: (blocks: number, kinds: number): string =>
    `Claude Duet sent ${blocks} ${blocks === 1 ? 'block' : 'blocks'} of ${kinds} ${kinds === 1 ? 'kind' : 'kinds'} through one checked tool.`,
  duetBlockSent: (key: string): string => `Block ${key}, sent by Claude Duet.`,
  /** A recap the record wrote itself, from what it holds and no model. */
  writtenByRecord: 'Written by BrainDog',
  recordMade: 'From the record, with no model',
  version: (n: number): string => `Version ${n}`,
  /**
   * When the page's figures were read, as said in a sentence: "Read yesterday at 21:28", "Read today at 09:12", "Read
   * from Stripe on Mon 30 Nov at 09:12". `at` is the moment as `readWords` says it: the time alone today, else the day,
   * a comma and the time.
   */
  readFrom: (where: string | null, at: string): string => {
    const cut = at.lastIndexOf(', ');
    const day = cut === -1 ? 'today' : at.slice(0, cut);
    const time = cut === -1 ? at : at.slice(cut + 2);
    const on = day === 'today' || day === 'yesterday' ? day : `on ${day}`;
    return `Read${where ? ` from ${where}` : ''} ${on} at ${time}`;
  },
  onThisPage: 'On this page',
  waitOnYou: (n: number): string => (n === 1 ? 'waits on you' : 'wait on you'),
  nothingWaits: 'Nothing here waits on you',
  madeBy: 'Made by',
  openTurn: 'Open the turn that wrote it',
  nextRecap: 'Next recap',
  orWhenItEnds: ', or when the session ends',
  orWhenOneEnds: ', or when a session ends',
  versionOf: (n: number): string => `Version ${n}. Each one is kept.`,
  share: 'Share',
  exportPage: 'Export',
  linkCopied: 'Link copied.',
  showWritten: 'Show what the agent wrote',
  showRecordWrote: 'Show what BrainDog wrote',
  hide: 'Hide',
  contents: 'Outline and more',
  back: 'Pages',
  close: 'Close',
  end: (kind: DocKind, next: string | null): string =>
    kind === 'recap' && next ? `End of the page. The next one writes itself ${next}.` : kind === 'recap' ? 'End of the page.' : 'End of the page. It is rewritten when you answer, and the old version stays.',
  /** The line over the blocks while they are shown. */
  sent: (who: string, blocks: number, kinds: number): string =>
    `The ${who} sent ${blocks} ${blocks === 1 ? 'block' : 'blocks'} of ${kinds} ${kinds === 1 ? 'kind' : 'kinds'} through one checked tool.`,
  sentRest: 'It chose no colour, no font and no layout. BrainDog drew the charts, the sliders, the phone version and dark mode. Tap a label to see exactly what was sent.',
  blockSent: (key: string, who: string): string => `Block ${key}, sent by the ${who}.`,
  blockRest: 'Everything you see on the page beyond this is BrainDog’s drawing.',
  /** What each kind is for, said in the data panel. */
  kindSaid: {
    lede: 'The page in two or three sentences. One a page, always first.',
    section: 'A heading and one line. It has no body of its own.',
    prose: 'Plain sentences, each capped, and prose may not follow prose.',
    provenance: 'What was read and what was not checked. Every page ends with one.',
    asks: 'Refs to asks in the record. They are the same asks Work shows, so an answer here settles it there.',
    next: 'Refs to tasks, grouped by who has to act. Ticking one here ticks it in Work.',
    shipped: 'A status word, what changed, and its proof. The tool refuses one without a pull request, a link or a shot.',
    dates: 'Dated events. BrainDog draws the scale and marks today.',
    compare: 'Two stored shots of one thing. BrainDog picks the control: a slider on the web, hold to flip on a phone.',
    shots: 'Stored shots of one thing. Similar ones fold behind a count.',
    numbers: 'A figure, its source and a small chart. The tool refuses a figure with nothing behind it.',
    drawn: 'The escape: one sealed frame with a caption. Two a page at most.',
    decisions: 'Numbered calls, each with why and what would change it. A decision is never edited: a new one replaces it, and the old stays.',
    stages: 'Stages with a go-or-stop day and what each passes on. BrainDog draws the road to scale and marks today.',
    costs: 'Each cost a range, low to high, with where it was read. The tool refuses a typed number with nothing behind it.',
    risks: 'How it could fail, the first sign of it, and what happens then.',
    leftout: 'What the plan leaves out, and why.',
    unknowns: 'What is not settled yet, by when, or the question in Work it waits on.',
    carried: 'What carried over from the plan before: changed, moved, dropped, new or kept.',
  } as Record<string, string>,
  /** A part's name in the outline when its author gave it no heading. */
  outlineOf: {
    numbers: 'Numbers',
    asks: 'Waiting on you',
    shipped: 'What shipped',
    compare: 'Before and after',
    shots: 'Pictures',
    next: 'What’s next',
    dates: 'Key dates',
    provenance: 'Sources',
    decisions: 'Decisions',
    stages: 'The road',
    costs: 'What it costs',
    risks: 'How it could fail',
    leftout: 'Left out',
    unknowns: 'Still open',
    carried: 'Carried over',
  } as Record<string, string>,
  /** The rail's line for a plan's decisions: "3 of 12" in bold, then the words. */
  decisionsOf: (of: number): string => (of === 1 ? 'decision answered' : 'decisions answered'),
  /** The rail's line for a plan's versions, and the way to two of them side by side. */
  versionWord: 'Version',
  whatChanged: 'What changed',
};

/** `Mon 30 Nov`: a day said plainly, never "today", for the dates a page covers. */
export function plainDay(iso: string, zone?: string): string {
  /* A MOMENT KEPT WITHOUT A ZONE IS THE RECORD'S OWN TIME, as the renderer reads it (`momentMs`), never this device's. */
  const ms = momentMs(iso, zone === undefined ? {} : { zone });
  if (Number.isNaN(ms)) return iso;
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: /^\d{4}-\d{2}-\d{2}$/u.test(iso) ? 'UTC' : zone, weekday: 'short', day: 'numeric', month: 'short' });
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month}`;
}

/** `Mon 30 Nov to Wed 2 Dec`, or the one day. */
export const periodWords = (period: { from: string; to: string }, zone?: string): string =>
  period.from === period.to ? plainDay(period.from, zone) : `${plainDay(period.from, zone)} to ${plainDay(period.to, zone)}`;

/** `today 16:06`, `yesterday, 09:12`, `Mon 30 Nov, 16:06`: when a page was written. */
export function writtenWords(iso: string, o: RecapOptions): string {
  const at = readWords(iso, o);
  return dayWords(iso, o) === 'today' ? `today ${at}` : at;
}

/* ── the blocks, laid out ──────────────────────────────────────────────── */

/** The kinds the recap drawer draws; everything else on a document page is a section or the escape. */
const RECAP: ReadonlySet<string> = new Set(RECAP_DRAWN);
export const isRecapBlock = (kind: string): boolean => RECAP.has(kind);

/** A block's place to jump to, as the drawer writes it on the block (`id="pg-…"`), without the `#`. */
export const placeOf = (b: Raw): string => jumpTo(String(b.anchor ?? b.key ?? '')).slice(1);

/**
 * THE BLOCKS AS THE FRAME DRAWS THEM: each with a place to jump to (its own `key:`, else its kind and place on the page),
 * and each shipped area with its number, counted in the order they were written. Nothing the agent sent is changed.
 *
 * A KIND THAT DRAWS ITSELF IS DRAWN FROM THE RECORD'S ANSWER, which rides on the block whole (`page-live.ts` `blockOf`),
 * so the place and the number go on the answer too: that is what the drawer hands the renderer (`kinds/recap.ts`).
 */
export function laidOut<B extends { kind: string }>(blocks: readonly B[]): (B & { anchor: string; n?: number })[] {
  let n = 0;
  /* EACH PLACE ITS OWN: a block typed with `key: note-4` beside the fourth block, a note with none, would be one place
     twice and a keyed each that throws, so the page would draw nothing. The record's keys come first. */
  const keys = blocks.map((b) => {
    const answer = (b as { answer?: unknown }).answer;
    return str((isObject(answer) ? answer : (b as Raw)).key);
  });
  const fallback = blocks.map((b, i) => `${b.kind}-${i + 1}`);
  const order = [...blocks.keys()].sort((a, b) => Number(keys[a] === null) - Number(keys[b] === null));
  const places = ownPlaces(order.map((i) => keys[i] ?? fallback[i]!));
  const anchors: string[] = [];
  order.forEach((i, k) => (anchors[i] = places[k]!));
  return blocks.map((b, i) => {
    const answer = (b as { answer?: unknown }).answer;
    const laid = { anchor: anchors[i]!, ...(b.kind === 'shipped' ? { n: ++n } : {}) };
    return { ...b, ...laid, ...(isObject(answer) ? { answer: { ...answer, ...laid } } : {}) };
  });
}

/** What each block says, as the record answered it: its answer where it rides on the block, else the block itself. */
export const saidOf = (blocks: readonly object[]): Raw[] =>
  blocks.map((b) => {
    const answer = (b as { answer?: unknown }).answer;
    return isObject(answer) ? { ...answer, kind: (b as Raw).kind } : (b as Raw);
  });

/** One line of the outline: where it jumps, what it says, and what waits on the reader there. */
export type OutlineLine = { place: string; label: string; waits: number };

/**
 * THE OUTLINE, in the page's order: every section, and every part with a heading of its own. Shipped areas sit under the
 * section before them; where none comes first, the first area stands for them all. The lede and prose are read, not
 * jumped to.
 *
 * WHAT WAITS IS COUNTED WHERE IT IS ASKED, on the asks part alone: an ask an area or a step names again is the same ask,
 * and three red counts for one question read as three.
 */
export function outlineOf(blocks: readonly Raw[]): OutlineLine[] {
  const out: OutlineLine[] = [];
  let underSection = false;
  let shippedSaid = false;
  for (const b of blocks) {
    const kind = String(b.kind);
    if (kind === 'lede' || kind === 'prose' || kind === 'drawn') continue;
    if (kind === 'section') {
      underSection = true;
      const label = str(b.heading);
      if (label) out.push({ place: placeOf(b), label, waits: 0 });
      continue;
    }
    if (kind === 'shipped') {
      if (underSection || shippedSaid) continue;
      shippedSaid = true;
      out.push({ place: placeOf(b), label: DOC_WORDS.outlineOf.shipped!, waits: 0 });
      continue;
    }
    underSection = false;
    const label = str(b.heading) ?? DOC_WORDS.outlineOf[kind];
    if (label) out.push({ place: placeOf(b), label, waits: kind === 'asks' ? openAsks(b).length : 0 });
  }
  return out;
}

/** The shipped areas under each section, by the section's place: the count its heading carries. */
export function areasUnder(blocks: readonly Raw[]): Map<string, number> {
  const out = new Map<string, number>();
  let at: string | null = null;
  for (const b of blocks) {
    if (b.kind === 'section') at = placeOf(b);
    else if (b.kind === 'shipped' && at !== null) out.set(at, (out.get(at) ?? 0) + 1);
    else if (b.kind !== 'shipped') at = null;
  }
  return out;
}

/** Every question named on the page that is still open, each once, and where the first of them is. */
export function waitsOf(blocks: readonly Raw[]): { refs: string[]; place: string | null } {
  const refs = new Set<string>();
  let place: string | null = null;
  for (const b of blocks) {
    const open = isPlanKind(String(b.kind)) ? planOpenAsks(b) : openAsks(b);
    if (open.length > 0 && place === null) place = placeOf(b);
    for (const r of open) refs.add(r);
  }
  return { refs: [...refs], place };
}

/**
 * A PLAN READS IN ITS OWN ORDER: its opening lines, then what changed since he last read (the frame's, drawn after the
 * lede), then the one thing it needs from him, the first part that asks him something still open, then the rest as
 * written. Any other page is drawn in the order it was written. Answered as the order of the blocks, by index.
 */
export function readingOrder(kind: DocKind, blocks: readonly Raw[]): number[] {
  const all = blocks.map((_, i) => i);
  if (kind !== 'plan') return all;
  const lede = blocks[0]?.kind === 'lede' ? 0 : -1;
  const ask = blocks.findIndex((b) => b.kind === 'asks' && openAsks(b).length > 0);
  if (ask < 0 || ask === lede + 1) return all;
  return [...(lede >= 0 ? [lede] : []), ask, ...all.filter((i) => i !== lede && i !== ask)];
}

/** The provenance block's read time, where from, and when the next recap is due. */
export function provenanceOf(blocks: readonly Raw[]): { read_at: string | null; read_from: string | null; next_at: string | null } {
  const p = [...blocks].reverse().find((b) => b.kind === 'provenance');
  return { read_at: str(p?.read_at), read_from: str(p?.read_from), next_at: str(p?.next_at) };
}

/** What the read adds beside a block, which the agent never sent. */
const ADDED = new Set(['replies', 'resolved', 'anchor', 'n', 'drawn', 'answer', 'shell', 'register', 'source', 'why', 'refusals', 'rows', 'shown', 'total', 'values', 'unnamed', 'valuesAsOf', 'names', 'answer', 'entries', 'empty']);

/** A block as the agent sent it, for the data panel: its own keys, in the order it wrote them. */
export const sentOf = (b: Raw): Record<string, unknown> => Object.fromEntries(Object.entries(b).filter(([k, v]) => !ADDED.has(k) && v !== undefined));

/** How many blocks of each kind were sent, most first. */
export function kindsSent(blocks: readonly Raw[]): { kind: string; n: number }[] {
  const by = new Map<string, number>();
  for (const b of blocks) by.set(String(b.kind), (by.get(String(b.kind)) ?? 0) + 1);
  return [...by].map(([kind, n]) => ({ kind, n })).sort((a, b) => b.n - a.n || a.kind.localeCompare(b.kind));
}

/** A value as the data panel prints it: two spaces a level, a short list of plain values on one line. */
export function jsonOf(v: unknown, depth = 0): string {
  const pad = '  '.repeat(depth);
  const next = '  '.repeat(depth + 1);
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    const flat = JSON.stringify(v);
    if (flat.length <= 64 && v.every((x) => x === null || typeof x !== 'object')) return `[${v.map((x) => JSON.stringify(x)).join(', ')}]`;
    return `[\n${v.map((x) => next + jsonOf(x, depth + 1)).join(',\n')}\n${pad}]`;
  }
  const keys = Object.keys(v);
  if (keys.length === 0) return '{}';
  return `{\n${keys.map((k) => `${next}${JSON.stringify(k)}: ${jsonOf((v as Raw)[k], depth + 1)}`).join(',\n')}\n${pad}}`;
}

/**
 * ONE CONVERSATION, IN WORDS (the rewrite of 2 Dec): his asks as its spine, the work under each folded to one line and
 * opened to steps by kind, the answer's first lines, the marks between asks (a day, a long gap, a summary, a handover),
 * the three levels it is read at, and the list of his asks to move through it by.
 *
 * PURE, every line read by `talk.test.ts`. The shapes are `convo-shape.ts`; the screen is `Conversation.svelte`.
 */

import type { IconName } from '../ui/icons.ts';
import { dur, messagesSaid, pl, num, sameDay } from './board.ts';
import type { Conversation, Session, StepGroup, Turn } from './convo-shape.ts';
import { plainLine } from './plain-line.ts';

export type Level = 'asks' | 'worked' | 'all';

export const LEVELS: readonly { key: Level; label: string }[] = [
  { key: 'asks', label: 'Asks only' },
  { key: 'worked', label: 'With work' },
  { key: 'all', label: 'Everything' },
];

/* ── the work under one ask ─────────────────────────────────────────────── */

/** Whether a turn is the one the session is on now. */
export const isLive = (t: Turn, s: Pick<Session, 'state'>, last: boolean): boolean => last && t.answer === null && s.state === 'working';

/**
 * THE FOLDED LINE: "Worked 9 min · 51 steps · 2 builders · 1 file", or "Working 9 min so far" on the ask it is on.
 * `null` for an ask answered with no steps, which says so in its own line (`STRAIGHT`).
 */
export function workLine(t: Turn, live: boolean): { said: string; failed: string | null } | null {
  const w = t.work;
  if (!live && (w === null || w.steps === 0)) return null;
  const parts = [`${live ? 'Working' : 'Worked'} ${dur(w?.mins ?? 0)}${live ? ' so far' : ''}`];
  if (w) {
    parts.push(pl(w.steps, 'step'));
    if (w.builders.length > 0) parts.push(pl(w.builders.length, 'builder'));
    if (w.files > 0) parts.push(pl(w.files, 'file'));
    const shipped = t.cards.filter((c) => c.kind === 'deploy').length;
    if (shipped > 0) parts.push(`${num(shipped)} shipped`);
  }
  return { said: parts.join(' · '), failed: w && w.failed > 0 ? `${num(w.failed)} failed` : null };
}

export const STRAIGHT = 'Answered straight away, with no steps.';

/**
 * How one kind of step is said; `list` sets its names one a line (commands, messages), else they run on in a line, and
 * `named` says its steps come named with their own verb ("Read signup.ts"), which the row's label already says.
 */
type GroupWords = { icon: IconName; label: string; said: (n: number) => string; tail?: string; list?: true; named?: true };

/**
 * The kinds of step the record groups a turn's work into, by the record's key for each (`StepGroup` in the kernel), with
 * how each is said. A group is found by its key, else by its label; an unknown one is said as steps.
 */
const GROUP_WORDS: Record<string, GroupWords> = {
  read: { icon: 'file', label: 'Read', said: (n) => pl(n, 'read'), named: true },
  search: { icon: 'search', label: 'Searched', said: (n) => pl(n, 'search', 'searches'), tail: 'of the code', named: true },
  web: { icon: 'globe', label: 'Looked up', said: (n) => pl(n, 'look-up'), tail: 'on the web', named: true },
  edit: { icon: 'edit', label: 'Edited', said: (n) => pl(n, 'edit'), named: true },
  run: { icon: 'terminal', label: 'Ran', said: (n) => pl(n, 'command'), list: true },
  browser: { icon: 'layout-grid', label: 'Browser', said: (n) => pl(n, 'action'), tail: 'in a browser' },
  slack: { icon: 'messages-square', label: 'Slack', said: (n) => pl(n, 'call'), tail: 'to Slack' },
  record: { icon: 'database', label: 'Record', said: (n) => pl(n, 'read or write', 'reads or writes'), tail: 'in your BrainDog record' },
  page: { icon: 'doc', label: 'Pages', said: (n) => pl(n, 'step'), tail: 'on a page' },
  build: { icon: 'split', label: 'Builders', said: (n) => pl(n, 'builder'), named: true },
  msg: { icon: 'send', label: 'Messages', said: messagesSaid, tail: 'to its builders and other sessions', list: true },
  dep: { icon: 'zap', label: 'Shipped', said: (n) => pl(n, 'step'), tail: 'that moved code', list: true },
  rep: { icon: 'inbox', label: 'Reports', said: (n) => pl(n, 'report'), tail: 'came in from builders while it worked' },
  other: { icon: 'more', label: 'Other', said: (n) => pl(n, 'other step') },
};

/** The same, by the label the record says: "Looked up" is `web`. */
const BY_LABEL: Record<string, string> = Object.fromEntries(Object.entries(GROUP_WORDS).map(([key, w]) => [w.label.toLowerCase(), key]));

export type StepRow = {
  key: string;
  icon: IconName;
  label: string;
  count: string;
  tail: string | null;
  failed: string | null;
  /** A few of its steps by name, and how many more there were. */
  items: string[];
  more: number;
  /** Whether the names go one a line. */
  list: boolean;
  /** Whether this is the builders' row, under which each builder is drawn. */
  builders: boolean;
};

/** The groups of one turn's steps, in the record's order, each with its icon and its count said. */
/** The small words that go with a step's verb ("Searched the web for"), taken with it. */
const WITH_VERB = new Set(['for', 'the', 'web']);

/**
 * THE VERB THE ROW ALREADY SAYS, TAKEN OFF ITS STEPS: the record names each step whole ("Read signup.ts", "Searched for
 * loadPlans", "Builder: Find the slow query"), and under the row "Read" that is "signup.ts". What is taken is the first
 * word where every step starts with it, with the small words after it they all share, and never a step's last word;
 * steps that start differently ("Edited a.ts", "Wrote b.ts") are kept whole.
 */
export function namesOf(items: readonly string[]): string[] {
  const split = items.map((x) => x.trim().split(/\s+/u));
  if (split.length === 0) return [];
  const most = Math.min(...split.map((w) => w.length - 1));
  const same = (i: number) => split.every((w) => w[i] === split[0]![i]);
  let n = 0;
  if (most > 0 && same(0)) {
    n = 1;
    while (n < most && WITH_VERB.has(split[0]![n]!.toLowerCase()) && same(n)) n++;
  }
  return split.map((w) => w.slice(n).join(' '));
}

export function stepRows(groups: readonly StepGroup[]): StepRow[] {
  return groups
    .filter((g) => g.count > 0)
    .map((g, i) => {
      const key = g.key !== null && g.key in GROUP_WORDS ? g.key : BY_LABEL[g.label.trim().toLowerCase()];
      const w = key === undefined ? undefined : GROUP_WORDS[key];
      return {
        key: `${g.key ?? g.label}-${String(i)}`,
        icon: w?.icon ?? 'more',
        label: w?.label ?? g.label,
        count: w ? w.said(g.count) : pl(g.count, 'step'),
        tail: w?.tail ?? null,
        failed: g.failed > 0 ? `${num(g.failed)} failed` : null,
        items: w?.named ? namesOf(g.items) : g.items,
        more: g.more,
        list: w?.list === true,
        builders: key === 'build',
      };
    });
}

/** The line under the steps: "51 steps by the session · 2 failed · Opus 4.5". */
export function stepsFoot(t: Turn, model: string | null): { said: string; failed: string | null } {
  const steps = t.work?.steps ?? 0;
  const said = [`${pl(steps, 'step')} by the session`, model].filter((x): x is string => !!x).join(' · ');
  return { said, failed: t.work && t.work.failed > 0 ? `${num(t.work.failed)} failed` : null };
}

/** One builder's line: "41 steps · 12 min · started 14:02, last report 14:14". */
export function builderMeta(b: { steps: number | null; mins: number | null; at: string | null }, at: (iso: string | null) => string, live: boolean): string {
  const parts: string[] = [];
  if (b.steps !== null) parts.push(pl(b.steps, 'step'));
  if (b.mins !== null) parts.push(b.mins > 180 ? `across ${dur(b.mins)}` : dur(b.mins));
  if (b.at) parts.push(live ? `out since ${at(b.at)}` : `started ${at(b.at)}`);
  return parts.join(' · ');
}

/* ── the answer ─────────────────────────────────────────────────────────── */

export type Block = { kind: 'p'; text: string } | { kind: 'ul' | 'ol'; items: string[] } | { kind: 'h'; text: string } | { kind: 'code'; text: string };

/**
 * AN ANSWER'S TEXT AS BLOCKS: paragraphs, lists, a heading line and a fenced block. Plain text in, plain blocks out; no
 * markup from the record is ever drawn as markup.
 */
export function blocksOf(text: string): Block[] {
  const out: Block[] = [];
  const lines = text.replace(/\r\n?/gu, '\n').split('\n');
  let para: string[] = [];
  let list: { kind: 'ul' | 'ol'; items: string[] } | null = null;
  const flush = () => {
    if (para.length > 0) out.push({ kind: 'p', text: para.join(' ') });
    para = [];
    if (list) out.push(list);
    list = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\s*```/u.test(line)) {
      flush();
      const code: string[] = [];
      for (i += 1; i < lines.length && !/^\s*```/u.test(lines[i]!); i++) code.push(lines[i]!);
      out.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    const bullet = /^\s*[-*•]\s+(.*)$/u.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/u.exec(line);
    if (bullet || numbered) {
      const kind = bullet ? 'ul' : 'ol';
      if (para.length > 0) {
        out.push({ kind: 'p', text: para.join(' ') });
        para = [];
      }
      if (!list || list.kind !== kind) {
        if (list) out.push(list);
        list = { kind, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]!.trim());
      continue;
    }
    const head = /^\s*#{1,6}\s+(.*)$/u.exec(line);
    if (head) {
      flush();
      out.push({ kind: 'h', text: head[1]!.trim() });
      continue;
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    if (list) {
      out.push(list);
      list = null;
    }
    para.push(line.trim());
  }
  flush();
  return out;
}

/** How much of an answer is drawn before Show all: its first blocks, up to about this many characters. */
export const ANSWER_HEAD = 360;

/** The first blocks of an answer, and whether more is left. A first block longer than the head is still drawn whole. */
export function headOf(blocks: readonly Block[], most = ANSWER_HEAD): { head: Block[]; more: boolean } {
  const head: Block[] = [];
  let used = 0;
  for (const b of blocks) {
    const size = 'text' in b ? b.text.length : b.items.join(' ').length;
    if (head.length > 0 && used + size > most) break;
    head.push(b);
    used += size;
    if (used >= most) break;
  }
  return { head, more: head.length < blocks.length };
}

/** An inline run of an answer's words: plain, `code`, or **strong**. */
export type Span = { kind: 'text' | 'code' | 'strong'; text: string };

/** The inline marks of one line, read as text: `code` and **strong**, nothing else. */
export function spansOf(text: string): Span[] {
  const out: Span[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*/gu;
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) });
    out.push(m[1] !== undefined ? { kind: 'code', text: m[1] } : { kind: 'strong', text: m[2]! });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
  return out;
}

/** An answer on one line, for Asks only and the list of asks. */
export function outcomeOf(t: Turn): string {
  const a = plainLine(t.answer?.text ?? '');
  if (a === '') return 'No answer yet.';
  const first = a.split(/(?<=[.!?])\s/u)[0] ?? a;
  return first.length > 140 ? `${first.slice(0, 139).replace(/\s+\S*$/u, '')}…` : first;
}

/* ── the marks between asks ─────────────────────────────────────────────── */

/** How long a quiet stretch between asks must be before it is marked. */
export const GAP_MINS = 120;

/** When a turn's work ended: its answer, else its ask plus the minutes it worked. */
function endOf(t: Turn): number {
  const answered = Date.parse(t.answer?.at ?? '');
  if (Number.isFinite(answered)) return answered;
  return Date.parse(t.at) + (t.work?.mins ?? 0) * 60_000;
}

/** "Wednesday 2 December" for a day heading. */
export function dayHead(iso: string, zone?: string): string {
  return new Intl.DateTimeFormat('en-GB', { ...(zone ? { timeZone: zone } : {}), weekday: 'long', day: 'numeric', month: 'long' }).format(Date.parse(iso));
}

/** What is drawn before a turn: a day heading where the day changed, else "3 h later" after a long gap. */
export function beforeOf(prev: Turn | null, t: Turn, zone?: string): { kind: 'day' | 'gap'; text: string } | null {
  const at = Date.parse(t.at);
  if (prev === null || !sameDay(Date.parse(prev.at), at, zone)) return { kind: 'day', text: dayHead(t.at, zone) };
  const gap = Math.round((at - endOf(prev)) / 60_000);
  return gap >= GAP_MINS ? { kind: 'gap', text: `${dur(gap)} later` } : null;
}

/* ── moving through it ──────────────────────────────────────────────────── */

/** The line over the conversation: when it started and how many messages there are. */
export function introOf(c: Conversation, at: (iso: string) => string): string {
  const first = c.turns[0];
  const asks = c.turns.reduce((n, t) => n + (t.ask ? 1 : 0) + t.more.length, 0);
  /* THE LATEST TURNS ONLY, when the record handed those: said as from when, and of how many. */
  const part = first !== undefined && first.n > 1;
  const head = first ? `${part ? 'From' : 'Started'} ${at(first.at)}. ` : '';
  const body = `${messagesSaid(asks)} from you in ${pl(c.turns.length, 'turn')}${part ? ` of ${num(c.total)}` : ''}.`;
  /* NOTHING TO COUNT IS SAID AS NOTHING, not as "0 messages in 0 turns". */
  if (c.turns.length === 0)
    return c.thin
      ? 'Nothing you sent from BrainDog to this session yet. This BrainDog does not keep whole conversations yet, so what was typed in its own window is not here.'
      : 'Nothing is kept for this session yet. Its asks and answers show here as they come.';
  return c.thin
    ? `${head}${body} Only what you sent from BrainDog is here: this BrainDog does not keep conversations yet.`
    : `${head}${body} Your words are shown as you typed them; answers show their first lines.`;
}

/** "Ask 3 of 12", or "Ask" before the reader has moved. */
export const positionSaid = (at: number, of: number): string => (of === 0 ? 'Ask' : `Ask ${num(at + 1)} of ${num(of)}`);

/** The index of the next or previous ask from where the reader is, kept inside the list. */
export const stepTo = (at: number, by: -1 | 1, of: number): number => Math.min(Math.max(0, at + by), Math.max(0, of - 1));

/* ── the sheet ──────────────────────────────────────────────────────────── */

/** The Size section's rows, leaving out what the record did not count. */
export function sizeRows(s: Session, turns: readonly Turn[], model: string | null, at: (iso: string) => string): [string, string][] {
  const rows: [string, string][] = [];
  if (s.asks !== null) rows.push(['Messages from you', num(s.asks)]);
  if (s.steps !== null) rows.push(['Steps', num(s.steps)]);
  if (s.tokens !== null && s.tokens > 0) rows.push(['Tokens written', `about ${s.tokens >= 1_000_000 ? `${(s.tokens / 1_000_000).toFixed(1).replace(/\.0$/u, '')}M` : `${String(Math.round(s.tokens / 1000))}k`}`]);
  if (s.compactions !== null) rows.push(['Context summarised', s.compactions > 0 ? `${s.compactions === 1 ? 'once' : s.compactions === 2 ? 'twice' : `${num(s.compactions)} times`}, nothing lost here` : 'not yet']);
  if (model) rows.push(['Model', model]);
  if (turns[0]) rows.push(['Started', at(turns[0].at)]);
  return rows;
}

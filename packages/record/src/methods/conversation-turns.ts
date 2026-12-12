/**
 * A session's kept lines read as a conversation (agents rewrite, conversations): its turns, its state in one plain word,
 * its sheet and its lane on the day. Pure: `methods/conversation.ts` reads the lines, the run and the instructions, and
 * this says what they add up to, so a test reads it with no record.
 *
 * A TURN IS ONE ASK OF HIS AND WHAT CAME OF IT: the agent's steps in a few groups, its builders, the cards it left (a
 * deploy, a draft, a page, a picture, a question), the marks between (context summarised, a handover, a gap) and its
 * answer. Asks he sent before an answer came fold into the turn as `more`.
 *
 * THE STATE IS WORKED OUT HERE AND NOWHERE ELSE, from the lines and the run's own clock (`liveStateOf`), in the order a
 * person needs it: it needs you (a question or a permission waits), it is working, it is done and left something to
 * check that he has not marked checked, it answered, it went quiet mid-turn, it was stopped, it ended.
 */

import type { ConvoLine, KeptLine, LiveState, StepGroup } from '@braindog/kernel';
import type { Json } from '@braindog/kernel';

/* ── what the contract names ─────────────────────────────────────────────── */

export const SESSION_STATES = ['needs_you', 'working', 'ready', 'check', 'silent', 'stopped', 'ended'] as const;
export type SessionState = (typeof SESSION_STATES)[number];

export type Who = { run: string | null; name: string };
export type Relay = {
  id: string;
  from: Who;
  to: Who | null;
  kind: 'handover' | 'told' | 'read';
  at: string;
  text: string;
  delivered: string | null;
  read: string | null;
  answered: string | null;
  /** His message to a session that was not there: "Started it again", "Held until the MacBook wakes" (`restart.ts`). */
  restart?: { state: 'starting' | 'held' | 'started' | 'failed'; at: string | null; text: string };
  /** WHILE A CHECK-IN AGENT HOLDS IT: when it goes back to waiting if nobody answers (Claude Duet's build). */
  lease_until?: string | null;
  /** Passed on by its handle and not taken yet, with the note it was passed with. */
  passable?: boolean;
  pass_note?: string | null;
  /** Told, taken, passed, answered, let go, oldest first (`trailOf` in `instructions.ts`). */
  trail?: import('./instructions.ts').TrailSaid[];
};
export type Asking = { id: string | null; q: string; effect: string | null; options: { label: string; value: string }[] };
export type Project = { id: string; name: string; mark: string | null; hue: number | null };
export type Session = {
  run: string;
  name: string | null;
  /** Ended, and his message starts it again on its machine (`restart.ts`): a Claude Code session that says where it ran. */
  resumes?: boolean;
  project: Project | null;
  state: SessionState;
  word: string;
  now: string;
  lastAsk: { at: string; text: string } | null;
  model: string | null;
  asks: number;
  steps: number;
  builders: number;
  tokens: number | null;
  compactions: number;
  lastAt: string | null;
  where: { host: string | null; cwd: string | null };
  asking: Asking | null;
  /** What its last answered turn left him to check, oldest first: a deploy, a draft, a page. */
  left: Left[];
  /** His "Mark checked", as the time of the newest thing it covered (`conversationCheck`); one left after it waits. */
  checked: string | null;
  /**
   * ITS KIND AND HOW A WORD REACHES IT (Claude Duet's build): `next_check` for an agent that checks in on its own, with
   * when it is expected next, its checks today and its learned cadence; and the handle a pass-on started it with.
   */
  agent?: string | null;
  reach?: 'hooks' | 'next_call' | 'next_check';
  next_check_at?: string | null;
  last_check_at?: string | null;
  checks_today?: number;
  quiet_checks_today?: number;
  cadence_min?: number;
  started_with?: string;
  started_by?: string;
  started_at?: string;
};
export type Card =
  | { kind: 'shot'; sha: string | null; caption: string; at: string }
  | { kind: 'deploy'; what: string; at: string; ok: boolean }
  | { kind: 'page'; slug: string | null; title: string; type: string | null; version: number | null; at: string }
  | { kind: 'draft'; where: string; to: string | null; at: string }
  | { kind: 'asks'; id: string | null; q: string; at: string }
  | { kind: 'relay'; relay: Relay; at: string };
/** A card a turn leaves him to check. */
export type Left = Extract<Card, { kind: 'deploy' | 'draft' | 'page' }>;
export type Marker = { kind: 'compact' | 'handover' | 'gap' | 'model' | 'error' | 'end'; at: string; text: string };
export type Group = { key: StepGroup; label: string; count: number; failed: number; items: string[]; more: number };
export type Builder = { id: string | null; name: string; at: string; mins: number; steps: number; tokens: number | null; report: string | null; state: 'running' | 'done' | 'failed' };
export type Turn = {
  n: number;
  at: string;
  ask: { text: string; at: string; images: { sha: string; mime: string }[]; pictures: number } | null;
  more: { text: string; at: string }[];
  work: { mins: number; steps: number; files: number; failed: number; groups: Group[]; builders: Builder[] };
  answer: { at: string; text: string } | null;
  cards: Card[];
  markers: Marker[];
};
/** A task the session is on, as its sheet names it. */
export type SheetTask = { id: string; title: string | null; state: string | null };

export type Sheet = {
  now: string;
  waits: string | null;
  plan: { text: string; done: boolean }[];
  changed: string[];
  pages: { slug: string | null; title: string; kind: string | null; version: number | null }[];
  tasks: SheetTask[];
  builders: { name: string; steps: number; mins: number; state: Builder['state'] }[];
  relay: Relay[];
  size: { tokens: number | null; compactions: number };
};
export type Lane = { run: string; spans: [string, string, 'working' | 'idle'][]; asks: string[]; compactions: string[]; handovers: string[] };

/** Each group's word, in the order a turn lists them. */
export const GROUP_LABELS: Readonly<Record<StepGroup, string>> = {
  read: 'Read',
  search: 'Searched',
  web: 'Looked up',
  edit: 'Edited',
  run: 'Ran',
  browser: 'Browser',
  slack: 'Slack',
  record: 'Record',
  page: 'Pages',
  build: 'Builders',
  msg: 'Messages',
  dep: 'Shipped',
  rep: 'Reports',
  other: 'Other',
};
const GROUP_ORDER = Object.keys(GROUP_LABELS) as StepGroup[];

/** How long a turn may go with no line before it reads as gone quiet rather than working. */
export const QUIET_MS = 10 * 60_000;
/** The most labels a group names; the rest are counted in `more`. */
export const GROUP_ITEMS = 6;

/* ── reading a line ──────────────────────────────────────────────────────── */

const str = (b: Record<string, Json>, k: string): string | null => (typeof b[k] === 'string' && (b[k] as string) !== '' ? (b[k] as string) : null);
const num = (b: Record<string, Json>, k: string): number | null => (typeof b[k] === 'number' ? (b[k] as number) : null);
const mins = (from: string, to: string): number => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
const firstLine = (text: string, most = 140): string => {
  const line = text.split('\n').find((l) => l.trim() !== '')?.trim() ?? '';
  return [...line].length > most ? `${[...line].slice(0, most - 1).join('')}…` : line;
};

/** A card a step left, with the step's time and result. */
function cardOf(body: Record<string, Json>, at: string, ok: boolean): Card | null {
  const c = body.card;
  if (typeof c !== 'object' || c === null || Array.isArray(c)) return null;
  const card = c as Record<string, Json>;
  switch (card.kind) {
    case 'shot':
      return { kind: 'shot', sha: null, caption: str(card, 'caption') ?? 'A picture', at };
    case 'deploy':
      return { kind: 'deploy', what: str(card, 'what') ?? 'A deploy', at, ok };
    case 'page':
      return { kind: 'page', slug: str(card, 'slug'), title: str(card, 'title') ?? 'A page', type: str(card, 'type'), version: num(card, 'version'), at };
    case 'draft':
      return { kind: 'draft', where: str(card, 'where') ?? 'A draft', to: str(card, 'to'), at };
    case 'asks':
      return { kind: 'asks', id: str(card, 'id'), q: str(card, 'q') ?? 'A question', at };
    default:
      return null;
  }
}

/* ── turns ───────────────────────────────────────────────────────────────── */

type Working = Turn & { labels: Map<StepGroup, string[]>; fileSet: Set<string>; byAgent: Map<string, Builder>; firstStep: string | null; lastAt: string };

const emptyTurn = (n: number, at: string): Working => ({
  n,
  at,
  ask: null,
  more: [],
  work: { mins: 0, steps: 0, files: 0, failed: 0, groups: [], builders: [] },
  answer: null,
  cards: [],
  markers: [],
  labels: new Map(),
  fileSet: new Set(),
  byAgent: new Map(),
  firstStep: null,
  lastAt: at,
});

/**
 * The turns of a conversation, oldest first, each numbered from 1; a turn before his first ask (a session that began
 * at work, or a resumed one) has `ask: null`. `relays` fall into the turn whose time they fall in, as relay cards, and a
 * handover as a marker too. `earlier` says lines before these were not read (a long conversation), which the first turn
 * says as a gap.
 */
export function turnsOf(lines: readonly KeptLine[], relays: readonly Relay[] = [], earlier = false): Turn[] {
  const turns: Working[] = [];
  let cur: Working | null = null;
  const open = (at: string): Working => {
    cur = emptyTurn(turns.length + 1, at);
    turns.push(cur);
    return cur;
  };
  const here = (at: string): Working => cur ?? open(at);
  const builderOf = (t: Working, id: string | null, name: string, at: string): Builder => {
    const known = id === null ? undefined : t.byAgent.get(id);
    if (known) return known;
    for (const other of turns) {
      const b = id === null ? undefined : other.byAgent.get(id);
      if (b) return b;
    }
    const b: Builder = { id, name, at, mins: 0, steps: 0, tokens: null, report: null, state: 'running' };
    t.work.builders.push(b);
    if (id !== null) t.byAgent.set(id, b);
    return b;
  };
  let first = true;
  for (const l of lines) {
    const b = l.body;
    if (first && earlier) here(l.at).markers.push({ kind: 'gap', at: l.at, text: 'Earlier lines are not shown.' });
    if (first && l.kind === 'start' && b.src === 'resume' && !earlier) here(l.at).markers.push({ kind: 'gap', at: l.at, text: 'Resumed: what came before was not kept.' });
    first = false;
    switch (l.kind) {
      case 'ask': {
        const text = str(b, 'text') ?? '';
        const pictures = num(b, 'pics') ?? 0;
        const c = cur as Working | null;
        if (c !== null && c.ask !== null && c.answer === null) c.more.push({ text, at: l.at });
        else if (c !== null && c.ask === null && c.answer === null && c.work.steps === 0 && c.work.builders.length === 0)
          c.ask = { text, at: l.at, images: [], pictures };
        else open(l.at).ask = { text, at: l.at, images: [], pictures };
        break;
      }
      case 'step': {
        const t = here(l.at);
        const agent = str(b, 'a');
        const ok = b.ok !== false;
        if (agent !== null) {
          /* A STEP INSIDE A BUILDER IS THE BUILDER'S, counted on it and never on the turn's own steps. */
          const owner = builderOf(t, agent, 'Builder', l.at);
          owner.steps++;
          break;
        }
        const g = (typeof b.g === 'string' && b.g in GROUP_LABELS ? b.g : 'other') as StepGroup;
        t.work.steps++;
        if (!ok) t.work.failed++;
        t.firstStep ??= l.at;
        const label = str(b, 'label') ?? str(b, 'tool') ?? 'A step';
        const seen = t.labels.get(g) ?? [];
        seen.push(ok ? label : `${label} (failed)`);
        t.labels.set(g, seen);
        const counted = t.work.groups.find((x) => x.key === g);
        if (counted) {
          counted.count++;
          if (!ok) counted.failed++;
        } else t.work.groups.push({ key: g, label: GROUP_LABELS[g], count: 1, failed: ok ? 0 : 1, items: [], more: 0 });
        const file = str(b, 'file');
        if (file !== null && g === 'edit') t.fileSet.add(file);
        /* A BUILDER AS ITS LEAD SAW IT FINISH: the Agent tool's own counts, matched to the builder by its id. */
        if (g === 'build') {
          const done = builderOf(t, str(b, 'ba'), str(b, 'bname') ?? label.replace(/^Builder:\s*/u, ''), l.at);
          done.state = ok ? 'done' : 'failed';
          done.steps = Math.max(done.steps, num(b, 'bsteps') ?? 0);
          done.tokens = num(b, 'btok') ?? done.tokens;
          const ms = num(b, 'bms');
          done.mins = ms !== null ? Math.round(ms / 60_000) : mins(done.at, l.at);
        }
        const card = cardOf(b, l.at, ok);
        if (card) t.cards.push(card);
        t.lastAt = l.at;
        break;
      }
      case 'bstart': {
        const t = here(l.at);
        const bd = builderOf(t, str(b, 'a'), str(b, 'name') ?? 'Builder', l.at);
        bd.name = str(b, 'name') ?? bd.name;
        bd.at = l.at;
        break;
      }
      case 'bend': {
        const t = here(l.at);
        const bd = builderOf(t, str(b, 'a'), str(b, 'name') ?? 'Builder', l.at);
        if (bd.state === 'running') bd.state = 'done';
        bd.report = str(b, 'report') ?? bd.report;
        if (bd.mins === 0) bd.mins = mins(bd.at, l.at);
        break;
      }
      case 'doing': {
        const q = str(b, 'q');
        if (q !== null) here(l.at).cards.push({ kind: 'asks', id: null, q, at: l.at });
        break;
      }
      case 'answer': {
        const t = here(l.at);
        t.answer = { at: l.at, text: str(b, 'text') ?? '' };
        t.lastAt = l.at;
        break;
      }
      case 'compact':
        if (b.phase !== 'post') here(l.at).markers.push({ kind: 'compact', at: l.at, text: b.trigger === 'auto' ? 'Context summarised to make room.' : 'Context summarised.' });
        break;
      case 'gap':
        here(l.at).markers.push({ kind: 'gap', at: l.at, text: 'Some of this conversation was not kept.' });
        break;
      case 'model': {
        const to = str(b, 'to');
        if (to !== null) here(l.at).markers.push({ kind: 'model', at: l.at, text: `Model changed to ${to}.` });
        break;
      }
      case 'fail':
        here(l.at).markers.push({ kind: 'error', at: l.at, text: str(b, 'text') ?? 'The turn stopped on an error.' });
        break;
      case 'end':
        if (cur !== null) (cur as Working).markers.push({ kind: 'end', at: l.at, text: 'The session ended.' });
        break;
      default:
        break;
    }
  }
  /* WHAT HE SENT AND WHAT WAS HANDED OVER, each in the turn its time falls in. */
  for (const r of relays) {
    const t = [...turns].reverse().find((x) => x.at <= r.at) ?? turns[0];
    if (t === undefined) continue;
    t.cards.push({ kind: 'relay', relay: r, at: r.at });
    if (r.kind === 'handover') t.markers.push({ kind: 'handover', at: r.at, text: r.text === '' ? 'Handed over.' : `Handed over: ${firstLine(r.text, 120)}` });
  }
  return turns.map((t, i) => {
    const end = t.answer?.at ?? (turns[i + 1]?.at ?? t.lastAt);
    const groups = GROUP_ORDER.flatMap((key) => {
      const g = t.work.groups.find((x) => x.key === key);
      if (!g) return [];
      const distinct = [...new Set(t.labels.get(key) ?? [])];
      return [{ ...g, items: distinct.slice(0, GROUP_ITEMS), more: Math.max(0, distinct.length - GROUP_ITEMS) }];
    });
    return {
      n: t.n,
      at: t.at,
      ask: t.ask,
      more: t.more,
      work: { ...t.work, mins: mins(t.ask?.at ?? t.firstStep ?? t.at, end), files: t.fileSet.size, groups, builders: t.work.builders.map((b) => ({ ...b })) },
      answer: t.answer,
      cards: t.cards.sort((a, z) => a.at.localeCompare(z.at)),
      markers: t.markers.sort((a, z) => a.at.localeCompare(z.at)),
    };
  });
}

/* ── the state ───────────────────────────────────────────────────────────── */

/** What the run's own row says, as `sessionOf` reads it. */
export type RunFacts = {
  run: string;
  name: string | null;
  project: Project | null;
  host: string | null;
  cwd: string | null;
  live: LiveState;
  closed: boolean;
  stopped: 'stop' | 'pause' | null;
  heard: string | null;
  /** The newest question of the record's that this run asked and that still waits, by its id and words. */
  asked: { id: string; q: string } | null;
  /** His "Mark checked" on this run, as the time of the newest thing it covered; absent or `null` for none. */
  checked?: string | null;
};

/** What the last turn left him to check, once it answered: its deploys, drafts and pages, oldest first. */
export const leftOf = (turns: readonly Turn[]): Left[] => {
  const last = turns.at(-1);
  return last === undefined || last.answer === null ? [] : last.cards.filter((c): c is Left => c.kind === 'deploy' || c.kind === 'draft' || c.kind === 'page');
};

/** Those still waiting on him: left after the newest he marked checked. */
export const waitingOf = (left: readonly Left[], checked: string | null): Left[] => (checked === null ? [...left] : left.filter((c) => c.at > checked));

/** The kinds that are the agent at work, which move "last heard" and close a question waiting before them. */
const AT_WORK = new Set<ConvoLine['kind']>(['step', 'bstart', 'bend', 'answer', 'ask', 'compact', 'start']);

/**
 * A session as the board and the conversation head say it: its state, the word for it, the line for now, its sizes. From
 * every line of the session (`lines`, oldest first) and its turns, at `now`.
 */
export function sessionOf(facts: RunFacts, lines: readonly KeptLine[], turns: readonly Turn[], nowMs: number): Session {
  let asks = 0;
  let steps = 0;
  let compactions = 0;
  let tokens: number | null = null;
  let model: string | null = null;
  let lastAsk: { at: string; text: string } | null = null;
  let lastAnswer: string | null = null;
  let lastWork: string | null = null;
  let doing: { at: string; label: string; q: string | null; opts: string[] } | null = null;
  let waiting: { at: string; q: string } | null = null;
  let failed: { at: string; text: string } | null = null;
  let ended = false;
  const running = new Map<string, string>();
  for (const l of lines) {
    const b = l.body;
    if (AT_WORK.has(l.kind)) {
      lastWork = l.at;
      if (waiting !== null && waiting.at <= l.at && l.kind !== 'start') waiting = null;
      if (doing !== null && l.kind === 'step' && str(b, 'a') === null) doing = null;
    }
    switch (l.kind) {
      case 'start':
        model = str(b, 'model') ?? model;
        ended = false;
        break;
      case 'model':
        model = str(b, 'to') ?? model;
        break;
      case 'ask':
        asks++;
        lastAsk = { at: l.at, text: str(b, 'text') ?? '' };
        failed = null;
        break;
      case 'step':
        if (str(b, 'a') === null) steps++;
        if (num(b, 'btok') !== null) tokens = (tokens ?? 0) + (num(b, 'btok') ?? 0);
        if (str(b, 'ba') !== null) running.delete(str(b, 'ba')!);
        break;
      case 'bstart':
        if (str(b, 'a') !== null) running.set(str(b, 'a')!, str(b, 'name') ?? 'Builder');
        break;
      case 'bend':
        if (str(b, 'a') !== null) running.delete(str(b, 'a')!);
        break;
      case 'answer':
        lastAnswer = l.at;
        running.clear();
        break;
      case 'compact':
        if (b.phase !== 'post') compactions++;
        break;
      case 'doing': {
        const q = str(b, 'q');
        const opts = Array.isArray(b.opts) ? b.opts.filter((o): o is string => typeof o === 'string') : [];
        doing = { at: l.at, label: str(b, 'label') ?? 'Working', q, opts };
        if (q !== null) waiting = { at: l.at, q };
        lastWork = l.at;
        break;
      }
      case 'permit':
        waiting = { at: l.at, q: `Wants your permission: ${str(b, 'label') ?? str(b, 'tool') ?? 'a tool'}` };
        break;
      case 'notice': {
        const type = str(b, 'type');
        if (type === 'permission_prompt' || type === 'elicitation_dialog') waiting = { at: l.at, q: str(b, 'text') ?? 'Wants your answer.' };
        break;
      }
      case 'fail':
        failed = { at: l.at, text: str(b, 'text') ?? 'It stopped on an error.' };
        break;
      case 'end':
        ended = true;
        break;
      default:
        break;
    }
  }
  const lastAt = [lines.at(-1)?.at ?? null, facts.heard].filter((x): x is string => x !== null).sort().at(-1) ?? null;
  const openTurn = lastAsk !== null && (lastAnswer === null || lastAnswer < lastAsk.at);
  const last = turns.at(-1);
  const left = leftOf(turns);
  /* MARKED CHECKED, A THING IS DONE WITH; one it leaves after his mark waits on him again. */
  const checked = facts.checked ?? null;
  const waits = waitingOf(left, checked);
  const page = left.find((c): c is Extract<Card, { kind: 'page' }> => c.kind === 'page');
  const asking: Asking | null =
    facts.asked !== null
      ? { id: facts.asked.id, q: facts.asked.q, effect: null, options: [] }
      : waiting !== null
        ? { id: null, q: waiting.q, effect: null, options: doing !== null && doing.q === waiting.q ? doing.opts.map((o) => ({ label: o, value: o })) : [] }
        : null;

  let state: SessionState;
  let word: string;
  let now: string;
  const quietMs = lastWork === null ? Infinity : nowMs - Date.parse(lastWork);
  const liveNow = facts.live === 'working' || facts.live === 'thinking';
  if (facts.closed || ended || facts.live === 'ended') {
    state = 'ended';
    word = 'Ended';
    now = last?.answer ? firstLine(last.answer.text) : 'The session ended.';
  } else if (asking !== null) {
    state = 'needs_you';
    word = 'Needs you';
    now = firstLine(asking.q);
  } else if (facts.stopped !== null) {
    state = 'stopped';
    word = facts.stopped === 'pause' ? 'Paused' : 'Stopped';
    now = facts.stopped === 'pause' ? 'You paused it.' : 'You stopped it.';
  } else if (failed !== null && openTurn) {
    state = 'stopped';
    word = 'Stopped';
    now = firstLine(failed.text);
  } else if (lines.length === 0) {
    /* NO LINES KEPT (an older command line, or his switch off): the run's own clock says what it can. */
    state = liveNow ? 'working' : facts.live === 'gone' ? 'silent' : 'ready';
    word = state === 'working' ? 'Working' : state === 'silent' ? 'Gone quiet' : 'Waiting';
    now = state === 'working' ? 'At work.' : state === 'silent' ? 'Not heard from lately.' : 'Waiting for you.';
  } else if (openTurn) {
    const builders = running.size;
    if (quietMs <= QUIET_MS || builders > 0 || (liveNow && facts.live === 'working')) {
      state = 'working';
      word = 'Working';
      now = builders > 1 ? `${String(builders)} builders at work.` : builders === 1 ? `${[...running.values()][0]} at work.` : doing !== null ? doing.label : 'At work.';
    } else {
      state = 'silent';
      word = 'Gone quiet';
      now = `Quiet for ${String(Math.round(quietMs / 60_000))} min.`;
    }
  } else if (waits.length > 0) {
    state = 'check';
    word = 'Done, check it';
    const c = waits[0]!;
    now =
      c.kind === 'deploy'
        ? `Shipped ${c.what}.`
        : c.kind === 'draft'
          ? `Left a draft in ${c.where}${c.to ? ` to ${c.to}` : ''}.`
          : c.kind === 'page'
            ? `Made ${c.title}.`
            : 'Left something to check.';
  } else {
    state = 'ready';
    word = page ? `${page.type ? page.type[0]!.toUpperCase() + page.type.slice(1) : 'Page'} ready` : 'Ready';
    now = last?.answer ? firstLine(last.answer.text) : 'Waiting for you.';
  }
  return {
    run: facts.run,
    name: facts.name,
    project: facts.project,
    state,
    word,
    now,
    lastAsk: lastAsk === null ? null : { at: lastAsk.at, text: firstLine(lastAsk.text, 200) },
    model,
    asks,
    steps,
    builders: turns.reduce((n, t) => n + t.work.builders.length, 0),
    tokens,
    compactions,
    lastAt,
    where: { host: facts.host, cwd: facts.cwd },
    asking,
    left,
    checked,
  };
}

/** Where a state stands on the board: what needs him first, then what works, then what is done. */
export const STATE_ORDER: Readonly<Record<SessionState, number>> = { needs_you: 0, working: 1, check: 2, ready: 3, silent: 4, stopped: 5, ended: 6 };

/* ── the sheet and the lane ──────────────────────────────────────────────── */

/** The sheet beside a conversation: what it is doing, waits on, plans, changed, made and holds, and its size. */
export function sheetOf(session: Session, lines: readonly KeptLine[], turns: readonly Turn[], relays: readonly Relay[], tasks: SheetTask[]): Sheet {
  let plan: { id: string | null; text: string; done: boolean }[] = [];
  const changed: string[] = [];
  for (const l of lines) {
    const b = l.body;
    if (l.kind === 'plan') {
      if (Array.isArray(b.items))
        plan = b.items.flatMap((i) =>
          typeof i === 'object' && i !== null && !Array.isArray(i) && typeof (i as Record<string, Json>).text === 'string'
            ? [{ id: null, text: (i as Record<string, Json>).text as string, done: (i as Record<string, Json>).done === true }]
            : [],
        );
      else if (b.op === 'add' && typeof b.text === 'string') plan.push({ id: str(b, 'id'), text: b.text, done: false });
      else if (b.op === 'done') plan = plan.map((p) => (p.id !== null && p.id === str(b, 'id') ? { ...p, done: true } : p));
    }
    if (l.kind === 'step' && b.g === 'edit' && str(b, 'a') === null) {
      const f = str(b, 'file');
      if (f !== null && !changed.includes(f)) changed.push(f);
    }
  }
  const pages = new Map<string, Sheet['pages'][number]>();
  for (const t of turns)
    for (const c of t.cards) if (c.kind === 'page') pages.set(c.slug ?? c.title, { slug: c.slug, title: c.title, kind: c.type, version: c.version });
  return {
    now: session.now,
    waits: session.asking?.q ?? null,
    plan: plan.map(({ text, done }) => ({ text, done })),
    changed: changed.slice(-40),
    pages: [...pages.values()],
    tasks,
    builders: turns.flatMap((t) => t.work.builders.map((b) => ({ name: b.name, steps: b.steps, mins: b.mins, state: b.state }))),
    relay: [...relays],
    size: { tokens: session.tokens, compactions: session.compactions },
  };
}

/**
 * A session's lane on the day from `since`: working from each ask to its answer (or its last line while it is still
 * open), idle between, each span clipped to the day; and when he asked, when context was summarised, when it handed over.
 */
export function laneOf(run: string, turns: readonly Turn[], lines: readonly KeptLine[], relays: readonly Relay[], since: string, nowIso: string): Lane {
  const spans: [string, string, 'working' | 'idle'][] = [];
  const lastAt = lines.at(-1)?.at ?? nowIso;
  const clip = (from: string, to: string, kind: 'working' | 'idle') => {
    const a = from < since ? since : from;
    if (to > a) spans.push([a, to, kind]);
  };
  turns.forEach((t, i) => {
    const start = t.ask?.at ?? t.at;
    const done = t.answer?.at ?? (turns[i + 1]?.at ?? (t === turns.at(-1) ? lastAt : start));
    clip(start, done, 'working');
    const next = turns[i + 1];
    if (next !== undefined && next.at > done) clip(done, next.at, 'idle');
  });
  return {
    run,
    spans,
    asks: lines.filter((l) => l.kind === 'ask' && l.at >= since).map((l) => l.at),
    compactions: lines.filter((l) => l.kind === 'compact' && l.body.phase !== 'post' && l.at >= since).map((l) => l.at),
    handovers: relays.filter((r) => r.kind === 'handover' && r.at >= since).map((r) => r.at),
  };
}

/** The local midnight before `nowMs` in `tz`, as an instant: the first quarter hour whose local day is today's. */
export function dayStart(nowMs: number, tz: string): string {
  let zone = tz;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: zone });
  } catch {
    zone = 'UTC';
  }
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = fmt.format(new Date(nowMs));
  let at = Math.floor(nowMs / 900_000) * 900_000;
  for (let i = 0; i < 100 && fmt.format(new Date(at - 900_000)) === today; i++) at -= 900_000;
  return new Date(at).toISOString();
}

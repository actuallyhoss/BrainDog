/**
 * THE CONVERSATIONS CONTRACT, AS THE APP READS IT (the rewrite of 2 Dec, BUILD.md "Contract: conversations"). The record
 * answers `agentsBoard()` and `conversation({ run })` to the owner alone; this file holds their shapes and reads an
 * answer into them, field by field, so a shape that moved a little draws what it still holds and never throws.
 *
 * AND THE SAME SHAPES FROM TODAY'S READS (`boardFromToday`, `conversationFromToday`): a record that does not answer the
 * two methods yet still has who is open now (`presence`) and what he told agents (`instructionList`), so the board and a
 * conversation are drawn from those, thinner and saying so (`thin`), rather than not at all.
 *
 * PURE, so `node --test` reads every line of it (`convo-shape.test.ts`). The calls are `$lib/record/conversation-live.ts`.
 */

import { isAtWork, isSilent, type LiveRun, type Project, type Thread } from '../record/instruct.ts';
import { machineSaid } from '../record/machine-name.ts';
import { asksYesNo, lastQuestion, nowOf, oneLine, threadState, threadsOf } from './threads.ts';
import { plainLine } from './plain-line.ts';

/* ── the contract ───────────────────────────────────────────────────────── */

export type SessionState = 'needs_you' | 'working' | 'ready' | 'check' | 'silent' | 'stopped' | 'ended';

export const SESSION_STATES: readonly SessionState[] = ['needs_you', 'working', 'ready', 'check', 'silent', 'stopped', 'ended'];

/** The project a session works on, by its handle (`things#1`), with its mark and hue for the well. */
export type ProjectRef = { id: string; name: string; mark: string | null; hue: number | null };

/**
 * A question the session asked him that still waits, with what each answer does. `id` says where the answer goes: a
 * thread's instruction (`IN4`), a question in Decide (`SG2`), or `''` for one the session asked in its own window, which
 * is answered by telling the session.
 */
export type Asking = { id: string; q: string; effect: string; options: { label: string; value: string }[] };

export type Session = {
  run: string;
  name: string;
  project: ProjectRef | null;
  state: SessionState;
  /** The state in his words, worked out by the record ("Recap ready", "Silent for 14 min"). */
  word: string;
  /** What it is doing now, one line. */
  now: string;
  lastAsk: { at: string; text: string } | null;
  model: string | null;
  asks: number | null;
  steps: number | null;
  builders: number | null;
  tokens: number | null;
  compactions: number | null;
  lastAt: string | null;
  where: { host: string | null; cwd: string | null };
  asking: Asking | null;
  /** Ended, and a message starts it again on its machine, or waits there until that machine wakes. */
  resumes?: boolean;
  /** What its last answered turn left him to check, oldest first: a deploy, a draft, a page. */
  left?: Left[];
  /** His Mark checked, as the time of the newest thing it covered; one left after it waits on him. */
  checked?: string | null;
} & DuetFacts;

/** How a session hears him: hooks within seconds, at its next BrainDog call, or at its next check (Claude Duet). */
export type Reach = 'hooks' | 'next_call' | 'next_check';
const REACHES: readonly Reach[] = ['hooks', 'next_call', 'next_check'];

/**
 * WHAT THE DUET BUILD ADDS TO A SESSION (12 Dec, `contract.md` §2; `lib/agents/duet.ts` says it): its kind of agent and
 * how it hears him; for one reached at its next check (Claude Duet), when that is, when its newest check began, how
 * many it made today and how many found nothing, and its cadence; and for a session started by a pass-on, the
 * instruction it was started with, who passed it on and when it took it. Each is absent where the record does not say
 * it, and nothing is drawn of it.
 */
export type DuetFacts = {
  agent?: string | null;
  reach?: Reach | null;
  nextCheckAt?: string | null;
  lastCheckAt?: string | null;
  checksToday?: number | null;
  quietChecksToday?: number | null;
  cadenceMin?: number | null;
  startedWith?: string | null;
  startedBy?: string | null;
  startedAt?: string | null;
};

/** The Duet facts of one session as the record answered it, by the contract's names, only the ones it said. */
export function duetFactsOf(o: Record<string, unknown>): DuetFacts {
  const out: DuetFacts = {};
  const agent = text(o.agent);
  if (agent !== null) out.agent = agent;
  const reach = text(o.reach);
  if (REACHES.includes(reach as Reach)) out.reach = reach as Reach;
  const at = (k: 'nextCheckAt' | 'lastCheckAt' | 'startedAt', v: unknown): void => {
    const x = iso(v);
    if (x !== null) out[k] = x;
  };
  const n = (k: 'checksToday' | 'quietChecksToday' | 'cadenceMin', v: unknown): void => {
    const x = count(v);
    if (x !== null) out[k] = x;
  };
  const t = (k: 'startedWith' | 'startedBy', v: unknown): void => {
    const x = text(v);
    if (x !== null) out[k] = x;
  };
  at('nextCheckAt', o.next_check_at);
  at('lastCheckAt', o.last_check_at);
  at('startedAt', o.started_at);
  n('checksToday', o.checks_today);
  n('quietChecksToday', o.quiet_checks_today);
  n('cadenceMin', o.cadence_min);
  t('startedWith', o.started_with);
  t('startedBy', o.started_by);
  return out;
}

/** A thing a turn left him to check, with its time. */
export type Left =
  | { kind: 'deploy'; what: string; ok: boolean; at: string }
  | { kind: 'draft'; where: string; to: string; at: string }
  | { kind: 'page'; title: string; slug: string | null; pageKind: string; at: string };

export type Span = [from: string, to: string, kind: 'working' | 'idle'];
export type Lane = { run: string; spans: Span[]; asks: string[]; compactions: string[]; handovers: string[] };

export type RelayKind = 'handover' | 'told' | 'read';
/**
 * A word between sessions (`told`), a handover, one session reading another, or what he told a session from BrainDog
 * (`from.run` null, said "You"). `delivered`, `read` and `answered` are times, else null; the record never says `read`
 * unless the agent's own take marks it seen, so a message is mostly Sent, Delivered, Answered.
 */
export type Relay = {
  id: string;
  from: { run: string | null; name: string };
  to: { run: string; name: string } | null;
  kind: RelayKind;
  at: string;
  text: string;
  delivered: string | null;
  read: string | null;
  answered: string | null;
  /** His message to a session that was not there: started again, being started, held for its machine, or not. */
  restart?: Restart | null;
};

/** How his message to a closed session, or one on a machine asleep, stands: "Held until the MacBook wakes". */
export type Restart = { state: 'starting' | 'held' | 'started' | 'failed'; at: string | null; text: string };
const RESTART_STATES: readonly Restart['state'][] = ['starting', 'held', 'started', 'failed'];

/** The words a restart is said in, with its time when it was started: "Started it again 14:02". */
export const restartSaid = (r: Restart, clockOf: (iso: string) => string): string => (r.state === 'started' && r.at !== null ? `${r.text} ${clockOf(r.at)}` : r.text);

export type Today = {
  since: string | null;
  asks: number | null;
  steps: number | null;
  sessions: number | null;
  builders: number | null;
  tokens: number | null;
  /** Claude Duet's checks since 00:00, where the record holds a Duet session (the Duet build); absent before. */
  checks?: number | null;
};

export type Board = {
  today: Today;
  sessions: Session[];
  lanes: Lane[];
  relay: Relay[];
  /** Drawn from today's reads, not the record's own board: no steps, sizes, lanes or relay. */
  thin: boolean;
};

/** What a turn left. A screenshot the record kept no file for (`sha` null) is its caption alone; a page with no slug opens nowhere. */
export type Card =
  | { kind: 'shot'; sha: string | null; caption: string }
  | { kind: 'deploy'; what: string; at: string | null; ok: boolean }
  | { kind: 'page'; slug: string | null; title: string; pageKind: string; version: number | null }
  | { kind: 'draft'; where: string; to: string }
  | { kind: 'asks'; id: string; q: string }
  | { kind: 'relay'; relay: Relay };

export type MarkerKind = 'compact' | 'handover' | 'gap' | 'model' | 'error' | 'end';
export type Marker = { kind: MarkerKind; at: string | null; text: string };

export type BuilderState = 'running' | 'done' | 'failed';
export type Builder = { name: string; at: string | null; mins: number | null; steps: number | null; report: string | null; state: BuilderState | null };
/** One kind of step in a turn's work: the record's key for it, its label, how many and how many failed, and a few by name. */
export type StepGroup = { key: string | null; label: string; count: number; failed: number; items: string[]; more: number };

export type Turn = {
  n: number;
  at: string;
  /**
   * His ask, or `null` for a turn before his first one (a session that began at work, or a resumed one). `pictures` is
   * how many he sent with it; `images` the ones the record kept a file for.
   */
  ask: { text: string; at: string; images: { sha: string; mime: string }[]; pictures: number } | null;
  more: { text: string; at: string }[];
  work: { mins: number | null; steps: number; files: number; failed: number; groups: StepGroup[]; builders: Builder[] } | null;
  answer: { at: string; text: string } | null;
  cards: Card[];
  markers: Marker[];
  /** His words were sent from BrainDog, by this instruction (`IN4`), which carries the delivery times. */
  told?: string | null;
};

export type Sheet = {
  now: string;
  /** How many things it waits on him for: the record says the question, or a count. */
  waits: number;
  plan: { text: string; done: boolean }[];
  changed: string[];
  pages: { slug: string | null; title: string; kind: string; version: number | null }[];
  tasks: { id: string; title: string; state: string }[];
  builders: { name: string; steps: number | null; mins: number | null; state: string }[];
  relay: Relay[];
  size: { tokens: number | null; compactions: number | null };
};

/**
 * One session as a conversation. `total` is how many turns it has; `turns` may be the latest of them only. `checks` is
 * a check-in agent's day (Claude Duet), as the record answered it, read by `duet.ts` `checksOf`; absent for any other.
 */
export type Conversation = { session: Session; turns: Turn[]; total: number; sheet: Sheet; thin: boolean; checks?: unknown[] };

/* ── reading an answer ──────────────────────────────────────────────────── */

type O = Record<string, unknown>;
const obj = (v: unknown): O | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as O) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
const words = (v: unknown, or = ''): string => (typeof v === 'string' ? v : or);
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const whole = (v: unknown): number => count(v) ?? 0;
/** A time, as the record wrote it, if it reads as one. */
export const iso = (v: unknown): string | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
/** "recap" as a heading says it: "Recap". */
const upFirst = (s: string): string => (s === '' ? s : s[0]!.toUpperCase() + s.slice(1));
/** A delivery mark: a time, or `true` where the record says it happened and not when. */
const mark = (v: unknown): string | null => iso(v) ?? (v === true ? '' : null);

function projectOf(v: unknown): ProjectRef | null {
  const o = obj(v);
  const id = text(o?.id);
  const name = text(o?.name);
  if (o === null || id === null || name === null) return null;
  return { id, name, mark: text(o.mark), hue: typeof o.hue === 'number' && Number.isFinite(o.hue) ? o.hue : null };
}

function askingOf(v: unknown): Asking | null {
  const o = obj(v);
  const id = text(o?.id) ?? '';
  const q = text(o?.q);
  if (o === null || q === null) return null;
  const options = arr(o.options)
    .map(obj)
    .filter((x): x is O => x !== null && text(x.label) !== null)
    .map((x) => ({ label: words(x.label), value: text(x.value) ?? words(x.label) }));
  return { id, q, effect: words(o.effect), options };
}

const stateOf = (v: unknown): SessionState => (SESSION_STATES.includes(v as SessionState) ? (v as SessionState) : 'ready');

/** One thing left to check as the record answered it, or `null` for one with no time or nothing to name it by. */
export function leftOf(v: unknown): Left | null {
  const o = obj(v);
  const at = iso(o?.at);
  if (o === null || at === null) return null;
  switch (o.kind) {
    case 'deploy':
      return text(o.what) ? { kind: 'deploy', what: words(o.what), ok: o.ok !== false, at } : null;
    case 'draft':
      return { kind: 'draft', where: words(o.where), to: words(o.to), at };
    case 'page': {
      const title = text(o.title);
      return title !== null ? { kind: 'page', title, slug: text(o.slug), pageKind: upFirst(words(o.type)), at } : null;
    }
    default:
      return null;
  }
}

/** The longest a run's own title is kept as its name. */
export const RUN_NAME_MOST = 28;

/** A home folder, whose last part is a person's name and not a piece of work. */
const HOME = /^(?:~|\/(?:Users|home)\/[^/]+|\/root|[A-Za-z]:[\\/]Users[\\/][^\\/]+)[\\/]?$/u;

/** A run with no project by its own title while that is short, else the folder it runs in (not a home), else the title. */
export function runNameOf(title: string | null, cwd: string | null): string {
  if (title !== null && title.length <= RUN_NAME_MOST) return title;
  const folder = cwd !== null && !HOME.test(cwd.trim()) ? folderOf(cwd) : null;
  return folder ?? title ?? 'A session';
}

/** One session as the record answered it, or `null` for one with no run. */
export function sessionOf(v: unknown): Session | null {
  const o = obj(v);
  const run = text(o?.run);
  if (o === null || run === null) return null;
  const last = obj(o.lastAsk);
  const where = obj(o.where);
  return {
    run,
    /* THE PROJECT'S NAME FIRST, as the board is read ("Portage"); the run's own ("Claude in Portage") where it has none,
       while it is a name. A title that is a sentence (a client's own summary of the work) gives way to the folder the run
       is in, as a chip and a row's head hold a name, not a line. */
    name: projectOf(o.project)?.name ?? runNameOf(text(o.name), text(where?.cwd)),
    project: projectOf(o.project),
    state: stateOf(o.state),
    word: words(o.word),
    /* A LINE, NEVER MARKDOWN (`plain-line.ts`): every screen cuts these to a line and draws them as text. */
    now: plainLine(words(o.now)),
    lastAsk: last && text(last.text) !== null ? { at: iso(last.at) ?? '', text: plainLine(words(last.text)) } : null,
    model: text(o.model),
    asks: count(o.asks),
    steps: count(o.steps),
    builders: count(o.builders),
    tokens: count(o.tokens),
    compactions: count(o.compactions),
    lastAt: iso(o.lastAt),
    where: { host: text(where?.host), cwd: text(where?.cwd) },
    asking: askingOf(o.asking),
    ...(o.resumes === true ? { resumes: true } : {}),
    left: some(o.left, leftOf),
    checked: iso(o.checked),
    ...duetFactsOf(o),
  };
}

const RELAY_KINDS: readonly RelayKind[] = ['handover', 'told', 'read'];

function endOf(v: unknown): { run: string; name: string } | null {
  const o = obj(v);
  const run = text(o?.run);
  return o && run ? { run, name: text(o.name) ?? 'a session' } : null;
}

/** Who sent it: a session by its run, or him ("You") or someone else on the record, with no run. */
function senderOf(v: unknown): { run: string | null; name: string } | null {
  const o = obj(v);
  if (o === null) return null;
  const run = text(o.run);
  const name = text(o.name);
  return run !== null ? { run, name: name ?? 'a session' } : name !== null ? { run: null, name } : null;
}

export function relayOf(v: unknown): Relay | null {
  const o = obj(v);
  const from = senderOf(o?.from);
  const at = iso(o?.at);
  if (o === null || from === null || at === null) return null;
  return {
    id: text(o.id) ?? `${from.run ?? 'you'}@${at}`,
    from,
    to: endOf(o.to),
    kind: RELAY_KINDS.includes(o.kind as RelayKind) ? (o.kind as RelayKind) : 'told',
    at,
    text: words(o.text),
    delivered: mark(o.delivered),
    read: mark(o.read),
    answered: mark(o.answered),
    restart: restartOf(o.restart),
  };
}

function restartOf(v: unknown): Restart | null {
  const o = obj(v);
  const said = text(o?.text);
  if (o === null || said === null || !RESTART_STATES.includes(o.state as Restart['state'])) return null;
  return { state: o.state as Restart['state'], at: iso(o.at), text: said };
}

const isos = (v: unknown): string[] => arr(v).map(iso).filter((x): x is string => x !== null);

function laneOf(v: unknown): Lane | null {
  const o = obj(v);
  const run = text(o?.run);
  if (o === null || run === null) return null;
  const spans = arr(o.spans)
    .map((s) => (Array.isArray(s) && iso(s[0]) && iso(s[1]) ? ([s[0], s[1], s[2] === 'idle' ? 'idle' : 'working'] as Span) : null))
    .filter((s): s is Span => s !== null);
  return { run, spans, asks: isos(o.asks), compactions: isos(o.compactions), handovers: isos(o.handovers) };
}

const some = <T>(list: unknown, of: (v: unknown) => T | null): T[] => arr(list).map(of).filter((x): x is T => x !== null);

const folderOf = (cwd: string | null): string | null => cwd?.split(/[\\/]/u).filter(Boolean).at(-1) ?? null;

/** A name its machine gave itself: one word, or a network name ("Maras-MacBook-Pro.local"), never a name with spaces. */
const selfNamed = (h: string): boolean => !/\s/u.test(h) || /\.(?:local|lan|home|localdomain|internal)$/iu.test(h);

/**
 * A MACHINE AS PEOPLE NAME IT: "MacBook Pro", "Mac mini", "Windows PC" read off the name it gave itself
 * ("Maras-MacBook-Pro.local"), never that name; a name a person gave it ("Studio Mac", spaces and all) as written.
 * `among` is the machines named beside it, so two of one kind keep what tells them apart. `null` for none.
 */
export function hostName(host: string | null | undefined, among: readonly (string | null)[] = []): string | null {
  const h = host?.trim();
  if (!h) return null;
  if (!selfNamed(h)) return h;
  return machineSaid(h, among.filter((o): o is string => !!o?.trim() && selfNamed(o.trim())));
}

/**
 * NO TWO SESSIONS ON THE BOARD WEAR ONE NAME. Four sessions opened in one folder were four "Developer" pills, and which
 * one a message went to was a guess. Where names meet, each takes what tells them apart, the first of these that differs
 * for all of them: the machine, the folder, then `hints` (the profile it runs as, its branch, its own name); where none
 * does, the second and later take a number. Relay lines take the same names, by run.
 */
export function namesApart(board: Board, hints: ReadonlyMap<string, readonly (string | null)[]> = new Map()): Board {
  const groups = new Map<string, Session[]>();
  for (const s of board.sessions) groups.set(s.name, [...(groups.get(s.name) ?? []), s]);
  const named = new Map<string, string>();
  for (const [name, group] of groups) {
    if (group.length < 2) continue;
    const hosts = group.map((s) => s.where.host);
    const asides = group.map((s) => [hostName(s.where.host, hosts), folderOf(s.where.cwd), ...(hints.get(s.run) ?? [])]);
    const most = Math.max(...asides.map((a) => a.length));
    let k = -1;
    for (let i = 0; i < most && k < 0; i++) {
      const vals = asides.map((a) => a[i] ?? null);
      if (vals.every((x) => x !== null && x !== name) && new Set(vals).size === vals.length) k = i;
    }
    group.forEach((s, i) => named.set(s.run, k >= 0 ? `${name} (${asides[i]![k]!})` : i === 0 ? name : `${name} ${String(i + 1)}`));
  }
  if (named.size === 0) return board;
  const said = <T extends { run: string | null; name: string }>(e: T): T => (e.run !== null && named.has(e.run) ? { ...e, name: named.get(e.run)! } : e);
  return {
    ...board,
    sessions: board.sessions.map((s) => (named.has(s.run) ? { ...s, name: named.get(s.run)! } : s)),
    relay: board.relay.map((r) => ({ ...r, from: said(r.from), to: r.to ? said(r.to) : null })),
  };
}

/** The board as the record answered `agentsBoard`, or `null` for an answer that is not one. */
export function boardOf(v: unknown): Board | null {
  const o = obj(v);
  if (o === null || !Array.isArray(o.sessions)) return null;
  const t = obj(o.today) ?? {};
  /* THE RUN'S OWN NAME ("Claude in Portage") TELLS TWO SESSIONS OF ONE PROJECT APART where the machine and folder do not. */
  const hints = new Map(arr(o.sessions).flatMap((x) => (text(obj(x)?.run) !== null ? [[text(obj(x)?.run)!, [text(obj(x)?.name)]] as const] : [])));
  return namesApart(
    {
      today: {
        since: iso(t.since),
        asks: count(t.asks),
        steps: count(t.steps),
        sessions: count(t.sessions),
        builders: count(t.builders),
        tokens: count(t.tokens),
        ...(count(t.checks) === null ? {} : { checks: count(t.checks) }),
      },
      sessions: some(o.sessions, sessionOf),
      lanes: some(o.lanes, laneOf),
      relay: some(o.relay, relayOf),
      thin: false,
    },
    hints,
  );
}

function cardOf(v: unknown): Card | null {
  const o = obj(v);
  if (o === null) return null;
  switch (o.kind) {
    case 'shot':
      return text(o.sha) !== null || text(o.caption) !== null ? { kind: 'shot', sha: text(o.sha), caption: words(o.caption) } : null;
    case 'deploy':
      return text(o.what) ? { kind: 'deploy', what: words(o.what), at: iso(o.at), ok: o.ok !== false } : null;
    case 'page': {
      /* THE PAGE'S OWN KIND IS `type`, since the card's is `kind`. */
      const pageKind = text(o.type) ?? 'Page';
      const slug = text(o.slug);
      const title = text(o.title) ?? slug;
      return title !== null ? { kind: 'page', slug, title, pageKind: upFirst(pageKind), version: count(o.version) } : null;
    }
    case 'draft':
      return { kind: 'draft', where: words(o.where), to: words(o.to) };
    case 'asks':
      return text(o.id) !== null || text(o.q) !== null ? { kind: 'asks', id: text(o.id) ?? '', q: words(o.q) } : null;
    case 'relay': {
      const relay = relayOf(o.relay);
      return relay ? { kind: 'relay', relay } : null;
    }
    default:
      return null;
  }
}

const MARKERS: readonly MarkerKind[] = ['compact', 'handover', 'gap', 'model', 'error', 'end'];
const BUILDER_STATES: readonly BuilderState[] = ['running', 'done', 'failed'];

function turnOf(v: unknown, i: number): Turn | null {
  const o = obj(v);
  const ask = obj(o?.ask);
  const at = iso(o?.at) ?? iso(ask?.at);
  if (o === null || at === null) return null;
  const work = obj(o.work);
  const answer = obj(o.answer);
  const images = arr(ask?.images)
    .map(obj)
    .filter((x): x is O => x !== null && text(x.sha) !== null)
    .map((x) => ({ sha: words(x.sha), mime: words(x.mime, 'image/png') }));
  return {
    n: count(o.n) ?? i + 1,
    at,
    ask:
      ask === null
        ? null
        : {
            text: words(ask.text),
            at: iso(ask.at) ?? at,
            images,
            pictures: Math.max(images.length, whole(ask.pictures)),
          },
    more: arr(o.more)
      .map(obj)
      .filter((x): x is O => x !== null && text(x.text) !== null)
      .map((x) => ({ text: words(x.text), at: iso(x.at) ?? at })),
    work: work
      ? {
          mins: count(work.mins),
          steps: whole(work.steps),
          files: whole(work.files),
          failed: whole(work.failed),
          groups: arr(work.groups)
            .map(obj)
            .filter((x): x is O => x !== null && (text(x.label) !== null || text(x.key) !== null))
            .map((x) => ({
              key: text(x.key),
              label: text(x.label) ?? words(x.key),
              count: whole(x.count),
              failed: whole(x.failed),
              items: arr(x.items).filter((y): y is string => typeof y === 'string' && y.trim() !== ''),
              more: whole(x.more),
            })),
          builders: arr(work.builders)
            .map(obj)
            .filter((x): x is O => x !== null && text(x.name) !== null)
            .map((x) => ({
              name: words(x.name),
              at: iso(x.at),
              mins: count(x.mins),
              steps: count(x.steps),
              report: text(x.report),
              state: BUILDER_STATES.includes(x.state as BuilderState) ? (x.state as BuilderState) : null,
            })),
        }
      : null,
    answer: answer && typeof answer.text === 'string' ? { at: iso(answer.at) ?? at, text: answer.text } : null,
    cards: some(o.cards, cardOf),
    markers: arr(o.markers)
      .map(obj)
      .filter((x): x is O => x !== null && MARKERS.includes(x.kind as MarkerKind))
      .map((x) => ({ kind: x.kind as MarkerKind, at: iso(x.at), text: words(x.text) })),
    told: text(o.told),
  };
}

const EMPTY_SHEET: Sheet = { now: '', waits: 0, plan: [], changed: [], pages: [], tasks: [], builders: [], relay: [], size: { tokens: null, compactions: null } };

function sheetOf(v: unknown): Sheet {
  const o = obj(v);
  if (o === null) return EMPTY_SHEET;
  const size = obj(o.size);
  return {
    now: plainLine(words(o.now)),
    waits: text(o.waits) !== null ? 1 : whole(o.waits),
    plan: arr(o.plan)
      .map(obj)
      .filter((x): x is O => x !== null && text(x.text) !== null)
      .map((x) => ({ text: words(x.text), done: x.done === true })),
    changed: arr(o.changed).filter((x): x is string => typeof x === 'string' && x.trim() !== ''),
    pages: arr(o.pages)
      .map(obj)
      .filter((x): x is O => x !== null && (text(x.slug) !== null || text(x.title) !== null))
      .map((x) => ({ slug: text(x.slug), title: text(x.title) ?? words(x.slug), kind: upFirst(text(x.kind) ?? 'Page'), version: count(x.version) })),
    tasks: arr(o.tasks)
      .map(obj)
      .filter((x): x is O => x !== null && text(x.id) !== null)
      .map((x) => ({ id: words(x.id), title: text(x.title) ?? 'A task', state: words(x.state) })),
    builders: arr(o.builders)
      .map(obj)
      .filter((x): x is O => x !== null && text(x.name) !== null)
      .map((x) => ({ name: words(x.name), steps: count(x.steps), mins: count(x.mins), state: words(x.state) })),
    relay: some(o.relay, relayOf),
    size: { tokens: count(size?.tokens), compactions: count(size?.compactions) },
  };
}

/** One conversation as the record answered `conversation`, or `null` for an answer that is not one. */
export function conversationOf(v: unknown): Conversation | null {
  const o = obj(v);
  const session = sessionOf(o?.session);
  if (o === null || session === null) return null;
  const turns = arr(o.turns)
    .map((t, i) => turnOf(t, i))
    .filter((t): t is Turn => t !== null)
    .sort((a, b) => a.n - b.n || Date.parse(a.at) - Date.parse(b.at));
  const checks = Array.isArray(o.checks) ? o.checks : Array.isArray(obj(o.session)?.checks) ? (obj(o.session)!.checks as unknown[]) : null;
  return {
    session,
    turns: settled(turns),
    total: Math.max(count(o.total) ?? 0, turns.at(-1)?.n ?? 0, turns.length),
    sheet: sheetOf(o.sheet),
    thin: false,
    ...(checks === null ? {} : { checks }),
  };
}

/**
 * WHAT HE TOLD IT FROM BRAINDOG IS A CARD ONLY UNTIL IT IS ANSWERED: then it is an ask like any other, already on the
 * spine. The record says `answered` when the session replied on the thread; a message it read and then answered in its
 * own window is answered too, by the first answer after it was read.
 */
function settled(turns: Turn[]): Turn[] {
  const answers = turns.flatMap((t) => (t.answer ? [Date.parse(t.answer.at)] : []));
  const done = (r: Relay): boolean => {
    if (r.answered !== null) return true;
    const read = r.read || r.delivered;
    return !!read && answers.some((a) => a >= Date.parse(read));
  };
  return turns.map((t) => ({ ...t, cards: t.cards.filter((c) => c.kind !== 'relay' || c.relay.from.run !== null || !done(c.relay)) }));
}

/* ── the same shapes from today's reads ─────────────────────────────────── */

/** The instructions that went to, were seen by or were taken by one run. */
const toRun = (t: Thread, run: string): boolean => t.to_run === run || t.taken_by === run || t.seen_by === run || t.seen.some((s) => s.run === run);

/** Where his last word to a run stands, and the agent's question in it when it asks him one. */
function askingFrom(threads: readonly Thread[]): Asking | null {
  const groups = threadsOf(threads).filter((g) => threadState(g) === 'needs_you');
  const g = groups.sort((a, b) => Date.parse(b.latest.updated_at) - Date.parse(a.latest.updated_at))[0];
  if (!g) return null;
  const w = [...g.words].reverse().find((x) => x.state === 'needs_you') ?? g.latest;
  const said = [...(w.replies ?? [])].reverse().find((r) => r.state === 'needs_you')?.said ?? w.reply ?? '';
  const q = said.trim() === '' ? `About “${oneLine(w.said, 60)}”` : lastQuestion(said);
  return { id: g.key, q: oneLine(q, 160), effect: '', options: asksYesNo(said) ? [{ label: 'Yes', value: 'Yes' }, { label: 'No', value: 'No' }] : [] };
}

/**
 * WHEN A RUN LAST MOVED, as the record says it: when its `doing` or its newest note was written, when his last word to it
 * last moved, or its last call counted back from the read (`quiet_s`), whichever is newest. Never its pulse (`heard_s`):
 * an open run is heard every few seconds, so the pulse drew the moment of the read, the device's clock, as the session's
 * time, even beside "Silent for 2 h". `null` where nothing says.
 */
export function lastMoved(r: Pick<LiveRun, 'doing_at' | 'note_at' | 'quiet_s'>, last: Pick<Thread, 'updated_at'> | undefined, now: number): string | null {
  const at = [r.doing_at, r.note_at, last?.updated_at].map(iso).filter((x): x is string => x !== null).map((x) => Date.parse(x));
  if (typeof r.quiet_s === 'number' && Number.isFinite(r.quiet_s)) at.push(now - r.quiet_s * 1000);
  return at.length > 0 ? new Date(Math.max(...at)).toISOString() : null;
}

function sessionFromToday(r: LiveRun, threads: readonly Thread[], projects: ReadonlyMap<string, Project>, now: number): Session {
  const mine = threads.filter((t) => toRun(t, r.run)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const asking = askingFrom(mine);
  const p = r.project ? projects.get(r.project) : undefined;
  const stopped = r.stopped !== null;
  const silent = !isAtWork(r) && isSilent(r);
  const state: SessionState = stopped ? 'stopped' : asking || r.asked?.trim() ? 'needs_you' : isAtWork(r) ? 'working' : silent ? 'silent' : 'ready';
  const quiet = Math.max(0, Math.round((r.quiet_s ?? r.heard_s) / 60));
  const word =
    state === 'stopped'
      ? r.stopped === 'pause'
        ? 'Paused'
        : 'Stopped'
      : state === 'needs_you'
        ? 'Needs you'
        : state === 'working'
          ? 'Working'
          : state === 'silent'
            ? `Silent for ${quiet < 60 ? `${String(quiet)} min` : `${String(Math.round(quiet / 60))} h`}`
            : 'Ready';
  const last = mine.at(-1);
  const name = p?.name ?? r.repo?.split('/').at(-1)?.replace(/\.git$/u, '') ?? r.cwd?.split(/[\\/]/u).filter(Boolean).at(-1) ?? 'A session';
  return {
    run: r.run,
    name,
    project: p ? { id: p.key, name: p.name, mark: p.mark ?? null, hue: p.hue } : null,
    state,
    word,
    now: plainLine((asking ? `Asks: ${asking.q}` : nowOf(r)) ?? ''),
    lastAsk: last ? { at: last.at, text: plainLine(last.said) } : null,
    model: null,
    asks: mine.length > 0 ? mine.length : null,
    steps: null,
    builders: r.helpers.length > 0 ? r.helpers.length : null,
    tokens: null,
    compactions: null,
    lastAt: lastMoved(r, last, now),
    where: { host: r.machine, cwd: r.cwd ?? null },
    asking: asking ?? (r.asked?.trim() ? { id: '', q: oneLine(r.asked, 160), effect: '', options: [] } : null),
    ...duetFactsOf(r as unknown as Record<string, unknown>),
  };
}

/**
 * THE BOARD FROM TODAY'S READS: one session a lead run open now (a helper is its run's builder), its state worked out
 * from its pulse and his threads, his last word to it as its last ask, and today's count of what he told agents. No
 * steps, sizes, lanes or relay: the record does not keep them yet, and the board says nothing it was not told.
 */
export function boardFromToday(rows: readonly LiveRun[], threads: readonly Thread[], projects: ReadonlyMap<string, Project>, now: number, since: string | null): Board {
  /* THE OLDEST FIRST, so where only a number tells two apart the one opened first keeps the plain name, read after read. */
  const leads = rows
    .filter((r) => r.parent === null && r.state !== 'ended' && r.state !== 'gone' && r.looks !== true)
    .sort((a, b) => b.for_s - a.for_s || a.run.localeCompare(b.run));
  const from = since ? Date.parse(since) : now - 24 * 3_600_000;
  /* WHAT TELLS THEM APART is what they are (the profile, the branch), never a clock time read off this device. */
  const hints = new Map(leads.map((r) => [r.run, [r.seat && r.seat !== 'default' ? `as ${r.seat}` : null, r.branch] as const]));
  return namesApart({
    today: {
      since,
      asks: threads.filter((t) => t.kind === 'tell' && Date.parse(t.at) >= from).length,
      steps: null,
      sessions: leads.length,
      builders: null,
      tokens: null,
    },
    sessions: leads.map((r) => sessionFromToday(r, threads, projects, now)),
    lanes: [],
    relay: [],
    thin: true,
  }, hints);
}

/**
 * ONE CONVERSATION FROM TODAY'S READS: his words to the run from BrainDog as its asks, each with the agent's last answer
 * on it, and what the run is doing now. It says it is thin (`thin`), since everything he typed in the terminal is not here.
 */
export function conversationFromToday(run: string, row: LiveRun | null, threads: readonly Thread[], projects: ReadonlyMap<string, Project>, now: number): Conversation | null {
  const mine = threads.filter((t) => toRun(t, run) && t.kind === 'tell').sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  if (row === null && mine.length === 0) return null;
  const session: Session = row
    ? sessionFromToday(row, threads, projects, now)
    : {
        run,
        name: (mine[0]?.project ? projects.get(mine[0].project)?.name : undefined) ?? 'A session',
        project: null,
        state: 'ended',
        word: 'Ended',
        now: '',
        lastAsk: mine.at(-1) ? { at: mine.at(-1)!.at, text: plainLine(mine.at(-1)!.said) } : null,
        model: null,
        asks: mine.length,
        steps: null,
        builders: null,
        tokens: null,
        compactions: null,
        lastAt: mine.at(-1)?.updated_at ?? null,
        where: { host: null, cwd: null },
        asking: null,
      };
  const turns: Turn[] = mine.map((t, i) => {
    const replies = t.replies ?? (t.reply !== null ? [{ said: t.reply, state: t.state === 'needs_you' ? 'needs_you' : 'done', at: t.replied_at ?? t.updated_at }] : []);
    const last = replies.at(-1);
    return {
      n: i + 1,
      at: t.at,
      ask: { text: t.said, at: t.at, images: [], pictures: 0 },
      more: [],
      work: null,
      answer: last ? { at: last.at, text: last.said } : null,
      cards: last?.state === 'needs_you' ? [{ kind: 'asks', id: t.thread ?? t.id, q: '' }] : [],
      markers: [],
      told: t.id,
    };
  });
  const changes = mine.reduce((n, t) => n + (t.receipts?.changes ?? 0), 0);
  return {
    session,
    turns,
    total: turns.length,
    sheet: {
      ...EMPTY_SHEET,
      now: session.now,
      waits: session.asking ? 1 : 0,
      changed: changes > 0 ? [`${changes.toLocaleString('en')} ${changes === 1 ? 'change' : 'changes'} in your record`] : [],
    },
    thin: true,
  };
}

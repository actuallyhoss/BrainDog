/**
 * THE AGENTS BOARD, IN WORDS (the rewrite of 2 Dec): which group each session stands in, its state word and tone, its
 * sizes in plain numbers, where a message goes and when it is read, the four steps a sent message passes, today's
 * lanes as positions on one line, and the relay between sessions.
 *
 * PURE, every line read by `board.test.ts`. The shapes are `convo-shape.ts`; the screen is `Board.svelte`.
 */

import { hostName, restartSaid, type Lane, type Left, type Relay, type Session, type SessionState, type Today } from './convo-shape.ts';

/* ── numbers and time, said ─────────────────────────────────────────────── */

export const num = (n: number): string => n.toLocaleString('en-US');

/** "1 message", "12 messages", "3 searches". */
export const pl = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;

/** "once", "twice", "3 times". */
export const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${num(n)} times`);

/** Minutes as a person says them: "under a minute", "9 min", "3 h 20 min". */
export function dur(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  if (m < 1) return 'under a minute';
  if (m < 60) return `${String(m)} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${String(h)} h` : `${String(h)} h ${String(r)} min`;
}

/** Tokens in the size a glance takes: "1.2M tokens", "48k tokens", "900 tokens". */
export function tokensSaid(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/u, '')}M tokens`;
  if (n >= 1_000) return `${String(Math.round(n / 1_000))}k tokens`;
  return pl(n, 'token');
}

const DAY_MS = 86_400_000;

/** Whether two moments fall on the same day where he is. */
export function sameDay(a: number, b: number, zone?: string): boolean {
  const f = new Intl.DateTimeFormat('en-GB', { ...(zone ? { timeZone: zone } : {}), year: 'numeric', month: 'numeric', day: 'numeric' });
  return f.format(a) === f.format(b);
}

/** "16:20" today, "Tue 23:30" within the week, "3 Sep, 21:02" before. `''` for no time. */
export function clock(iso: string | null | undefined, now: number, zone?: string): string {
  if (!iso) return '';
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  const opts = zone ? { timeZone: zone } : {};
  const hm = new Intl.DateTimeFormat('en-GB', { ...opts, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  if (sameDay(at, now, zone)) return hm;
  if (now - at < 6 * DAY_MS) return `${new Intl.DateTimeFormat('en-GB', { ...opts, weekday: 'short' }).format(at)} ${hm}`;
  return `${new Intl.DateTimeFormat('en-GB', { ...opts, day: 'numeric', month: 'short' }).format(at)}, ${hm}`;
}

/** Only the hour and minute, whatever the day. */
export function hm(iso: string | null | undefined, zone?: string): string {
  if (!iso) return '';
  const at = Date.parse(iso);
  return Number.isFinite(at) ? new Intl.DateTimeFormat('en-GB', { ...(zone ? { timeZone: zone } : {}), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at) : '';
}

/** Whole minutes from one moment to another, never below nought. */
export const minsBetween = (from: string | null | undefined, to: number): number => {
  const at = Date.parse(from ?? '');
  return Number.isFinite(at) ? Math.max(0, Math.round((to - at) / 60_000)) : 0;
};

/* ── where a session stands ─────────────────────────────────────────────── */

export type Group = 'asks' | 'working' | 'ready' | 'earlier';

/** The three groups the board draws open, with their heading and what an empty one says. */
export const GROUPS: readonly { key: Exclude<Group, 'earlier'>; title: string; none: string }[] = [
  { key: 'asks', title: 'Needs you', none: 'Nothing waits on you.' },
  { key: 'working', title: 'Working', none: 'Nothing is running.' },
  { key: 'ready', title: 'Ready to read or check', none: 'Nothing new to read.' },
];

export const EARLIER_TITLE = 'Earlier and stopped';

const GROUP_OF: Record<SessionState, Group> = {
  needs_you: 'asks',
  working: 'working',
  ready: 'ready',
  check: 'ready',
  silent: 'ready',
  stopped: 'earlier',
  ended: 'earlier',
};

/** The group a session stands in: a question waiting puts it under Needs you whatever else it is doing. */
export const groupOf = (s: Pick<Session, 'state' | 'asking'>): Group => (s.asking && s.state !== 'ended' && s.state !== 'stopped' ? 'asks' : GROUP_OF[s.state]);

const newest = (a: Session, b: Session): number => (Date.parse(b.lastAt ?? '') || 0) - (Date.parse(a.lastAt ?? '') || 0);

/** The sessions in their groups, each newest first. */
export function grouped(sessions: readonly Session[]): Record<Group, Session[]> {
  const out: Record<Group, Session[]> = { asks: [], working: [], ready: [], earlier: [] };
  for (const s of sessions) out[groupOf(s)].push(s);
  for (const k of Object.keys(out) as Group[]) out[k].sort(newest);
  return out;
}

/** The line under the page's name: "1 needs you · 2 working · 1 ready". */
export function boardSub(g: Record<Group, readonly Session[]>): string {
  const asks = g.asks.length;
  return `${asks ? `${num(asks)} needs you` : 'nothing needs you'} · ${num(g.working.length)} working · ${num(g.ready.length)} ready`;
}

export type Tone = 'good' | 'bad' | 'info' | 'warn' | 'mute';

/** The colour a state word is said in: red only for a question waiting on him. */
export function toneOf(s: Pick<Session, 'state' | 'asking'>): Tone {
  if (groupOf(s) === 'asks') return 'bad';
  switch (s.state) {
    case 'working':
      return 'info';
    case 'ready':
      return 'good';
    case 'check':
      return 'warn';
    default:
      return 'mute';
  }
}

const WORD: Record<SessionState, string> = {
  needs_you: 'Needs you',
  working: 'Working',
  ready: 'Ready',
  check: 'To check',
  silent: 'Quiet',
  stopped: 'Stopped',
  ended: 'Ended',
};

/** The state in words: the record's own where it says one, else the state's name. */
export const wordOf = (s: Pick<Session, 'state' | 'word' | 'asking'>): string => s.word.trim() || (groupOf(s) === 'asks' ? WORD.needs_you : WORD[s.state]);

/** The dot a state is drawn with beside a name in the To row: working pulses, a question is red, a ready one green. */
export function dotOf(s: Pick<Session, 'state' | 'asking'>): 'working' | 'asks' | 'ready' | 'idle' {
  const g = groupOf(s);
  if (g === 'asks') return 'asks';
  if (s.state === 'working') return 'working';
  if (s.state === 'ready' || s.state === 'check') return 'ready';
  return 'idle';
}

/** "1 message", "12 messages". */
export const messagesSaid = (n: number): string => (n === 1 ? '1 message' : `${num(n)} messages`);

/**
 * "12 messages · 1,204 steps · 3 builders · 1.2M tokens · summarised twice", leaving out what the record did not count
 * and what it counted none of: "0 messages · 0 steps" says nothing a row needs.
 */
export function sizeLine(s: Pick<Session, 'asks' | 'steps' | 'builders' | 'tokens' | 'compactions'>): string {
  const parts: string[] = [];
  if (s.asks !== null && s.asks > 0) parts.push(messagesSaid(s.asks));
  if (s.steps !== null && s.steps > 0) parts.push(pl(s.steps, 'step'));
  if (s.builders !== null && s.builders > 0) parts.push(pl(s.builders, 'builder'));
  if (s.tokens !== null && s.tokens > 0) parts.push(tokensSaid(s.tokens));
  if (s.compactions !== null && s.compactions > 0) parts.push(`summarised ${times(s.compactions)}`);
  return parts.join(' · ');
}

/** A model as he reads it: "claude-opus-4-5-20251101" is "Opus 4.5". A name already short stays as it is. */
export function modelSaid(model: string | null): string | null {
  if (!model) return null;
  const m = /^claude-(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(?:\[1m\])?$/iu.exec(model.trim());
  if (!m) return model.trim();
  const fam = m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1).toLowerCase();
  return `${fam} ${m[2]!}${m[3] ? `.${m[3]}` : ''}`;
}

/* ── what a ready session left to read ──────────────────────────────────── */

/** A page as the record lists it (`docPages`), as much of it as a row says. */
export type MadePage = { slug: string; title: string; kind: string; by: string | null; written: string | null; waits: number };

/**
 * THE PAGE A SESSION THAT IS DONE LEFT HIM TO READ: the newest page its run wrote since his last ask to it, so the row
 * offers "Read the recap" for this turn's page and never an older turn's. `null` for a session still at work, one that
 * waits on him, and one that wrote no page.
 */
export function recapOf(s: Pick<Session, 'run' | 'state' | 'lastAsk'>, pages: readonly MadePage[]): MadePage | null {
  if (s.state !== 'ready' && s.state !== 'check') return null;
  const since = s.lastAsk ? Date.parse(s.lastAsk.at) || 0 : 0;
  let best: MadePage | null = null;
  for (const p of pages) {
    const at = p.written ? Date.parse(p.written) : Number.NaN;
    if (p.by !== s.run || !Number.isFinite(at) || at < since) continue;
    if (best === null || at > Date.parse(best.written!)) best = p;
  }
  return best;
}

/* ── what a session left him to check ───────────────────────────────── */

/** A session's things left to check and his mark on them, as `Session` carries them. */
type LeftMarked = { left?: Left[]; checked?: string | null };

/** What its last turn left that still waits on him: everything after the newest thing he marked checked. */
export const toCheck = (s: LeftMarked): Left[] => (s.left ?? []).filter((c) => !s.checked || c.at > s.checked);

/** Whether he marked everything its last turn left as checked. */
export const isChecked = (s: LeftMarked): boolean => (s.left?.length ?? 0) > 0 && toCheck(s).length === 0;

/** The record's word for a session that left something to check. */
export const CHECK_WORD = 'Done, check it';

/** A thing's own words, as it named them, quoted and without a closing stop. */
const quoted = (said: string): string => `“${said.trim().replace(/[.\s]+$/u, '')}”`;

/** One thing to check, in his words: "the deploy “Ship the docs” at 16:07", "the draft in Slack to #launch", "the recap “Week one”". */
export function leftSaid(c: Left, now: number, zone?: string): string {
  switch (c.kind) {
    case 'deploy':
      return c.ok ? `the deploy ${quoted(c.what)} at ${clock(c.at, now, zone)}` : `the deploy ${quoted(c.what)}, which did not finish`;
    case 'draft': {
      const where = c.where.trim();
      const to = c.to.trim();
      return `${where ? `the draft in ${where}` : 'a draft'}${to ? ` to ${to}` : ''}`;
    }
    case 'page':
      return `the ${c.pageKind.trim().toLowerCase() || 'page'} ${quoted(c.title)}`;
  }
}

/** The quiet line beside Mark checked: "To check: A.", "To check: A and B.", "To check: A, B and 2 more.". */
export function checkLine(left: readonly Left[], now: number, zone?: string): string {
  const said = left.map((c) => leftSaid(c, now, zone));
  if (said.length === 0) return '';
  if (said.length === 1) return `To check: ${said[0]!}.`;
  if (said.length === 2) return `To check: ${said[0]!} and ${said[1]!}.`;
  return `To check: ${said[0]!}, ${said[1]!} and ${num(said.length - 2)} more.`;
}

/**
 * THE SESSION AS THE RECORD SAYS IT ONCE HE PRESSES Mark checked (`on`) OR ITS UNDO, drawn before the record answers:
 * everything left so far checked and a session that waited on it Ready, or none of it and Done, check it again.
 */
export function markedAs(s: Session, on: boolean): Session {
  const left = s.left ?? [];
  if (left.length === 0) return s;
  if (!on) return { ...s, checked: null, ...(s.state === 'ready' ? { state: 'check' as const, word: CHECK_WORD } : {}) };
  const newest = left.reduce((m, c) => (c.at > m ? c.at : m), left[0]!.at);
  const page = left.find((c) => c.kind === 'page');
  return { ...s, checked: newest, ...(s.state === 'check' ? { state: 'ready' as const, word: page ? `${page.pageKind || 'Page'} ready` : 'Ready' } : {}) };
}

/** The button that opens it: "Read the recap", "Read the plan", else "Read the page". */
export const readWord = (kind: string): string => (kind === 'recap' ? 'Read the recap' : kind === 'plan' ? 'Read the plan' : 'Read the page');

/** The line beside it: "Week of 30 Nov · written 16:07 · 4 things in it wait for you". */
export function recapLine(p: MadePage, now: number, zone?: string): string {
  const parts = [p.title];
  if (p.written) parts.push(`written ${clock(p.written, now, zone)}`);
  if (p.waits > 0) parts.push(p.waits === 1 ? '1 thing in it waits for you' : `${num(p.waits)} things in it wait for you`);
  return parts.join(' · ');
}

/* ── where a message goes ───────────────────────────────────────────────── */

/** A name that says a kind of machine, which a sentence gives "the": "the MacBook Pro", "the Studio Mac". */
const KIND = /\b(?:MacBook|Mac|iMac|PC|Windows|Linux|Ubuntu|Debian|Fedora|Arch|NixOS|Mint|Pop!_OS|Pi|laptop|desktop|machine|server|box)\b/iu;

/**
 * The machine a session is on, in a sentence: "the MacBook Pro", "the Studio Mac", a name with no kind in it as written,
 * else "its machine". Never the host name it gave itself (`hostName`).
 */
export function hostSaid(host: string | null, among: readonly (string | null)[] = []): string {
  const n = hostName(host, among);
  return n === null ? 'its machine' : KIND.test(n) ? `the ${n}` : n;
}

/** Whether a message to this session now lands between two of its steps rather than at once. */
export const isBusy = (s: Pick<Session, 'state'>): boolean => s.state === 'working';

/**
 * THE ROUTE, SAID HONESTLY: which session and machine it goes to, and when it is read. A working session reads it
 * between two steps; one waiting on him or done with its turn reads it at once; a quiet one when it is next heard from;
 * a stopped or ended one not until it starts again.
 */
export function routeLine(s: Pick<Session, 'name' | 'state' | 'where' | 'asking' | 'resumes'>, among: readonly (string | null)[] = []): string {
  const to = `The ${s.name} session on ${hostSaid(s.where.host, among)}.`;
  switch (s.state) {
    case 'working':
      return `${to} It is working on your last ask. Send now and it reads this between two steps.`;
    case 'silent':
      return `${to} It has gone quiet, so it reads this when it is next heard from.`;
    case 'stopped':
      return `${to} It is stopped, so it reads this when it starts again.`;
    /* A MESSAGE TO AN ENDED SESSION IS STILL ITS OWN (`packages/record/src/methods/restart.ts`): a Claude Code session is
       started again on its machine, or held until that machine wakes; any other waits until it runs again. */
    case 'ended':
      return s.resumes
        ? `${to} It has ended. This starts it again there, or waits until that machine wakes.`
        : `${to} It has ended. BrainDog starts it again where it can, else this waits until it runs again.`;
    default:
      return `${to} It is open and waiting, so it reads this at once.`;
  }
}

/** The same, short, for a phone's footer. */
export function routeShort(s: Pick<Session, 'state' | 'where'>, among: readonly (string | null)[] = []): string {
  const to = `To ${hostSaid(s.where.host, among)}.`;
  if (s.state === 'working') return `${to} It is mid-task: send now, or queue.`;
  if (s.state === 'silent') return `${to} It reads this when next heard from.`;
  if (s.state === 'stopped' || s.state === 'ended') return `${to} It reads this when it starts again.`;
  return `${to} It reads this at once.`;
}

/**
 * Where a new session's first message goes, said by what the record offered to start it. `asked` is false while the
 * record has not answered yet: the message then waits for that answer before it goes. A record that offers nowhere
 * holds it for the next session on the project, as `tellNew` sends it.
 */
export function newRouteLine(project: string | null, start: 'mac' | 'next' | null, host: string | null, asked = true): string {
  if (project === null) return `Pick a project, and BrainDog says where the new session starts.`;
  if (!asked) return `A new session on ${project}. BrainDog is finding where it can start.`;
  if (start === 'mac') return `A new session on ${project}, started on ${hostSaid(host)} with the project’s context. It opens under Working.`;
  return `No session can be started from here right now. The next one that opens on ${project} reads this first.`;
}

/* ── who a message goes to ──────────────────────────────────────────────── */

/**
 * WHO THE TELL BOX SENDS TO. Once he picks a session or starts typing, `to` holds it, and it never changes under him: a
 * session that stops or ends while he types is still the one the message goes to, as last seen (`kept`), and the route
 * line says what that means. Until then it is the session that needs him, else the one working, else a new one.
 */
export function targetOf(to: string | null, sessions: readonly Session[], open: readonly Session[], kept: Session | null): Session | 'new' {
  if (to === 'new') return 'new';
  if (to === null) return open[0] ?? 'new';
  return sessions.find((s) => s.run === to) ?? (kept?.run === to ? kept : null) ?? unseen(to);
}

/** A session named by its run alone, never read: said as gone quiet, which is all that is known of it. */
const unseen = (run: string): Session => ({
  run,
  name: run,
  project: null,
  state: 'silent',
  word: '',
  now: '',
  lastAsk: null,
  model: null,
  asks: null,
  steps: null,
  builders: null,
  tokens: null,
  compactions: null,
  lastAt: null,
  where: { host: null, cwd: null },
  asking: null,
});

/** The To row's sessions: every open one, and the one he is writing to when it is no longer open, so it stays named. */
export const toRow = (open: readonly Session[], target: Session | 'new'): Session[] =>
  target === 'new' || open.some((s) => s.run === target.run) ? [...open] : [...open, target];

/* ── a message on its way ───────────────────────────────────────────────── */

export type Track = { sent: string; delivered: string | null; read: string | null; answered: string | null };

export type TrackStep = { label: string; at: string; state: 'on' | 'next' | 'off' };

/** How far a message got: 0 sent, 1 delivered, 2 read, 3 replied. */
export const reached = (t: Track): number => (t.answered !== null ? 3 : t.read !== null ? 2 : t.delivered !== null ? 1 : 0);

/**
 * THE STEPS, each with its time where the record has one, and the line under them: Sent, Delivered, Replied, with Read
 * between only where the record says it was read (it says so only when the agent's own take marks it seen). A message
 * held for the next stop (`queued`) shows no next step pulsing: it is waiting on purpose.
 */
export function trackOf(t: Track, o: { now: number; zone?: string; fresh: boolean; busy: boolean; queued: boolean; host: string | null }): { steps: TrackStep[]; note: string; held: boolean } {
  const r = reached(t);
  const held = o.queued && r === 1;
  const at = (iso: string | null) => (iso ? clock(iso, o.now, o.zone) : '');
  const rows: [string, string | null][] = [
    ['Sent', t.sent],
    [o.fresh ? 'Session started' : 'Delivered', t.delivered],
    ...(t.read !== null ? [['Read', t.read] as [string, string | null]] : []),
    ['Replied', t.answered],
  ];
  /* THE LAST STEP REACHED, by place in the rows drawn: a reply is the last row whether Read is drawn or not. */
  const s = r === 3 ? rows.length - 1 : r === 2 ? 2 : r;
  const steps = rows.map(([label, when], i): TrackStep => ({ label, at: i <= s ? at(when) : '', state: i <= s ? 'on' : i === s + 1 && !held ? 'next' : 'off' }));
  const note =
    r === 0
      ? `On its way to ${hostSaid(o.host)}.`
      : held
        ? 'Held for its next stop. It reads this when the step it is on ends.'
        : r === 1
          ? o.busy
            ? 'Delivered. It reads this between two steps.'
            : 'Delivered. It reads this at once.'
          : r === 2
            ? 'Read. Its reply lands here and on Today.'
            : 'It replied.';
  return { steps, note, held };
}

/** How soon the screen asks where his messages are after one moved, and the longest it waits while none moves. */
export const FOLLOW_FIRST_MS = 5_000;
export const FOLLOW_MOST_MS = 60_000;

/** The wait before the next ask: back to the first after a message moved a step, else twice the last, at most a minute. */
export const followAfter = (last: number, moved: boolean): number => (moved ? FOLLOW_FIRST_MS : Math.min(FOLLOW_MOST_MS, Math.max(FOLLOW_FIRST_MS, last) * 2));

/* ── today, in numbers ──────────────────────────────────────────────────── */

/** "Today, since 08:12", or "Today" when the record does not say since when. */
export const sinceTitle = (t: Today, now: number, zone?: string): string => (t.since ? `Today, since ${clock(t.since, now, zone)}` : 'Today');

/** The words under the flow: steps by how many sessions and builders. */
export function flowSaid(t: Today): { asks: string; asksWord: string; steps: string | null; stepsWord: string } {
  const by = [t.sessions !== null ? pl(t.sessions, 'session') : null, t.builders !== null && t.builders > 0 ? pl(t.builders, 'builder') : null].filter((x): x is string => x !== null);
  return {
    asks: num(t.asks ?? 0),
    asksWord: (t.asks ?? 0) === 1 ? 'message from you' : 'messages from you',
    steps: t.steps !== null ? num(t.steps) : null,
    stepsWord: by.length > 0 ? `steps by ${by.join(' and ')}` : 'steps',
  };
}

/** The line under the flow: tokens and summaries, only where the record counted them. */
export function flowSub(t: Today, compactions: number): string | null {
  const parts: string[] = [];
  if (t.tokens !== null && t.tokens > 0) parts.push(`About ${tokensSaid(t.tokens)} written.`);
  if (compactions > 0) parts.push(`Context was summarised ${times(compactions)}; nothing was lost here.`);
  return parts.length > 0 ? parts.join(' ') : null;
}

export type LaneMark = { at: number };
export type LaneRow = {
  run: string;
  name: string;
  bars: { from: number; width: number }[];
  ticks: number[];
  sums: number[];
  handovers: number[];
};

/**
 * TODAY'S LANES AS POSITIONS, each a fraction of the day from `since` to `now` (0 to 1): the working spans as bars, his
 * messages as ticks, summaries as rings and handovers as arrows. An idle span is not drawn; a bar too short to see is
 * drawn at its least width by the screen.
 */
export function lanesOf(lanes: readonly Lane[], sessions: readonly Pick<Session, 'run' | 'name'>[], from: number, to: number): LaneRow[] {
  const span = Math.max(1, to - from);
  const x = (iso: string) => Math.min(1, Math.max(0, (Date.parse(iso) - from) / span));
  const name = new Map(sessions.map((s) => [s.run, s.name]));
  return lanes
    .filter((l) => name.has(l.run))
    .map((l) => ({
      run: l.run,
      name: name.get(l.run)!,
      bars: l.spans.filter((s) => s[2] === 'working').map((s) => ({ from: x(s[0]), width: Math.max(0, x(s[1]) - x(s[0])) })).filter((b) => b.width > 0 || b.from < 1),
      ticks: l.asks.map(x),
      sums: l.compactions.map(x),
      handovers: l.handovers.map(x),
    }));
}

/** The hour marks under the lanes: every four hours, or two on a short day, each with its fraction. */
export function axisOf(from: number, to: number, zone?: string): { at: number; label: string }[] {
  const span = to - from;
  if (span <= 0) return [];
  const step = span <= 8 * 3_600_000 ? 2 : 4;
  const out: { at: number; label: string }[] = [];
  const hourOf = (ms: number) => Number(new Intl.DateTimeFormat('en-GB', { ...(zone ? { timeZone: zone } : {}), hour: '2-digit', hourCycle: 'h23' }).format(ms));
  /* THE FIRST WHOLE HOUR AT OR AFTER `from`, then each hour after it whose number is a multiple of the step. */
  let t = Math.ceil(from / 3_600_000) * 3_600_000;
  for (; t <= to; t += 3_600_000) {
    const h = hourOf(t);
    if (h % step !== 0) continue;
    const at = (t - from) / span;
    if (at < 0.04 || at > 0.96) continue;
    out.push({ at, label: `${String(h).padStart(2, '0')}:00` });
  }
  return out;
}

/* ── the relay between sessions ─────────────────────────────────────────── */

/** One relay as the board says it; `run` is the session it opens, `null` for one with no session to open. */
export type RelayLine = { key: string; from: string; to: string; read: boolean; when: string; text: string; status: string; run: string | null };

/** One relay, worded: who to whom, when, its words, and how far it got. */
export function relayLine(r: Relay, now: number, zone?: string): RelayLine {
  const at = (iso: string | null) => (iso ? ` ${hm(iso, zone)}` : '');
  const status = [
    r.restart ? restartSaid(r.restart, (iso) => hm(iso, zone)) : null,
    r.delivered !== null ? `Delivered${at(r.delivered)}` : null,
    r.read !== null ? `read${at(r.read)}` : null,
    r.answered !== null ? `replied${at(r.answered)}` : null,
  ].filter((x): x is string => x !== null);
  return {
    key: r.id,
    from: r.from.name,
    to: r.to?.name ?? 'whoever is next',
    read: r.kind === 'read',
    when: clock(r.at, now, zone),
    text: r.text,
    status: r.kind === 'read' ? '' : status.length > 0 ? status.join(' · ') : 'Not delivered yet',
    run: r.to?.run ?? r.from.run,
  };
}

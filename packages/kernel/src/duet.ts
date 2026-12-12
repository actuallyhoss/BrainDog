/**
 * Claude Duet, the agent that checks in on its own (Duet build of 12 Dec): what the record keeps of it and how it reads
 * that. Pure: the kernel and the record hand it rows and prefs, and it says what they add up to.
 *
 * ONE SESSION A DAY, CHECKS INSIDE IT. Duet has no hooks and no machine. It comes back every few hours, reads what is new,
 * does a little and goes. Its calls on one day join one run (`DUET_JOIN_MS`, the same day in the record's zone), and a
 * call after a gap of `CHECK_GAP_MS` or more starts a check on that run: when it began, what kind, how much it read and
 * how many calls it made. The checks are a pref keyed by the run's row id (`DUET_CHECKS`), so they need no table, and the
 * start of each is kept per identity too (`DUET_STARTS`, `token:duet`) so its cadence is learned across days.
 *
 * WHAT IS NEW FOR IT IS ITS OWN MARK (`AGENT_SINCE`, `token:kind`): it moves only when the agent says `seen`, so a check
 * that dies before it finished reads the same things again next time.
 *
 * IDENTITY IS THE CALL'S OWN WORD. Claude chat, Duet and cloud Claude Code can share one sign-in, so a call is Duet's
 * only when it says so (`agent: "duet"`) or its app's name says Duet. A call that does not is what its app says it is.
 */

import type { Json } from './coerce.ts';

/** The kind, as the runs list holds it (migration 50), and what a person calls it. */
export const DUET = 'duet';
export const DUET_NAME = 'Claude Duet';

/** How long after its last call a Duet call still joins the same run, when it is the same day in the record's zone. */
export const DUET_JOIN_MS = 12 * 60 * 60_000;
/** The gap with no call after which a Duet call starts a new check. */
export const CHECK_GAP_MS = 20 * 60_000;
/** The cadence assumed before there are gaps to learn it from: every three hours. */
export const CADENCE_DEFAULT_MS = 3 * 60 * 60_000;
/** The shortest and the longest a learned cadence is taken to be. */
export const CADENCE_MIN_MS = 30 * 60_000;
export const CADENCE_MAX_MS = 12 * 60 * 60_000;
/** A lease is this many cadences: an instruction a check-in agent took goes back to waiting after it. */
export const LEASE_CADENCES = 2;

/** Where each Duet run's checks are kept, by the run's row id, as the record's own pref. */
export const DUET_CHECKS = 'braindog:duet-checks';
/** Where each Duet identity's check starts are kept, newest last, by `token:duet`. */
export const DUET_STARTS = 'braindog:duet-starts';
/** Where each agent identity's "since" mark is kept, by `token:kind`: `{ up_to, at }`. */
export const AGENT_SINCE = 'braindog:agent-since';

/** The most checks one run keeps, and the most starts one identity keeps. */
export const CHECKS_MOST = 48;
export const STARTS_MOST = 30;

/** What a check is called when the agent says nothing of it. */
export const CHECK_KIND_DEFAULT = 'Check';
/** The longest kind and the longest words a check keeps. */
export const CHECK_KIND_MOST = 40;
export const CHECK_WORDS_MOST = 400;

/** One check as it is kept. `chars` is what it was answered; a token is about four characters. */
export type DuetCheck = {
  at: string;
  kind: string;
  chars: number;
  calls: number;
  /** When its last call was answered. */
  last: string;
  did: string | null;
  out: string | null;
  /** Its `since` said nothing was new. */
  nothing_new: boolean;
  /** Handles it took, passed or answered in this check. */
  instructions: string[];
};

/** A check as an app reads it. */
export type CheckSaid = {
  at: string;
  kind: string;
  read_tokens: number;
  calls: number;
  wrote: number;
  nothing_new: boolean;
  did: string | null;
  out: string | null;
  instructions: string[];
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Whether a call's hints say it is Claude Duet: it claims so, or its app's name says Duet. */
export function duetSaid(hints: { agent?: string | undefined; client?: string | undefined } | null | undefined): boolean {
  if (!hints) return false;
  return hints.agent === DUET || (typeof hints.client === 'string' && /duet/iu.test(hints.client));
}

/** A check's kind as the agent said it, cut and plain, or the default. */
export function checkKind(said: unknown): string {
  const s = str(said);
  if (s === null) return CHECK_KIND_DEFAULT;
  const plain = s.replace(/\s+/gu, ' ');
  return [...plain].slice(0, CHECK_KIND_MOST).join('');
}

/** Words an agent said of a check, cut, or `null`. */
export function checkWords(said: unknown): string | null {
  const s = str(said);
  return s === null ? null : [...s.replace(/\s+/gu, ' ')].slice(0, CHECK_WORDS_MOST).join('');
}

/** One run's checks as the pref holds them, oldest first; anything not of the shape is passed over. */
export function checksOf(held: unknown): DuetCheck[] {
  const list = typeof held === 'object' && held !== null && Array.isArray((held as { checks?: unknown }).checks) ? (held as { checks: unknown[] }).checks : [];
  return list.flatMap((c): DuetCheck[] => {
    if (typeof c !== 'object' || c === null) return [];
    const o = c as Record<string, unknown>;
    const at = str(o.at);
    if (at === null) return [];
    return [
      {
        at,
        kind: checkKind(o.kind),
        chars: num(o.chars),
        calls: num(o.calls),
        last: str(o.last) ?? at,
        did: str(o.did),
        out: str(o.out),
        nothing_new: o.nothing_new === true,
        instructions: Array.isArray(o.instructions) ? o.instructions.filter((i): i is string => typeof i === 'string').slice(0, 20) : [],
      },
    ];
  });
}

/** The pref value for a run's checks, the newest `CHECKS_MOST`. */
export function checksHeld(checks: readonly DuetCheck[]): Json {
  return { checks: checks.slice(-CHECKS_MOST) } as unknown as Json;
}

/**
 * One call of a Duet run, counted on its checks: a new check when there is none or the last call was `CHECK_GAP_MS` or
 * more ago, else the newest. `chars` is the answer's size; `kind` is what the call said the check is, if it said.
 * Answers the checks as they are now and whether this call began one.
 */
export function heardCall(checks: readonly DuetCheck[], nowMs: number, said: { chars?: number; kind?: string | null }): { checks: DuetCheck[]; began: boolean } {
  const now = new Date(nowMs).toISOString();
  const out = [...checks];
  const last = out.at(-1);
  const gap = last === undefined ? Number.POSITIVE_INFINITY : nowMs - Date.parse(last.last);
  const began = last === undefined || !(gap < CHECK_GAP_MS);
  if (began) out.push({ at: now, kind: checkKind(said.kind), chars: 0, calls: 0, last: now, did: null, out: null, nothing_new: false, instructions: [] });
  const cur = out.at(-1)!;
  const kind = said.kind === undefined || said.kind === null ? cur.kind : checkKind(said.kind);
  out[out.length - 1] = { ...cur, kind, chars: cur.chars + num(said.chars), calls: cur.calls + (said.chars === undefined ? 0 : 1), last: now };
  return { checks: out, began };
}

/** The starts one identity keeps, newest last. */
export function startsOf(held: unknown): string[] {
  const list = typeof held === 'object' && held !== null && Array.isArray((held as { starts?: unknown }).starts) ? (held as { starts: unknown[] }).starts : [];
  return list.filter((s): s is string => typeof s === 'string' && Number.isFinite(Date.parse(s))).slice(-STARTS_MOST);
}

/**
 * HOW OFTEN IT CHECKS IN, learned from the gaps between its check starts: the median gap of those shorter than
 * `CADENCE_MAX_MS` (a night is not a cadence), held between the shortest and the longest, or the default when fewer than
 * two gaps are known.
 */
export function cadenceOf(starts: readonly string[]): number {
  const ms = starts.map((s) => Date.parse(s)).filter(Number.isFinite).sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < ms.length; i++) {
    const g = ms[i]! - ms[i - 1]!;
    if (g >= CHECK_GAP_MS && g < CADENCE_MAX_MS) gaps.push(g);
  }
  if (gaps.length < 2) return CADENCE_DEFAULT_MS;
  gaps.sort((a, b) => a - b);
  const mid = gaps.length % 2 === 1 ? gaps[(gaps.length - 1) / 2]! : (gaps[gaps.length / 2 - 1]! + gaps[gaps.length / 2]!) / 2;
  return Math.min(CADENCE_MAX_MS, Math.max(CADENCE_MIN_MS, Math.round(mid)));
}

/** When it is expected next: its newest check's start plus its cadence, or `null` before its first. */
export function nextCheckAt(lastStart: string | null, cadenceMs: number): string | null {
  if (lastStart === null) return null;
  const at = Date.parse(lastStart);
  return Number.isFinite(at) ? new Date(at + cadenceMs).toISOString() : null;
}

/** The lease an instruction a check-in agent took is held for: `LEASE_CADENCES` of its cadence. */
export const leaseMsOf = (cadenceMs: number): number => LEASE_CADENCES * cadenceMs;

/** The key an identity's marks are kept under: its token and its kind. */
export const identityKey = (token: string, kind: string): string => `${token}:${kind}`;

/** The local midnight before `nowMs` in `tz`, as an instant: the first quarter hour whose local day is today's. */
export function dayStartIn(nowMs: number, tz: string | null | undefined): string {
  let zone = tz ?? 'UTC';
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

/** The earliest `last_seen` a Duet run may have and still be joined: twelve hours back, and never before today began. */
export function duetJoinSince(nowMs: number, tz: string | null | undefined): string {
  const back = new Date(nowMs - DUET_JOIN_MS).toISOString();
  const day = dayStartIn(nowMs, tz);
  return back > day ? back : day;
}

/** A check as an app reads it, with how many log lines its run signed while it lasted (`wrote`). */
export function checkSaid(c: DuetCheck, wrote: number): CheckSaid {
  return {
    at: c.at,
    kind: c.kind,
    read_tokens: Math.round(c.chars / 4),
    calls: c.calls,
    wrote,
    nothing_new: c.nothing_new && wrote === 0,
    did: c.did,
    out: c.out,
    instructions: c.instructions,
  };
}

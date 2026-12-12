/**
 * CLAUDE DUET ON THE AGENTS SCREENS AND TODAY (the Duet build of 12 Dec; the shapes are `duet-build-2026-12-12/
 * contract.md`). Duet is an agent with no hooks that comes back on its own every few hours: one session a day, with
 * checks inside it. Everything here is what the screens say about it, read off the record's own answers:
 *
 *   a session (board, presence)  `agent: 'duet'`, `reach: 'next_check'`, `next_check_at`, `checks_today`, ... (§2)
 *   a session a pass-on started  `started_with: 'IN3'`, `started_by: 'Claude Duet'`, `started_at` (§2, §5)
 *   its day (`conversation`)     `checks[]`: `{ at, kind, read_tokens, calls, wrote, nothing_new, did, out, instructions }` (§3)
 *   an instruction               `trail[]`: `{ step, at, by, run, note }`, `lease_until`, `passable`, `pass_note` (§4, §5)
 *   his since (`whatsNew`)       each line's `card`: `{ who, title, sub, tone }` (§9)
 *
 * WHERE THE RECORD SAYS NONE OF IT, NOTHING IS DRAWN: a record without Duet looks exactly as it did. Every field is read
 * by name and a shape that moved a little draws what it still holds, as `convo-shape.ts` reads the rest.
 *
 * HONEST REACH. Duet reads what he says at its next check, never "within 15 seconds"; a session on his machine does.
 *
 * PURE, so `node --test` can read every line of it. The screens are `Board.svelte`, `DuetDay.svelte` and Today's top.
 */

import { clock, hm, num, pl, times, type Tone, type Track, type TrackStep } from './board.ts';
import { hostName, type DuetFacts, type Session } from './convo-shape.ts';

export { duetFactsOf, type DuetFacts, type Reach } from './convo-shape.ts';

/** The kind the record gives Duet's sessions, and the name every screen calls it by. */
export const DUET = 'duet';
export const DUET_NAME = 'Claude Duet';

type O = Record<string, unknown>;
const obj = (v: unknown): O | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as O) : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const iso = (v: unknown): string | null => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** Whether a session is Duet's: its kind says so, or it is reached only at its next check. */
export const isDuet = (s: Pick<DuetFacts, 'agent' | 'reach'>): boolean => s.agent === DUET || s.reach === 'next_check';

/** Duet's session on the board, the newest where there are two (one per key a day), or `null`. */
export function duetOf<S extends Pick<Session, 'run' | 'lastAt'> & DuetFacts>(sessions: readonly S[]): S | null {
  const last = (s: S): number => Date.parse(s.lastCheckAt ?? s.lastAt ?? '') || 0;
  return sessions.filter(isDuet).sort((a, b) => last(b) - last(a))[0] ?? null;
}

/** "the Kiln session" for a session's name as the trail says it ("Kiln session"), any other name as it is. */
export const theSaid = (name: string): string => (/\bsession$/iu.test(name) ? `the ${name}` : name);

/* ── its checks ─────────────────────────────────────────────────────────── */

/** One check inside Duet's session: when, what kind, what it read, wrote, did and left, and the handles it touched. */
export type Check = {
  at: string;
  kind: string;
  readTokens: number | null;
  calls: number | null;
  wrote: number;
  did: string;
  out: string;
  nothing: boolean;
  handles: string[];
};

/** What a check that found nothing says of itself, where an older record sends no `nothing_new`. */
const NOTHING = /^nothing new\b/iu;

/** One check as the record answered it, or `null` for one with no time. */
export function checkOf(v: unknown): Check | null {
  const o = obj(v);
  const at = iso(o?.at);
  if (o === null || at === null) return null;
  const did = text(o.did) ?? '';
  return {
    at,
    kind: text(o.kind) ?? 'Check',
    readTokens: count(o.read_tokens),
    calls: count(o.calls),
    wrote: count(o.wrote) ?? 0,
    did,
    out: text(o.out) ?? '',
    nothing: typeof o.nothing_new === 'boolean' ? o.nothing_new : NOTHING.test(did),
    handles: Array.isArray(o.instructions) ? o.instructions.map(text).filter((h): h is string => h !== null) : [],
  };
}

/** A session's checks, oldest first. */
export function checksOf(v: unknown): Check[] {
  if (!Array.isArray(v)) return [];
  return v
    .map(checkOf)
    .filter((c): c is Check => c !== null)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** "190 tokens", "2,380 tokens". */
export const tokensRead = (n: number): string => pl(n, 'token');

/* ── when it is next heard ──────────────────────────────────────────────── */

const QUARTER = 15 * 60_000;
const quarter = (at: number): string => new Date(Math.round(at / QUARTER) * QUARTER).toISOString();

/**
 * "about 18:00": the record's estimate of its next check, to the nearest quarter hour, since it is an estimate. A time
 * already past says "any time now", as the check is late rather than gone; none (before its first check) says nothing.
 */
export function aboutSaid(next: string | null | undefined, now: number, zone?: string): string | null {
  const at = Date.parse(next ?? '');
  if (!Number.isFinite(at)) return null;
  return at <= now ? 'any time now' : `about ${hm(quarter(at), zone)}`;
}

/** The clock time alone, for a toast or a timeline: "18:00", or `null`. */
export function aboutClock(next: string | null | undefined, now: number, zone?: string): string | null {
  const at = Date.parse(next ?? '');
  return Number.isFinite(at) && at > now ? hm(quarter(at), zone) : null;
}

/**
 * THE MACHINE A SESSION THAT HEARS HIM IN SECONDS IS ON, for the urgent half of Duet's reach line: a session with hooks,
 * else any open session with a machine, by the name people call it ("MacBook Pro"). `null` where none is open.
 */
export function quickHost(sessions: readonly (Pick<Session, 'state' | 'where'> & DuetFacts)[]): string | null {
  const open = sessions.filter((s) => !isDuet(s) && s.state !== 'ended' && s.state !== 'stopped' && s.where.host);
  const best = open.find((s) => s.reach === 'hooks') ?? open[0];
  return best ? hostName(best.where.host, open.map((s) => s.where.host)) : null;
}

/**
 * WHERE A WORD TO DUET GOES, SAID HONESTLY: at its next check, about when, and for anything urgent a session on his
 * machine, which hears him within seconds. Never "15 seconds" for Duet itself.
 */
export function duetReach(about: string | null, host: string | null): string {
  const when = about ? `at its next check, ${about}` : 'at its next check, every few hours';
  const urgent = host ? ` Urgent? Send it to a session on your ${host}: those hear you within 15 seconds.` : '';
  return `${DUET_NAME} reads this ${when}.${urgent}`;
}

/** The toast once a word to Duet is sent: "Told Claude Duet. It reads this at its 18:00 check." */
export const toldDuet = (clockAt: string | null): string => `Told ${DUET_NAME}. ${clockAt ? `It reads this at its ${clockAt} check.` : 'It reads this at its next check.'}`;

/**
 * A WORD TO DUET ON ITS WAY: Sent, then Read at its next check (where its take marks it seen), then Answered. Never
 * "Delivered" and never a pulse of seconds: nothing reaches Duet until it comes back on its own.
 */
export function duetTrack(t: Track, o: { now: number; zone?: string; about: string | null }): { steps: TrackStep[]; note: string } {
  const at = (x: string | null): string => (x ? clock(x, o.now, o.zone) : '');
  const read = t.read ?? (t.delivered || null);
  const steps: TrackStep[] = [
    { label: 'Sent', at: at(t.sent), state: 'on' },
    { label: read ? 'Read' : 'Read at its next check', at: at(read), state: read ? 'on' : 'next' },
    { label: 'Answered', at: at(t.answered), state: t.answered ? 'on' : read ? 'next' : 'off' },
  ];
  const note = t.answered
    ? 'It answered.'
    : read
      ? 'Read at its check. Its answer lands here and on Today.'
      : `It reads this at its next check${o.about ? `, ${o.about}` : ''}. BrainDog keeps it as an instruction until then.`;
  return { steps, note };
}

/** "Checks every few hours · 5 checks today, 1 found nothing new · next about 18:00", only what the record counted. */
export function checksLine(n: number | null, quiet: number | null, about: string | null): string {
  const today = n === null ? null : n === 0 ? 'No check yet today' : `${pl(n, 'check')} today${quiet ? `, ${num(quiet)} found nothing new` : ''}`;
  return ['Checks every few hours', today, about ? `next ${about}` : null].filter((x): x is string => x !== null).join(' · ');
}

/** The line under its name on its own page: "One session today (S9) · 5 checks since 07:30 · next about 18:00". */
export function daySub(run: string, checks: readonly Pick<Check, 'at'>[], n: number | null, about: string | null, zone?: string): string {
  const first = checks[0]?.at ?? null;
  const many = n ?? checks.length;
  const said = many > 0 ? `${pl(many, 'check')}${first ? ` since ${hm(first, zone)}` : ''}` : 'No check yet today';
  return [`One session today (${run})`, said, about ? `next ${about}` : null].filter((x): x is string => x !== null).join(' · ');
}

/** "Next check about 18:00 · last 16:02 wrote the week's recap": Today's row for Duet, only what the record says. */
export function nowLine(about: string | null, lastAt: string | null, did: string, zone?: string): string {
  const last = lastAt ? `last ${hm(lastAt, zone)}${did ? ` ${did.charAt(0).toLowerCase()}${did.slice(1)}` : ''}` : did;
  return [about ? `Next check ${about}` : null, last || null].filter((x): x is string => x !== null).join(' · ');
}

/** "Claude Duet checked in 5 times." The day line's second sentence, or `null` before its first check. */
export const checkedIn = (n: number | null | undefined): string | null => (!n ? null : `${DUET_NAME} checked in ${times(n)}.`);

/* ── an instruction passed on by its handle ─────────────────────────────── */

export type TrailStepKind = 'told' | 'taken' | 'passed' | 'answered' | 'let_go';
const STEPS: readonly TrailStepKind[] = ['told', 'taken', 'passed', 'answered', 'let_go'];

/** One step an instruction took. `by` is a name ("You", "Claude Duet", "Kiln session"); `run` the session that did it. */
export type TrailStep = { step: TrailStepKind; at: string; by: string; run: string | null; note: string | null };

/** An instruction's trail as the record answered it, oldest first. */
export function trailOf(v: unknown): TrailStep[] {
  if (!Array.isArray(v)) return [];
  return v
    .flatMap((x): TrailStep[] => {
      const o = obj(x);
      const step = text(o?.step) as TrailStepKind | null;
      const at = iso(o?.at);
      return o !== null && at !== null && step !== null && STEPS.includes(step) ? [{ step, at, by: text(o.by) ?? DUET_NAME, run: text(o.run), note: text(o.note) }] : [];
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** One instruction that Duet took or passed on, as the screens draw it. */
export type PassOn = {
  id: string;
  said: string;
  trail: TrailStep[];
  /** While one holds it, when it comes back to him if nobody answers. */
  leaseUntil: string | null;
  /** The session that took it after the pass, by its run and its name; `null` while none has (or none was passed). */
  holder: { run: string | null; name: string } | null;
  /** Passed on and not taken yet. */
  passable: boolean;
  /** The note Duet passed it on with. */
  note: string | null;
  /** The answer, where there is one. */
  answer: { said: string; at: string | null } | null;
  /** The task it is about, where it names one (`tasks#12`). */
  task: string | null;
};

/** The step of a kind: the first, or the last. */
export const stepOf = (p: Pick<PassOn, 'trail'>, kind: TrailStepKind, last = true): TrailStep | null =>
  (last ? [...p.trail].reverse() : p.trail).find((s) => s.step === kind) ?? null;

/** An instruction from `instructionList`, read for its trail. `null` for one that has none. */
export function passOnOf(v: unknown): PassOn | null {
  const o = obj(v);
  const id = text(o?.id);
  if (o === null || id === null) return null;
  const trail = trailOf(o.trail);
  if (trail.length === 0) return null;
  const passedAt = trail.findIndex((s) => s.step === 'passed');
  const took = passedAt < 0 ? undefined : trail.slice(passedAt + 1).find((s) => s.step === 'taken');
  const replies = Array.isArray(o.replies) ? o.replies.map(obj).filter((r): r is O => r !== null && text(r.said) !== null) : [];
  const last = replies.at(-1);
  const answered = trail.findLast((s) => s.step === 'answered');
  const said = last ? text(last.said) : (text(o.reply) ?? answered?.note ?? null);
  return {
    id,
    said: text(o.said) ?? '',
    trail,
    leaseUntil: iso(o.lease_until),
    holder: took ? { run: took.run ?? text(o.taken_by), name: took.by } : null,
    passable: o.passable === true,
    note: text(o.pass_note),
    answer: said ? { said, at: (last ? iso(last.at) : iso(o.replied_at)) ?? answered?.at ?? null } : null,
    task: text(o.task),
  };
}

/** Whether any step of it is on the day `today` (YYYY-MM-DD) where he is. */
export function onDay(p: Pick<PassOn, 'trail'>, today: string, zone?: string): boolean {
  const f = new Intl.DateTimeFormat('en-CA', { ...(zone ? { timeZone: zone } : {}), year: 'numeric', month: '2-digit', day: '2-digit' });
  return p.trail.some((s) => f.format(Date.parse(s.at)) === today);
}

/** The four steps of the track, in the order they happen: told, taken, passed on, answered (or let go). */
export type TrackStop = { key: TrailStepKind; at: string | null; said: string; done: boolean };

export function trackStops(p: Pick<PassOn, 'trail' | 'holder' | 'passable'>): TrackStop[] {
  const told = stepOf(p, 'told', false);
  const taken = stepOf(p, 'taken', false);
  const passed = stepOf(p, 'passed');
  const answered = stepOf(p, 'answered');
  const letGo = stepOf(p, 'let_go');
  const to = p.holder ? theSaid(p.holder.name) : 'a session';
  return [
    { key: 'told', at: told?.at ?? null, said: `You told ${DUET_NAME}`, done: told !== null },
    { key: 'taken', at: taken?.at ?? null, said: `Taken by ${taken?.by ?? DUET_NAME}`, done: taken !== null },
    { key: 'passed', at: passed?.at ?? null, said: passed && p.passable ? 'Passed on, waits for a session' : `Passed on to ${to}`, done: passed !== null },
    letGo && !answered
      ? { key: 'let_go', at: letGo.at, said: letGo.note ?? `${letGo.by} let it go`, done: true }
      : { key: 'answered', at: answered?.at ?? null, said: `Answered by ${answered ? theSaid(answered.by) : to}`, done: answered !== null },
  ];
}

/** "The Kiln session holds IN3 until 19:30. If nobody answers by then it comes back to you." */
export function leaseLine(p: Pick<PassOn, 'id' | 'holder' | 'leaseUntil' | 'trail'>, zone?: string): string | null {
  if (p.leaseUntil === null || stepOf(p, 'let_go')) return null;
  const who = p.holder ? theSaid(p.holder.name) : DUET_NAME;
  return `${who.charAt(0).toUpperCase()}${who.slice(1)} holds ${p.id} until ${hm(p.leaseUntil, zone)}. If nobody answers by then it comes back to you.`;
}

/** The relay card's line under a pass-on: "Answered on IN3 at 14:41 · comes back to you at 19:30 if nobody answers". */
export function passStatus(p: Pick<PassOn, 'id' | 'trail' | 'leaseUntil' | 'passable'>, zone?: string): string {
  const answered = stepOf(p, 'answered');
  const letGo = stepOf(p, 'let_go');
  if (letGo && !answered) return `${letGo.by} let it go at ${hm(letGo.at, zone)}. It waits for an agent again.`;
  return [
    answered ? `Answered on ${p.id} at ${hm(answered.at, zone)}` : p.passable ? 'Waits for a session to take it' : 'Not answered yet',
    p.leaseUntil ? `comes back to you at ${hm(p.leaseUntil, zone)} if nobody answers` : null,
  ]
    .filter((x): x is string => x !== null)
    .join(' · ');
}

/* ── since he last looked (Today, `whatsNew`'s `card`) ──────────────────── */

/** One line of "Since you last looked": when, who did it (Duet, an agent, a project, a person), what, and its word. */
export type SinceRow = {
  key: string;
  at: string;
  who: { duet: boolean; name: string; project: { id: string; name: string; mark: string | null; hue: number | null } | null };
  title: string;
  sub: string;
  tone: Tone | null;
  word: string | null;
  href: string | null;
};

/** The words a card's tone is said in, on the row's right. */
const TONE_WORD: Readonly<Record<string, [Tone, string]>> = { bad: ['bad', 'Needs you'], good: ['good', 'Done'], info: ['info', 'New'] };

/**
 * THE ROWS OF "SINCE YOU LAST LOOKED", newest first, `most` of them: one row a write (a batch), each said by the card
 * the record put on the line. A quiet card (a small change) is not a row: `more` counts them, and any row past `most`.
 * A line he wrote himself is not news to him.
 */
export function sinceRows(lines: readonly unknown[], o: { you: (actor: string) => boolean; zone?: string; most?: number }): { rows: SinceRow[]; more: number } {
  const most = o.most ?? 5;
  const seen = new Set<string>();
  const rows: SinceRow[] = [];
  let more = 0;
  for (const raw of lines) {
    const l = obj(raw);
    const card = obj(l?.card);
    const id = text(l?.id);
    const ts = iso(l?.ts);
    const title = text(card?.title);
    if (l === null || card === null || id === null || ts === null || title === null || o.you(text(l.actor) ?? '')) continue;
    const batch = text(l.batch) ?? id;
    if (seen.has(batch)) continue;
    seen.add(batch);
    const tone = TONE_WORD[text(card.tone) ?? ''];
    if (!tone || rows.length >= most) {
      more += 1;
      continue;
    }
    const w = obj(card.who);
    const kind = text(w?.kind);
    const project = kind === 'project' && text(w?.name) ? { id: text(w?.id) ?? text(w?.name)!, name: text(w?.name)!, mark: text(w?.mark), hue: count(w?.hue) } : null;
    const register = text(l.register);
    const seq = count(l.seq);
    rows.push({
      key: batch,
      at: hm(ts, o.zone),
      who: { duet: kind === 'agent' && text(w?.agent) === DUET, name: text(w?.name) ?? 'BrainDog', project },
      title,
      sub: text(card.sub) ?? '',
      tone: tone[0],
      word: tone[1],
      href: register && seq !== null ? `/r/${register}/${String(seq)}` : null,
    });
  }
  return { rows, more };
}

/** "and 38 smaller changes", or `null` for none. */
export const moreSaid = (n: number): string | null => (n <= 0 ? null : n === 1 ? 'and 1 smaller change' : `and ${num(n)} smaller changes`);

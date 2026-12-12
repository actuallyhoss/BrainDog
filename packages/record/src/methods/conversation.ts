/**
 * Claude Code sessions kept as conversations (agents rewrite, 2 Dec 2026): the hooks' lines in, and the owner's two reads
 * out, the Agents board and one conversation, and his "Forget this conversation".
 *
 * IN: `conversationAdd`, a token's call from the session's own command line, as `pulse` is: the lines its hooks wrote
 * since the last call, each from what Claude Code handed the hook on standard input. The transcript file is never read,
 * on his machine or here. The record finds the caller's run as `pulse` finds it, reads every line field by field and cuts
 * every text again (`convoLineOf`), and keeps each once by its id. Only an owner's agents' lines are kept, and only while
 * his switch (`agents.keep_conversations`, absent is on) says so: off, the answer says `off` and the hooks stop sending.
 *
 * OUT: `agentsBoard` and `conversation`, the owner's alone, in a browser. No token, no agent working on his word and no
 * other member is handed a line: `admin` and then a person, every time. The state of each session is worked out here
 * from its lines and its run (`conversation-turns.ts`), never on a screen.
 *
 * MARK CHECKED (`conversationCheck`, 3 Dec): what a session's last turn left him to check, marked checked up to now,
 * so it reads Ready until it leaves something new. A mark of the record's own per run (`CHECK_MARKS`), never a row or
 * an event, holding the time of the newest thing it covered: that time is the session's machine's, as the cards'
 * are, so a machine clock ahead of the record's or behind it never covers a thing left after the press.
 */

import type { Refusal, Result } from '@braindog/ports';
import { ok } from '@braindog/ports';
import {
  CONVO_SEND_MOST,
  INSTRUCTIONS,
  convoLineOf,
  convoOf,
  convoRuns,
  forgetConvo,
  instructionOf,
  keepConvo,
  liveStateOf,
  sessionDeclaration,
  type CheckSaid,
  type Entry,
  type Instr,
  type KeptLine,
  type RunnerHeard,
} from '@braindog/kernel';

import type { CallContext } from '../index.ts';
import type { RecordDeps } from './index.ts';
import { OWN_RUN, trailOf } from './instructions.ts';
import { checksFor, duetRunsToday, runExtras } from './duet.ts';
import { AWAKE_MS, restarts, resumable } from './restart.ts';
import { STATE_ORDER, dayStart, laneOf, leftOf, sessionOf, sheetOf, turnsOf, type Lane, type Project, type Relay, type RunFacts, type Session, type Sheet, type Turn } from './conversation-turns.ts';

/** His switch: absent or `true` keeps his agents' conversations, `false` keeps none and stops the hooks sending. */
export const KEEP_CONVERSATIONS_PREF = 'agents.keep_conversations';

/** The kernel's own list of runs, whose rows are spoken `S47`. */
const RUN = sessionDeclaration().body as unknown as { id: string; seq_prefix: string; title: string };

/** The most turns one read of a conversation hands back, the latest; `from` and `to` page further. */
export const TURNS_MOST = 40;
/** The most sessions the board names. */
export const BOARD_MOST = 40;
/** The most lines of one session the board reads to say its state, and of its day to draw its lane. */
export const BOARD_LINES = 2_000;
/**
 * The most lines one read of a conversation takes, the latest: a session's every line was read and parsed on each open,
 * up to the kernel's twenty thousand. Turns before these are said as earlier lines not shown.
 */
export const CONVERSATION_LINES = 5_000;

const ADD_TAKES = ['lines'] as const;
const READ_TAKES = ['run', 'from', 'to'] as const;
const CHECK_TAKES = ['run', 'undo'] as const;

/** Where his "Mark checked" is kept, by the run's row id: `{ to, at, was }`, as the record's own pref. */
export const CHECK_MARKS = 'braindog:convo-check';
/** The most marks kept, the newest; and the age past which one is dropped, since a run that old is long done. */
export const CHECK_MARKS_MOST = 200;
export const CHECK_MARK_DAYS = 30;

/** One run's mark: the newest thing it covers (`to`, the machine's time), when he pressed, and the mark it replaced. */
type CheckMark = { to: string; at: string; was: string | null };
const markOf = (v: unknown): CheckMark | null => {
  const m = typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null;
  return m !== null && typeof m.to === 'string' && typeof m.at === 'string' ? { to: m.to, at: m.at, was: typeof m.was === 'string' ? m.was : null } : null;
};

export type ConversationAdded = { run: string | null; kept: number; dropped: number; off: boolean };

/** What one send of lines came to, for `conversationAdd` and for a pulse that carried them (`pulse`'s `convo`). */
export type LinesKept = { kept: number; dropped: number; off: boolean };

/**
 * One session's lines kept for its run, as `conversationAdd` keeps them and `pulse` keeps the ones it carries: his only,
 * an owner's agents' while his switch is on, each read field by field (`convoLineOf`) and kept once by its id.
 */
export function keepLinesFor(deps: Pick<RecordDeps, 'sql' | 'clock'>, ctx: CallContext, runId: string, raw: readonly unknown[]): LinesKept {
  const p = ctx.principal;
  /* HIS ONLY: an owner's agents, while his switch is on. A member's session, or his switch off, keeps nothing. */
  const off =
    p.kind !== 'token' ||
    p.level !== 'owner' ||
    deps.sql.one<{ value: string }>('SELECT value FROM pref WHERE person_id = ? AND key = ?', p.person, KEEP_CONVERSATIONS_PREF)?.value === 'false';
  if (off) return { kept: 0, dropped: raw.length, off: true };
  const now = deps.clock.now();
  const lines = raw.map((l) => convoLineOf(l, now)).filter((l): l is NonNullable<typeof l> => l !== null);
  return { kept: keepConvo(deps.sql, runId, lines), dropped: raw.length - lines.length, off: false };
}
export type AgentsBoard = {
  /** `checks`: Claude Duet's checks since 00:00 (`duet.ts`). */
  today: { since: string; asks: number; steps: number; sessions: number; builders: number; tokens: number | null; checks: number };
  sessions: Session[];
  lanes: Lane[];
  relay: Relay[];
};
/** `checks`: a check-in agent's checks, oldest first; empty for a session that is not one (`checksFor` in `duet.ts`). */
export type Conversation = { session: Session; turns: Turn[]; total: number; sheet: Sheet; checks: CheckSaid[] };

export function methods(deps: RecordDeps) {
  const { kernel, sql, guard, admin, no, clock, tail } = deps;

  /** A person, never a token or an agent on his word: what the owner's reads hold to after `admin`. */
  const personOnly = (ctx: CallContext): Refusal | null =>
    ctx.principal.kind === 'person' && ctx.onWord === undefined && ctx.ordered === undefined && ctx.pressedIn === undefined
      ? null
      : { code: 'NEEDS_BROWSER_SESSION', fix: 'Conversations are read by you, in the app; no agent is handed one.', at: 'principal' };

  const text = (f: Record<string, unknown>, key: string): string | null => (typeof f[key] === 'string' && (f[key] as string).trim() !== '' ? (f[key] as string) : null);
  const spokenOf = (e: Entry): string => `${RUN.seq_prefix}${String(e.seq)}`;
  const zone = (): string => sql.one<{ tz: string | null }>('SELECT tz FROM record LIMIT 1')?.tz ?? 'UTC';

  /** A run's name by its spoken id, or the id when it has none, or for anyone but him. */
  const runName = (ctx: CallContext, spoken: string): string => {
    if ((admin(ctx) ?? personOnly(ctx)) !== null) return spoken;
    const e = kernel.get(spoken);
    return (e && text(e.fields as Record<string, unknown>, RUN.title)) ?? spoken;
  };

  /** The project a run is on, as the board draws it, or `null`, and always `null` for anyone but him. */
  const projectOf = (ctx: CallContext, said: string | null): Project | null => {
    if (said === null || (admin(ctx) ?? personOnly(ctx)) !== null) return null;
    const e = kernel.get(said);
    if (!e) return { id: said, name: said, mark: null, hue: null };
    const f = e.fields as Record<string, unknown>;
    const hue = typeof f.hue === 'number' ? f.hue : null;
    return { id: kernel.nameOf(e.id), name: kernel.titleOfRow(e.id) ?? said, mark: text(f, 'mark') ?? text(f, 'icon') ?? text(f, 'glyph'), hue };
  };

  /**
   * What he told the runs, and what one run handed the next, since `since`; for one run, only its own. The instructions a
   * run wrote are read in one pass over its own creates (`event_actor`), not by a read of the log for each instruction.
   */
  const restart = restarts(deps);
  const relaysOf = (ctx: CallContext, since: string, run: string | null, heard: readonly RunnerHeard[]): Relay[] => {
    const rows = sql.all<{ id: string }>(
      `SELECT e.id FROM entry e WHERE e.register = ? AND e.deleted_at IS NULL AND e.created_at >= ? AND (? IS NULL
         OR json_extract(e.fields, '$.to_run') = ? OR json_extract(e.fields, '$.taken_by') = ? OR json_extract(e.fields, '$.seen_by') = ?
         OR e.id IN (SELECT instruction FROM instruction_seen WHERE run = ?) OR e.id IN (SELECT instruction FROM instruction_delivered WHERE run = ?)
         OR e.id IN (SELECT substr(target, 7) FROM event WHERE actor = ? AND kind = 'create' AND target LIKE 'entry:%'))
       ORDER BY e.created_at DESC LIMIT 100`,
      INSTRUCTIONS,
      since,
      run,
      run,
      run,
      run,
      run,
      run,
      run,
    );
    const out: Relay[] = rows
      .map((r) => instructionOf(sql, r.id))
      .filter((i): i is Instr => i !== null)
      .map((i) => {
        const to = i.to_run ?? i.taken_by;
        const started = restart.of(i, heard);
        return {
          id: i.id,
          from: i.by !== null && /^S[1-9][0-9]*$/u.test(i.by) ? { run: i.by, name: runName(ctx, i.by) } : { run: null, name: i.by === null || i.by === ctx.principal.id ? 'You' : 'Someone on the record' },
          to: to === null ? null : { run: to, name: runName(ctx, to) },
          kind: 'told' as const,
          at: i.at,
          text: i.said,
          delivered: i.delivered_at,
          read: i.seen_at,
          answered: i.replied_at,
          ...(started === null ? {} : { restart: started }),
          lease_until: i.lease_until,
          passable: i.passable,
          pass_note: i.pass_note,
          trail: trailOf(sql, kernel, i, ctx.principal.kind === 'person' ? ctx.principal.id : null),
        };
      });
    /* A RUN THAT HANDED OVER, to the run that took it or to whoever comes next. */
    const handed = sql.all<{ id: string; seq: number; fields: string }>(
      `SELECT id, seq, fields FROM entry WHERE register = ? AND deleted_at IS NULL AND (state = 'handoff' OR json_extract(fields, '$.closed_as') = 'handoff')
         AND json_extract(fields, '$.closed_at') >= ? ORDER BY json_extract(fields, '$.closed_at') DESC LIMIT 100`,
      RUN.id,
      since,
    );
    for (const h of handed) {
      const f = JSON.parse(h.fields) as Record<string, unknown>;
      const from = `${RUN.seq_prefix}${String(h.seq)}`;
      const taker = text(f, 'taken_by');
      if (run !== null && from !== run && taker !== run) continue;
      out.push({
        id: `handover:${from}`,
        from: { run: from, name: text(f, RUN.title) ?? from },
        to: taker === null ? null : { run: taker, name: runName(ctx, taker) },
        kind: 'handover',
        at: text(f, 'closed_at') ?? since,
        text: text(f, 'next') ?? '',
        delivered: null,
        read: text(f, 'took') ?? null,
        answered: null,
      });
    }
    return out.sort((a, z) => a.at.localeCompare(z.at));
  };

  /** The newest question of the record's each run asked that still waits, by the run's spoken id. */
  const askedBy = (): Map<string, { id: string; q: string }> => {
    const asked = new Map<string, { id: string; q: string }>();
    const open = deps.everyOpen?.() ?? kernel.openSuggestions({ apart: 'with' });
    if (!open.ok) return asked;
    for (const s of [...open.value].sort((a, b) => String(a.opened_at ?? '').localeCompare(String(b.opened_at ?? '')))) {
      const by = typeof s.opened_by === 'string' ? s.opened_by : '';
      const q = /^S[1-9][0-9]*$/u.test(by) ? kernel.question(String(s.id)) : null;
      if (q) asked.set(by, { id: String(s.id), q });
    }
    return asked;
  };

  /** Every run's "Mark checked", by its row id, read once for a board. */
  const checkMarks = (): Map<string, CheckMark> =>
    new Map(Object.entries(kernel.prefsOf(CHECK_MARKS)).flatMap(([id, v]) => (markOf(v) === null ? [] : [[id, markOf(v)!] as const])));

  /** A run's facts as `sessionOf` reads them. */
  const factsOf = (ctx: CallContext, e: Entry, asked: Map<string, { id: string; q: string }>, now: number, marks: ReadonlyMap<string, CheckMark>): RunFacts => {
    const f = e.fields as Record<string, unknown>;
    const run = spokenOf(e);
    const live = liveStateOf(e as unknown as Parameters<typeof liveStateOf>[0], now);
    return {
      run,
      name: text(f, RUN.title),
      project: projectOf(ctx, text(f, 'project')),
      host: text(f, 'host'),
      cwd: text(f, 'cwd'),
      live,
      closed: live === 'ended',
      stopped: f.stopped === 'stop' || f.stopped === 'pause' ? f.stopped : null,
      /* WHEN IT WAS LAST HEARD: its own call (`last_seen`, the kernel's) or its bridge's pulse, the later. */
      heard: [e.fields.last_seen, e.fields.pulse_at].filter((v): v is string => typeof v === 'string' && v.trim() !== '').sort().at(-1) ?? null,
      asked: asked.get(run) ?? null,
      checked: marks.get(e.id)?.to ?? null,
    };
  };

  /** Keep one run's mark, or take it away with `null`; and drop marks past the age and past the most, the oldest first. */
  const keepMark = (id: string, mark: CheckMark | null, now: number): void => {
    kernel.setPref(CHECK_MARKS, id, mark);
    const room = CHECK_MARKS_MOST - (mark === null ? 0 : 1);
    const others = [...checkMarks()].filter(([k]) => k !== id).sort((x, z) => z[1].at.localeCompare(x[1].at));
    others.forEach(([k, m], i) => {
      if (i >= room || !(now - Date.parse(m.at) < CHECK_MARK_DAYS * 86_400_000)) kernel.setPref(CHECK_MARKS, k, null);
    });
  };

  return {
    /**
     * The lines a session's hooks wrote since the last call (`apps/cli/src/convo.ts`), kept for the caller's own run.
     * A token's call needing `propose`, as `pulse` is. Answers how many were new, how many were not lines, and `off`
     * when his switch keeps none, which the hooks read as "stop writing".
     */
    async conversationAdd(args: { lines?: unknown[] } | undefined, ctx: CallContext): Promise<Result<ConversationAdded>> {
      const stop = guard(ctx, 'propose', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const p = ctx.principal;
      if (p.kind !== 'token') return no('FORBIDDEN', 'conversationAdd is how an agent’s own hooks keep its session, and a person is never a run.', { at: 'principal' });
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = Object.keys(a).find((k) => !(ADD_TAKES as readonly string[]).includes(k));
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something conversationAdd takes. It takes lines.`, { at: stray, allowed: [...ADD_TAKES] });
      if (!Array.isArray(a.lines) || a.lines.length > CONVO_SEND_MOST)
        return no('VALUE_MALFORMED', `lines is a list of at most ${String(CONVO_SEND_MOST)} lines, each { id, t, k, ... }.`, { at: 'lines' });
      const found = kernel.findRun(ctx.session ?? {}, p.id);
      if (found === null) return ok({ run: null, kept: 0, dropped: a.lines.length, off: false });
      const run = kernel.nameOf(found.id);
      const said = keepLinesFor(deps, ctx, found.id, a.lines);
      const out = ok({ run, ...said });
      return said.kept > 0 ? tail(out) : out;
    },

    /**
     * The Agents board: today's counts, every session open now or heard from today with its state in one word and its
     * line for now, each session's lane on the day, and what he told them and they handed each other. The owner's, in a
     * browser, and nobody else's.
     */
    async agentsBoard(args: Record<string, never> | undefined, ctx: CallContext): Promise<Result<AgentsBoard>> {
      const stop = admin(ctx, 'read his agents’ conversations') ?? personOnly(ctx);
      if (stop) return { ok: false, refusal: stop };
      const stray = Object.keys((args ?? {}) as Record<string, unknown>)[0];
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something agentsBoard takes. It takes nothing.`, { at: stray, allowed: [] });
      const now = clock.now();
      const nowIso = new Date(now).toISOString();
      const since = dayStart(now, zone());
      const asked = askedBy();
      const marks = checkMarks();
      /* THE SESSIONS: every run open now, and every run that kept a line today. */
      const ids = new Set<string>();
      for (const r of kernel.presentRuns()) ids.add(r.id);
      for (const r of convoRuns(sql, since)) ids.add(r.run);
      /* AND CLAUDE DUET, heard today: it keeps no lines and is gone between its checks, and it is still today's session. */
      for (const r of duetRunsToday(deps)) ids.add(r.id);
      const relays = relaysOf(ctx, since, null, await kernel.jobs.heard(AWAKE_MS));
      const today = { since, asks: 0, steps: 0, sessions: 0, builders: 0, tokens: null as number | null, checks: 0 };
      const shown: { session: Session; lane: Lane }[] = [];
      for (const id of ids) {
        const e = kernel.get(id);
        if (!e || e.register !== RUN.id) continue;
        /* ITS DAY COUNTED IN ONE READ OF THE TABLE, every line of it, and drawn from its latest `BOARD_LINES`: a session's
           whole day was read and parsed for every session on every look at the board. */
        const day = sql.one<{ n: number; asks: number; steps: number; builders: number; tokens: number | null }>(
          `SELECT count(*) AS n, coalesce(sum(kind = 'ask'), 0) AS asks, coalesce(sum(kind = 'step' AND coalesce(json_type(body, '$.a'), '') <> 'text'), 0) AS steps,
             coalesce(sum(kind = 'bstart'), 0) AS builders, sum(CASE WHEN json_type(body, '$.btok') IN ('integer', 'real') THEN json_extract(body, '$.btok') END) AS tokens
           FROM convo_line WHERE run = ? AND at >= ?`,
          e.id,
          since,
        ) ?? { n: 0, asks: 0, steps: 0, builders: 0, tokens: null };
        const lines = day.n > 0 ? convoOf(sql, e.id, { from: since, most: BOARD_LINES }) : [];
        /* ITS STATE FROM ITS LATEST LINES, a long session's first ones left to its own page. */
        const all = lines.length > 0 ? convoOf(sql, e.id, { most: BOARD_LINES }) : lines;
        const facts = factsOf(ctx, e, asked, now, marks);
        const mine = relays.filter((r) => r.from.run === facts.run || r.to?.run === facts.run);
        const turns = turnsOf(all, mine);
        const extras = runExtras(deps, e);
        const session: Session = { ...sessionOf(facts, all, turns, now), ...extras };
        if (day.n > 0 || extras.reach === 'next_check') today.sessions++;
        today.checks += extras.checks_today ?? 0;
        today.asks += Number(day.asks);
        today.steps += Number(day.steps);
        today.builders += Number(day.builders);
        if (day.tokens !== null) today.tokens = (today.tokens ?? 0) + Number(day.tokens);
        shown.push({ session, lane: laneOf(facts.run, turnsOf(lines, mine), lines, mine, since, nowIso) });
      }
      shown.sort((a, z) => STATE_ORDER[a.session.state] - STATE_ORDER[z.session.state] || String(z.session.lastAt).localeCompare(String(a.session.lastAt)));
      const kept = shown.slice(0, BOARD_MOST);
      return ok({ today, sessions: kept.map((s) => s.session), lanes: kept.map((s) => s.lane), relay: relays });
    },

    /**
     * One session as a conversation: its head (the board's card for it), its turns, the latest `TURNS_MOST` unless
     * `from` and `to` (turn numbers, from 1) say which, how many turns it has, and its sheet. The owner's, in a browser.
     */
    async conversation(args: { run?: string; from?: number; to?: number } | undefined, ctx: CallContext): Promise<Result<Conversation>> {
      const stop = admin(ctx, 'read his agents’ conversations') ?? personOnly(ctx);
      if (stop) return { ok: false, refusal: stop };
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = Object.keys(a).find((k) => !(READ_TAKES as readonly string[]).includes(k));
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something conversation takes. It takes run, from and to.`, { at: stray, allowed: [...READ_TAKES] });
      for (const k of ['from', 'to'] as const)
        if (a[k] !== undefined && (typeof a[k] !== 'number' || !Number.isInteger(a[k]) || (a[k] as number) < 1))
          return no('VALUE_MALFORMED', `${k} is a turn's number, from 1.`, { at: k });
      const said = typeof a.run === 'string' ? a.run.trim() : '';
      const e = said === '' ? null : kernel.get(said);
      if (!e || e.register !== RUN.id) return no('REF_UNKNOWN', 'Name a session by its run, such as S12.', { at: 'run' });
      const now = clock.now();
      const facts = factsOf(ctx, e, askedBy(), now, checkMarks());
      const lines: KeptLine[] = convoOf(sql, e.id, { most: CONVERSATION_LINES });
      const relays = relaysOf(ctx, lines[0]?.at ?? e.created_at, facts.run, await kernel.jobs.heard(AWAKE_MS));
      /* A LINE BEFORE THE FIRST READ, in the order the lines are drawn (`at`, then `seq`): a line sent late has a later
         seq and an earlier time, and by seq alone it said lines were missing when none was. */
      const first = lines[0];
      const earlier =
        first !== undefined &&
        sql.one<{ n: number }>('SELECT count(*) AS n FROM (SELECT 1 FROM convo_line WHERE run = ? AND (at < ? OR (at = ? AND seq < ?)) LIMIT 1)', e.id, first.at, first.at, first.seq)?.n === 1;
      const turns = turnsOf(lines, relays, earlier);
      const session = { ...sessionOf(facts, lines, turns, now), ...runExtras(deps, e), ...(resumable(e) ? { resumes: true } : {}) };
      const total = turns.length;
      const to = Math.min(typeof a.to === 'number' ? a.to : total, total);
      const from = Math.max(1, typeof a.from === 'number' ? a.from : to - TURNS_MOST + 1);
      const f = e.fields as Record<string, unknown>;
      const task = text(f, 'task');
      const held = task === null ? null : kernel.get(task);
      const tasks = task === null ? [] : [{ id: task, title: held ? kernel.titleOfRow(held.id) : null, state: held?.state ?? null }];
      return ok({ session, turns: turns.slice(from - 1, Math.max(from - 1, to)), total, sheet: sheetOf(session, lines, turns, relays, tasks), checks: checksFor(deps, e) });
    },

    /** "Forget this conversation": every line of one session taken away, for good. The owner's, in a browser. */
    async conversationForget(args: { run?: string } | undefined, ctx: CallContext): Promise<Result<{ run: string; forgot: number }>> {
      const stop = admin(ctx, 'forget a conversation') ?? personOnly(ctx);
      if (stop) return { ok: false, refusal: stop };
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = Object.keys(a).find((k) => k !== 'run');
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something conversationForget takes. It takes run.`, { at: stray, allowed: ['run'] });
      const said = typeof a.run === 'string' ? a.run.trim() : '';
      const e = said === '' ? null : kernel.get(said);
      if (!e || e.register !== RUN.id) return no('REF_UNKNOWN', 'Name a session by its run, such as S12.', { at: 'run' });
      const forgot = forgetConvo(sql, e.id);
      kernel.setPref(CHECK_MARKS, e.id, null);
      return tail(ok({ run: spokenOf(e), forgot }));
    },

    /**
     * "Mark checked": everything one session's last turn left him to check (a deploy, a draft, a page) marked checked
     * up to now, so it reads Ready; a thing it leaves after reads Done, check it again. `undo` puts back the mark this
     * one replaced, or none. Answers how many of the things its last turn left are checked now. The owner's, in a browser.
     */
    async conversationCheck(args: { run?: string; undo?: boolean } | undefined, ctx: CallContext): Promise<Result<{ run: string; checked: number }>> {
      const stop = admin(ctx, 'mark what a session left as checked') ?? personOnly(ctx);
      if (stop) return { ok: false, refusal: stop };
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = Object.keys(a).find((k) => !(CHECK_TAKES as readonly string[]).includes(k));
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something conversationCheck takes. It takes run and undo.`, { at: stray, allowed: [...CHECK_TAKES] });
      if (a.undo !== undefined && typeof a.undo !== 'boolean') return no('VALUE_MALFORMED', 'undo is true or false.', { at: 'undo' });
      const said = typeof a.run === 'string' ? a.run.trim() : '';
      const e = said === '' ? null : kernel.get(said);
      if (!e || e.register !== RUN.id) return no('REF_UNKNOWN', 'Name a session by its run, such as S12.', { at: 'run' });
      const now = clock.now();
      const left = leftOf(turnsOf(convoOf(sql, e.id, { most: BOARD_LINES })));
      const was = markOf(kernel.prefsOf(CHECK_MARKS)[e.id]);
      let to = was?.to ?? null;
      if (a.undo === true) {
        to = was?.was ?? null;
        keepMark(e.id, to === null ? null : { to, at: new Date(now).toISOString(), was: null }, now);
      } else {
        /* UP TO THE NEWEST THING IT LEFT, by that thing's own time; pressed again with nothing new, the mark stays as it was. */
        const newest = left.reduce<string | null>((m, c) => (m === null || c.at > m ? c.at : m), null);
        if (newest !== null && (to === null || newest > to)) {
          keepMark(e.id, { to: newest, at: new Date(now).toISOString(), was: to }, now);
          to = newest;
        }
      }
      const upTo = to;
      return tail(ok({ run: spokenOf(e), checked: upTo === null ? 0 : left.filter((c) => c.at <= upTo).length }));
    },
  };
}

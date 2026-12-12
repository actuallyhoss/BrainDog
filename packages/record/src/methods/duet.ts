/**
 * Claude Duet and every agent that checks in on its own (Duet build of 12 Dec): what is new for it, its mark, passing an
 * instruction on by its handle, its checks, and what the Agents board and its settings row say of it.
 *
 * THREE CALLS, THROUGH `act` (no new tool, so the tool list keeps its budget):
 *
 *   - `since`: what is new for the caller's own identity (its key and its kind) since its mark: instructions waiting for
 *     it, tasks of its name that changed (deleted ones too), its questions he answered, its deadlines before its next
 *     check, and `up_to`. Nothing new is one line: "Nothing new since 13:30."
 *   - `seen {up_to}`: moves its mark there, and only then, so a check that dies before it says `seen` reads the same
 *     again. It may close the check's own words: `kind`, `did`, `out`.
 *   - `pass {instruction, note}`: the session holding an instruction passes it on by its handle (`passInstruction`).
 *
 * ITS CHECKS ARE COUNTED BY THE DOOR (`duetCall`, from the `answered` mark of every Duet call and from `context`): the
 * run of the day found or opened, and the call counted on its newest check or a new one (`heardCall` in the kernel).
 *
 * NEVER QUOTED IN A LINE: an instruction's words and a task's title are the owner's and stay in the answer's rows; the
 * `say` text names them as he wrote them, to the agent that is his, and to nobody else.
 */

import type { Result } from '@braindog/ports';
import { ok } from '@braindog/ports';
import {
  AGENT_SINCE,
  DUET,
  DUET_CHECKS,
  DUET_NAME,
  DUET_STARTS,
  INSTRUCTIONS,
  SESSION,
  agentOf as kindOf,
  cadenceOf,
  checkKind,
  checkSaid,
  checkWords,
  checksHeld,
  checksOf,
  dayStartIn,
  duetSaid,
  heardCall,
  identityKey,
  nextCheckAt,
  startsOf,
  type CheckSaid,
  type DuetCheck,
  type Entry,
  type Instr,
  type Kernel,
  type WriteContext,
} from '@braindog/kernel';

import type { CallContext } from '../index.ts';
import type { RecordDeps } from './index.ts';
import { OWN_RUN } from './instructions.ts';

/* ── who is calling ──────────────────────────────────────────────────────── */

/** What `since`, `seen` and `pass` take. */
const SINCE_TAKES = ['up_to', 'agent'] as const;
const SEEN_TAKES = ['up_to', 'kind', 'did', 'out', 'agent'] as const;
const PASS_TAKES = ['instruction', 'note', 'agent'] as const;

/** The longest look back a first `since` takes, with no mark yet. */
export const SINCE_FIRST_MS = 24 * 60 * 60_000;
/** The most of each kind of thing a `since` answer lists, so it fits a check's small read. */
export const SINCE_MOST = { told: 5, tasks: 8, answered: 5, due: 5 } as const;
/** The longest a line's words are in `say`. */
const LINE_MOST = 110;
/** How long a run's checks are kept after its newest one. */
const CHECKS_KEPT_DAYS = 14;

/** A call's context with the agent it claimed on its own arguments (`agent: "duet"`), as the door's claim puts it. */
const claimed = (ctx: CallContext, said: unknown): CallContext =>
  said === DUET ? { ...ctx, session: { ...(ctx.session ?? {}), agent: DUET } } : ctx;

/** The caller's identity: its key and its kind (`duet` when it says it is Duet), or `null` for no agent's key. */
export function identityOf(ctx: CallContext): { token: string; kind: string; name: string } | null {
  if (ctx.principal.kind !== 'token') return null;
  if (duetSaid(ctx.session)) return { token: ctx.principal.id, kind: DUET, name: DUET_NAME };
  const k = kindOf(ctx.session ?? {});
  return { token: ctx.principal.id, kind: k.agent ?? 'other', name: k.name };
}

/** The writer a token's call is, for the kernel's run ladder. */
const writerOf = (ctx: CallContext): WriteContext => ({
  actor: `agent:${identityOf(ctx)?.kind ?? 'other'}`,
  principal: { kind: 'token', token: ctx.principal.kind === 'token' ? ctx.principal.id : '' },
  session: ctx.session ?? {},
  ...(ctx.batch === undefined ? {} : { batch: ctx.batch }),
});

const shortLine = (s: string): string => {
  const one = s.replace(/\s+/gu, ' ').trim();
  return [...one].length > LINE_MOST ? `${[...one].slice(0, LINE_MOST - 1).join('').trimEnd()}…` : one;
};

/** 16:02 in the record's zone. */
function clockIn(at: string | number, tz: string): string {
  const d = new Date(at);
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  } catch {
    return d.toISOString().slice(11, 16);
  }
}

/** The pref one key holds in a namespace, or `undefined`. */
function prefOf(deps: Pick<RecordDeps, 'sql'>, ns: string, key: string): unknown {
  const v = deps.sql.one<{ value: string }>('SELECT value FROM pref WHERE person_id = ? AND key = ?', ns, key)?.value;
  if (v === undefined) return undefined;
  try {
    return JSON.parse(v) as unknown;
  } catch {
    return undefined;
  }
}

/** The record's zone. */
const zoneOf = (deps: Pick<RecordDeps, 'kernel'>): string => deps.kernel.identity()?.tz ?? 'UTC';

/** What `context` tells Claude Duet ahead of its next call: how a check goes. */
export const DUET_CONTEXT_LINE = 'Checking in: act since says what is new for you; act seen with its up_to once you have read it.';

/* ── its checks, counted at the door ─────────────────────────────────────── */

/**
 * ONE CALL OF CLAUDE DUET, COUNTED: its run of the day found or opened (the kernel's ladder joins it for twelve hours on
 * the same day), and the call put on its newest check, or on a new one after a gap of twenty minutes. `chars` is the
 * size of what it was answered (the door's `answered` mark); `kind` is what the call said the check is ("Morning
 * brief"). A call that is not Duet's is left alone. Answers the run's spoken name, or `null`. Never fails a call.
 */
export function duetCall(deps: Pick<RecordDeps, 'kernel' | 'sql' | 'clock'>, ctx: CallContext, said: { chars?: number; kind?: string | null }): string | null {
  if (ctx.principal.kind !== 'token' || !duetSaid(ctx.session)) return null;
  try {
    const found = deps.kernel.runFor(writerOf(ctx), 'opened: Claude Duet checked in');
    if (!found.ok) return null;
    const run = found.value.run;
    const now = deps.clock.now();
    const was = checksOf(prefOf(deps, DUET_CHECKS, run.id));
    const { checks, began } = heardCall(was, now, { ...(said.chars === undefined ? {} : { chars: said.chars }), kind: said.kind ?? null });
    deps.kernel.setPref(DUET_CHECKS, run.id, checksHeld(checks));
    if (began) {
      const key = identityKey(ctx.principal.id, DUET);
      const starts = [...startsOf(prefOf(deps, DUET_STARTS, key)), checks.at(-1)!.at];
      deps.kernel.setPref(DUET_STARTS, key, { starts: starts.slice(-30) });
      pruneChecks(deps, now);
    }
    return found.value.spoken;
  } catch {
    return null;
  }
}

/** Checks of runs whose newest check is older than `CHECKS_KEPT_DAYS`, taken away. */
function pruneChecks(deps: Pick<RecordDeps, 'kernel' | 'sql'>, nowMs: number): void {
  const before = new Date(nowMs - CHECKS_KEPT_DAYS * 86_400_000).toISOString();
  for (const r of deps.sql.all<{ key: string; value: string }>('SELECT key, value FROM pref WHERE person_id = ?', DUET_CHECKS)) {
    try {
      const last = checksOf(JSON.parse(r.value)).at(-1);
      if (last === undefined || last.last < before) deps.kernel.setPref(DUET_CHECKS, r.key, null);
    } catch {
      deps.kernel.setPref(DUET_CHECKS, r.key, null);
    }
  }
}

/** The caller's run's newest check changed by `change`, kept again; nothing when it has none. */
function onCurrentCheck(deps: Pick<RecordDeps, 'kernel' | 'sql'>, runId: string, change: (c: DuetCheck) => DuetCheck): void {
  const checks = checksOf(prefOf(deps, DUET_CHECKS, runId));
  const last = checks.at(-1);
  if (last === undefined) return;
  checks[checks.length - 1] = change(last);
  deps.kernel.setPref(DUET_CHECKS, runId, checksHeld(checks));
}

/* ── what the board and a session's page say of it ──────────────────────── */

/** What the Agents board says of a session that checks in (`reach: 'next_check'`). */
export type DuetFacts = {
  reach: 'next_check';
  next_check_at: string | null;
  last_check_at: string | null;
  checks_today: number;
  quiet_checks_today: number;
  cadence_min: number;
};

/** Whether a run is Claude Duet's. */
export const isDuetRun = (e: Pick<Entry, 'fields'>): boolean => e.fields.agent === DUET;

/** A run's checks as they are kept, oldest first. */
export const checksKept = (deps: Pick<RecordDeps, 'sql'>, runId: string): DuetCheck[] => checksOf(prefOf(deps, DUET_CHECKS, runId));

/**
 * When a Duet run is next expected, and what its day held: its checks since 00:00 in the record's zone, how many found
 * nothing new, and its cadence, learned from its identity's check starts across days.
 */
export function duetFacts(deps: Pick<RecordDeps, 'sql' | 'kernel' | 'clock'>, run: Pick<Entry, 'id' | 'fields'>): DuetFacts {
  const now = deps.clock.now();
  const since = dayStartIn(now, zoneOf(deps));
  const token = typeof run.fields.token_id === 'string' ? run.fields.token_id : null;
  const starts = token === null ? [] : startsOf(prefOf(deps, DUET_STARTS, identityKey(token, DUET)));
  const cadence = cadenceOf(starts);
  const checks = checksKept(deps, run.id);
  const today = checks.filter((c) => c.at >= since);
  const last = checks.at(-1)?.at ?? starts.at(-1) ?? null;
  return {
    reach: 'next_check',
    next_check_at: nextCheckAt(last, cadence),
    last_check_at: last,
    checks_today: today.length,
    quiet_checks_today: today.filter((c) => c.nothing_new).length,
    cadence_min: Math.round(cadence / 60_000),
  };
}

/** What a session started by a pass-on says on its card: the handle, who passed it and when. */
export type StartedFacts = { started_with: string; started_by: string; started_at: string };

/** A run's "Started by Claude Duet at 13:52 with IN14", or `null` for one no pass started. */
export function startedFacts(deps: Pick<RecordDeps, 'kernel'>, run: Pick<Entry, 'fields'>): StartedFacts | null {
  const f = run.fields;
  if (typeof f.started_with !== 'string' || typeof f.started_by !== 'string' || typeof f.started_at !== 'string') return null;
  const by = deps.kernel.get(f.started_by);
  const name = by !== null && by.fields.agent === DUET ? DUET_NAME : typeof by?.fields.doing === 'string' && by.fields.doing.trim() !== '' ? by.fields.doing.trim() : f.started_by;
  return { started_with: f.started_with, started_by: name, started_at: f.started_at };
}

/**
 * A run's checks as its page reads them (`conversation`'s `checks`), oldest first, each with how many lines the run
 * signed while it lasted (its writes, and the questions it asked). Empty for a run that does not check in.
 */
export function checksFor(deps: Pick<RecordDeps, 'sql' | 'kernel' | 'clock'>, run: Pick<Entry, 'id' | 'seq' | 'fields'>): CheckSaid[] {
  if (!isDuetRun(run)) return [];
  const spoken = deps.kernel.nameOf(run.id);
  const checks = checksKept(deps, run.id);
  const end = new Date(deps.clock.now() + 1).toISOString();
  return checks.map((c, n) => {
    const until = checks[n + 1]?.at ?? end;
    const wrote =
      Number(
        deps.sql.one<{ n: number }>(
          `SELECT count(*) AS n FROM event WHERE actor = ? AND ts >= ? AND ts < ? AND kind IN ('create', 'edit', 'state', 'delete', 'link', 'tag', 'untag')`,
          spoken,
          c.at,
          until,
        )?.n ?? 0,
      ) + Number(deps.sql.one<{ n: number }>('SELECT count(*) AS n FROM suggestion WHERE opened_by = ? AND opened_at >= ? AND opened_at < ?', spoken, c.at, until)?.n ?? 0);
    return checkSaid(c, wrote);
  });
}

/** A run as the runs list holds it, read whole. */
export type RunRead = { id: string; seq: number; state: string | null; fields: Record<string, unknown>; created_at: string; updated_at: string };

/**
 * CLAUDE DUET'S RUNS HEARD TODAY, still open: it is gone between its checks by every clock a session with hooks is read
 * by, and still the session he tells things to, so the board and Tell an agent keep it all day. Newest heard first.
 */
export function duetRunsToday(deps: Pick<RecordDeps, 'sql' | 'kernel' | 'clock'>): RunRead[] {
  const since = dayStartIn(deps.clock.now(), zoneOf(deps));
  return deps.sql
    .all<Omit<RunRead, 'fields'> & { fields: string }>(
      `SELECT id, seq, state, fields, created_at, updated_at FROM entry
        WHERE register = ? AND deleted_at IS NULL AND state IN ('active', 'idle') AND json_extract(fields, '$.agent') = ?
          AND json_extract(fields, '$.last_seen') >= ?
        ORDER BY json_extract(fields, '$.last_seen') DESC LIMIT 20`,
      SESSION,
      DUET,
      since,
    )
    .map((r) => ({ ...r, fields: JSON.parse(r.fields) as Record<string, unknown> }));
}

/** How a stop or a word reaches a run: its next tool call (`hooks`), its next BrainDog call, or its next check. */
export type Reach = 'hooks' | 'next_call' | 'next_check';

/** What a run's card says of how it is reached, its kind, its checks and the pass that started it (Duet's build). */
export type RunExtras = { agent: string | null; reach: Reach } & Partial<Omit<DuetFacts, 'reach'> & StartedFacts>;

/** A run's `RunExtras`, read off its fields, its settings row and its kept checks. */
export function runExtras(deps: Pick<RecordDeps, 'sql' | 'kernel' | 'clock'>, run: Pick<Entry, 'id' | 'fields'>): RunExtras {
  const f = run.fields as Record<string, unknown>;
  const s = (k: string): string | null => (typeof f[k] === 'string' && (f[k] as string) !== '' ? (f[k] as string) : null);
  const agent = s('agent');
  const started = startedFacts(deps, run);
  if (agent === DUET) return { agent, ...duetFacts(deps, run), ...(started ?? {}) };
  const hooks = agent === 'claude' && deps.kernel.profileFor({ kind: agent, token: s('token_id'), host: s('host'), seat: s('seat') }).enforce.hooks;
  return { agent, reach: hooks ? 'hooks' : 'next_call', ...(started ?? {}) };
}

/* ── its settings row ───────────────────────────────────────────────────── */

/** What Settings › Agents says of Claude Duet's row, besides the row itself (`agentProfiles`). */
export type DuetSettings = {
  /** Locked on: everything it reads counts as outside text, so its changes are asked (`DUET_OUTSIDE` in `ladder.ts`). */
  outside_text: 'always';
  reach: 'next_check';
  cadence_min: number;
  /** Of its questions he answered in the last 90 days, how many he kept as filed, by kind; `kind` is what Ask again takes. */
  kept: { kind: string; label: string; kept: number; of: number }[];
  kept_total: { kept: number; of: number };
  /** The name its key goes by on the ladder, which Ask again (`trustTakeBack`) takes as `agent`; `null` with no key live. */
  grant: string | null;
  /** The other apps heard on the same key in thirty days: "Claude", "Claude Code". */
  same_grant: string[];
  /** When its first session opened, or `null` before any. */
  connected_at: string | null;
};

/** The words a kind is said in, with its first letter up for a row's label. */
const labelOf = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * Claude Duet's row as Settings reads it: outside text always on, reached at its next check, its cadence, what he kept
 * of what it asked, by kind, and the other apps on its key. `keptOf` is the ladder's `keptByRuns`, `grantNamed` its own.
 */
export function duetSettings(
  deps: Pick<RecordDeps, 'sql' | 'kernel' | 'clock'>,
  ladder: { keptOf: (actors: readonly string[]) => { accepted: number; answered: number; kinds: { kind: string; accepted: number; answered: number }[] } | null; grantNamed: (token: string) => string | null },
  appOf: (fields: Readonly<Record<string, unknown>>) => string | null,
): DuetSettings {
  const since = new Date(deps.clock.now() - 90 * 86_400_000).toISOString();
  const runs = deps.sql.all<{ id: string; token: string | null; created_at: string }>(
    `SELECT id, json_extract(fields, '$.token_id') AS token, created_at FROM entry
      WHERE register = ? AND json_extract(fields, '$.agent') = ? ORDER BY seq`,
    SESSION,
    DUET,
  );
  const recent = runs.filter((r) => r.created_at >= since);
  const tokens = [...new Set(recent.map((r) => r.token).filter((t): t is string => t !== null))];
  const newest = runs.at(-1)?.token ?? null;
  const cadence = cadenceOf(newest === null ? [] : startsOf(prefOf(deps, DUET_STARTS, identityKey(newest, DUET))));
  const kept = ladder.keptOf(recent.map((r) => deps.kernel.nameOf(r.id)));
  const month = new Date(deps.clock.now() - 30 * 86_400_000).toISOString();
  const others = tokens.length === 0 ? [] : deps.sql.all<{ fields: string }>(
    `SELECT fields FROM entry WHERE register = ? AND deleted_at IS NULL AND json_extract(fields, '$.token_id') IN (SELECT value FROM json_each(?))
       AND coalesce(json_extract(fields, '$.agent'), 'other') <> ? AND created_at >= ? ORDER BY seq DESC LIMIT 200`,
    SESSION,
    JSON.stringify(tokens),
    DUET,
    month,
  );
  const apps = new Set<string>();
  for (const o of others) {
    const app = appOf(JSON.parse(o.fields) as Record<string, unknown>);
    if (app !== null && app !== DUET_NAME) apps.add(app);
  }
  return {
    outside_text: 'always',
    reach: 'next_check',
    cadence_min: Math.round(cadence / 60_000),
    kept: (kept?.kinds ?? []).map((k) => ({ kind: k.kind, label: labelOf(k.kind), kept: k.accepted, of: k.answered })),
    kept_total: { kept: kept?.accepted ?? 0, of: kept?.answered ?? 0 },
    grant: newest === null ? null : ladder.grantNamed(newest),
    same_grant: [...apps].sort(),
    connected_at: runs[0]?.created_at ?? null,
  };
}

/* ── what is new for one agent ───────────────────────────────────────────── */

export type SinceTold = { id: string; said: string; at: string; held?: true };
export type SinceTask = { id: string; title: string | null; state: string | null; change: 'new' | 'changed' | 'deleted'; at: string };
export type SinceAnswered = { id: string; question: string; outcome: string; at: string };
export type SinceDue = { id: string; title: string | null; due: string };
export type Since = {
  since: string | null;
  up_to: string;
  nothing_new: boolean;
  told: SinceTold[];
  tasks: SinceTask[];
  answered: SinceAnswered[];
  due: SinceDue[];
  next_check_at: string | null;
  say: string;
};
export type Seen = { marked: string; say: string };
export type Passed = { instruction: string; passable: boolean; say: string };

/** The spoken names of the runs one identity opened in the last thirty days. */
function identityRuns(deps: Pick<RecordDeps, 'sql' | 'kernel' | 'clock'>, token: string, kind: string): string[] {
  const since = new Date(deps.clock.now() - 30 * 86_400_000).toISOString();
  return deps.sql
    .all<{ id: string }>(
      `SELECT id FROM entry WHERE register = ? AND deleted_at IS NULL AND json_extract(fields, '$.token_id') = ? AND coalesce(json_extract(fields, '$.agent'), 'other') = ? AND created_at >= ?
       ORDER BY seq DESC LIMIT 200`,
      SESSION,
      token,
      kind,
      since,
    )
    .map((r) => deps.kernel.nameOf(r.id));
}

export function methods(deps: RecordDeps) {
  const { kernel, sql, guard, no, clock, tail, readable } = deps;

  /** The caller's run, found or opened, by its spoken name. */
  const runOfCaller = (ctx: CallContext, note: string): Result<{ id: string; spoken: string; run: Entry }> => {
    const found = kernel.runFor(writerOf(ctx), note);
    return found.ok ? ok({ id: found.value.run.id, spoken: found.value.spoken, run: found.value.run }) : (found as Result<never>);
  };

  /** A stray argument, refused with what the call takes. */
  const strayIn = (name: string, a: Record<string, unknown>, takes: readonly string[]) => {
    const stray = Object.keys(a).find((k) => !takes.includes(k));
    return stray === undefined ? null : no('FIELD_UNKNOWN', `${stray} is not something ${name} takes. It takes ${takes.filter((t) => t !== 'agent').join(', ')}.`, { at: stray, allowed: [...takes] });
  };

  /** The words of the tasks list, when the record has one with an `agent` field: its id and its title field. */
  const tasksOf = (): { id: string; title: string; done: readonly string[] } | null => {
    const decl = kernel.register('tasks') as { id: string; title?: string; done?: readonly string[]; fields: { id: string; retired?: boolean }[] } | null | undefined;
    if (!decl || !decl.fields.some((f) => f.id === 'agent' && !f.retired)) return null;
    return { id: decl.id, title: decl.title ?? 'title', done: decl.done ?? ['done'] };
  };

  /** What one identity's name is written as on a task's `agent`: its kind and the name people call it. */
  const namesOf = (kind: string, name: string): string[] => [...new Set([kind, name, kind === DUET ? 'claude-duet' : kind].map((n) => n.toLowerCase()))];

  const sinceOf = (ctx: CallContext, from: string | null): Since => {
    const me = identityOf(ctx)!;
    const now = clock.now();
    const upTo = new Date(now).toISOString();
    const mark = from ?? new Date(now - SINCE_FIRST_MS).toISOString();
    const tz = zoneOf(deps);
    const runs = identityRuns(deps, me.token, me.kind);
    const run = runOfCaller(ctx, 'opened: since');
    const spoken = run.ok ? run.value.spoken : null;

    /* WHAT WAITS FOR IT: what reaches its run now, and what an earlier session of its own took and has not answered. */
    const told: SinceTold[] = [];
    if (spoken !== null && readable(ctx, INSTRUCTIONS) === null) {
      for (const i of kernel.instructionFor({}, spoken)) if (i.kind === 'tell' && told.length < SINCE_MOST.told) told.push({ id: i.id, said: i.said, at: i.at });
      const held = runs.length === 0 ? [] : sql.all<{ id: string }>(
        `SELECT id FROM entry WHERE register = ? AND deleted_at IS NULL AND state IN ('working', 'needs_you') AND json_extract(fields, '$.taken_by') IN (SELECT value FROM json_each(?))`,
        INSTRUCTIONS,
        JSON.stringify(runs),
      );
      for (const h of held) {
        const i = kernel.instruction(h.id);
        if (i === null || told.some((t) => t.id === i.id) || told.length >= SINCE_MOST.told) continue;
        if (i.updated_at > mark || i.taken_by !== spoken) told.push({ id: i.id, said: i.said, at: i.at, held: true });
      }
    }

    /* TASKS OF ITS NAME THAT MOVED, by anybody but its own sessions: made, changed or deleted since the mark. */
    const tasks: SinceTask[] = [];
    const list = tasksOf();
    if (list !== null && readable(ctx, list.id) === null) {
      const names = namesOf(me.kind, me.name);
      const rows = sql.all<{ id: string; seq: number | null; state: string | null; title: string | null; created_at: string; deleted_at: string | null; at: string }>(
        `SELECT e.id, e.seq, e.state, json_extract(e.fields, ?) AS title, e.created_at, e.deleted_at, max(v.ts) AS at
           FROM entry e JOIN event v ON v.target = 'entry:' || e.id
          WHERE e.register = ? AND lower(coalesce(json_extract(e.fields, '$.agent'), '')) IN (SELECT value FROM json_each(?))
            AND v.ts > ? AND v.actor NOT IN (SELECT value FROM json_each(?))
          GROUP BY e.id ORDER BY at DESC LIMIT ?`,
        `$."${list.title}"`,
        list.id,
        JSON.stringify(names),
        mark,
        JSON.stringify(runs),
        SINCE_MOST.tasks,
      );
      for (const r of rows)
        tasks.push({
          id: kernel.nameOf(r.id),
          title: r.title,
          state: r.state,
          change: r.deleted_at !== null ? 'deleted' : r.created_at > mark ? 'new' : 'changed',
          at: r.at,
        });
    }

    /* ITS QUESTIONS HE ANSWERED since the mark. */
    const answered: SinceAnswered[] =
      runs.length === 0
        ? []
        : sql
            .all<{ id: string; answer: string | null; resolved_as: string | null; ts: string }>(
              /* ITS ANSWER IS THE `decide` WRITTEN JUST BEFORE THE `resolve` (the ladder's `DECIDED_Q`); a question set
                 aside has its `resolved_as` alone. */
              `SELECT s.id, json_extract(d.to_v, '$.answer') AS answer, s.resolved_as, r.ts
                 FROM suggestion s JOIN event r ON r.target = 'suggestion:' || s.id AND r.kind = 'resolve'
                 LEFT JOIN event d ON d.rowid = r.rowid - 1 AND d.kind = 'decide' AND json_valid(d.to_v)
                WHERE s.opened_by IN (SELECT value FROM json_each(?)) AND r.ts > ? ORDER BY r.ts DESC LIMIT ?`,
              JSON.stringify(runs),
              mark,
              SINCE_MOST.answered,
            )
            .map((r) => ({
              id: r.id,
              question: kernel.question(r.id) ?? r.id,
              outcome: typeof r.answer === 'string' && r.answer !== '' ? r.answer : r.resolved_as === null ? 'closed' : r.resolved_as.replace(/[-_]+/gu, ' '),
              at: r.ts,
            }));

    /* ITS DEADLINES BEFORE ITS NEXT CHECK: open tasks of its name due by then. */
    const facts = run.ok && me.kind === DUET ? duetFacts(deps, run.value.run) : null;
    const next = facts?.next_check_at ?? null;
    const due: SinceDue[] = [];
    if (list !== null && readable(ctx, list.id) === null) {
      const by = (next ?? new Date(now + 86_400_000).toISOString()).slice(0, 10);
      for (const r of sql.all<{ id: string; title: string | null; due: string }>(
        `SELECT id, json_extract(fields, ?) AS title, json_extract(fields, '$.by') AS due FROM entry
          WHERE register = ? AND deleted_at IS NULL AND coalesce(state, '') NOT IN (SELECT value FROM json_each(?))
            AND lower(coalesce(json_extract(fields, '$.agent'), '')) IN (SELECT value FROM json_each(?))
            AND json_extract(fields, '$.by') IS NOT NULL AND json_extract(fields, '$.by') <= ?
          ORDER BY json_extract(fields, '$.by') LIMIT ?`,
        `$."${list.title}"`,
        list.id,
        JSON.stringify(list.done),
        JSON.stringify(namesOf(me.kind, me.name)),
        by,
        SINCE_MOST.due,
      ))
        due.push({ id: kernel.nameOf(r.id), title: r.title, due: r.due });
    }

    const nothing = told.length === 0 && tasks.length === 0 && answered.length === 0 && due.length === 0;
    const lines: string[] = [];
    if (nothing) lines.push(`Nothing new since ${clockIn(mark, tz)}.`);
    else {
      lines.push(`Since ${clockIn(mark, tz)}:`);
      for (const t of told) lines.push(`${t.id}${t.held ? ' (yours, not answered yet)' : ''}: "${shortLine(t.said)}". Take it: instructions {take: "${t.id}"}.`);
      for (const t of tasks) lines.push(`${t.id} ${t.change === 'deleted' ? 'deleted' : t.change === 'new' ? 'new' : 'changed'}: ${shortLine(t.title ?? t.id)}${t.state && t.change !== 'deleted' ? ` (${t.state})` : ''}.`);
      for (const a of answered) lines.push(`${a.id} answered: ${shortLine(a.question)}: ${shortLine(a.outcome)}.`);
      for (const d of due) lines.push(`${d.id} due ${d.due}: ${shortLine(d.title ?? d.id)}.`);
    }
    lines.push(`When done: act {call: "seen", args: {up_to: "${upTo}"}}.`);
    /* A CHECK THAT FOUND NOTHING SAYS SO ON ITS PAGE: one quiet line. */
    if (run.ok && me.kind === DUET) onCurrentCheck(deps, run.value.id, (c) => ({ ...c, nothing_new: nothing }));
    return { since: from, up_to: upTo, nothing_new: nothing, told, tasks, answered, due, next_check_at: next, say: lines.join('\n') };
  };

  return {
    /**
     * What is new for the calling agent since its own mark (`AGENT_SINCE`, its key and its kind). DATA: an agent's own
     * read about itself. It moves nothing but the check's "nothing new" mark; `seen` moves the mark.
     */
    async since(args: { up_to?: string; agent?: string } | undefined, ctx: CallContext): Promise<Result<Since>> {
      const stop = guard(ctx, 'read', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = strayIn('since', a, SINCE_TAKES);
      if (stray) return stray as Result<never>;
      const c = claimed(ctx, a.agent);
      const me = identityOf(c);
      if (me === null) return no('FORBIDDEN', 'since is an agent’s read of what is new for it; sign in as an agent with its own key.', { at: 'principal' });
      if (a.up_to !== undefined && (typeof a.up_to !== 'string' || !Number.isFinite(Date.parse(a.up_to))))
        return no('VALUE_MALFORMED', 'up_to is the stamp an earlier since answered, as 2026-12-11T13:30:00.000Z.', { at: 'up_to' });
      const held = prefOf(deps, AGENT_SINCE, identityKey(me.token, me.kind)) as { up_to?: unknown } | undefined;
      const from = typeof a.up_to === 'string' ? a.up_to : typeof held?.up_to === 'string' ? held.up_to : null;
      return tail(ok(sinceOf(c, from)));
    },

    /**
     * The calling agent read what `since` answered up to `up_to`: its mark moves there, and only now. A check's words
     * may close with it: `kind` ("Morning brief"), `did` and `out`, which its page shows. DATA.
     */
    async seen(args: { up_to?: string; kind?: string; did?: string; out?: string; agent?: string } | undefined, ctx: CallContext): Promise<Result<Seen>> {
      const stop = guard(ctx, 'read', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = strayIn('seen', a, SEEN_TAKES);
      if (stray) return stray as Result<never>;
      const c = claimed(ctx, a.agent);
      const me = identityOf(c);
      if (me === null) return no('FORBIDDEN', 'seen moves an agent’s own mark; sign in as an agent with its own key.', { at: 'principal' });
      if (typeof a.up_to !== 'string' || !Number.isFinite(Date.parse(a.up_to)))
        return no('REQUIRED_MISSING', 'Send up_to, the stamp since answered: act {call: "seen", args: {up_to: "…"}}.', { at: 'up_to' });
      for (const k of ['kind', 'did', 'out'] as const)
        if (a[k] !== undefined && a[k] !== null && typeof a[k] !== 'string') return no('VALUE_MALFORMED', `${k} is text.`, { at: k });
      const now = clock.now();
      const upTo = new Date(Math.min(Date.parse(a.up_to), now)).toISOString();
      const key = identityKey(me.token, me.kind);
      const held = prefOf(deps, AGENT_SINCE, key) as { up_to?: unknown } | undefined;
      /* NEVER BACK: a mark already past `up_to` stays where it is. */
      const marked = typeof held?.up_to === 'string' && held.up_to > upTo ? held.up_to : upTo;
      kernel.setPref(AGENT_SINCE, key, { up_to: marked, at: new Date(now).toISOString() });
      let next: string | null = null;
      if (me.kind === DUET) {
        const run = runOfCaller(c, 'opened: seen');
        if (run.ok) {
          onCurrentCheck(deps, run.value.id, (x) => ({
            ...x,
            ...(typeof a.kind === 'string' ? { kind: checkKind(a.kind) } : {}),
            ...(typeof a.did === 'string' ? { did: checkWords(a.did) } : {}),
            ...(typeof a.out === 'string' ? { out: checkWords(a.out) } : {}),
          }));
          next = duetFacts(deps, run.value.run).next_check_at;
        }
      }
      const tz = zoneOf(deps);
      return tail(ok({ marked, say: next === null ? 'Marked.' : `Marked. Next check about ${clockIn(next, tz)}.` }));
    },

    /**
     * The session holding an instruction passes it on by its handle (`passInstruction`): it stays held by this session,
     * passable, until the first other session that takes the handle holds it and answers him. DATA, on its own run.
     */
    async pass(args: { instruction?: string; note?: string; agent?: string } | undefined, ctx: CallContext): Promise<Result<Passed>> {
      const stop = guard(ctx, 'propose', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = strayIn('pass', a, PASS_TAKES);
      if (stray) return stray as Result<never>;
      if (ctx.principal.kind !== 'token') return no('FORBIDDEN', 'An instruction is passed on by the session that holds it.', { at: 'principal' });
      if (typeof a.instruction !== 'string' || a.instruction.trim() === '') return no('REQUIRED_MISSING', 'Name the instruction you hold: act {call: "pass", args: {instruction: "IN14", note: "…"}}.', { at: 'instruction' });
      if (a.note !== undefined && a.note !== null && typeof a.note !== 'string') return no('VALUE_MALFORMED', 'note is text: what the next session should do.', { at: 'note' });
      const c = claimed(ctx, a.agent);
      const run = runOfCaller(c, 'opened: pass');
      if (!run.ok) return tail(run as Result<never>);
      const passed = kernel.passInstruction(a.instruction.trim(), run.value.spoken, typeof a.note === 'string' ? a.note : null);
      if (!passed.ok) return tail(passed as Result<never>);
      const i: Instr = passed.value;
      if (isDuetRun(run.value.run)) onCurrentCheck(deps, run.value.id, (x) => ({ ...x, instructions: [...new Set([...x.instructions, i.id])] }));
      return tail(
        ok({
          instruction: i.id,
          passable: i.passable,
          say: `${i.id} is ready to pass on. Start the session with ${i.id} in its first message; it takes it with instructions {take: "${i.id}"} and answers on it.`,
        }),
      );
    },
  };
}

/** Whether a kernel answers the instruction calls this file needs, for a host on an older kernel. */
export const duetReady = (kernel: Kernel): boolean => typeof kernel.passInstruction === 'function';

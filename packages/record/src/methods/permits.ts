/**
 * A tool permission a session asks for, answered by him in BrainDog (the rewrite's "Permission asks"; the hook's half is
 * `apps/cli/src/permit.ts`).
 *
 * A TOOL PERMISSION IS NOT A DECISION. Claude Code asks before a tool runs that its settings do not allow; the session's
 * `PermissionRequest` hook hands the ask here and waits a bounded time for his answer, then lets the terminal ask as
 * before. It is its own kind on Needs you, never a question in Decide, and it answers nothing else.
 *
 * NO TABLE OF ITS OWN: each ask is a note line on the asking run's row (`ASK_FIELD`), what the tool is and a short label
 * of what it would do, already cut by the hook; his answer is a note line beside it (`ANSWER_FIELD`); a hook that gave up
 * waiting, or a terminal that was answered first, leaves one more (`GONE_FIELD`). No migration.
 *
 * AND IT RINGS HIS PHONES, once per card (`tellPermit` in `../push.ts`): a session held on a tool is the most urgent thing
 * he has, so an ask pushes as Needs you does, under the run's settings row, his `agents` switch and quiet hours, and opens
 * that session's conversation. The push carries the card's name and the run's handle, never the tool or its label.
 *
 * AN ANSWER IS FOR THE ASK HE SAW: a card is one run's ask (the run's row and the hook's `key`, a hash of the tool, what
 * it was handed, the session and its folder), named by the ask's own id, and his answer lands on that run's open asks
 * with that key and on no other session's. An ask a hook keyed by tool and input alone, before the key held the session,
 * is still one run's card and still answered.
 *
 * ONLY HIS ANSWER COUNTS. `permitDecide` is the owner's, in a browser, and never an agent's on his word; the poll
 * (`permitAnswer`) reads only lines a person wrote. A message one agent sends another (`relay`) can never write one.
 */

import type { Refusal, Result } from '@braindog/ports';
import { ok } from '@braindog/ports';
import { looksLikeCredential, sessionDeclaration, ulids, type Entry } from '@braindog/kernel';

import type { CallContext } from '../index.ts';
import { runWho, tellPermit } from '../push.ts';
import { OWN_RUN } from './instructions.ts';
import type { RecordDeps } from './index.ts';

const RUN = sessionDeclaration().body as unknown as { id: string; seq_prefix: string; title: string };

/** The note lines' fields on the run's row: the ask, his answer, and an ask nobody waits on any more. */
export const ASK_FIELD = 'permit';
export const ANSWER_FIELD = 'permit.answer';
export const GONE_FIELD = 'permit.gone';

/** The four answers: this once, always in this project, no with what to do instead, and no. */
export const PERMIT_ANSWERS = ['once', 'always', 'say', 'deny'] as const;
export type PermitAnswer = (typeof PERMIT_ANSWERS)[number];

/** How long an ask stays open on Needs you: past the longest a hook waits (a job's nine minutes) and a little more. */
export const PERMIT_OPEN_MS = 15 * 60_000;
/** The most open asks Needs you is handed. */
const OPEN_MOST = 20;
/** Why an ask has no "always": its hook keeps only a rule Claude Code offered to keep, never a mode or a folder. */
export const ONCE_ONLY = 'Claude Code offered no rule to keep for this, so it can only be allowed once.';
/** The most of his words "tell it what to do" carries back to the session. */
export const PERMIT_SAID_MOST = 600;
const KEY = /^[0-9a-f]{16,64}$/u;
const TOOL = /^[A-Za-z0-9_.:-]{1,120}$/u;
const LABEL_MOST = 160;

export type PermitAsked = { id: string | null; run: string | null };
export type PermitHeard = { answer: PermitAnswer | null; text: string | null; gone: boolean };
export type PermitOpen = {
  /** The card's name, which `permitDecide` takes back: the id of the run's first open ask with this key. */
  key: string;
  tool: string;
  label: string;
  /** "Always in this project" is offered: Claude Code offered a rule for this tool to keep, and nothing more. */
  always: boolean;
  /** Why it is not, when it is not (`ONCE_ONLY`). */
  why: string | null;
  /** The first ask, as an instant. */
  at: string;
  /** The session asking, by its spoken id and name, and its project as the run says it: one, as a card is one run's. */
  runs: { run: string; name: string; project: string | null }[];
};

type AskLine = { id: string; rowid: number; ts: string; target: string; to_v: string };
type Asked = { key: string; tool: string; label: string; always: boolean };

const askOf = (to_v: string): Asked | null => {
  try {
    const v = JSON.parse(to_v) as Record<string, unknown>;
    if (typeof v.k !== 'string' || !KEY.test(v.k) || typeof v.t !== 'string' || typeof v.l !== 'string') return null;
    return { key: v.k, tool: v.t, label: v.l, always: v.a === true };
  } catch {
    return null;
  }
};

export function methods(deps: RecordDeps) {
  const { kernel, sql, guard, admin, no, clock, tail } = deps;
  const mint = ulids(() => clock.now());
  const line = "INSERT INTO event (id, ts, actor, kind, target, target_kind, field, to_v, note) VALUES (?, ?, ?, 'note', ?, 'entry', ?, ?, ?)";

  /** A person in a browser, and never an agent, whatever it was told: only his answer is an answer. */
  const personOnly = (ctx: CallContext): Refusal | null =>
    ctx.principal.kind === 'person' && ctx.onWord === undefined && ctx.ordered === undefined && ctx.pressedIn === undefined
      ? null
      : { code: 'NEEDS_BROWSER_SESSION', fix: 'Only you answer a tool permission, in BrainDog; no agent answers one.', at: 'principal' };

  /** The caller's own run: an owner's agent with a run open, or nothing, which the hook reads as "ask in the terminal". */
  const ownRun = (ctx: CallContext): Entry | null => {
    const p = ctx.principal;
    if (p.kind !== 'token' || p.level !== 'owner') return null;
    return kernel.findRun(ctx.session ?? {}, p.id);
  };

  /** An answer a person wrote after the ask, for its key, on its run's row; or null. */
  const answerAfter = (ask: AskLine, key: string): PermitHeard | null => {
    const rows = sql.all<{ actor: string; to_v: string }>(
      `SELECT actor, to_v FROM event WHERE kind = 'note' AND target = ? AND field = ? AND rowid > ? ORDER BY rowid`,
      ask.target,
      ANSWER_FIELD,
      ask.rowid,
    );
    for (const r of rows) {
      if (sql.one('SELECT 1 AS y FROM person WHERE id = ?', r.actor) === undefined) continue;
      try {
        const v = JSON.parse(r.to_v) as Record<string, unknown>;
        if (v.k !== key || !(PERMIT_ANSWERS as readonly string[]).includes(String(v.a))) continue;
        return { answer: v.a as PermitAnswer, text: typeof v.s === 'string' ? v.s : null, gone: false };
      } catch {
        /* A line that does not read answers nothing. */
      }
    }
    return null;
  };
  const goneAfter = (ask: AskLine): boolean =>
    sql.one("SELECT 1 AS y FROM event WHERE kind = 'note' AND target = ? AND field = ? AND to_v = ?", ask.target, GONE_FIELD, ask.id) !== undefined;

  /** Every ask still open: inside the window, not answered, and still waited on. */
  const openAsks = (): (AskLine & Asked)[] => {
    const since = new Date(clock.now() - PERMIT_OPEN_MS).toISOString();
    const rows = sql
      .all<AskLine>("SELECT id, rowid, ts, target, to_v FROM event WHERE kind = 'note' AND field = ? AND ts >= ? ORDER BY rowid DESC LIMIT 200", ASK_FIELD, since)
      .reverse();
    const out: (AskLine & Asked)[] = [];
    for (const r of rows) {
      const a = askOf(r.to_v);
      if (a === null || goneAfter(r) || answerAfter(r, a.key) !== null) continue;
      out.push({ ...r, ...a });
    }
    return out;
  };

  /** A card is one run's asks with one key. */
  const cardOf = (a: AskLine & Asked): string => `${a.target}\n${a.key}`;

  const runOfTarget = (target: string): Entry | null => {
    const id = target.startsWith('entry:') ? target.slice(6) : '';
    const e = id === '' ? null : kernel.get(kernel.nameOf(id));
    return e && e.register === RUN.id ? e : null;
  };
  /**
   * HIS PHONES, once per card (`tellPermit`): the card is the run's first open ask with this key, so the same ask again
   * while it waits rings nothing more. The run's settings row decides, as it does for Needs you. Never fails the ask.
   */
  const ring = (run: Entry, key: string): void => {
    try {
      const card = openAsks().find((x) => x.target === `entry:${run.id}` && x.key === key);
      if (card === undefined) return;
      const deps = { sql, outbox: (kind: 'notify.push', payload: unknown) => void kernel.outbox(kind, payload), nowMs: clock.now(), tz: kernel.identity()?.tz ?? 'UTC' };
      tellPermit(deps, { card: card.id, run: kernel.nameOf(run.id) }, kernel.profileFor(runWho(run.fields as Record<string, unknown>)));
    } catch {
      /* A PUSH IS NEVER WORTH THE ASK: the hook gets its id either way, and the card is on Needs you. */
    }
  };
  const textOf = (e: Entry, key: string): string | null => {
    const v = (e.fields as Record<string, unknown>)[key];
    return typeof v === 'string' && v.trim() !== '' ? v : null;
  };

  return {
    /**
     * A session's ask, from its `PermissionRequest` hook: the tool, a short label of what it would do, the key the same
     * ask has from any session, and whether "always in this project" can be said. Answers the ask's id, or none when the
     * caller has no run of an owner's, so the hook lets the terminal ask at once.
     */
    async permitAsk(args: { tool?: unknown; label?: unknown; key?: unknown; always?: unknown } | undefined, ctx: CallContext): Promise<Result<PermitAsked>> {
      const stop = guard(ctx, 'propose', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = Object.keys(a).find((k) => !['tool', 'label', 'key', 'always'].includes(k));
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something permitAsk takes. It takes tool, label, key and always.`, { at: stray, allowed: ['tool', 'label', 'key', 'always'] });
      if (typeof a.tool !== 'string' || !TOOL.test(a.tool)) return no('VALUE_MALFORMED', 'tool is the tool as Claude Code names it, like Bash.', { at: 'tool' });
      if (typeof a.key !== 'string' || !KEY.test(a.key)) return no('VALUE_MALFORMED', 'key is the ask as hex, the same for the same tool and input.', { at: 'key' });
      const label = typeof a.label === 'string' ? a.label.replace(/\s+/gu, ' ').trim().slice(0, LABEL_MOST) : '';
      if (looksLikeCredential(label)) return no('VALUE_MALFORMED', 'label holds what looks like a key; say what the tool would do without it.', { at: 'label' });
      const run = ownRun(ctx);
      if (run === null) return ok({ id: null, run: null });
      const spoken = kernel.nameOf(run.id);
      const id = mint();
      sql.exec(
        line,
        id,
        new Date(clock.now()).toISOString(),
        spoken,
        `entry:${run.id}`,
        ASK_FIELD,
        JSON.stringify({ k: a.key, t: a.tool, l: label === '' ? a.tool : label, a: a.always === true }),
        `Asks to use ${a.tool}.`,
      );
      ring(run, a.key);
      /* THE DOORBELL, so Needs you on an open screen draws the card at once. */
      return tail(ok({ id, run: spoken }));
    },

    /** The session's poll: his answer to its own ask, once a person gave one, or whether the ask is gone. */
    async permitAnswer(args: { id?: unknown } | undefined, ctx: CallContext): Promise<Result<PermitHeard>> {
      const stop = guard(ctx, 'propose', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const id = typeof args?.id === 'string' ? args.id : '';
      const run = ownRun(ctx);
      const ask = run === null ? undefined : sql.one<AskLine>("SELECT id, rowid, ts, target, to_v FROM event WHERE id = ? AND kind = 'note' AND field = ? AND target = ?", id, ASK_FIELD, `entry:${run.id}`);
      if (ask === undefined) return no('ROW_UNKNOWN', 'There is no such ask from this session.', { at: 'id' });
      const asked = askOf(ask.to_v);
      const heard = asked === null ? null : answerAfter(ask, asked.key);
      return ok(heard ?? { answer: null, text: null, gone: goneAfter(ask) });
    },

    /** The session stopped waiting: its hook gave up, or the terminal was answered first. The card leaves Needs you. */
    async permitGone(args: { id?: unknown } | undefined, ctx: CallContext): Promise<Result<{ gone: boolean }>> {
      const stop = guard(ctx, 'propose', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const id = typeof args?.id === 'string' ? args.id : '';
      const run = ownRun(ctx);
      const ask = run === null ? undefined : sql.one<AskLine>("SELECT id, rowid, ts, target, to_v FROM event WHERE id = ? AND kind = 'note' AND field = ? AND target = ?", id, ASK_FIELD, `entry:${run.id}`);
      if (ask === undefined) return no('ROW_UNKNOWN', 'There is no such ask from this session.', { at: 'id' });
      if (!goneAfter(ask)) sql.exec(line, mint(), new Date(clock.now()).toISOString(), kernel.nameOf(run!.id), ask.target, GONE_FIELD, ask.id, 'Asked in the terminal instead.');
      return tail(ok({ gone: true }));
    },

    /** The asks open now, one card per run and key: his, in a browser. */
    async permitsOpen(args: Record<string, never> | undefined, ctx: CallContext): Promise<Result<{ open: PermitOpen[] }>> {
      const stop = admin(ctx, 'read what his sessions ask') ?? personOnly(ctx);
      if (stop) return { ok: false, refusal: stop };
      const stray = Object.keys((args ?? {}) as Record<string, unknown>)[0];
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something permitsOpen takes. It takes nothing.`, { at: stray, allowed: [] });
      const byKey = new Map<string, PermitOpen>();
      for (const a of openAsks()) {
        const e = runOfTarget(a.target);
        if (e === null) continue;
        const spoken = `${RUN.seq_prefix}${String(e.seq)}`;
        const card = byKey.get(cardOf(a)) ?? { key: a.id, tool: a.tool, label: a.label, always: a.always, why: null, at: a.ts, runs: [] };
        if (a.ts < card.at) card.at = a.ts;
        card.always &&= a.always;
        card.why = card.always ? null : ONCE_ONLY;
        if (!card.runs.some((r) => r.run === spoken)) card.runs.push({ run: spoken, name: textOf(e, RUN.title) ?? spoken, project: textOf(e, 'project') });
        byKey.set(cardOf(a), card);
      }
      return ok({ open: [...byKey.values()].sort((x, y) => x.at.localeCompare(y.at)).slice(0, OPEN_MOST) });
    },

    /** His answer to one card: on its run's open asks with its key, which hear it at their next poll, and on no other. */
    async permitDecide(args: { key?: unknown; answer?: unknown; text?: unknown } | undefined, ctx: CallContext): Promise<Result<{ answered: number }>> {
      const stop = admin(ctx, 'answer what his sessions ask') ?? personOnly(ctx);
      if (stop) return { ok: false, refusal: stop };
      const key = typeof args?.key === 'string' ? args.key : '';
      const answer = typeof args?.answer === 'string' ? args.answer : '';
      if (!(PERMIT_ANSWERS as readonly string[]).includes(answer)) return no('ENUM_VALUE_UNKNOWN', `answer is one of ${PERMIT_ANSWERS.join(', ')}.`, { at: 'answer', allowed: [...PERMIT_ANSWERS] });
      const said = typeof args?.text === 'string' ? args.text.trim() : '';
      if (answer === 'say' && said === '') return no('REQUIRED_MISSING', 'Say what it should do instead.', { at: 'text' });
      if ([...said].length > PERMIT_SAID_MOST) return no('OUT_OF_BOUNDS', `Say it in at most ${String(PERMIT_SAID_MOST)} characters.`, { at: 'text' });
      const open = openAsks();
      const seen = open.find((a) => a.id === key);
      if (seen === undefined) return no('ROW_UNKNOWN', 'That ask is gone: the session was answered in its terminal or stopped waiting.', { at: 'key' });
      const asks = open.filter((a) => cardOf(a) === cardOf(seen));
      if (answer === 'always' && !asks.every((a) => a.always)) return no('VALUE_MALFORMED', ONCE_ONLY, { at: 'answer' });
      const to_v = JSON.stringify({ k: seen.key, a: answer, ...(answer === 'say' ? { s: said } : {}) });
      const note = answer === 'deny' ? 'Said no.' : answer === 'say' ? 'Said no, and what to do instead.' : answer === 'always' ? 'Allowed it in this project.' : 'Allowed it once.';
      sql.exec(line, mint(), new Date(clock.now()).toISOString(), ctx.principal.id, seen.target, ANSWER_FIELD, to_v, note);
      return tail(ok({ answered: asks.length }));
    },
  };
}

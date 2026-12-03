/**
 * THE AGENTS BOARD AND ONE CONVERSATION, READ (the rewrite of 2 Dec, BUILD.md "Contract: conversations"). The one file
 * the Agents screens read the record through, so what they assume about the record's two new methods is in one place:
 *
 *   `agentsBoard()`                   the sessions, today's lanes and the relay between sessions
 *   `conversation({ run, from, to })` one session's turns, the latest unless `from` and `to` (turn numbers, from 1)
 *                                     say which, the work under each, the answers, and its sheet
 *   `conversationForget({ run })`     the owner forgetting every line kept of one session's conversation
 *   `conversationCheck({ run, undo })` the owner marking what a session left to check as checked, or taking it back
 *
 * The names and shapes are Lane C's (`packages/record/src/methods/conversation.ts` on rw/convo, 2 Dec): all three
 * are the owner's, in a browser, so an agent's token is refused them and this app is the only reader.
 *
 * A RECORD THAT DOES NOT ANSWER THEM YET (`ROUTE_UNKNOWN` from a client whose table lacks the name, `NOT_IN_THIS_BUILD`
 * from a host whose record lacks the method) is read the way the Agents page has always read it, `presence` and
 * `instructionList`, into the same shapes (`boardFromToday`, `conversationFromToday`), marked `thin` so a screen can say
 * that only what was sent from BrainDog is here. Any other refusal is the record's own sentence, said as it is.
 *
 * ONLY THE CALLS ARE HERE; the shapes and how an answer is read into them are `$lib/agents/convo-shape.ts`, pure.
 */

import { createClient } from '@braindog/client';

import type { Fetch } from './boot-live.ts';
import { control, type LiveRun, type Project, type Thread } from './instruct.ts';
import { boardFromToday, boardOf, conversationFromToday, conversationOf, type Board, type Conversation } from '../agents/convo-shape.ts';
import type { Track } from '../agents/board.ts';

/** A read, or why not: the record's own refusal code where it refused, `UNREACHABLE` where no answer could be read. */
export type Read<T> = { ok: true; value: T } | { ok: false; fix: string; code?: string };

/** The refusals that mean the record knows no such run, so there is no conversation to draw. */
const NO_SUCH_RUN = new Set(['NOT_FOUND', 'ROW_UNKNOWN', 'REF_UNKNOWN']);

export type Answer = { ok: boolean; value?: unknown; refusal?: { code?: string; fix?: string; at?: string } };

/** Whether an answer says the method is not there, rather than refusing this call. */
export function notYet(out: Answer, name: string): boolean {
  if (out.ok || !out.refusal) return false;
  const { code, at } = out.refusal;
  /* THE RECORD'S OWN `NOT_IN_THIS_BUILD` AT A FIELD is a refusal of this call, not a missing method. */
  return code === 'ROUTE_UNKNOWN' || (code === 'NOT_IN_THIS_BUILD' && (at === undefined || at === name || at === 'host' || at === 'method'));
}

/** How many of his words to agents the stand-in reads, the newest; a day of them is rarely past a hundred. */
const TOLD_READ = 100;

/** Local midnight before `now`, the start of "today" when the record does not say it. */
export function todayFrom(now: number): string {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

async function today(base: string, io: Fetch | undefined): Promise<Read<{ rows: LiveRun[]; threads: Thread[]; projects: Map<string, Project> }>> {
  const ctl = control(base, io);
  const [rows, threads] = await Promise.all([ctl.presence(), ctl.threads(TOLD_READ)]);
  if (!rows.ok) return rows;
  const projects = await ctl.projects(rows.value).catch(() => new Map<string, Project>());
  return { ok: true, value: { rows: rows.value, threads: threads.ok ? threads.value : [], projects } };
}

/** How a method is asked: the record's client, or a test's stand-in. */
export type Ask = (name: string, args: Record<string, unknown>) => Promise<Answer>;

const asker = (base: string, io: Fetch | undefined): Ask => {
  const c = createClient({ base, ...(io ? { fetch: io } : {}) });
  return (name, args) => c.call<unknown>(name, args) as Promise<Answer>;
};

/** Read the board: the record's own, or the stand-in from today's reads. */
export async function readBoard(base: string, now: number, io?: Fetch, ask: Ask = asker(base, io)): Promise<Read<Board>> {
  const out = await ask('agentsBoard', {});
  if (out.ok) {
    const board = boardOf(out.value);
    return board ? { ok: true, value: board } : { ok: false, code: 'UNREACHABLE', fix: 'The agents board came back in a shape this app does not read.' };
  }
  if (!notYet(out, 'agentsBoard')) return { ok: false, code: out.refusal?.code ?? 'UNREACHABLE', fix: out.refusal?.fix ?? 'The agents board could not be read.' };
  const got = await today(base, io);
  if (!got.ok) return got;
  return { ok: true, value: boardFromToday(got.value.rows, got.value.threads, got.value.projects, now, todayFrom(now)) };
}

/** Read one conversation by its run's handle (`S12`): the record's own, or the stand-in. `null` for a run it has no word of. */
export async function readConversation(
  base: string,
  run: string,
  now: number,
  io?: Fetch,
  ask: Ask = asker(base, io),
  span: { from?: number; to?: number } = {},
): Promise<Read<Conversation | null>> {
  const out = await ask('conversation', { run, ...span });
  if (out.ok) {
    const convo = conversationOf(out.value);
    return convo ? { ok: true, value: convo } : { ok: false, code: 'UNREACHABLE', fix: 'This conversation came back in a shape this app does not read.' };
  }
  if (NO_SUCH_RUN.has(out.refusal?.code ?? '')) return { ok: true, value: null };
  if (!notYet(out, 'conversation')) return { ok: false, code: out.refusal?.code ?? 'UNREACHABLE', fix: out.refusal?.fix ?? 'This conversation could not be read.' };
  const got = await today(base, io);
  if (!got.ok) return got;
  const row = got.value.rows.find((r) => r.run === run) ?? null;
  return { ok: true, value: conversationFromToday(run, row, got.value.threads, got.value.projects, now) };
}

/** Forget what was kept of one session's conversation. `null` once done, else the record's sentence. */
export async function forgetConversation(base: string, run: string, io?: Fetch, ask: Ask = asker(base, io)): Promise<string | null> {
  const out = await ask('conversationForget', { run });
  if (out.ok) return null;
  if (notYet(out, 'conversationForget')) return 'This BrainDog keeps no conversations yet, so there is nothing to forget.';
  return out.refusal?.fix ?? 'That conversation could not be forgotten.';
}

/** Mark what a session left to check as checked, or with `undo` take that back. `null` once done, else the record's sentence. */
export async function checkSession(base: string, run: string, undo = false, io?: Fetch, ask: Ask = asker(base, io)): Promise<string | null> {
  const out = await ask('conversationCheck', undo ? { run, undo: true } : { run });
  if (out.ok) return null;
  if (notYet(out, 'conversationCheck')) return 'This BrainDog cannot mark a session checked yet.';
  return out.refusal?.fix ?? (undo ? 'That could not be taken back.' : 'That could not be marked checked.');
}

/** The pref that says whether conversations are kept at all. */
export const KEEP_PREF = 'agents.keep_conversations';

/* ── delivery ───────────────────────────────────────────────────────────── */

/**
 * A MESSAGE'S STEPS FROM ITS INSTRUCTION. `delivered_at` is the record's own (the bridge took it), and Read is only
 * where the agent's take marked it seen (`seen_at`, else `taken_at`). A record without the delivered time still knows a
 * message that was read or replied to was delivered, so that is delivered with no time of its own.
 */
export function threadTrack(t: Pick<Thread, 'at' | 'seen_at' | 'replied_at' | 'replies' | 'state' | 'taken_at'> & { delivered_at?: string | null | undefined }): Track {
  const answered = t.replies?.at(-1)?.at ?? t.replied_at ?? null;
  const read = t.seen_at ?? t.taken_at ?? null;
  const delivered = t.delivered_at ?? (read !== null || answered !== null ? '' : null);
  return { sent: t.at, delivered, read, answered };
}

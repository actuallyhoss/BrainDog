/**
 * One session's message to another, through the record (the rewrite's "Between agents"): `braindog relay S9 "…"` from a
 * session's shell, which reaches S9 by the same paths his own words do (the pulse, the hooks, the watcher) and shows in
 * both conversations as one labelled line with its state.
 *
 * IT IS AN INSTRUCTION WITH A RUN FOR ITS AUTHOR, never his. The kernel's `relay` signs it with the sending run's name,
 * so every path that words an instruction says who sent it (`lineOf`: "Another session, S6, sent this through
 * BrainDog…", never "Teodor said"), and it carries nothing that acts as his word: no question to answer, no rows, no
 * leave to change files. Only a person answers a tool permission (`permits.ts`), so no relay can.
 *
 * TWO SESSIONS TALK FIVE TIMES AT MOST WITHOUT HIM. Past `PAIR_MOST` messages between the same two runs since his last
 * word to either, the next is refused and he is asked once, on Needs you, whether they carry on. "Carry on" counts as
 * his word; "Stop them here" leaves them paused until he tells either of them something.
 *
 * AN ANSWER GOES BACK THE SAME WAY (`relayAnswer`, from `instructionsMine`'s reply): the session told something answers
 * it as it answers him, and the words reach the session that sent it, inside the same thread, counted in the same five.
 * A message between sessions never waits on him, so an answer that asks something is the sender's to take up, not his.
 */

import type { Result } from '@braindog/ports';
import { ok } from '@braindog/ports';
import { INSTRUCTIONS, looksLikeCredential, sessionDeclaration, type Entry, type Instr } from '@braindog/kernel';

import type { CallContext } from '../index.ts';
import { OWN_RUN } from './instructions.ts';
import type { RecordDeps } from './index.ts';

const RUN = sessionDeclaration().body as unknown as { id: string; seq_prefix: string; title: string };

/** The most messages two sessions send each other between two words of his. */
export const PAIR_MOST = 5;
/** The most characters one carries, as an instruction does at most. */
export const RELAY_SAID_MOST = 2_000;
const SPOKEN_RUN = /^S[1-9][0-9]*$/u;
/** What the question about one pair is filed under, so there is one card per pair. */
export const pairCause = (a: string, b: string): string => `relay-pair#${[a, b].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1))).join('#')}`;
const CARRY_ON = 'o1';

export type Relayed = { id: string; to: string; paused: false } | { id: null; to: string; paused: true; question: string | null };

/** The pair's gate and the send, shared by `relay` and by an answer going back (`relayAnswer`). */
function relayCore(deps: RecordDeps) {
  const { kernel, sql } = deps;

  const textOf = (e: Entry, key: string): string | null => {
    const v = (e.fields as Record<string, unknown>)[key];
    return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
  };

  /** When he last said anything to either run: an instruction of his to it, or his answer on their pair's card. */
  const lastWord = (a: string, b: string): { at: string; stopped: boolean } => {
    const told = sql.one<{ at: string | null }>(
      `SELECT max(e.created_at) AS at FROM entry e WHERE e.register = ? AND e.deleted_at IS NULL
         AND (json_extract(e.fields, '$.to_run') IN (?, ?) OR json_extract(e.fields, '$.taken_by') IN (?, ?))
         AND (SELECT actor FROM event WHERE target = 'entry:' || e.id AND kind = 'create' ORDER BY ts LIMIT 1) IN (SELECT id FROM person)`,
      INSTRUCTIONS,
      a,
      b,
      a,
      b,
    )?.at ?? '';
    const answered = sql.one<{ answer: string; ts: string }>(
      'SELECT answer, ts FROM decision WHERE cause = ? ORDER BY ts DESC LIMIT 1',
      pairCause(a, b),
    );
    if (answered !== undefined && answered.ts > told) return { at: answered.ts, stopped: answered.answer !== CARRY_ON };
    return { at: told, stopped: false };
  };

  /** How many messages the two sent each other since then. */
  const sentSince = (a: string, b: string, since: string): number =>
    sql.one<{ n: number }>(
      `SELECT count(*) AS n FROM entry e WHERE e.register = ? AND e.created_at > ? AND json_extract(e.fields, '$.to_run') IN (?, ?)
         AND (SELECT actor FROM event WHERE target = 'entry:' || e.id AND kind = 'create' ORDER BY ts LIMIT 1) IN (?, ?)
         AND (SELECT actor FROM event WHERE target = 'entry:' || e.id AND kind = 'create' ORDER BY ts LIMIT 1) <> json_extract(e.fields, '$.to_run')`,
      INSTRUCTIONS,
      since,
      a,
      b,
      a,
      b,
    )?.n ?? 0;

  /** The one card about this pair, filed once while it is open; its id. */
  const askAboutPair = (a: Entry, b: Entry, sent: number): string | null => {
    const spokenA = `${RUN.seq_prefix}${String(a.seq)}`;
    const spokenB = `${RUN.seq_prefix}${String(b.seq)}`;
    const cause = pairCause(spokenA, spokenB);
    const open = sql.one<{ id: string }>("SELECT id FROM suggestion WHERE cause = ? AND status = 'open' ORDER BY opened_at DESC LIMIT 1", cause);
    if (open !== undefined) return open.id;
    const nameA = textOf(a, RUN.title) ?? 'One session';
    const nameB = textOf(b, RUN.title) ?? 'another';
    const filed = kernel.propose(
      {
        question: `${nameA} and ${nameB} have sent each other ${String(sent)} messages without you. Let them carry on?`,
        body_kind: 'options',
        body: {
          options: [
            { id: CARRY_ON, label: 'Let them carry on', because: `They may send each other ${String(PAIR_MOST)} more before you are asked again.` },
            { id: 'o2', label: 'Stop them here', because: 'Neither can message the other until you tell one of them something.' },
          ],
        },
        cause,
        again: 'They reached the limit again.',
      } as never,
      'system',
    );
    return filed.ok ? (filed.value as { id: string }).id : null;
  };

  /**
   * Sends `said` from the run `mine` (the caller's own, as a token) to the run `other`, or, past the pair's five, files
   * the one question about the pair and sends nothing. `thread` is the message an answer follows.
   */
  const send = (mine: Entry, other: Entry, said: string, principal: string, thread?: string): Result<Relayed> => {
    const from = kernel.nameOf(mine.id);
    const to = kernel.nameOf(other.id);
    const word = lastWord(from, to);
    const sent = sentSince(from, to, word.at);
    if (word.stopped || sent >= PAIR_MOST) return ok({ id: null, to, paused: true as const, question: askAboutPair(mine, other, sent) });
    const made = kernel.relay({ actor: from, principal: { kind: 'token', token: principal } } as never, { said, to_run: to, ...(thread === undefined ? {} : { thread }) });
    if (!made.ok) return made as Result<never>;
    return ok({ id: (made.value as Instr).id, to, paused: false as const });
  };

  return { send };
}

/**
 * The answer a session gave a message another session sent it, carried back to the sender inside its thread; nothing
 * for a message he sent. Never refuses the answer it follows: past the pair's five it is held, and he is asked.
 */
export function relayAnswer(deps: RecordDeps, answered: Instr, said: string, ctx: CallContext): void {
  const author = answered.by;
  const replier = answered.taken_by;
  if (author === null || !SPOKEN_RUN.test(author) || replier === null || replier === author || said.trim() === '') return;
  if (ctx.principal.kind !== 'token') return;
  const mine = deps.kernel.get(replier);
  const other = deps.kernel.get(author);
  if (!mine || mine.register !== RUN.id || !other || other.register !== RUN.id) return;
  const words = [...said.trim()].length > RELAY_SAID_MOST ? `${[...said.trim()].slice(0, RELAY_SAID_MOST - 1).join('')}…` : said.trim();
  relayCore(deps).send(mine, other, words, ctx.principal.id, answered.id);
}

/** Whether an instruction was sent by one of his sessions rather than by a person. */
export const sentBySession = (i: Pick<Instr, 'by'>): boolean => i.by !== null && SPOKEN_RUN.test(i.by);

export function methods(deps: RecordDeps) {
  const { kernel, guard, no, tail } = deps;
  const core = relayCore(deps);

  return {
    /**
     * One session's message to another of his, by its name. Refused when the pair has talked `PAIR_MOST` times since his
     * last word; then he is asked once whether they carry on.
     */
    async relay(args: { to_run?: unknown; text?: unknown } | undefined, ctx: CallContext): Promise<Result<Relayed>> {
      const stop = guard(ctx, 'propose', OWN_RUN);
      if (stop) return { ok: false, refusal: stop };
      const p = ctx.principal;
      if (p.kind !== 'token' || p.level !== 'owner') return no('FORBIDDEN', 'Only his own sessions message each other through BrainDog.', { at: 'principal' });
      const a = (args ?? {}) as Record<string, unknown>;
      const stray = Object.keys(a).find((k) => k !== 'to_run' && k !== 'text');
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something relay takes. It takes to_run and text.`, { at: stray, allowed: ['to_run', 'text'] });
      const to = typeof a.to_run === 'string' ? a.to_run.trim() : '';
      if (!SPOKEN_RUN.test(to)) return no('VALUE_MALFORMED', 'Name the session by its run, like S12.', { at: 'to_run' });
      const said = typeof a.text === 'string' ? a.text.trim() : '';
      if (said === '') return no('REQUIRED_MISSING', 'Say what the other session should know.', { at: 'text' });
      if ([...said].length > RELAY_SAID_MOST) return no('OUT_OF_BOUNDS', `A message is at most ${String(RELAY_SAID_MOST)} characters.`, { at: 'text' });
      if (looksLikeCredential(said)) return no('VALUE_MALFORMED', 'That looks like a key. A key never goes in a message; it belongs in the keychain.', { at: 'text' });

      const mine = kernel.findRun(ctx.session ?? {}, p.id);
      if (mine === null) return no('REQUIRED_MISSING', 'This session has no run to send from. Start it with BrainDog on.', { at: 'principal' });
      if (kernel.nameOf(mine.id) === to) return no('VALUE_MALFORMED', 'A session does not message itself.', { at: 'to_run' });
      const other = kernel.get(to);
      if (!other || other.register !== RUN.id) return no('ROW_UNKNOWN', `There is no session called ${to}.`, { at: 'to_run' });
      return tail(core.send(mine, other, said, p.id));
    },
  };
}

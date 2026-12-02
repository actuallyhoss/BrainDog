/**
 * His message to a session that is not there to read it (the rewrite's "Out: your message", the rows for a closed
 * session and a Mac asleep).
 *
 * A CLAUDE CODE SESSION THAT HAS CLOSED IS STARTED AGAIN WITH IT. Told something, a closed session's run gets one job
 * of the record's own kind (`RESUME_JOB` in `@braindog/kernel`), placed on the machine it ran on and under its
 * profile; that machine's runner resumes the session in its own folder with his words as its next prompt, and the
 * session's own hooks mark it read as they mark anything he says. Only his own message starts one: a message one
 * session sends another (`relay.ts`) waits for the session to run again, so no agent wakes a closed session.
 *
 * A MACHINE THAT IS ASLEEP OR OFFLINE HOLDS IT. The job waits on the record (a day at most, as any job does), and the
 * conversation says so in one line: "Held until the MacBook wakes". The same line is said of a session still open on a
 * machine whose bridge has gone quiet. No cloud path: there is none to offer.
 *
 * NOTHING STORED BUT THE JOB. Each line here is worked out when it is read, from the job's row, the runners the record
 * last heard from and the run's own last word, so there is no migration and nothing to keep in step.
 */

import { RESUME_JOB, sessionDeclaration, type Entry, type Instr, type RunnerHeard } from '@braindog/kernel';

import type { RecordDeps } from './index.ts';
import { sentBySession } from './relay.ts';

const RUN = sessionDeclaration().body as unknown as { id: string; seq_prefix: string };

/** How a message to a session that was not there stands: being started, held for its machine, started, or not. */
export type Restart = { state: 'starting' | 'held' | 'started' | 'failed'; at: string | null; text: string };

/** How recently a runner on the machine must have asked for work for the machine to count as awake. */
export const AWAKE_MS = 2 * 60_000;
/** How long an open session's bridge may be quiet before a message to it is said to be held for its machine. */
export const QUIET_MS = 2 * 60_000;
const OPEN = ['active', 'idle'];
/** A resume job whose machine took it: the session was started again, whatever its run did after. */
const STARTED = ['claimed', 'ok', 'needs_decision', 'limit', 'interrupted'];

type JobSeen = { id: string; status: string; created_at: string; claimed_at: string | null; error: string | null; machine: string | null };

/** "the MacBook", "the iMac", "the Mac mini", or the machine's own name: the words his screen says a machine by. */
export function machineWord(host: string | null): string {
  if (host === null || host.trim() === '') return 'its machine';
  const h = host.toLowerCase();
  if (/macbook/u.test(h)) return 'the MacBook';
  if (/imac/u.test(h)) return 'the iMac';
  if (/mac-?mini/u.test(h)) return 'the Mac mini';
  if (/mac-?studio/u.test(h)) return 'the Mac Studio';
  if (/mac-?pro/u.test(h)) return 'the Mac Pro';
  return host.replace(/\.local$/u, '');
}

const textOf = (e: Entry, key: string): string | null => {
  const v = (e.fields as Record<string, unknown>)[key];
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
};

/** A run of Claude Code that has closed, with what resuming it takes, or `null`. */
function closedClaude(e: Entry): { session: string; machine: string; seat: string | null } | null {
  if (OPEN.includes(e.state ?? '')) return null;
  const agent = textOf(e, 'agent') ?? textOf(e, 'client') ?? '';
  if (!/claude/iu.test(agent) || /codex|cursor/iu.test(agent)) return null;
  const session = textOf(e, 'client_id');
  const machine = textOf(e, 'host');
  if (session === null || machine === null) return null;
  return { session, machine, seat: textOf(e, 'seat') };
}

/** Whether his message to this run starts it again: a Claude Code session, closed, that says its id and its machine. */
export const resumable = (e: Entry): boolean => closedClaude(e) !== null;

export function restarts(deps: RecordDeps) {
  const { kernel, sql, clock } = deps;

  /**
   * The resume job that carries this message: the one made for it, or one for its session that a machine took after it
   * was sent (or has not taken yet), which the session reads it in as it starts.
   */
  const jobOf = (i: Instr, session: string | null): JobSeen | null => {
    const row = sql.one<JobSeen>(
      `SELECT j.id, j.status, j.created_at, j.claimed_at, j.error, p.machine FROM job j LEFT JOIN job_place p ON p.job_id = j.id
        WHERE j.kind = ? AND (json_extract(j.args, '$.instruction') = ?
          OR (? IS NOT NULL AND json_extract(j.args, '$.session') = ? AND (j.created_at >= ? OR j.claimed_at >= ? OR (j.claimed_at IS NULL AND j.status = 'queued'))))
        ORDER BY (json_extract(j.args, '$.instruction') = ?) DESC, j.created_at DESC LIMIT 1`,
      RESUME_JOB,
      i.id,
      session,
      session,
      i.at,
      i.at,
      i.id,
    );
    return row ?? null;
  };

  const awake = (heard: readonly RunnerHeard[], machine: string | null): boolean =>
    machine !== null && heard.some((r) => r.host === machine && Date.parse(r.heard) >= clock.now() - AWAKE_MS);

  /**
   * How `i` stands where its session was not there to read it: started again, being started, held for a machine that
   * sleeps, or not started; `null` for a message read the ordinary way. `heard` is the runners the record last heard
   * from (`kernel.jobs.heard`), read once by the caller for every line it draws.
   */
  const of = (i: Instr, heard: readonly RunnerHeard[]): Restart | null => {
    if (i.to !== 'run' || i.to_run === null) return null;
    const e = kernel.get(i.to_run);
    if (!e || e.register !== RUN.id) return null;
    const machine = textOf(e, 'host');
    const reached = i.delivered_at !== null || i.seen_at !== null || i.replied_at !== null;
    const job = jobOf(i, textOf(e, 'client_id'));
    if (job !== null) {
      const where = machineWord(job.machine ?? machine);
      if (job.claimed_at !== null && STARTED.includes(job.status)) return { state: 'started', at: job.claimed_at, text: 'Started it again' };
      if (reached) return null;
      if (job.status === 'queued')
        return awake(heard, job.machine ?? machine)
          ? { state: 'starting', at: job.created_at, text: `Starting it again on ${where}` }
          : { state: 'held', at: job.created_at, text: `Held until ${where} wakes` };
      return { state: 'failed', at: null, text: job.error === null ? `Not started again on ${where}. It reads this when it next runs.` : `Not started again: ${job.error}` };
    }
    if (reached) return null;
    /* AN OPEN SESSION WHOSE MACHINE HAS GONE QUIET, or a closed one nothing could start: held for it. Quiet is said only
       of a session whose bridge pulsed and stopped (every fifteen seconds while it is open), never of one that has no
       bridge to pulse, which is read at its next BrainDog call however long it works without one. */
    if (!OPEN.includes(e.state ?? '')) return sentBySession(i) || closedClaude(e) === null ? { state: 'held', at: null, text: 'Held until the session runs again' } : null;
    const pulse = (e.fields as { pulse_at?: unknown }).pulse_at;
    if (typeof pulse !== 'string' || pulse === '') return null;
    return Date.parse(pulse) < clock.now() - QUIET_MS && !awake(heard, machine) ? { state: 'held', at: null, text: `Held until ${machineWord(machine)} wakes` } : null;
  };

  /**
   * After he sends `i`: a closed Claude Code session it is for is started again on its machine, unless a start is
   * already on its way, which then carries this one too as the session's hooks read it. Answers how it stands, or
   * `null` where nothing is to be started (an open session, one of his own sessions' messages, no machine to say).
   */
  const afterSend = async (i: Instr): Promise<Restart | null> => {
    if (i.to !== 'run' || i.to_run === null || i.kind !== 'tell' || sentBySession(i)) return null;
    const e = kernel.get(i.to_run);
    if (!e || e.register !== RUN.id) return null;
    const how = closedClaude(e);
    if (how === null) return null;
    const going = sql.one<{ id: string }>(
      "SELECT id FROM job WHERE kind = ? AND status IN ('queued', 'claimed') AND json_extract(args, '$.session') = ? LIMIT 1",
      RESUME_JOB,
      how.session,
    );
    if (going === undefined) {
      const made = kernel.jobs.resume({ session: how.session, instruction: i.id, machine: how.machine, seat: how.seat });
      if (!made.ok) return { state: 'failed', at: null, text: 'refusal' in made ? made.refusal.fix : 'It was not started again. It reads this when it next runs.' };
    }
    return of(i, await kernel.jobs.heard(AWAKE_MS));
  };

  return { of, afterSend };
}

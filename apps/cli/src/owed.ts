/**
 * WHAT A HOOK COULD NOT SEND, kept on this machine to send again (14 Dec 2026). A hook has a few seconds and a host can
 * be slow or frozen, so a write that did not land used to be lost: five of nine `end` calls in three days were cancelled
 * by the command itself, and a `beat`, `heard` or `seen` that failed was never made again. Only conversation lines were
 * spooled (`convo-send.ts`).
 *
 * AN END THAT DID NOT LAND is `<id>.end.owed` beside the session's other files: the run, where it stood and the commit it
 * stopped at, sent again by any hook, by `braindog hook flush` and by the bridge's pulse, whatever the turn or the
 * window's process says (`resendOwed` in `hooks.ts`). `end` is idempotent on the record, so one sent twice is one end.
 *
 * NOTHING HERE THROWS, and no token or body is ever written: an owed end holds the run's id, folder and commit only.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { fileId, sessionsDir } from './inbox-file.ts';
import type { Position } from './position.ts';

type Env = Record<string, string | undefined>;

/** An end owed this long is given up: the record's sweep wrote the run off days ago. */
export const END_OWED_KEEP_MS = 7 * 86_400_000;

/** The run an end is owed for, where it stood, and the commit it stopped at. `files` are its session files, marked ended once it lands. */
export type EndOwed = {
  host: string;
  spoken: string;
  client_id?: string;
  /** `keyPrint` of the key the run was attached with: only a sender with that key sends it. */
  key?: string;
  at: Position;
  where: { branch?: string; head?: string };
  files: string[];
  owed_at: string;
};

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The file an end is owed in, named by the session's id, or by its run when it said none. */
export const endOwedPath = (env: Env, o: { client_id?: string | undefined; spoken: string }): string => join(sessionsDir(env), `${fileId(o.client_id ?? `run-${o.spoken}`)}.end.owed`);

/** Write an owed end, whole and renamed, at 0600. The next hook sends it. */
export function oweEnd(env: Env, o: EndOwed): void {
  try {
    mkdirSync(sessionsDir(env), { recursive: true, mode: 0o700 });
    const file = endOwedPath(env, o);
    writeFileSync(`${file}.tmp`, `${JSON.stringify(o)}\n`, { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  } catch {
    /* A folder that cannot be written leaves the run to the record's sweep, as before. */
  }
}

/** The ends owed on this machine, oldest first. A file that does not read as one is left alone. */
export function endsOwed(env: Env): { file: string; owed: EndOwed }[] {
  const dir = sessionsDir(env);
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => n.endsWith('.end.owed'));
  } catch {
    return [];
  }
  const out: { file: string; owed: EndOwed; at: number }[] = [];
  for (const n of names) {
    const file = join(dir, n);
    try {
      const x: unknown = JSON.parse(readFileSync(file, 'utf8'));
      if (!isObject(x) || typeof x.host !== 'string' || typeof x.spoken !== 'string' || !/^S[1-9][0-9]*$/u.test(x.spoken) || !isObject(x.at) || typeof x.at.cwd !== 'string' || typeof x.owed_at !== 'string') continue;
      out.push({ file, owed: x as unknown as EndOwed, at: statSync(file).mtimeMs });
    } catch {
      continue;
    }
  }
  return out.sort((a, b) => a.at - b.at).map(({ file, owed }) => ({ file, owed }));
}

/** An owed end taken back: it landed, or was given up. */
export function forgetEnd(file: string): void {
  try {
    if (existsSync(file)) unlinkSync(file);
  } catch {
    /* Sent again at most once more, which changes nothing. */
  }
}

/* ── the outbox: every other write a hook could not send ───────────────── */

/**
 * `<id>.owed.jsonl`: a write a hook made that did not land, one JSON line each with the run it was for, flushed oldest
 * first as `flushConvo` flushes conversation lines (a lock, the spool claimed by renaming it, what did not go kept).
 *
 * ONLY WRITES THE RECORD TAKES TWICE. `toolsSeen` records one list of command names for a machine, so the same list again
 * is the same row; `meet` joins a person by key, so one met twice is met once. A `beat` is NOT here: sent late it would
 * stamp "last seen" at the time it arrived, which says the run is alive when it may not be, so a beat that did not land
 * is tried again by the timer instead (`beat.ts`). A `heard` hook mark is a measurement a repeat would count twice, so a
 * lost one is logged and let go. `end` has its own file (`oweEnd`).
 *
 * BOUNDED: an entry older than a day is dropped when the file is flushed (said in the hook's log), and the file takes no
 * more than `OWED_MOST` entries or `OWED_BYTES` bytes, so a host that is away for a week fills nothing.
 */
export type OwedWrite = {
  id: string;
  t: string;
  m: 'toolsSeen' | 'meet';
  a: Record<string, unknown>;
  host: string;
  key?: string;
  spoken: string;
  client_id?: string;
  at: Position;
};

export const OWED_KEEP_MS = 24 * 3_600_000;
export const OWED_MOST = 200;
export const OWED_BYTES = 256 * 1024;

const writesPath = (env: Env, fid: string): string => join(sessionsDir(env), `${fid}.owed.jsonl`);
const claimedWrites = (env: Env, fid: string): string => join(sessionsDir(env), `${fid}.owed.claimed`);
const lockOf = (env: Env, fid: string): string => join(sessionsDir(env), `${fid}.owed.lock`);
const LOCK_STALE_MS = 60_000;

/** Keep a write to send again. `false` when the outbox is full, which the caller says in the log. Never throws. */
export function oweWrite(env: Env, o: Omit<OwedWrite, 'id' | 't'>, now: number = Date.now()): boolean {
  try {
    const fid = fileId(o.client_id ?? `run-${o.spoken}`);
    mkdirSync(sessionsDir(env), { recursive: true, mode: 0o700 });
    const file = writesPath(env, fid);
    let size = 0;
    let lines = 0;
    for (const f of [file, claimedWrites(env, fid)])
      try {
        size += statSync(f).size;
        lines += readFileSync(f, 'utf8').split('\n').filter((l) => l !== '').length;
      } catch {
        /* No such file yet. */
      }
    if (size >= OWED_BYTES || lines >= OWED_MOST) return false;
    const entry: OwedWrite = { id: `${String(now)}-${Math.random().toString(36).slice(2, 8)}`, t: new Date(now).toISOString(), ...o };
    appendFileSync(file, `${JSON.stringify(entry)}\n`, { mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

/** The sessions with writes waiting, by file id. */
export function writesWaiting(env: Env): string[] {
  try {
    return [...new Set(readdirSync(sessionsDir(env)).flatMap((n) => ((m) => (m ? [m[1]!] : []))(/^(.+)\.owed\.(?:jsonl|claimed)$/u.exec(n))))];
  } catch {
    return [];
  }
}

/** What one send came to: taken, to try again later, or never going to be taken. */
export type Went = 'sent' | 'retry' | 'drop';

/**
 * Send what the session `fid` owes, oldest first, stopping at the first that must wait. One sender at a time. What
 * was not sent stays, in order. `said` is told each entry given up. Answers how many went and how many wait.
 */
export async function flushWrites(env: Env, fid: string, send: (o: OwedWrite) => Promise<Went>, said: (line: string) => void, now: number = Date.now()): Promise<{ sent: number; left: number }> {
  const spool = writesPath(env, fid);
  const claimed = claimedWrites(env, fid);
  if (!existsSync(spool) && !existsSync(claimed)) return { sent: 0, left: 0 };
  const lock = lockOf(env, fid);
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
  } catch {
    try {
      if (now - statSync(lock).mtimeMs < LOCK_STALE_MS) return { sent: 0, left: 0 };
      unlinkSync(lock);
      writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
    } catch {
      return { sent: 0, left: 0 };
    }
  }
  try {
    /* What hooks wrote since goes behind what is claimed. */
    if (existsSync(spool)) {
      const text = readFileSync(spool, 'utf8');
      appendFileSync(claimed, text, { mode: 0o600 });
      unlinkSync(spool);
    }
    const entries: OwedWrite[] = [];
    for (const l of readFileSync(claimed, 'utf8').split('\n')) {
      if (l.trim() === '') continue;
      try {
        const x: unknown = JSON.parse(l);
        if (isObject(x) && typeof x.m === 'string' && isObject(x.a) && typeof x.t === 'string' && isObject(x.at)) entries.push(x as unknown as OwedWrite);
      } catch {
        /* A line cut short by a full disk is not an entry. */
      }
    }
    let sent = 0;
    let i = 0;
    for (; i < entries.length; i++) {
      const o = entries[i]!;
      if (now - Date.parse(o.t) > OWED_KEEP_MS) {
        said(`${o.m} ${o.spoken}: owed for a day, so it was dropped.`);
        continue;
      }
      const went = await send(o);
      if (went === 'retry') break;
      if (went === 'drop') said(`${o.m} ${o.spoken}: the host would not take it, so it was dropped.`);
      else sent++;
    }
    const rest = entries.slice(i);
    if (rest.length === 0) unlinkSync(claimed);
    else if (i > 0) writeFileSync(claimed, rest.map((o) => JSON.stringify(o)).join('\n') + '\n', { mode: 0o600 });
    return { sent, left: rest.length };
  } catch {
    return { sent: 0, left: 0 };
  } finally {
    try {
      unlinkSync(lock);
    } catch {
      /* Gone already. */
    }
  }
}

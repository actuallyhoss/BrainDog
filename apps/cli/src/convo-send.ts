/**
 * A session's spooled conversation lines sent to the record (`conversationAdd`), from the bridge on each pulse, from
 * `braindog hook flush` when no bridge is sending, and from the end hook before the run ends (`convo.ts` writes them).
 *
 * ONE SENDER AT A TIME A SESSION, by a lock file beside the spool. The spool is claimed by renaming it, so a hook writing
 * a line meanwhile starts a new spool rather than losing it to the send; a claimed file that did not get through is kept
 * and sent first next time, and every line carries its own id, so one sent twice is kept once.
 *
 * A LINE THAT CANNOT BE SENT IS SAID AS A GAP, never fetched again from anywhere: the spool dropped lines (`dropped`), or
 * a claimed file waited past `STALE_MS`. The transcript file is never read to fill one.
 */

import { appendFileSync, closeSync, existsSync, openSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { droppedPath, lineId, offPath, sentPath, spoolPath, wherePath } from './convo.ts';

/**
 * THE LINES A BRIDGE'S PULSE CARRIES (`claimConvo`, `settleConvo`, 8 Dec), moved out of the spool while the pulse is out,
 * so the spool and the claimed file stay free for every other sender: a pulse may wait most of a minute for news, and
 * the end hook's send of the session's last lines must not wait behind it. The record keeps them when the pulse
 * arrives, not when it is answered. ONE FILE A PULSE (`slot`, the bridge's process and the pulse's number), since a
 * newer pulse goes out beside one still waiting, which the record then answers at once. Kept until the answer says they
 * were taken; one not taken goes with this bridge's next pulse, and one left behind by a bridge that died is taken by
 * the next sender once it is `INFLIGHT_MS` old. Every line carries its own id, so one sent twice is kept once.
 */
export const inflightPath = (dir: string, fid: string, slot: string): string => join(dir, `${fid}.convo.inflight.${slot}`);
/** A pulse's slot: this process, and the pulse's number in it. */
export const slotOf = (n: number, pid: number = process.pid): string => `${String(pid)}.${String(n)}`;
/** The slots of the session's pulses with lines out, or left out (`inflightPath`). */
export function slotsOut(dir: string, fid: string): string[] {
  const head = `${fid}.convo.inflight.`;
  try {
    return readdirSync(dir).flatMap((n) => (n.startsWith(head) && /^\d+\.\d+$/u.test(n.slice(head.length)) ? [n.slice(head.length)] : []));
  } catch {
    return [];
  }
}
/** A pulse's lines older than this were left by a bridge that is gone: past the longest wait and its call's own budget. */
export const INFLIGHT_MS = 2 * 60_000;

/** What one send came to: taken (and whether his switch keeps none), or not, and whether to try again later. */
export type Sent = { ok: true; off: boolean } | { ok: false; retry: boolean };
export type Send = (lines: Record<string, unknown>[]) => Promise<Sent>;

/** The most lines one call carries: `CONVO_SEND_MOST` in the kernel. */
export const SEND_MOST = 500;
/** The most bytes one call carries, half the host's ceiling on a body (`API_BODY_MOST_BYTES`, 1 MiB). */
export const SEND_BYTES = 512 * 1024;

/** The lines in calls of at most `SEND_MOST` lines and `SEND_BYTES` bytes each, in order. */
export function batchesOf(lines: readonly Record<string, unknown>[]): Record<string, unknown>[][] {
  const out: Record<string, unknown>[][] = [];
  let cur: Record<string, unknown>[] = [];
  let bytes = 0;
  for (const l of lines) {
    const size = Buffer.byteLength(JSON.stringify(l), 'utf8') + 1;
    if (cur.length > 0 && (cur.length >= SEND_MOST || bytes + size > SEND_BYTES)) {
      out.push(cur);
      cur = [];
      bytes = 0;
    }
    cur.push(l);
    bytes += size;
  }
  if (cur.length > 0) out.push(cur);
  return out;
}
/** A session's conversation files with nothing newer than this are removed (`pruneConvo`): lines that waited three days were not going to be sent. */
export const CONVO_KEEP_MS = 3 * 24 * 60 * 60_000;
/** All sessions' conversation files together hold at most this (`pruneConvo`): past it, the sessions quiet longest go first. */
export const CONVO_MOST = 32 * 1024 * 1024;

/**
 * THE CONVERSATION FILES NEVER PILE UP: every session's `.convo.*` files go once the newest of them is `CONVO_KEEP_MS`
 * old, and past `CONVO_MOST` together, whole sessions go, the one quiet longest first. A spool waiting on a send that
 * keeps failing is not rewritten (`flushConvo`), so its age is how long its lines have waited. Never throws.
 */
export function pruneConvo(dir: string, now: number = Date.now(), most: number = CONVO_MOST): void {
  const byFid = new Map<string, { files: string[]; at: number; bytes: number }>();
  try {
    for (const name of readdirSync(dir)) {
      const m = /^(.+)\.convo\.(?:jsonl|where|sent|dropped|claimed|lock|inflight(?:\.\d+\.\d+)?|bridge|now|taking)$/u.exec(name);
      if (!m) continue;
      const file = join(dir, name);
      let st: { mtimeMs: number; size: number };
      try {
        st = statSync(file);
      } catch {
        continue;
      }
      const one = byFid.get(m[1]!) ?? { files: [], at: 0, bytes: 0 };
      one.files.push(file);
      one.at = Math.max(one.at, st.mtimeMs);
      one.bytes += st.size;
      byFid.set(m[1]!, one);
    }
  } catch {
    return;
  }
  const sessions = [...byFid.values()].sort((a, b) => b.at - a.at);
  let total = 0;
  for (const one of sessions) {
    total += one.bytes;
    if (now - one.at > CONVO_KEEP_MS || total > most) for (const file of one.files) quiet(() => unlinkSync(file));
  }
}

/** A lock older than this is a sender that died. */
export const LOCK_MS = 60_000;
/** A claimed file older than this is given up, and said as a gap. */
export const STALE_MS = 3 * 24 * 60 * 60_000;

/** What a sender took from the spool and has not had taken yet. */
export const claimedPath = (dir: string, fid: string): string => join(dir, `${fid}.convo.claimed`);
const lockPath = (dir: string, fid: string): string => join(dir, `${fid}.convo.lock`);

const quiet = (fn: () => void): void => {
  try {
    fn();
  } catch {
    /* A file already gone, or a folder that cannot be written: the next send tries again. */
  }
};

/** The sessions on this machine with lines waiting, by file id, and where each was, when its hook wrote it down. */
export function waiting(dir: string): { fid: string; id: string; cwd: string }[] {
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const fids = new Set(names.flatMap((n) => ((m) => (m ? [m[1]!] : []))(/^(.+)\.convo\.(?:jsonl|claimed|inflight\.\d+\.\d+)$/u.exec(n))));
  return [...fids].flatMap((fid) => {
    try {
      const w = JSON.parse(readFileSync(wherePath(dir, fid), 'utf8')) as { id?: unknown; cwd?: unknown };
      return typeof w.id === 'string' && typeof w.cwd === 'string' ? [{ fid, id: w.id, cwd: w.cwd }] : [];
    } catch {
      return [];
    }
  });
}

/**
 * Send what the session `fid` spooled, with `send`. Answers how many lines went, how many wait still, and whether his
 * switch keeps none: then the spool is emptied and `convo.off` written, so every hook on this machine stops writing
 * for an hour, and asks again after. `out`: a bridge's own pulses still out with lines (`claimConvo`), whose lines it
 * leaves to them; any other of its own that was not taken goes first. `null` for a hook.
 */
export async function flushConvo(dir: string, fid: string, send: Send, now: number = Date.now(), out: ReadonlySet<string> | null = null): Promise<{ sent: number; left: number; off: boolean }> {
  /* NOTHING WAITING, NOTHING TOUCHED: a pulse with no new line costs four looks at the folder. */
  if (!existsSync(spoolPath(dir, fid)) && !existsSync(claimedPath(dir, fid)) && !existsSync(droppedPath(dir, fid)) && slotsOut(dir, fid).length === 0)
    return { sent: 0, left: 0, off: false };
  if (!locked(dir, fid, now)) return { sent: 0, left: 0, off: false };
  const lock = lockPath(dir, fid);
  try {
    const claimed = claimedPath(dir, fid);
    /* A PULSE'S LINES THAT WERE NOT TAKEN go first with the rest: this bridge's own, or ones a bridge left behind. */
    takeInflight(dir, fid, now, out);
    let gap = 0;
    if (existsSync(claimed) && now - statSync(claimed).mtimeMs > STALE_MS) {
      /* A GAP SAID BEFORE IS NOT SAID AGAIN: one that could not be sent either goes with the lines, or a session whose
         lines will never be taken would keep a gap of one alive for good. */
      gap += readFileSync(claimed, 'utf8')
        .split('\n')
        .filter((l) => l.trim() !== '' && !/^\{[^{}]*"k":"gap"/u.test(l)).length;
      quiet(() => unlinkSync(claimed));
    }
    if (!existsSync(claimed) && existsSync(spoolPath(dir, fid))) renameSync(spoolPath(dir, fid), claimed);
    const dropped = Number((() => {
      try {
        return readFileSync(droppedPath(dir, fid), 'utf8');
      } catch {
        return '0';
      }
    })()) || 0;
    gap += dropped;
    const lines: Record<string, unknown>[] = [];
    if (existsSync(claimed))
      for (const l of readFileSync(claimed, 'utf8').split('\n')) {
        if (l.trim() === '') continue;
        try {
          const x = JSON.parse(l) as unknown;
          if (typeof x === 'object' && x !== null && !Array.isArray(x)) lines.push(x as Record<string, unknown>);
        } catch {
          gap++;
        }
      }
    if (gap > 0) lines.unshift({ id: lineId(now), t: new Date(now).toISOString(), k: 'gap', n: gap, why: dropped > 0 ? 'spool_full' : 'not_sent' });
    if (lines.length === 0) return { sent: 0, left: 0, off: false };
    let sent = 0;
    for (const batch of batchesOf(lines)) {
      const out = await send(batch);
      if (out.ok && out.off) {
        writeFileSync(offPath(dir), new Date(now).toISOString(), { mode: 0o600 });
        quiet(() => unlinkSync(claimed));
        quiet(() => unlinkSync(spoolPath(dir, fid)));
        quiet(() => unlinkSync(droppedPath(dir, fid)));
        return { sent, left: 0, off: true };
      }
      if (!out.ok) {
        /* A HOST THAT WILL NEVER TAKE THEM (an older one, a caller it refuses) keeps none: said as off for an hour. */
        if (!out.retry) {
          writeFileSync(offPath(dir), new Date(now).toISOString(), { mode: 0o600 });
          quiet(() => unlinkSync(claimed));
          return { sent, left: 0, off: true };
        }
        /* WHAT WENT IS NOT SENT AGAIN: the claimed file keeps the rest, a gap line with them, so the count is not lost.
           Untouched when nothing went and no gap was added, so its time still says how long the lines have waited
           (`STALE_MS`, `pruneConvo`). */
        const rest = lines.slice(sent);
        if (sent > 0 || gap > 0) writeFileSync(claimed, rest.map((l) => JSON.stringify(l)).join('\n') + '\n', { mode: 0o600 });
        if (dropped > 0) quiet(() => unlinkSync(droppedPath(dir, fid)));
        return { sent, left: rest.length, off: false };
      }
      sent += batch.length;
    }
    quiet(() => unlinkSync(claimed));
    if (dropped > 0) quiet(() => unlinkSync(droppedPath(dir, fid)));
    writeFileSync(sentPath(dir, fid), new Date(now).toISOString(), { mode: 0o600 });
    quiet(() => existsSync(offPath(dir)) && unlinkSync(offPath(dir)));
    return { sent, left: 0, off: false };
  } finally {
    quiet(() => unlinkSync(lock));
  }
}

/** Take the session's send lock, or say another sender holds it; a lock past `LOCK_MS` is a sender that died. */
function locked(dir: string, fid: string, now: number): boolean {
  const lock = lockPath(dir, fid);
  let fd: number;
  try {
    fd = openSync(lock, 'wx', 0o600);
  } catch {
    let age = 0;
    try {
      age = now - statSync(lock).mtimeMs;
    } catch {
      return false;
    }
    if (age < LOCK_MS) return false;
    quiet(() => unlinkSync(lock));
    try {
      fd = openSync(lock, 'wx', 0o600);
    } catch {
      return false;
    }
  }
  closeSync(fd);
  return true;
}

/**
 * Under the lock: pulses' lines that were not taken put back in front of the claimed file, oldest first: this process's
 * own that are not out now (`out`, `null` for a sender that is no bridge), and any left `INFLIGHT_MS` ago by a bridge
 * that is gone. A pulse still out keeps its own.
 */
function takeInflight(dir: string, fid: string, now: number, out: ReadonlySet<string> | null): void {
  const mine = `${String(process.pid)}.`;
  const back: { file: string; at: number }[] = [];
  for (const slot of slotsOut(dir, fid)) {
    const file = inflightPath(dir, fid, slot);
    let at: number;
    try {
      at = statSync(file).mtimeMs;
    } catch {
      continue;
    }
    if ((out !== null && slot.startsWith(mine) && !out.has(slot)) || now - at >= INFLIGHT_MS) back.push({ file, at });
  }
  if (back.length === 0) return;
  back.sort((a, b) => a.at - b.at);
  const claimed = claimedPath(dir, fid);
  try {
    let text = '';
    for (const b of back) {
      const one = readFileSync(b.file, 'utf8');
      text += one === '' || one.endsWith('\n') ? one : `${one}\n`;
    }
    let rest = '';
    try {
      rest = readFileSync(claimed, 'utf8');
    } catch {
      /* No claimed file: the pulses' lines are the whole of it. */
    }
    writeFileSync(claimed, `${text}${rest}`, { mode: 0o600 });
    for (const b of back) unlinkSync(b.file);
  } catch {
    /* Left where they are, for the next sender. */
  }
}

/**
 * THE LINES ONE PULSE CARRIES (`bridge.ts`): what the session spooled, as `flushConvo` would send it (a gap line for what
 * was dropped or waited too long), at most one call's worth, moved to the pulse's own in-flight file (`slot`) until the
 * answer says they were taken (`settleConvo`). The rest stays claimed for the next pulse. In front, this bridge's lines
 * that a pulse of its own did not get taken, unless that pulse is still out (`out`). `[]` with nothing waiting or
 * another sender at work.
 */
export function claimConvo(dir: string, fid: string, slot: string, out: ReadonlySet<string> = new Set(), now: number = Date.now()): Record<string, unknown>[] {
  if (!existsSync(spoolPath(dir, fid)) && !existsSync(claimedPath(dir, fid)) && !existsSync(droppedPath(dir, fid)) && slotsOut(dir, fid).length === 0) return [];
  if (!locked(dir, fid, now)) return [];
  const lock = lockPath(dir, fid);
  try {
    takeInflight(dir, fid, now, out);
    const claimed = claimedPath(dir, fid);
    let gap = 0;
    if (existsSync(claimed) && now - statSync(claimed).mtimeMs > STALE_MS) {
      gap += readFileSync(claimed, 'utf8')
        .split('\n')
        .filter((l) => l.trim() !== '' && !/^\{[^{}]*"k":"gap"/u.test(l)).length;
      quiet(() => unlinkSync(claimed));
    }
    /* WHAT WAS SPOOLED SINCE GOES TOO, behind what is claimed: lines a pulse did not get taken go again with what came
       after them, not alone (`takeInflight`). */
    if (existsSync(spoolPath(dir, fid)))
      if (!existsSync(claimed)) renameSync(spoolPath(dir, fid), claimed);
      else {
        const taking = join(dir, `${fid}.convo.taking`);
        renameSync(spoolPath(dir, fid), taking);
        appendFileSync(claimed, readFileSync(taking, 'utf8'), { mode: 0o600 });
        unlinkSync(taking);
      }
    const dropped = Number((() => {
      try {
        return readFileSync(droppedPath(dir, fid), 'utf8');
      } catch {
        return '0';
      }
    })()) || 0;
    gap += dropped;
    const lines: Record<string, unknown>[] = [];
    if (existsSync(claimed))
      for (const l of readFileSync(claimed, 'utf8').split('\n')) {
        if (l.trim() === '') continue;
        try {
          const x = JSON.parse(l) as unknown;
          if (typeof x === 'object' && x !== null && !Array.isArray(x)) lines.push(x as Record<string, unknown>);
        } catch {
          gap++;
        }
      }
    if (gap > 0) lines.unshift({ id: lineId(now), t: new Date(now).toISOString(), k: 'gap', n: gap, why: dropped > 0 ? 'spool_full' : 'not_sent' });
    if (lines.length === 0) {
      quiet(() => unlinkSync(claimed));
      return [];
    }
    const [first = [], ...rest] = batchesOf(lines);
    writeFileSync(inflightPath(dir, fid, slot), first.map((l) => JSON.stringify(l)).join('\n') + '\n', { mode: 0o600 });
    if (rest.length > 0) writeFileSync(claimed, rest.flat().map((l) => JSON.stringify(l)).join('\n') + '\n', { mode: 0o600 });
    else quiet(() => unlinkSync(claimed));
    if (dropped > 0) quiet(() => unlinkSync(droppedPath(dir, fid)));
    return first;
  } finally {
    quiet(() => unlinkSync(lock));
  }
}

/**
 * What became of the lines a pulse carried (`claimConvo`, `slot`), as `flushConvo` settles a send: taken, and its
 * in-flight file goes; his switch off, or a record that will never take them, and every hook here stops writing for an
 * hour; or not taken, and they wait in it for this bridge's next pulse.
 */
export function settleConvo(dir: string, fid: string, slot: string, out: Sent, now: number = Date.now()): void {
  if (!out.ok && out.retry) return;
  quiet(() => unlinkSync(inflightPath(dir, fid, slot)));
  if (out.ok && !out.off) {
    quiet(() => writeFileSync(sentPath(dir, fid), new Date(now).toISOString(), { mode: 0o600 }));
    quiet(() => existsSync(offPath(dir)) && unlinkSync(offPath(dir)));
    return;
  }
  quiet(() => writeFileSync(offPath(dir), new Date(now).toISOString(), { mode: 0o600 }));
  for (const file of out.ok ? [claimedPath(dir, fid), spoolPath(dir, fid), droppedPath(dir, fid)] : [claimedPath(dir, fid)]) quiet(() => unlinkSync(file));
}

/** The refusals that pass: the host away, busy or not sure the call landed. Any other says it will not keep them. */
export const TRY_AGAIN: ReadonlySet<string> = new Set(['UNREACHABLE', 'UNREACHABLE_MAYBE', 'INTERNAL', 'RECORD_UNAVAILABLE', 'RATE_LIMITED', 'TIMEOUT', 'CONFLICT']);

type Answer = { ok: true; value: unknown } | { ok: false; refusal?: { code: string }; conflict?: unknown };

/**
 * A send through a call to the record (`conversationAdd`): taken, and whether his switch keeps none; refused in a way
 * that passes, to try again; or refused for good (an older host with no such call, a key that may not), which the
 * sender reads as off.
 *
 * NO RUN IS NOT SENT. The record answers a key the session's run does not belong to with no run and keeps nothing, so
 * the lines are kept for a sender with the session's own key (`hookFlush` sends each session with its own), never
 * taken as sent and removed; lines no sender ever takes are given up as a gap and cleared (`STALE_MS`, `pruneConvo`).
 */
export const sendBy =
  (call: (method: string, args: Record<string, unknown>) => Promise<Answer>): Send =>
  async (lines) => {
    let got: Answer;
    try {
      got = await call('conversationAdd', { lines });
    } catch {
      return { ok: false, retry: true };
    }
    if (got.ok) {
      const v = typeof got.value === 'object' && got.value !== null ? (got.value as { run?: unknown; off?: unknown }) : {};
      if (v.off === true) return { ok: true, off: true };
      if (v.run === null) return { ok: false, retry: true };
      return { ok: true, off: false };
    }
    const code = got.refusal?.code ?? 'CONFLICT';
    return { ok: false, retry: TRY_AGAIN.has(code) };
  };

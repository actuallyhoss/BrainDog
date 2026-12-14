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

import { existsSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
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

/**
 * WHO IS WORKING, AS THE AGENTS BOARD SAYS IT (3 Dec): the sidebar said "2" in green and two projects wore the working
 * dot while the Agents page said "0 working", every session Ready. `boot` counts a run working while it is heard from;
 * the board counts a session Working while its turn is open. A session done with its turn and still open was one and
 * not the other. Now the board's own Working group (`grouped` in `agents/board.ts`) is the one list: the rail's count,
 * the phone's tab, the projects' dots and Today's line all say it, wherever the board has been read for this reader.
 *
 * KEPT ON THIS DEVICE for the record and the person, so the next screen draws it from its first frame, and read again
 * quietly (`shell/working-read.ts`). Where the record does not show this reader the board, `boot`'s list stands.
 *
 * PURE but for the store, each line read by `board-working.test.ts`.
 */

import type { Working } from '../record/boot-live.ts';

/** A session the board has Working: its run's number, its project's name and what it says it is doing. */
export type BoardWorking = { seq: number | null; project: string | null; doing: string | null };

/** Where this device keeps the board's list. */
export const BOARD_WORKING_KEY = 'bd_board_working';
const VERSION = 1;

/** A run's number from its handle (`S12` is 12); `null` for a handle with none. */
export const seqOfRun = (run: string): number | null => {
  const m = /(\d+)$/u.exec(run);
  return m ? Number(m[1]) : null;
};

/**
 * The board's Working sessions as the screens read who is working: each as `boot` said it where `boot` lists its run,
 * so its agent and how long it has been at it are kept, with the board's project; else from the board alone.
 */
export function workingFrom(rows: readonly BoardWorking[], boot: readonly Working[]): Working[] {
  return rows.map((r) => {
    const said = r.seq === null ? undefined : boot.find((w) => w.seq === r.seq);
    if (said) return { ...said, project: r.project ?? said.project, doing: said.doing ?? r.doing, quiet: false };
    return { seq: r.seq, agent: 'other', kind: 'other', project: r.project, doing: r.doing, since: null, quiet: false };
  });
}

const row = (v: unknown): BoardWorking | null => {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const text = (x: unknown): string | null => (typeof x === 'string' && x !== '' ? x : null);
  const seq = typeof o.seq === 'number' && Number.isSafeInteger(o.seq) ? o.seq : null;
  return { seq, project: text(o.project), doing: text(o.doing) };
};

/** What this device kept for `base` and `person`, or `null`: another record's, another person's, or nothing readable. */
export function keptWorking(raw: string | null, base: string, person: string | null): { rows: BoardWorking[]; at: number } | null {
  if (raw === null || person === null) return null;
  try {
    const e = JSON.parse(raw) as Record<string, unknown>;
    if (e.v !== VERSION || e.base !== base || e.person !== person || !Array.isArray(e.rows) || typeof e.at !== 'number') return null;
    const rows = e.rows.map(row);
    return rows.every((r) => r !== null) ? { rows: rows as BoardWorking[], at: e.at } : null;
  } catch {
    return null;
  }
}

/** The entry to keep: one record and one person, as the sidebar keeps its counts. Its run and project, never its words. */
export const workingEntry = (base: string, person: string, rows: readonly BoardWorking[], at: number): string =>
  JSON.stringify({ v: VERSION, base, person, at, rows: rows.map((r) => ({ seq: r.seq, project: r.project })) });

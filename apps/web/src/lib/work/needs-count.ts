/**
 * THE SHELL'S COUNT OF WHAT NEEDS YOU on a screen that is not Today or Work: Work's own read (kept, `WORK_KEPT`, so a
 * fresh one is not read again), sorted and listed by the same rules (`whose.ts`, `needs.ts`). Loaded on its own, after
 * the page is quiet, so the first screen carries none of it. `null` when the tasks cannot be read.
 */
import { apiBase } from '$lib/at.ts';
import { keep, keptAnswer } from '$lib/data/kept.ts';
import { dayOf } from './board.ts';
import { WORK_KEPT, needsOf, needsTotal } from './needs.ts';
import { readWork, type WorkRead } from './read.ts';
import { sortWork, type WhoseContext } from './whose.ts';

export async function countNeeds(version: number | null, now: number = Date.now()): Promise<number | null> {
  const today = dayOf(now);
  const was = keptAnswer<WorkRead>(WORK_KEPT, apiBase(), version);
  let read = was !== null && was.fresh && was.got.ok ? was.got.value : null;
  if (read === null) {
    read = await readWork(today).catch(() => null);
    if (read === null) return null;
    keep(WORK_KEPT, apiBase(), version, { ok: true, value: read });
  }
  const ctx: WhoseContext = { today, me: read.me, sessions: read.sessions };
  return needsTotal(read, needsOf(read, read.open, sortWork(read.open, read.shape, ctx), ctx));
}

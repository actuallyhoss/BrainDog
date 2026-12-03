/**
 * THE SHELL'S COUNT OF WHAT NEEDS YOU on a screen that is not Today or Work: Work's own read, sorted and listed by the
 * same rules (`whose.ts`, `needs.ts`). Loaded on its own, after the page is quiet, so the first screen carries none of it.
 * Without tasks to read, what waits all the same (`readWorkOrNeeds`); `null` when not even that can be read.
 *
 * ALWAYS A FRESH READ, never the one Work kept for the tab: that one was read before what was answered on Work, so
 * counted from it the badge went back up on leaving Work. What it reads is kept for Work's next open all the same.
 */
import { apiBase } from '$lib/at.ts';
import { keep } from '$lib/data/kept.ts';
import { dayOf } from './board.ts';
import { WORK_KEPT, needsOf, needsTotal } from './needs.ts';
import { readWorkOrNeeds } from './read.ts';
import { sortWork, type WhoseContext } from './whose.ts';

export async function countNeeds(version: number | null, now: number = Date.now()): Promise<number | null> {
  const today = dayOf(now);
  const read = await readWorkOrNeeds(today).catch(() => null);
  if (read === null) return null;
  if (read.tasks !== false) keep(WORK_KEPT, apiBase(), version, { ok: true, value: read });
  const ctx: WhoseContext = { today, me: read.me, sessions: read.sessions };
  return needsTotal(read, needsOf(read, read.open, sortWork(read.open, read.shape, ctx), ctx));
}

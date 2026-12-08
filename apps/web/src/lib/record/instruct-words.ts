/**
 * The few words about agents and runs that a line on Today needs, apart from `instruct.ts`, which re-exports them.
 *
 * TODAY'S NEEDS-YOU LINE READS THESE AND NOTHING ELSE OF `instruct.ts` (`agents/threads.ts`), and `instruct.ts` brings
 * the tab's rows and the kernel with it, about 18 KB brotli of a cold Today that no line on it ran.
 */

import { AGENT_NAMES } from './names.ts';
import type { Project } from './instruct.ts';

/** An agent kind by its name ("Claude"), or `null` for none. */
export const agentNamed = (kind: string | null | undefined): string | null => (kind ? (AGENT_NAMES[kind] ?? null) : null);

export const plural = (n: number, one: string, many = `${one}s`): string => `${String(n)} ${n === 1 ? one : many}`;

/** A moment as a person reads it: "21:02" today, "3 Sep, 21:02" another day, in the record's zone. */
export function clockSaid(iso: string | null, now: number, zone?: string): string {
  if (iso === null) return '';
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return '';
  const opts = zone ? { timeZone: zone } : {};
  const day = (ms: number) => new Intl.DateTimeFormat('en-GB', { ...opts, year: 'numeric', month: 'numeric', day: 'numeric' }).format(ms);
  const time = new Intl.DateTimeFormat('en-GB', { ...opts, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
  if (day(at) === day(now)) return time;
  return `${new Intl.DateTimeFormat('en-GB', { ...opts, day: 'numeric', month: 'short' }).format(at)}, ${time}`;
}

/** A project's name by its handle, or the handle's own words when the page has not read it. */
export const projectName = (key: string | null, projects: ReadonlyMap<string, Project>): string | null =>
  key === null ? null : (projects.get(key)?.name ?? null);

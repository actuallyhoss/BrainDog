/**
 * A PROJECT'S MONTH AT A GLANCE, as its page's tile draws it before the board is opened: the stages counted and the next
 * day it goes out, read off the shape answer the page already asked for (`packages/record/src/project-shape.ts`).
 *
 * PURE AND SMALL, because the project page's own read imports it; the board itself loads with its address.
 */

/** The four steps, in the order the board draws them. */
export const STEPS = ['live', 'check', 'building', 'planned'] as const;
export type Step = (typeof STEPS)[number];

export type MonthGlance = { month: string; today: string; counts: Record<Step, number> & { blocked: number }; undated: number; next: string | null };

const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(v);

/** The glance in what the record answered, or `null` where it holds none. */
export function glanceOf(said: unknown): MonthGlance | null {
  if (said === null || typeof said !== 'object') return null;
  const m = said as { month?: unknown; today?: unknown; counts?: unknown; undated?: unknown; next_ship?: unknown };
  if (typeof m.month !== 'string' || !/^\d{4}-\d{2}$/u.test(m.month) || !isDay(m.today) || m.counts === null || typeof m.counts !== 'object') return null;
  const c = m.counts as Record<string, unknown>;
  return { month: m.month, today: m.today, counts: { live: n(c.live), check: n(c.check), building: n(c.building), planned: n(c.planned), blocked: n(c.blocked) }, undated: n(m.undated), next: isDay(m.next_ship) ? m.next_ship : null };
}

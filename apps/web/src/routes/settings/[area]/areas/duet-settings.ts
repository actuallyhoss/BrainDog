/**
 * CLAUDE DUET'S OWN ROWS ON ITS SETTINGS PAGE (the Duet build of 12 Dec, `loop/plans/duet-build-2026-12-12/BUILD.md`):
 * what `/settings/agents/duet` says above the settings every agent has. Pure, so the words and the shaping are one place.
 *
 * WHAT IT READS, AND NOTHING IT INVENTS:
 *   - the settings row (`agentProfiles`, `id: "kind-duet"`), which on a duet row carries `outside_text`, `cadence_min`,
 *     `kept` per kind over 90 days, `kept_total`, `grant`, `same_grant` and `connected_at` (contract item 8);
 *   - its session today as `presence` says it: `last_check_at`, `next_check_at`, and whether it is paused (item 2).
 * A host older than either answers without them, and each row that needs a fact it lacks is left out. Standing and
 * "reads outside text" need none: the first is the row's own ceiling and the second is fixed for Duet.
 */

import { hm } from '$lib/agents/board.ts';

export type Ceiling = 'read' | 'propose' | 'write';

/** One kind of change it suggested in 90 days, and how many of those were kept unchanged. */
export type KeptKind = { kind: string; label: string; kept: number; of: number };

/** The duet half of a settings row, read loosely: every field may be missing on an older host. */
export type DuetRow = {
  cadence: number | null;
  kept: KeptKind[] | null;
  keptTotal: { kept: number; of: number } | null;
  same: string[];
  connectedAt: string | null;
  /** The name its key goes by on the ladder ('Claude'), which "Ask again" names; `null` leaves Ask again out. */
  grant: string | null;
};

/** Its session today, from `presence`: which run, when it last checked and next will, and whether it is paused. */
export type DuetToday = { run: string; lastCheck: string | null; nextCheck: string | null; paused: boolean; stopped: boolean };

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

/** The duet facts on a settings row, or nothing missing said as `null`. */
export function duetRowOf(stored: unknown): DuetRow {
  const s = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<string, unknown>;
  const kept = Array.isArray(s.kept)
    ? s.kept.flatMap((k): KeptKind[] => {
        const o = (typeof k === 'object' && k !== null ? k : {}) as Record<string, unknown>;
        const kind = text(o.kind);
        const n = count(o.kept);
        const of = count(o.of);
        if (kind === null || n === null || of === null || of === 0) return [];
        return [{ kind, label: text(o.label) ?? kind, kept: Math.min(n, of), of }];
      })
    : null;
  const t = (typeof s.kept_total === 'object' && s.kept_total !== null ? s.kept_total : null) as Record<string, unknown> | null;
  const tk = count(t?.kept);
  const tof = count(t?.of);
  return {
    cadence: count(s.cadence_min),
    kept,
    keptTotal: tk !== null && tof !== null ? { kept: Math.min(tk, tof), of: tof } : null,
    same: Array.isArray(s.same_grant) ? [...new Set(s.same_grant.flatMap((n) => (text(n) === null ? [] : [String(n).trim()])))] : [],
    connectedAt: text(s.connected_at),
    grant: text(s.grant),
  };
}

/** Its session today among `presence`'s rows: the newest run said to be Duet, or `null` when none was heard today. */
export function duetTodayOf(rows: readonly unknown[]): DuetToday | null {
  for (const r of rows) {
    const o = (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>;
    if (o.agent !== 'duet' && o.reach !== 'next_check') continue;
    const run = text(o.run);
    if (run === null) continue;
    return { run, lastCheck: text(o.last_check_at), nextCheck: text(o.next_check_at), paused: o.stopped === 'pause', stopped: o.stopped === 'stop' };
  }
  return null;
}

/** How often it checks, as a person says it: "every few hours", from the minutes it learned. */
export function cadenceSaid(min: number | null): string {
  const m = min ?? 180;
  if (m < 50) return `every ${String(Math.max(5, Math.round(m / 5) * 5))} minutes`;
  if (m < 90) return 'about every hour';
  if (m < 150) return 'about every 2 hours';
  return 'every few hours';
}

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** A day as the screens say it, "11 Dec", in the record's zone. */
export function daySaid(iso: string | null, zone?: string): string | null {
  const at = Date.parse(iso ?? '');
  if (!Number.isFinite(at)) return null;
  return (zone ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: zone }) : DAY).format(at);
}

/** "Last check 16:02 · next about 18:00", each half only when it is known, or `null` when neither is. */
export function checksSaid(today: DuetToday | null, zone?: string): string | null {
  if (today === null) return null;
  const last = today.lastCheck ? hm(today.lastCheck, zone) : '';
  const next = today.nextCheck ? hm(today.nextCheck, zone) : '';
  const parts = [last ? `Last check ${last}` : '', next ? `${last ? 'next' : 'Next check'} about ${next}` : ''].filter((p) => p !== '');
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** Its row in the list of agents: when it comes back, "Next check about 18:00". */
export const duetNextWords = (at: string): string => `Next check about ${at}`;

const LIST = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** Every word this part says, in one place. */
export const duetWords = {
  connected: (day: string | null) => (day === null ? 'Connected' : `Connected on ${day}`),
  signs: 'signs as “Claude Duet”',
  checksIn: 'Checks in',
  standing: 'Standing',
  ladder: ['Suggest', 'Acts alone on kinds it earned', 'Owner switch'] as const,
  standingLine: {
    read: 'It reads and changes nothing. It can’t hear what you tell it, so Duet never gets your instructions.',
    propose: 'Everything it changes comes to you first. After 10 kept changes of one kind in 14 days, BrainDog offers to let it do that kind alone.',
    write: 'You let it change things on its own. Not for an agent that reads email.',
  } satisfies Record<Ceiling, string>,
  letSuggest: 'Let it suggest',
  outside: 'Reads outside text',
  on: 'On',
  fixed: 'Fixed for Duet',
  outsideLabel: 'Reads outside text, fixed on',
  outsideLine: 'Duet reads your email and the web. An email can never make it say you said yes.',
  reach: 'Reach',
  reachSaid: (cadence: number | null) => `At its next check, ${cadenceSaid(cadence)}`,
  pushed: 'Urgent things are pushed to your phone by BrainDog instead.',
  kept: 'Kept unchanged',
  keptSaid: (k: number, of: number) => `${String(k)} of ${String(of)} ${of === 1 ? 'suggestion' : 'suggestions'} in 90 days`,
  keptNone: 'Nothing suggested yet in 90 days.',
  keptKind: (k: number, of: number) => `${String(k)} of ${String(of)} kept`,
  askAgain: 'Ask again',
  askedAgain: (label: string) => `${label}: back to asking, and the count starts again.`,
  same: 'Same sign-in as',
  sameLine: (names: readonly string[]) => `${LIST.format(names)} sessions. Told apart by name.`,
  /** The rung is the key's, so Ask again moves every app on that key: said once, under the kinds. */
  askAgainToo: (names: readonly string[]) => `Ask again also puts ${LIST.format(names)} back to asking for that kind, on the same sign-in.`,
  pause: 'Pause Claude Duet',
  resume: 'Resume Claude Duet',
  paused: 'Claude Duet is paused. It changes nothing until you resume it.',
  resumed: 'Claude Duet can work again.',
  pauseSaid: 'Paused from Settings.',
  resumeSaid: 'Resumed from Settings.',
  disconnect: 'Disconnect',
  disconnected: 'Claude Duet is disconnected. Its key is gone; what it wrote stays, signed with its name.',
};

/** How many dots a count draws: one a suggestion up to 12, past that the share of 12. */
export function dotsOf(kept: number, of: number): { on: number; all: number } {
  if (of <= 12) return { on: kept, all: of };
  return { on: Math.round((kept / of) * 12), all: 12 };
}

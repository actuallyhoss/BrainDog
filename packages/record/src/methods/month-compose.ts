/**
 * A MONTH BOARD LAID OUT FROM WHAT THE RECORD HOLDS (`month-board.ts` reads it): the stages counted, the days of the month
 * with what shipped and what is due on each, the big pieces of work with their parts, the smaller ones in progress, what
 * comes next by week, and what went live. Worked out each time it is read, never written down.
 *
 * PURE: facts in, the board out, so `node --test` holds every rule here without a record.
 *
 * STAGES ARE THE TASK'S STATE, AND NOTHING ELSE: planned, building, to check, live. A blocked task stays on the step it
 * was on and is marked; a dropped one is not drawn. A task with parts is a big card and its parts are its list.
 */

import { addDays } from './recap-compose.ts';

import type { BoardCard, BoardColumn, BoardDate, BoardShipped, Counts, MonthBoard, Named, ProjectLine, ShipDay, Stage } from '@braindog/kernel';

export type { MonthBoard, Named, Stage };

export const STAGES: readonly Stage[] = ['planned', 'building', 'check', 'live'];

/** One task as the board reads it. `done` is the local day it went live, for a live one. */
export type ItemFact = {
  ref: string;
  title: string;
  stage: Stage;
  blocked: boolean;
  due: string | null;
  done: string | null;
  parent: string | null;
  project: Named | null;
  picture: string | null;
  waits: string | null;
  updated: string;
};

/** One deploy a run made, on its local day; `staging` where its words say it went somewhere other than production. */
export type DeployFact = { at: string; day: string; what: string; staging: boolean; project: Named | null; title: string | null; ref?: string | null };

/** One dated row linked to a project: a renewal, a payment due, a target day. */
export type DatedFact = { day: string; title: string; ref: string; project: Named | null };

export type MonthFacts = {
  month: string;
  today: string;
  nowIso: string;
  about: Named | null;
  items: readonly ItemFact[];
  deploys: readonly DeployFact[];
  dated: readonly DatedFact[];
  projects: readonly Named[];
  from: readonly string[];
};

/** The most big cards, two a row; the most smaller ones; the parts a big card lists; rows a week column draws. */
export const BIG_MOST = 4;
export const SMALL_MOST = 12;
export const PARTS_MOST = 8;
export const COLUMN_MOST = 8;
export const SHIPPED_BIG_MOST = 4;
export const SHIPPED_ALSO_MOST = 24;
export const DATES_MOST = 60;

const RANK: Record<Stage, number> = { check: 0, building: 1, planned: 2, live: 3 };

/** The month a local day falls in, `2026-12`. */
export const monthOf = (day: string): string => day.slice(0, 7);

/** The first and last local day of a month. */
export function monthDays(month: string): { first: string; last: string } {
  const first = `${month}-01`;
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { first, last };
}

/** The Monday of the week a local day is in. */
export function mondayOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const wd = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  return addDays(day, -wd);
}

/** A month moved by whole months, `2026-12` and -1 is `2026-11`. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const at = new Date(Date.UTC(y, m - 1 + n, 1));
  return at.toISOString().slice(0, 7);
}

/** Whether a word says a deploy went to staging, a preview or a test box rather than production. */
export function stagingSaid(words: string): boolean {
  return /\b(staging|stage|stg|alpha|beta|preview|previews|dev|develop|test|testing|sandbox|canary|qa)\b/iu.test(words) && !/\b(prod|production|live|release)\b/iu.test(words);
}

const by = <T>(key: (t: T) => string | number) => (a: T, b: T): number => {
  const x = key(a);
  const y = key(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

/** Whether an open task is on its way to going live: built or being checked. A blocked one is held up, so it is not. */
const shipping = (i: ItemFact): boolean => !i.blocked && (i.stage === 'building' || i.stage === 'check');

/** The board, from the facts. */
export function composeMonth(f: MonthFacts): MonthBoard {
  const { first, last } = monthDays(f.month);
  const current = monthOf(f.today) === f.month;
  const inMonth = (d: string | null): d is string => d !== null && d >= first && d <= last;
  const name = (i: { project: Named | null }): string | null => (f.about === null ? (i.project?.name ?? null) : null);

  const live = f.items.filter((i) => i.stage === 'live' && inMonth(i.done));
  const open = f.items.filter((i) => i.stage !== 'live');

  /* ── what belongs to the month ── */
  const byRef = new Map(f.items.map((i) => [i.ref, i]));
  const partsOf = new Map<string, ItemFact[]>();
  for (const i of f.items) if (i.parent !== null && byRef.has(i.parent)) partsOf.set(i.parent, [...(partsOf.get(i.parent) ?? []), i]);
  const top = open.filter((i) => i.parent === null || !byRef.has(i.parent) || byRef.get(i.parent)!.stage === 'live');
  const tops = new Set(top);
  /* A DAY IN THE MONTH OR BEFORE IT, still open: due this month, or late. */
  const dayed = (i: ItemFact): boolean => i.due !== null && i.due <= last;
  const moving = (i: ItemFact): boolean => i.stage === 'building' || i.stage === 'check';
  /* A CARD WITH PARTS IS THE MONTH'S WHEN SOMETHING ON IT MOVES: built, checked, due, or gone live this month. A parent
     with a backlog of parts and nothing moving is not in progress, however many parts it has. */
  const stirs = (i: ItemFact): boolean => dayed(i) || moving(i) || (i.stage === 'live' && inMonth(i.done));
  const bigOf = (pool: readonly ItemFact[]): ItemFact[] =>
    pool
      .filter((i) => (partsOf.get(i.ref)?.length ?? 0) > 0 && (stirs(i) || partsOf.get(i.ref)!.some(stirs)))
      .sort((a, b) => (partsOf.get(b.ref)?.length ?? 0) - (partsOf.get(a.ref)?.length ?? 0) || RANK[a.stage] - RANK[b.stage] || (a.due ?? '9').localeCompare(b.due ?? '9'));
  /* A SMALL CARD IS BEING BUILT OR CHECKED, or held up with a day this month. */
  const smallish = (i: ItemFact): boolean => moving(i) || (i.blocked && dayed(i));
  /**
   * WHAT ONE PROJECT'S MONTH COUNTS: open work with a day in the month or before it, and whatever stands on its In
   * progress cards, a big card's parts with it. The rest is its backlog, said in one line and never in the bar.
   */
  const countedOf = (pool: readonly ItemFact[]): Set<string> => {
    const on = new Set<string>();
    for (const c of bigOf(pool.filter((i) => tops.has(i))).slice(0, BIG_MOST)) {
      on.add(c.ref);
      for (const p of partsOf.get(c.ref) ?? []) if (p.stage !== 'live') on.add(p.ref);
    }
    for (const i of pool) if (dayed(i) || smallish(i)) on.add(i.ref);
    return on;
  };
  /* EACH PROJECT COUNTED AS ITS OWN BOARD COUNTS IT, so every project's line adds up to the board of all of them. */
  const byProject = new Map<string, ItemFact[]>();
  for (const i of current ? open : []) byProject.set(i.project?.ref ?? '', [...(byProject.get(i.project?.ref ?? '') ?? []), i]);
  const countedRefs = new Set([...byProject.values()].flatMap((pool) => [...countedOf(pool)]));
  const counted = (current ? open : []).filter((i) => countedRefs.has(i.ref));
  const undated = (current ? open.length : 0) - counted.length;

  const counts: Counts = { planned: 0, building: 0, check: 0, live: live.length, blocked: 0 };
  for (const i of counted) {
    counts[i.stage] += 1;
    if (i.blocked) counts.blocked += 1;
  }

  /* ── the days ── */
  const shippedDays = new Map<string, number>();
  for (const i of live) shippedDays.set(i.done!, (shippedDays.get(i.done!) ?? 0) + 1);

  const ships: ShipDay[] = [];
  const prod = f.deploys.filter((d) => !d.staging && inMonth(d.day));
  for (const day of [...new Set(prod.map((d) => d.day))].sort()) {
    const on = prod.filter((d) => d.day === day);
    const lead = on[on.length - 1]!;
    ships.push({ day, what: (f.about === null ? lead.project?.name : null) ?? lead.title ?? lead.project?.name ?? lead.what, label: lead.what, n: on.length, ahead: false, ref: f.about === null ? (lead.project?.ref ?? null) : (lead.ref ?? null) });
  }
  const ahead = open.filter((i) => shipping(i) && i.due !== null && i.due >= f.today);
  for (const day of [...new Set(ahead.map((i) => i.due!))].sort()) {
    if (!inMonth(day) || ships.some((s) => s.day === day)) continue;
    const on = ahead.filter((i) => i.due === day).sort(by((i) => RANK[i.stage]));
    ships.push({ day, what: on[0]!.title, label: on[0]!.stage, n: on.length, ahead: true, ref: on[0]!.ref });
  }
  ships.sort(by((s) => s.day));
  const nextShip = ahead.map((i) => i.due!).sort()[0] ?? null;

  const dates: BoardDate[] = [
    ...open.filter((i) => inMonth(i.due) && !(shipping(i) && i.due! >= f.today)).map((i): BoardDate => ({ day: i.due!, title: i.title, ref: i.ref, project: name(i), ship: false })),
    ...f.dated.filter((d) => inMonth(d.day)).map((d): BoardDate => ({ day: d.day, title: d.title, ref: d.ref, project: name(d), ship: false })),
  ]
    .sort(by((d) => d.day))
    .slice(0, DATES_MOST);

  /* ── the work in progress ── */

  const cardOf = (i: ItemFact): BoardCard => {
    const parts = (partsOf.get(i.ref) ?? []).sort(by((p) => `${RANK[p.stage]}${p.blocked ? 0 : 1}${p.due ?? p.done ?? '9'}`));
    const picture = i.picture ?? [...parts].filter((p) => p.picture !== null).sort(by((p) => p.updated)).at(-1)?.picture ?? null;
    return {
      ref: i.ref,
      title: i.title,
      project: name(i),
      stage: i.stage,
      blocked: i.blocked,
      due: i.due,
      ship: shipping(i) && i.due !== null && i.due >= f.today,
      picture,
      waits: i.waits,
      parts: parts.slice(0, PARTS_MOST).map((p) => ({
        ref: p.ref,
        title: p.title,
        stage: p.stage,
        blocked: p.blocked,
        day: p.stage === 'live' ? p.done : p.due,
        waits: p.waits,
      })),
      more: Math.max(0, parts.length - PARTS_MOST),
    };
  };

  const big = current ? bigOf(top).slice(0, BIG_MOST).map(cardOf) : [];
  const inBig = new Set(big.flatMap((c) => [c.ref, ...(partsOf.get(c.ref) ?? []).map((p) => p.ref)]));
  const small = current
    ? open
        .filter((i) => !inBig.has(i.ref) && smallish(i))
        .sort((a, b) => RANK[a.stage] - RANK[b.stage] || Number(b.blocked) - Number(a.blocked) || (a.due ?? '9').localeCompare(b.due ?? '9'))
        .slice(0, SMALL_MOST)
        .map((i) => ({ ...cardOf(i), parts: [], more: 0 }))
    : [];

  /* ── what comes next, by week ── */
  const monday = mondayOf(f.today);
  const edges = [addDays(monday, 7), addDays(monday, 14), addDays(monday, 21)];
  const columns: BoardColumn[] = [
    { key: 'this', from: null, rows: [], more: 0 },
    { key: 'next', from: edges[0]!, rows: [], more: 0 },
    { key: 'week', from: edges[1]!, rows: [], more: 0 },
    { key: 'later', from: edges[2]!, rows: [], more: 0 },
  ];
  if (current)
    for (const i of open.filter((x) => x.due !== null && x.due >= f.today).sort((a, b) => a.due!.localeCompare(b.due!) || RANK[a.stage] - RANK[b.stage])) {
      const col = columns[edges.filter((e) => i.due! >= e).length]!;
      if (col.rows.length >= COLUMN_MOST) col.more += 1;
      else col.rows.push({ ref: i.ref, title: i.title, project: name(i), stage: i.stage, blocked: i.blocked, day: i.due, ship: shipping(i) });
    }

  /* ── what went live ── */
  const newest = [...live].sort((a, b) => b.done!.localeCompare(a.done!) || b.updated.localeCompare(a.updated));
  const shown = (i: ItemFact): BoardShipped => ({ ref: i.ref, title: i.title, project: name(i), day: i.done!, picture: i.picture });
  const pictured = newest.filter((i) => i.picture !== null).slice(0, SHIPPED_BIG_MOST);
  const rest = newest.filter((i) => !pictured.includes(i));

  /* ── each project, on the board of all of them ── */
  const projects: ProjectLine[] =
    f.about !== null
      ? []
      : f.projects
          .map((p): ProjectLine => {
            const mine = (i: { project: Named | null }) => i.project?.ref === p.ref;
            const c: Counts = { planned: 0, building: 0, check: 0, live: live.filter(mine).length, blocked: 0 };
            for (const i of counted.filter(mine)) {
              c[i.stage] += 1;
              if (i.blocked) c.blocked += 1;
            }
            const deploys = prod.filter(mine).length;
            const touched = f.items.some((i) => mine(i) && i.updated.slice(0, 10) >= first && i.updated.slice(0, 10) <= last) || open.some((i) => mine(i) && inMonth(i.due));
            return { ref: p.ref, name: p.name, counts: c, ships: deploys, active: c.live > 0 || deploys > 0 || touched };
          })
          .filter((p) => p.active || p.counts.building + p.counts.check > 0)
          .sort((a, b) => b.counts.live + b.ships - (a.counts.live + a.ships) || b.counts.check + b.counts.building - (a.counts.check + a.counts.building) || a.name.localeCompare(b.name));

  return {
    month: f.month,
    today: f.today,
    current,
    about: f.about,
    counts,
    undated,
    next_ship: nextShip,
    shipped_days: [...shippedDays].sort(by(([d]) => d)).map(([day, n]) => ({ day, n })),
    ship_days: ships,
    dates,
    big,
    small,
    next: current ? columns : [],
    shipped: { big: pictured.map(shown), also: rest.slice(0, SHIPPED_ALSO_MOST).map(shown), more: Math.max(0, rest.length - SHIPPED_ALSO_MOST) },
    projects,
    read: { at: f.nowIso, from: [...f.from] },
  };
}

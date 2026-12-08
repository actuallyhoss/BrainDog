/**
 * `month`: one project's month, or every project's, drawn from what the record holds: what shipped and on which day,
 * the days it goes out, what falls due, the work in progress with its parts, what comes next by week and what went live.
 *
 * THE RECORD WORKS IT OUT AND NOBODY WRITES IT. The block names the project (`about:`, a handle; none for every
 * project) and the month (`month:`, `2026-12`; none for this one), and the read hands it the board the record's
 * `month` source answers (`packages/record/src/sources/month.ts`) under `month_board`. Read again, it is read again: a
 * board is never kept on the page.
 *
 * ITS SOURCE IS `month`, SAID ON THE BLOCK, because the source reads the whole record and that is what holds the block
 * from a reader who does not (`sourceReadsWhole`). A block that names another, or none, is refused at read.
 *
 * A LEAF: nothing of the kernel is imported at run time, for the reason `kinds/listed.ts` gives.
 */

import type { Refusal } from '@braindog/ports';

import type { KindModule } from './index.ts';
import { KIND_KEYS } from './keys.ts';
import { invalid } from './listed.ts';


/* ── what a month block answers, under `month_board` ── */

/** The steps a piece of work goes through on the board: the task's own state, said in four. */
export type Stage = 'planned' | 'building' | 'check' | 'live';

/** What the board names a project by: its handle, for a link, and its name. */
export type Named = { ref: string; name: string };

export type BoardPart = { ref: string; title: string; stage: Stage; blocked: boolean; day: string | null; waits: string | null };
export type BoardCard = {
  ref: string;
  title: string;
  project: string | null;
  stage: Stage;
  blocked: boolean;
  due: string | null;
  ship: boolean;
  picture: string | null;
  waits: string | null;
  parts: BoardPart[];
  more: number;
};
export type BoardRow = { ref: string; title: string; project: string | null; stage: Stage; blocked: boolean; day: string | null; ship: boolean };
export type BoardColumn = { key: 'this' | 'next' | 'week' | 'later'; from: string | null; rows: BoardRow[]; more: number };
export type BoardShipped = { ref: string; title: string; project: string | null; day: string; picture: string | null };
export type ShipDay = { day: string; what: string; label: string; n: number; ahead: boolean; ref: string | null };
export type BoardDate = { day: string; title: string; ref: string; project: string | null; ship: false };
export type ProjectLine = { ref: string; name: string; counts: Counts; ships: number; active: boolean };
export type Counts = Record<Stage, number> & { blocked: number };

/** What a month block answers: the board as the record worked it out for one project, or (`about` null) every one. */
export type MonthBoard = {
  month: string;
  today: string;
  current: boolean;
  about: Named | null;
  counts: Counts;
  /** Open work the counts leave out: no day in the month or before it, and on no In progress card. */
  undated: number;
  next_ship: string | null;
  shipped_days: { day: string; n: number }[];
  ship_days: ShipDay[];
  dates: BoardDate[];
  big: BoardCard[];
  small: BoardCard[];
  next: BoardColumn[];
  shipped: { big: BoardShipped[]; also: BoardShipped[]; more: number };
  projects: ProjectLine[];
  read: { at: string; from: string[] };
};

/** The record's source a month block reads. */
export const MONTH_SOURCE = 'month';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;

/* WHAT A MONTH BLOCK DOES NOTHING WITH: it lays out what the record answers, so rows, columns and a filter would be drawn without. */
const UNREAD = ['authored', 'columns', 'where', 'order', 'limit', 'body', 'cells'] as const;

export const month: KindModule = {
  keys: KIND_KEYS.month,

  validate(block, ctx) {
    for (const key of UNREAD)
      if (Object.hasOwn(block, key) && block[key] !== undefined)
        return invalid(`A month block lays out what the record answers for the month, and does nothing with ${key}:. Take it off.`, key);
    if (block.source === undefined ? ctx.stage === 'read' : block.source !== MONTH_SOURCE)
      return invalid('source: is month, the record’s own month of a project.', 'source', [MONTH_SOURCE]);
    if (block.month !== undefined && (typeof block.month !== 'string' || !MONTH.test(block.month))) return invalid('month: is a month, such as 2026-12. Leave it out for this one.', 'month');
    if (block.about !== undefined && (typeof block.about !== 'string' || block.about.trim() === ''))
      return invalid('about: names the one project, such as things#1. Leave it out for every project.', 'about');
    return null;
  },

  read(deps, block, base) {
    const source = deps.hostSources?.(MONTH_SOURCE);
    if (source?.board === undefined) return { ...base, refusals: [...base.refusals, { code: 'NOT_IN_THIS_BUILD', fix: 'This BrainDog does not draw a month yet.', at: 'kind' }] };
    const got = source.board({ about: block.about, month: (block as { month?: unknown }).month });
    if (typeof got === 'string') {
      const fault: Refusal = { code: 'DECLARATION_INVALID', fix: got, at: got.startsWith('month:') ? 'month' : 'about' };
      return { ...base, refusals: [...base.refusals, fault] };
    }
    return { ...base, month_board: got };
  },
};

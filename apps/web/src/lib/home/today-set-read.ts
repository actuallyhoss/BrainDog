/**
 * TODAY'S SET OVER THIS TAB'S RECORD (after-live, 3 Dec): the rules of `today-set.ts` read against what the tab has
 * learnt, each list's declaration (`REGISTERS`) and each figure's format (`FIGURES_KNOWN`). Rides with the top
 * (`TodayTop.svelte` exports it), out of Today's first load.
 */

import { createClient } from '@braindog/client';

import { FIGURES_KNOWN } from '../record/figures-known.ts';
import { REGISTERS } from '../record/held.ts';
import { learn } from '../record/remote.ts';
import type { BoardRead, SetSaid } from './today-read.ts';
import { TASKS } from './today-tiles.ts';
import { factsOf, setDraws, type SetBlock, type SetRecord } from './today-set.ts';

/** A list as the shell names it. */
type Listed = { id: string; pack?: string | undefined };
/** A widget of the board as it was read. */
type Read = SetBlock & { key?: string | undefined };

const listOf = (b: Read): string | null => (typeof b.source === 'string' && b.source.startsWith('register.') ? b.source.slice('register.'.length) : null);

/** What the set knows of this tab's record. */
function recordOf(lists: readonly Listed[]): SetRecord {
  const projects = lists.find((l) => REGISTERS[l.id]?.scopes !== undefined)?.id ?? null;
  return {
    tasks: TASKS,
    facts: (id) => {
      const d = REGISTERS[id];
      return d ? factsOf({ ...d, id }, projects) : null;
    },
    pack: (id) => lists.find((l) => l.id === id)?.pack,
    format: (m) => FIGURES_KNOWN[m]?.format ?? null,
  };
}

/**
 * THE KEYS TODAY LEAVES OUT OF THE BOARD UNDER THE SET: Needs you always, every widget the set draws or that is Money's,
 * and, until `learnt`, one over a list whose declaration has not landed, so it is never drawn and then taken away.
 */
export function toppedOf(blocks: readonly Read[], lists: readonly Listed[], learnt: boolean): Set<string> {
  const r = recordOf(lists);
  const out = new Set(['needs-you']);
  for (const b of blocks) {
    const list = listOf(b);
    if (b.key !== undefined && ((!learnt && list !== null && REGISTERS[list] === undefined) || setDraws(b, r))) out.add(b.key);
  }
  return out;
}

const asked = new Map<string, Promise<void>>();

/** Learns the lists the board reads that this tab has not. */
export async function learnBoard(base: string, blocks: readonly Read[]): Promise<void> {
  const missing = [...new Set(blocks.flatMap((b) => [listOf(b)].filter((l): l is string => l !== null && REGISTERS[l] === undefined)))];
  const client = createClient({ base });
  await Promise.all(missing.map((id) => learn(client.schema, id, asked).catch(() => undefined)));
}

/** The set's own tiles as the record reads a board's, so Slash offers none of them again. */
const SET_READS: readonly BoardRead[] = [
  { key: 'needs-you', source: 'governance.open', empty: false },
  { key: 'working', source: 'sessions.working', empty: false },
  { key: 'coming-up', source: 'deadlines', empty: false },
  { key: 'cash', empty: false },
];

/** What the widget offer is told of the set (`today-read.ts` `offerBeside`). */
export function offerSaid(lists: readonly Listed[]): SetSaid {
  const r = recordOf(lists);
  return { reads: SET_READS, draws: (b) => b !== null && typeof b === 'object' && setDraws(b as Read, r) };
}

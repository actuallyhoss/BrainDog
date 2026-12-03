/**
 * WHAT WAITS AND WHO IS WORKING, AS THE NEWEST `boot` SAID IT, for every screen that says either: the rail's badge and
 * its working row, Today's header and Decide's sentence. WHO IS WORKING IS THE AGENTS BOARD'S where it was read for this
 * reader (`board-working.ts`), so the rail never says a number beside a page that says another.
 *
 * ONE ANSWER, HELD FOR THE TAB. The root layout writes it from the shell it was handed, and again from the poll's
 * re-read of `boot` whenever the record's version moves (`rereadBoot`), so no screen counts what waits a second way.
 *
 * LESS WHAT WAS JUST PRESSED (`answers-pending.ts`). An answer is held six seconds for its Undo before it is sent, so
 * `boot` alone lowered the count six seconds and a poll late: the card takes its question off here on the press, puts it
 * back on Undo or a refusal, and a `boot` read after the write lets it go.
 *
 * `null` UNTIL A RECORD THAT SENDS `waits` HAS ANSWERED: a screen then says what it said before, from its own reads.
 */

import { untrack } from 'svelte';
import type { Waits, Working } from '../record/boot-live.ts';
import { apiBase } from '../at.ts';
import { outWaiting } from '../record/answers-out.ts';
import { heard, lessPending, pressed, takenBack, written, type Pending } from './answers-pending.ts';
import { BOARD_WORKING_KEY, keptWorking, workingEntry, workingFrom, type BoardWorking } from './board-working.ts';
import { keptPerson } from '../shell/side-copy.ts';

const state = $state<{ waits: Waits | null; working: readonly Working[] }>({ waits: null, working: [] });
/* WHAT THE LAST PAGE PRESSED AND NEVER HEARD BACK ABOUT (`answers-out.ts`). The `boot` this page opened with may or may not
   count it, since its write and that read raced, and it cannot say which. So until each is settled the count is never over
   what `boot` said when it was pressed less what is outstanding, and never under what `boot` says now. */
const left = typeof location === 'undefined' ? [] : outWaiting(apiBase());
const carried = new Set(left.map((o) => o.id));
const carriedTop = Math.max(-1, ...left.map((o) => o.n ?? -1));
/* `raw`: each change is a new Map, so the screens that read it follow it. */
let pending = $state.raw<Pending>(new Map(left.map((o) => [o.id, null] as const)));
/* THE TICKET OF THE NEWEST WRITE, counted up once a write lands. Plain, since nothing draws it. */
let tickets = 0;

/* ── who is working, as the Agents board says it (`board-working.ts`) ── */

const store = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** The board's Working sessions, by record: as this tab heard them, or as this device kept them. Not by the reader's
    word alone: `null` where the board was never read here, and the record then is `boot`'s list. */
const board = $state<Record<string, readonly BoardWorking[] | null>>({});
/** When the board was last heard in this tab, by record: not drawn. */
const boardAt = new Map<string, number>();
/** The records that do not show this reader the board: `boot` says who is working there. */
const noBoard = new Set<string>();

/** The record this tab is on; none where there is no page to be on. */
const here = (): string | null => (typeof location === 'undefined' ? null : apiBase());

/** What this device kept, by record, read once a tab: plain, since a read of it must not write a rune. */
const keptBy = new Map<string, { rows: BoardWorking[]; at: number } | null>();
function keptFor(base: string): { rows: BoardWorking[]; at: number } | null {
  if (!keptBy.has(base)) keptBy.set(base, keptWorking(store()?.getItem(BOARD_WORKING_KEY) ?? null, base, keptPerson(base)));
  return keptBy.get(base) ?? null;
}

function boardRows(base: string | null): readonly BoardWorking[] | null {
  if (base === null || noBoard.has(base)) return null;
  if (board[base] !== undefined) return board[base];
  return keptFor(base)?.rows ?? null;
}

/** Whether the board was heard for `base` within `ms` of `now`, in this tab or as kept on this device. */
export function boardFresh(base: string, ms: number, now: number = Date.now()): boolean {
  const at = boardAt.get(base) ?? keptFor(base)?.at ?? null;
  return at !== null && now >= at && now - at < ms;
}

/** The board's Working sessions, told by whatever read the board: the Agents page, Today's Agents now, the quiet read. */
export function heardWorking(base: string, rows: readonly BoardWorking[], now: number = Date.now()): void {
  boardAt.set(base, now);
  noBoard.delete(base);
  if (JSON.stringify(board[base]) !== JSON.stringify(rows)) board[base] = rows;
  const s = store();
  const person = keptPerson(base);
  if (!s || person === null) return;
  try {
    s.setItem(BOARD_WORKING_KEY, workingEntry(base, person, rows, now));
  } catch {
    /* A full or refused store keeps nothing; the board is read again next time. */
  }
}

/** The record will not show this reader the board: who is working there is `boot`'s to say. */
export function heardNoBoard(base: string): void {
  noBoard.add(base);
  board[base] = null;
}

/** What waits on the reader now, less what was just pressed, or `null` where no record said. Reactive where it is read. */
export const waitsNow = (): Waits | null => {
  if (state.waits === null) return null;
  const rows = boardRows(here());
  return { ...state.waits, questions: carriedCount(state.waits.questions) ?? lessPending(state.waits.questions, pending), working: rows === null ? state.waits.working : rows.length };
};

/** The count while something the last page pressed is still outstanding (`carried`), or `null` when nothing is. */
function carriedCount(said: number): number | null {
  const before = [...pending.keys()].filter((id) => carried.has(id)).length;
  if (before === 0 || carriedTop < 0) return null;
  return Math.max(0, Math.min(said, carriedTop - before) - (pending.size - before));
}

/** How many `boot` last said wait, with nothing taken off: what a press writes down beside itself. */
export const waitsSaid = (): number | undefined => state.waits?.questions;

/** The agents working now: the Agents board's Working sessions where the board was read, else as the newest `boot` said it. */
export const workingNow = (): readonly Working[] => {
  const rows = boardRows(here());
  return rows === null ? state.working : workingFrom(rows, state.working);
};

/** The runs `boot` says are heard from now, whatever the board says: what tells the quiet read to look at the board again. */
export const bootWorking = (): readonly Working[] => state.working;

/** The ticket a `boot` read takes before it asks, so what it hears lets go only the writes that landed before it. */
export const waitsTicket = (): number => tickets;

/**
 * Hear a `boot`'s answer: what waits and who is working, as the shell or the poll read them. `asked` is the ticket taken
 * when the read began; the shell's own, handed over without one, is as new as the newest write.
 */
export function heardWaits(from: { waits: Waits | null; working: readonly Working[] }, asked: number = tickets): void {
  state.waits = from.waits;
  state.working = from.working;
  /* UNTRACKED: the layout hears the shell in an effect, which must not run again on every press. */
  untrack(() => (pending = heard(pending, asked)));
}

/** A question answered on a card: one less waits, now, while it is held for its Undo. */
export function answerPressed(id: string): void {
  pending = pressed(pending, id);
}

/** Undo, or the record refused the answer: the question waits again. */
export function answerTakenBack(id: string): void {
  pending = takenBack(pending, id);
}

/** The record wrote the answer: the next `boot` read from now on counts it gone itself. */
export function answerWritten(id: string): void {
  pending = written(pending, id, ++tickets);
}

/**
 * THE SIDEBAR'S COUNTS ON A DEVICE THEIR PAGES HAVE NOT COUNTED THEM ON (3 Dec): each count is its page's own
 * (`live-count.svelte.ts`), and a desk or a phone that had never opened Projects drew no number beside Projects, nor
 * "N live" on the phone's More, until it had; More said the shell's count of People, the reader's own row in it, beside
 * a People page that leaves it out.
 *
 * READ LIGHTLY AND QUIETLY: the projects, their work, runs and asks, each for the few fields that say whether a project
 * moved, worked out by the page's own rules (`readLive` in `home/projects-board-read.ts`), never the page's whole board;
 * the people as one count by the roles their list declares (`readFolk`). Only where the count on this device is older
 * than `LIVE_HELD_MS` or missing, and only once the screen is drawn and its reads have gone quiet (`QUIET_AFTER_MS`
 * after), so no screen waits on it and no screen's reads count it.
 *
 * A ROUTE-ONLY MODULE: it reads the record, and the board's reader is fetched only when a count is read.
 */

import { REGISTERS } from '../record/held.ts';
import { projectsOf } from '../home/project-cards.ts';
import { quiet } from '../ui/screen.svelte.ts';
import { countFresh, folkKey, heardCount, heardLive, liveFresh } from './live-count.svelte.ts';

/** How long a count stands before it is read again: the page tells it at once whenever it is opened. */
export const LIVE_HELD_MS = 600_000;
/** How long after the screen's reads went quiet the count is asked. */
export const QUIET_AFTER_MS = 1_500;
/** The longest it waits for the screen to go quiet, so a screen that never does still has it. */
const QUIET_CAP_MS = 15_000;

/** A read out, by record, so the shell and the sidebar asking together ask once. */
const flying = new Map<string, Promise<void>>();

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Until the screen has been quiet for `QUIET_AFTER_MS`, or `QUIET_CAP_MS` has gone. */
async function quietNow(): Promise<void> {
  const start = Date.now();
  let since = 0;
  while (Date.now() - start < QUIET_CAP_MS) {
    const now = Date.now();
    since = quiet() ? since || now : 0;
    if (since !== 0 && now - since >= QUIET_AFTER_MS) return;
    await sleep(250);
  }
}

/** The projects list among `lists`, by what it declares (`scopes`), as the sidebar finds it; `null` where none is learnt. */
export const projectsListOf = (lists: readonly { id: string }[]): string | null =>
  projectsOf(lists.flatMap((l) => (REGISTERS[l.id] ? [{ id: l.id, scopes: REGISTERS[l.id]!.scopes }] : [])))?.id ?? null;

/** The lists among `lists` that keep people and say which row is the reader's own, so their page leaves it out. */
export const folkListsOf = (lists: readonly { id: string }[]): string[] => lists.flatMap((l) => (REGISTERS[l.id]?.meets?.self ? [l.id] : []));

/** Read the counts again where this device's are missing or old, quietly; the sidebar draws each as it lands. */
export function refreshLive(base: string, lists: readonly { id: string }[]): Promise<void> {
  const known = lists.every((l) => REGISTERS[l.id] !== undefined);
  const stale = (): { live: boolean; folk: string[] } => ({
    live: !liveFresh(base, LIVE_HELD_MS),
    folk: folkListsOf(lists).filter((l) => !countFresh(base, folkKey(l), LIVE_HELD_MS)),
  });
  const first = stale();
  if (known && !first.live && first.folk.length === 0) return Promise.resolve();
  const held = flying.get(base);
  if (held) return held;
  const asking = (async () => {
    await quietNow();
    /* WHICH LISTS KEEP PROJECTS AND PEOPLE IS IN THEIR DECLARATIONS, learnt once a tab (`readFacts`), so a read asked
       before they landed still finds both. */
    await import('./side-read.ts').then((m) => m.readFacts(base, lists));
    /* TOLD MEANWHILE (the Projects or People page counted): nothing to read. */
    const now = stale();
    const list = now.live ? projectsListOf(lists) : null;
    await Promise.all([
      list === null
        ? null
        : import('../home/projects-board-read.ts').then((m) => m.readLive(base, list)).then((n) => {
            if (n !== null) heardLive(base, n);
          }),
      ...now.folk.map((l) =>
        import('./side-read.ts').then((m) => m.readFolk(base, l)).then((n) => {
          if (n !== null) heardCount(base, folkKey(l), n);
        }),
      ),
    ]);
  })()
    .catch(() => undefined)
    .finally(() => flying.delete(base));
  flying.set(base, asking);
  return asking;
}

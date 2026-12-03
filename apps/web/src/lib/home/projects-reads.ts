/**
 * THE PROJECTS BOARD READ ONCE AT A TIME (review of 3 Dec): its read is a dozen list reads and one of readings for every
 * project in play, and it was asked again on every move of the record's version, each in flight at once, so an old slow
 * answer could land over a newer one.
 *
 * ONE OUT AT A TIME. What it reads changing (`ask`) reads at once, or as soon as the one out answers, and the one out is
 * then dropped, never drawn. The record moving (`moved`) reads again at most once a quiet period, however many moves come
 * in it, and once more after a read out when one came while it was out. `stop` forgets the wait.
 *
 * PURE, AND NO SVELTE: the clock and the timer are handed in, so `node --test` drives it (`projects-reads.test.ts`).
 */

/** How long the board waits between two reads the record's moves asked for. */
export const BOARD_QUIET_MS = 10_000;

export type Reads = {
  /** What the board reads changed, or the reader asked again: read now, or straight after the one out. */
  ask: () => void;
  /** The record moved: read again once the quiet period since the last read has passed. */
  moved: () => void;
  stop: () => void;
};

export function coalesced<T>(o: {
  read: () => Promise<T>;
  land: (got: T) => void;
  fail: () => void;
  quiet: number;
  now?: () => number;
  later?: (fn: () => void, ms: number) => () => void;
}): Reads {
  const now = o.now ?? Date.now;
  const later =
    o.later ??
    ((fn: () => void, ms: number) => {
      const t = setTimeout(fn, ms);
      return () => clearTimeout(t);
    });
  /* WHICH ASK THE ANSWER IS FOR: an answer to an older one is dropped. */
  let gen = 0;
  let out = false;
  let owedAsk = false;
  let owedMove = false;
  let wait: (() => void) | null = null;
  let last = Number.NEGATIVE_INFINITY;
  let gone = false;

  function start(): void {
    if (gone) return;
    wait?.();
    wait = null;
    last = now();
    out = true;
    const mine = gen;
    const done = (draw: () => void) => {
      out = false;
      if (!gone && mine === gen) draw();
      next();
    };
    o.read().then(
      (got) => done(() => o.land(got)),
      () => done(o.fail),
    );
  }

  function next(): void {
    if (gone) return;
    if (owedAsk) {
      owedAsk = owedMove = false;
      start();
    } else if (owedMove) {
      owedMove = false;
      moved();
    }
  }

  function moved(): void {
    if (gone || wait !== null) return;
    if (out) {
      owedMove = true;
      return;
    }
    const ms = last + o.quiet - now();
    if (ms <= 0) start();
    else
      wait = later(() => {
        wait = null;
        start();
      }, ms);
  }

  return {
    ask() {
      if (gone) return;
      gen += 1;
      if (out) owedAsk = true;
      else start();
    },
    moved,
    stop() {
      gone = true;
      wait?.();
      wait = null;
    },
  };
}

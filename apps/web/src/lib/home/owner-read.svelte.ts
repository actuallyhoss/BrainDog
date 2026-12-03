/**
 * A READ ONLY THE OWNER MAY ASK, ASKED ONCE THE OWNER IS KNOWN (after-live, 3 Dec). Agents now on Today read the board
 * once, when Needs you's code landed, and gave up where the reader was not the owner yet. On a cold open that is every
 * time: the shell is drawn from the kept copy first, which never says owner (`boot-copy.ts`), and the live `boot` says
 * it a moment later. The tile stood as bars for good, and only a move away and back drew it.
 *
 * Now the read waits for both, ready and owner, and is asked the first time they hold together, from an effect, so a
 * shell that learns the owner late still asks. `again` reads it once more (the record moved), and only for the owner.
 * A read that fails is asked, and holds what it held: the tile says nothing rather than bars for ever.
 */

import { untrack } from 'svelte';

/** What a read answers: the value, or no value. */
export type Answer<T> = { ok: true; value: T } | { ok: false };

export type OwnerRead<T> = {
  /** The last value read, `null` until one is. */
  readonly value: T | null;
  /** Whether the read has answered once, value or not. */
  readonly asked: boolean;
  /** Read again, where the owner is known; nothing otherwise. */
  again(): Promise<void>;
};

/** Called while a component initialises: its effect goes with the component. */
export function ownerRead<T>(o: { ready: () => boolean; owner: () => boolean; read: () => Promise<Answer<T> | null> }): OwnerRead<T> {
  let value = $state.raw<T | null>(null);
  let asked = $state(false);
  let out = false;
  async function ask(): Promise<void> {
    let got: Answer<T> | null = null;
    try {
      got = await o.read();
    } catch {
      got = null;
    }
    asked = true;
    if (got?.ok) value = got.value;
  }
  $effect(() => {
    if (out || !o.ready() || !o.owner()) return;
    out = true;
    void untrack(ask);
  });
  return {
    get value() {
      return value;
    },
    get asked() {
      return asked;
    },
    again: () => (untrack(o.owner) ? ask() : Promise.resolve()),
  };
}

/**
 * THE NAMES A PROJECT'S ROW HAD BEFORE (3 Dec), for a pin kept under its former address: a project renamed after it was
 * pinned was in nobody's sidebar, its pin naming a page no project makes any more. The record keeps no way from a former
 * page address to the page (`readPage` answers a slug nothing claims as unknown), but each row's history holds every
 * name it was written with, so the names are read there, and only there: never guessed from a name that looks alike.
 *
 * ONLY WHILE A PIN POINTS AT NOTHING: a page address that is no project's now, no page the record lists and no row's
 * spoken id. Each project's history is read once, after the screen is at rest, and what was looked for is remembered on
 * this device, so a pin no row ever had is not looked for again. The tidy (`tidyPinsOnce`) then keeps the pin at its
 * project's row, which no rename moves.
 */

import { createClient } from '@braindog/client';
import { pinSlug, pinTargets, slugOfName, type PinProject } from './pin-match.ts';

/** What this device has looked for, by record: the slugs, so the same pins are not looked for twice. */
export const PIN_WAS_KEY = 'bd_pin_was';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const here = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

/** The page slugs the kept pins name that point at no project, no listed page and no row: what a former name could be. */
export function orphansOf(pins: readonly string[], projects: readonly PinProject[], pages: readonly string[]): string[] {
  const to = pinTargets(pins, projects);
  return [
    ...new Set(
      pins.flatMap((pin, i) => {
        const slug = pinSlug(pin);
        if (to[i] !== null || slug === null || !pin.startsWith('/p/') || slug.includes('#') || pages.includes(slug)) return [];
        return [slug];
      }),
    ),
  ].sort();
}

/** Whether this device has looked for every one of `slugs` on the record at `base` already. */
export function lookedFor(base: string, slugs: readonly string[], store: Store | null = here()): boolean {
  try {
    const kept = JSON.parse(store?.getItem(PIN_WAS_KEY) ?? 'null') as { base?: unknown; looked?: unknown } | null;
    const looked = kept?.base === base && Array.isArray(kept.looked) ? kept.looked : [];
    return slugs.every((s) => looked.includes(s));
  } catch {
    return false;
  }
}

/** Remember that `slugs` were looked for on the record at `base`. */
export function lookFor(base: string, slugs: readonly string[], store: Store | null = here()): void {
  try {
    store?.setItem(PIN_WAS_KEY, JSON.stringify({ base, looked: slugs }));
  } catch {
    /* A browser that keeps nothing looks again next time. */
  }
}

/**
 * The names a row was written with before `now`, from its history: the name it was made with and each one a change
 * replaced or set, oldest first, less the one it has now.
 */
export function formerNames(events: readonly unknown[], title: string, now: string): string[] {
  const out: string[] = [];
  const add = (v: unknown): void => {
    if (typeof v === 'string' && v.trim() !== '' && v !== now && !out.includes(v)) out.push(v);
  };
  for (const e of events) {
    if (typeof e !== 'object' || e === null) continue;
    const ev = e as { kind?: unknown; field?: unknown; from?: unknown; to?: unknown };
    if (ev.kind === 'create' && typeof ev.to === 'object' && ev.to !== null) add((ev.to as Record<string, unknown>)[title]);
    else if (ev.field === title) {
      add(ev.from);
      add(ev.to);
    }
  }
  return out;
}

/**
 * The former names of the projects in `rows`, by key, where a pin in `orphans` could be one of them; read from each
 * row's history in one go. `null` where the reads did not land, so nothing is remembered as looked for.
 */
export async function readWas(base: string, list: string, title: string, rows: readonly { key: string; seq: number; name: string }[], orphans: readonly string[]): Promise<Map<string, string[]> | null> {
  const client = createClient({ base });
  const got = await Promise.all(rows.map((r) => client.history(list, r.seq).then((h) => (h.ok ? ([r, h.value] as const) : null), () => null)));
  if (got.some((g) => g === null)) return null;
  const out = new Map<string, string[]>();
  for (const g of got) {
    const [r, events] = g!;
    const was = formerNames(events, title, r.name);
    /* KEPT ONLY WHERE ONE OF THEM IS A PIN'S PAGE: the rest change no pin. */
    if (was.some((n) => orphans.some((s) => s === slugOfName(n) || s === `${slugOfName(n)}-${r.seq}`))) out.set(r.key, was);
  }
  return out;
}

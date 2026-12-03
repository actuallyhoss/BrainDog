/**
 * PIN A PROJECT TO THE SIDEBAR, from wherever it is offered: a project's own "⋯" menu, a card on Projects, a project's
 * row, the sidebar's own row. Only pinned projects are listed in the sidebar (3 Nov); every project stays on the Projects
 * page. The pins are the person's own (`nav.pins`, `nav-prefs.svelte.ts`), so a pin made on the desk is in the phone's
 * Menu too.
 *
 * ONE PROJECT, ONE PIN (`pin-match.ts`): a pin kept in any form the project has had points at it, pinning keeps it once at
 * its row's address, and unpinning takes it off in every form it was kept in. The projects it is told apart from are the
 * sidebar's (`knowPinProjects`), so a pin under a name two of them share is neither's.
 */

import { navPrefs } from '../nav-prefs.svelte.ts';
import { toasts } from '../ui/toast.svelte.ts';
import { pinsAt, pinsWith, pinSlug, tidyPins, type PinProject } from './pin-match.ts';

export { pinHref } from './pin-match.ts';

export const pinWords = {
  pin: 'Pin to sidebar',
  unpin: 'Unpin from sidebar',
  pinName: (name: string) => `Pin ${name} to the sidebar`,
  unpinName: (name: string) => `Unpin ${name} from the sidebar`,
  pinned: (name: string) => `${name} is in the sidebar.`,
  unpinned: (name: string) => `${name} is out of the sidebar. It stays here on Projects.`,
  hint: 'Pin a project to keep it in the sidebar.',
  thisOne: 'This project',
} as const;

/* THE PROJECTS THE SIDEBAR READ, handed in by it: what a pin is told apart from and what an address with no row in it
   (`/p/kiln`) is known by. */
let known: readonly PinProject[] = [];

/** The sidebar's projects, each with its spoken id, the address it opens on and its name. */
export function knowPinProjects(projects: readonly PinProject[]): void {
  known = projects;
}

const SPOKEN = /^[a-z][a-z0-9_]*#[1-9]\d*$/u;

/** The project an address is, by the row it names, the project known at it, or none. */
function projectOf(href: string, key: string | undefined, name: string | undefined): PinProject | null {
  const said = key ?? (() => {
    const slug = pinSlug(href);
    return slug !== null && SPOKEN.test(slug) ? slug : undefined;
  })();
  const own = said === undefined ? known.find((p) => p.href === href) : known.find((p) => p.key === said);
  if (own) return own;
  return said === undefined ? null : { key: said, href, name: name ?? '' };
}

/**
 * Whether a project is pinned, in any form its pin was kept in. `key` is its spoken id (`things#2`) and `name` its name,
 * where the caller has them; an address no project is known at is pinned only as itself.
 */
export function isPinnedAt(href: string, key?: string, name?: string): boolean {
  const p = projectOf(href, key, name);
  return p === null ? navPrefs.isPinned(href) : pinsAt(p, navPrefs.pins, known).length > 0;
}

/** Pin it, or take the pin off, and say so in a toast. A refusal puts the pins back as they were and says why. */
export async function togglePin(href: string, name: string, key?: string): Promise<void> {
  const p = projectOf(href, key, name);
  const on = !isPinnedAt(href, key, name);
  const out = p === null ? await navPrefs.setPinned(href, on) : await navPrefs.setPins(pinsWith(navPrefs.pins, p, on, known));
  /* SAID BY THE NAME THE SIDEBAR DRAWS IT BY, where it knows it. */
  const said = p !== null && p.name !== '' ? p.name : name;
  if (out.from === 'refused') toasts.push(out.fix, { intent: 'warn' });
  else toasts.push(on ? pinWords.pinned(said) : pinWords.unpinned(said));
}

/* THE RECORDS WHOSE PINS THIS TAB HAS TIDIED: once a tab each. */
const tidied = new Set<string>();

/**
 * THE KEPT PINS TIDIED ONCE, when the record's own pins (`navPrefs.heard`) and its projects are both read: each project
 * once, at its row's address, and a pin no project is known by left as it is (one kept under a name the project no
 * longer has). One write, and none when they are tidy already.
 */
export function tidyPinsOnce(base: string, projects: readonly PinProject[]): void {
  if (!navPrefs.heard || tidied.has(base)) return;
  tidied.add(base);
  const next = tidyPins(navPrefs.pins, projects);
  if (next !== null) void navPrefs.setPins(next);
}

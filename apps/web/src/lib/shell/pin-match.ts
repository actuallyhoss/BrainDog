/**
 * ONE PROJECT, ONE PIN. A pin is kept as an address (`nav.pins`), and a project has had several over time: its named
 * page (`/p/kiln`) while the record listed one, its row as a page (`/p/things%232`, and `/p/things#2` where the address
 * was kept unencoded), and its row's screen (`/r/things/2`) before the record said which page it opens on. The sidebar
 * matched the one it drew and the row's screen only, so a pin kept in any other form was kept and never shown.
 *
 * A PIN POINTS AT A PROJECT when it names the project's row in any of those forms, the page the project opens on now, or
 * the page the record would make of its name (`slugOfName`, the record's own rule), or of a name its row's history says
 * it had (`was`, read by `pin-was.ts`): a pin kept under a project's former address. Each pin points at one project or
 * at none: a name two projects share, now or before, points at neither, a name a project has now is never another's by
 * its past, and a pin kept under a name no row ever had points at none and is left as it is.
 *
 * A PIN IS KEPT AT THE PROJECT'S ROW AS A PAGE (`pinAddress`), which neither a rename nor the record's choice of pages
 * moves.
 *
 * PURE, so `pin-match.test.ts` holds it without a record.
 */

/**
 * A project as a pin is matched against: its spoken id (`things#2`), the address it opens on, its name, and the names
 * its row had before, where they were read.
 */
export type PinProject = { key: string; href: string; name: string; was?: readonly string[] | undefined };

/** A name as the record makes a page's address of it (`slugify` in `packages/kernel/src/pages.ts`, the same rule). */
export const slugOfName = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '');

const decoded = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** The address a pin is kept at: the project's row as its page. */
export const pinAddress = (key: string): string => `/p/${encodeURIComponent(key)}`;

/** A page's address from its slug, encoded as `rowHref` writes one, whether the slug came encoded or not. */
export const pinHref = (slug: string): string => `/p/${encodeURIComponent(decoded(slug.replace(/^\/?p\//u, '').replace(/^\//u, '')))}`;

/**
 * What a kept address names, read through its encoding: a page's slug (`things#2`, `kiln`), or the spoken id of a row's
 * screen (`/r/things/2` is `things#2`). `null` for any other address. A page's slug holds no `#` but a spoken id's, so
 * an unencoded `/p/things#2` is the slug `things#2` and not a page with a fragment.
 */
export function pinSlug(pin: string): string | null {
  const row = /^\/r\/([a-z][a-z0-9_]*)\/([1-9]\d*)\/?$/u.exec(pin);
  if (row) return `${row[1]}#${row[2]}`;
  if (!pin.startsWith('/p/')) return null;
  const slug = decoded(pin.slice(3).split('?')[0] ?? '');
  return slug === '' ? null : slug;
}

const seqOf = (key: string): string | null => /#([1-9]\d*)$/u.exec(key)?.[1] ?? null;

/**
 * Which project each kept pin points at, by its place in `pins`: a project's key, or `null` for none.
 *
 * THE ROW AND THE PAGE IT OPENS ON FIRST, then its name: the page made of a name (`kiln`) and the one the record numbers
 * when two rows share it (`kiln-4`). A name two projects make is neither's.
 */
export function pinTargets(pins: readonly string[], projects: readonly PinProject[]): (string | null)[] {
  const exact = new Map<string, string>();
  for (const p of projects) exact.set(p.key, p.key);
  for (const p of projects) {
    const own = pinSlug(p.href);
    if (own !== null && !exact.has(own)) exact.set(own, p.key);
  }
  const namedBy = (names: (p: PinProject) => readonly string[]): Map<string, string | null> => {
    const out = new Map<string, string | null>();
    for (const p of projects) {
      const seq = seqOf(p.key);
      for (const name of names(p)) {
        const base = slugOfName(name);
        if (base === '') continue;
        for (const form of [base, ...(seq === null ? [] : [`${base}-${seq}`])]) out.set(form, out.has(form) && out.get(form) !== p.key ? null : p.key);
      }
    }
    return out;
  };
  const named = namedBy((p) => [p.name]);
  /* THEN THE NAMES ITS ROW HAD (`was`), only where no project has the name now. */
  const former = namedBy((p) => p.was ?? []);
  return pins.map((pin) => {
    const slug = pinSlug(pin);
    if (slug === null) return null;
    const own = exact.get(slug);
    if (own !== undefined) return own;
    return named.has(slug) ? (named.get(slug) ?? null) : (former.get(slug) ?? null);
  });
}

/** The projects pinned, by key. */
export const pinnedKeys = (pins: readonly string[], projects: readonly PinProject[]): Set<string> =>
  new Set(pinTargets(pins, projects).filter((k): k is string => k !== null));

const withOne = (projects: readonly PinProject[], one: PinProject): readonly PinProject[] => (projects.some((p) => p.key === one.key) ? projects : [...projects, one]);

/** The kept pins that point at one project, in whichever forms they were kept. `projects` are the others it is told apart from. */
export function pinsAt(project: PinProject, pins: readonly string[], projects: readonly PinProject[] = []): string[] {
  const to = pinTargets(pins, withOne(projects, project));
  return pins.filter((_, i) => to[i] === project.key);
}

/** The pins with one project pinned, once and at its address, or taken off in every form it was kept in. */
export function pinsWith(pins: readonly string[], project: PinProject, on: boolean, projects: readonly PinProject[] = []): string[] {
  const held = new Set(pinsAt(project, pins, projects));
  const rest = pins.filter((pin) => !held.has(pin));
  return on ? [...rest, pinAddress(project.key)] : rest;
}

/**
 * The kept pins with each project they point at once, at its address, where it was first pinned; a pin that points at
 * none is kept as it is. `null` where they already are so, and nothing need be written.
 */
export function tidyPins(pins: readonly string[], projects: readonly PinProject[]): string[] | null {
  const to = pinTargets(pins, projects);
  const out: string[] = [];
  const seen = new Set<string>();
  pins.forEach((pin, i) => {
    const key = to[i];
    const kept = key === null || key === undefined ? pin : pinAddress(key);
    if (seen.has(kept)) return;
    seen.add(kept);
    out.push(kept);
  });
  return out.length === pins.length && out.every((p, i) => p === pins[i]) ? null : out;
}

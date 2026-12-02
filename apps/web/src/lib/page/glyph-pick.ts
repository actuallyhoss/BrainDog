/**
 * The icons a tile or a row may wear, for the picker (`GlyphPicker.svelte`): every icon of the set and of the library,
 * by category, found by its name, an alias that stands for it or one of its tags. Pure, so the reading is tested
 * without a component, and the component is runes and markup over it.
 *
 * NINE THOUSAND ICONS, AND THIS FILE IS IN NO SCREEN'S CHUNK. It holds the library's catalog and its words, so it is
 * reached only from the picker, which is reached only by a dynamic import, the first time somebody picks.
 *
 * THE CATEGORIES ARE THE CATALOG'S (`braindog-render/glyphs/catalog`), in its order, each headed by its own word and
 * drawn by one icon of its kind on the row of categories. An icon is listed under the one category it belongs to most.
 *
 * ONLY A NAME AN `icon:` CAN BE WRITTEN AS: lower-case letters, digits and single dashes, at most 32. And for a mark
 * (`marks`), never a control under any of its names, nor a Tabler drawing of one, as `isMark` and the record refuse them.
 *
 * WHAT A WORD FINDS. A typed word finds an icon named it first (`cake`), then one whose name starts with it, then one
 * an alias names (`invoice` finds `receipt-text`), then one whose name holds it, then one tagged with it (`birthday`
 * finds `cake`). Two words find what both find, and a space reads as a dash, so `trending up` finds `trending-up`.
 * Lucide's drawing comes before Tabler's of the same weight, and the outline before the filled.
 */

import { ALIASES, canonical } from 'braindog-render/glyphs';
import { CATALOG } from 'braindog-render/glyphs/catalog';
import { WORDS } from 'braindog-render/glyphs/words';
import { CONTROL_GLYPHS, GLYPH_NAMES, isMark } from 'braindog-render/glyphs/names';

/** The words the picker says. The icon field's own are in `BlockEditor.svelte`, which loads this file only to pick. */
export const GLYPH_WORDS = {
  find: 'Find an icon',
  findHint: 'cake, rocket, money',
  picked: 'Chosen',
  all: 'Icons',
  suggested: 'Suggestions',
  recent: 'Recent',
  found: 'Found',
  categories: 'Icon categories',
  nothing: (word: string): string => `No icon is called ${word}. Try a shorter word.`,
  count: (n: number): string => (n === 1 ? '1 icon' : `${n.toLocaleString('en')} icons`),
} as const;

/** One icon as the picker reads it: its name, its category, and the words that find it. */
export type PickIcon = {
  name: string;
  /** Its name less Tabler's prefix, `cake` for `tb-cake`. */
  base: string;
  /** 0 Lucide, 1 Tabler's outline, 2 Tabler's filled: the order a tie is broken in. */
  set: 0 | 1 | 2;
  /** Its place in the catalog, the order a tie is broken in last. */
  at: number;
  category: string;
  /** Its tags, lower case, one space between. */
  words: string;
  /** The aliases that stand for it (`home` for `house`). */
  aka: readonly string[];
  /** One of the frame's controls under some name of it, which a row's mark may not be. */
  control: boolean;
};

/** One category as the picker draws it: its id, its heading, the icon that stands for it, and its icons in order. */
export type PickCategory = { id: string; label: string; icon: string; names: readonly string[] };

/** The icon each category is drawn by on its row, one of the bundle's where one fits, so the row draws at once. */
const CATEGORY_ICON: Readonly<Record<string, string>> = {
  development: 'code',
  devices: 'monitor',
  media: 'music',
  games: 'gamepad-2',
  money: 'wallet',
  shopping: 'shopping-cart',
  food: 'coffee',
  home: 'house',
  buildings: 'building-2',
  transport: 'car',
  travel: 'plane',
  maps: 'map-pin',
  nature: 'leaf',
  animals: 'paw-print',
  weather: 'sun',
  sports: 'dumbbell',
  health: 'heart-pulse',
  science: 'flask-conical',
  education: 'graduation-cap',
  people: 'users',
  social: 'thumbs-up',
  emoji: 'face-slightly-smiling',
  communication: 'messages-square',
  files: 'file-text',
  charts: 'chart-column',
  time: 'clock',
  tools: 'wrench',
  security: 'shield',
  design: 'palette',
  photos: 'camera',
  text: 'type',
  letters: 'hash',
  math: 'calculator',
  shapes: 'shapes',
  interface: 'layout-grid',
  arrows: 'arrow-right',
  brands: 'tag',
  filled: 'tbf-star',
};

const WRITABLE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

let read: { icons: PickIcon[]; byName: Map<string, PickIcon>; categories: PickCategory[] } | null = null;

/** The catalog and its words read once: every icon, by name, and the categories in order. */
function catalog(): NonNullable<typeof read> {
  if (read !== null) return read;
  const aka = new Map<string, string[]>();
  for (const [word, glyph] of Object.entries(ALIASES)) {
    if (!WRITABLE.test(word)) continue;
    const held = aka.get(glyph);
    if (held) held.push(word);
    else aka.set(glyph, [word]);
  }
  const lines = WORDS.split('\n');
  const icons: PickIcon[] = [];
  const byName = new Map<string, PickIcon>();
  const categories: PickCategory[] = [];
  const outline = new Map<string, string>();
  let at = 0;
  for (const [id, label, list] of CATALOG) {
    const names: string[] = [];
    for (const name of list.split(' ')) {
      const words = lines[at] ?? '';
      const set = name.startsWith('tbf-') ? 2 : name.startsWith('tb-') ? 1 : 0;
      const base = name.slice(set === 2 ? 4 : set === 1 ? 3 : 0);
      if (WRITABLE.test(name) && name.length <= 32 && !byName.has(name)) {
        const control = GLYPH_NAMES.has(name) ? !isMark(name) : CONTROL_GLYPHS.has(base) || CONTROL_GLYPHS.has(canonical(base));
        const icon: PickIcon = { name, base, set, at, category: id, words, aka: aka.get(name) ?? [], control };
        icons.push(icon);
        byName.set(name, icon);
        names.push(name);
        if (set === 1) outline.set(base, words);
      }
      at++;
    }
    categories.push({ id, label, icon: CATEGORY_ICON[id] ?? names[0] ?? 'circle', names });
  }
  /* A FILLED ICON IS FOUND BY ITS OUTLINE TWIN'S WORDS, which the catalog does not write twice. */
  for (const icon of icons) if (icon.set === 2 && icon.words === '') icon.words = outline.get(icon.base) ?? '';
  return (read = { icons, byName, categories });
}

/** Every icon the picker offers, in the catalog's order: the names the picker teaches the library it holds. */
export const pickerNames = (): readonly string[] => catalog().icons.map((i) => i.name);

/** One icon by name, or `undefined` where the catalog has none. */
export const pickerIcon = (name: string): PickIcon | undefined => catalog().byName.get(name);

/** The categories, each with the icons it offers: for a mark (`marks`), never a control. */
export function pickerCategories(marks = false): readonly PickCategory[] {
  const { categories, byName } = catalog();
  if (!marks) return categories;
  return categories.map((c) => ({ ...c, names: c.names.filter((n) => !byName.get(n)!.control) })).filter((c) => c.names.length > 0);
}

/** A typed word as the names are spelled: lower case, its spaces as dashes. */
const asName = (query: string): string => query.trim().toLowerCase().replace(/\s+/gu, '-');

/** How well one icon answers a query of one or more words, 0 for not at all. */
function fit(icon: PickIcon, whole: string, terms: readonly string[]): number {
  if (icon.name === whole || icon.base === whole) return 100;
  if (icon.aka.includes(whole)) return 90;
  if (icon.base.startsWith(whole)) return 70;
  if (icon.aka.some((a) => a.startsWith(whole))) return 60;
  if (icon.base.includes(whole)) return 50;
  /* EVERY WORD MUST FIND IT, in its name or its tags. */
  let sum = 0;
  for (const term of terms) {
    const parts = icon.base.split('-');
    const named = parts.includes(term) ? 24 : parts.some((p) => p.startsWith(term)) ? 18 : 0;
    const tagged = named > 0 ? 0 : ` ${icon.words}`.includes(` ${term}`) ? 10 : icon.aka.some((a) => a.includes(term)) ? 8 : 0;
    if (named + tagged === 0) return 0;
    sum += named + tagged;
  }
  return sum / terms.length;
}

/** The icons a query finds, best first; every icon there is, in the catalog's order, for an empty one. */
export function pickerFind(query: string, marks = false): readonly string[] {
  const { icons } = catalog();
  const whole = asName(query);
  const offered = marks ? icons.filter((i) => !i.control) : icons;
  if (whole === '') return offered.map((i) => i.name);
  const terms = whole.split('-').filter(Boolean);
  const scored: [PickIcon, number][] = [];
  for (const icon of offered) {
    const f = fit(icon, whole, terms);
    if (f > 0) scored.push([icon, f]);
  }
  scored.sort(([a, x], [b, y]) => y - x || a.set - b.set || a.base.length - b.base.length || a.at - b.at);
  return scored.map(([i]) => i.name);
}

/** One section of the grid: a heading, the icon drawn beside it, and its icons. */
export type PickSection = { id: string; label: string; icon: string; names: readonly string[] };

/** One row of the grid as it is laid out: a section's heading, or up to `cols` of its icons. */
export type PickRow =
  | { kind: 'head'; section: string; label: string; icon: string; top: number }
  | { kind: 'icons'; section: string; names: readonly string[]; first: number; top: number };

/** The height a heading row and an icon row take in the grid, in pixels, the gap below each included. */
export const ROW_HEIGHTS = { head: 34, icons: 48 } as const;

/**
 * The sections laid out in rows of `cols`, each row where it starts, and every icon in the order the arrow keys walk.
 * An icon in two sections (a suggestion, and its category) is walked in both, by its place in that order.
 */
export function pickerRows(sections: readonly PickSection[], cols: number): { rows: PickRow[]; order: string[]; height: number } {
  const per = Math.max(1, Math.floor(cols));
  const rows: PickRow[] = [];
  const order: string[] = [];
  let top = 0;
  for (const s of sections) {
    if (s.names.length === 0) continue;
    rows.push({ kind: 'head', section: s.id, label: s.label, icon: s.icon, top });
    top += ROW_HEIGHTS.head;
    for (let i = 0; i < s.names.length; i += per) {
      const names = s.names.slice(i, i + per);
      rows.push({ kind: 'icons', section: s.id, names, first: order.length, top });
      order.push(...names);
      top += ROW_HEIGHTS.icons;
    }
  }
  return { rows, order, height: top };
}

/** The first row that reaches below `y`, found by halving: the first row to draw for a scroll there. */
export function rowAt(rows: readonly PickRow[], y: number): number {
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (rows[mid]!.top <= y) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

/** The row an icon's place in the walk is drawn in, and its column there. */
export function placeOf(rows: readonly PickRow[], at: number): { row: number; col: number } | null {
  for (const [i, r] of rows.entries()) if (r.kind === 'icons' && at >= r.first && at < r.first + r.names.length) return { row: i, col: at - r.first };
  return null;
}

/** The place one row down (`+1`) or up (`-1`) from `at`, in the same column or the last of a shorter row. */
export function stepRow(rows: readonly PickRow[], at: number, by: 1 | -1): number {
  const here = placeOf(rows, at);
  if (here === null) return at;
  for (let i = here.row + by; i >= 0 && i < rows.length; i += by) {
    const r = rows[i]!;
    if (r.kind === 'icons') return r.first + Math.min(here.col, r.names.length - 1);
  }
  return at;
}

/* ── recent picks ─────────────────────────────────────────────────────── */

/** Where this device keeps the icons picked last, newest first. */
export const RECENT_KEY = 'bd_icons_recent';
/** The most recent picks kept. */
export const RECENT_MOST = 16;

/** The recent picks as kept, the ones the catalog still offers, newest first. */
export function recentRead(kept: string | null): string[] {
  try {
    const said = JSON.parse(kept ?? '[]') as unknown;
    return Array.isArray(said) ? said.filter((n): n is string => typeof n === 'string' && catalog().byName.has(n)).slice(0, RECENT_MOST) : [];
  } catch {
    return [];
  }
}

/** The recent picks with `name` first, as kept. */
export const recentWith = (recent: readonly string[], name: string): string[] => [name, ...recent.filter((n) => n !== name)].slice(0, RECENT_MOST);

/* ── the kernel's copy ────────────────────────────────────────────────── */

/**
 * The renderer's names, then the library's (Lucide's, Tabler's outline and its filled, each sorted), then every alias
 * not already one: the order the kernel's copy keeps them in (`MARK_GLYPHS`).
 */
export const rendererGlyphList = (): readonly string[] => {
  const names = [...GLYPH_NAMES];
  const held = new Set(names);
  const library = CATALOG.flatMap(([, , list]) => list.split(' ')).filter((n) => !held.has(n));
  const of = (set: 0 | 1 | 2) => library.filter((n) => (set === 2 ? n.startsWith('tbf-') : set === 1 ? n.startsWith('tb-') : !/^tbf?-/u.test(n))).sort();
  const all = [...names, ...of(0), ...of(1), ...of(2)];
  const listed = new Set(all);
  return [...all, ...Object.keys(ALIASES).filter((a) => !listed.has(a))];
};

/**
 * Whether a copy of the list (the kernel's `GLYPH_LIST`, which may not import the renderer) holds the renderer's names,
 * the library's and the aliases word for word and in order. Passed in, so the app's chunk never carries the kernel's copy.
 */
export function glyphListsAgree(copy: readonly string[]): boolean {
  const own = rendererGlyphList();
  return copy.length === own.length && copy.every((name, i) => name === own[i]);
}

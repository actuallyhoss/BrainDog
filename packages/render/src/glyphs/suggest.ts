/**
 * `braindog-render/glyphs/suggest`: the icons that fit some words, best first. No model: the words are matched against
 * each icon's name and its tags, the same every time for the same words.
 *
 * THE PICKER'S SUGGESTED ROW AND A NEW PROJECT'S OWN ICON both ask it: the picker with the row's name and notes, the
 * record (`methods/marked.ts`) when a project is made with no mark. An agent choosing a project's icon can ask it too.
 *
 * HOW IT WEIGHS A WORD: an icon whose name is the word (`cake`) is best; then one whose name starts with it
 * (`cake-slice`), then one whose name holds it (`birthday-cake`), then one tagged with it. A word that stands for a glyph
 * (`shop` for `store`) counts as that glyph's name. Every word of the text adds, so an icon that two words point at
 * beats one that one word does. A tie goes to Lucide's drawing over Tabler's, then the shorter name, then the
 * catalog's order. Plurals and `-ing` are read as their word: `cakes` finds `cake`.
 *
 * NEVER A CONTROL, under any of its names (`isMark`), nor a Tabler drawing of one (`tb-pencil`). Filled icons only where
 * asked, since each is an outline icon filled in; a brand (`tb-brand-discord`) only where the text names it.
 *
 * Synchronous, and heavy for a browser (the catalog and every tag): the app reaches it by a dynamic import.
 */

import { MARK_WORDS, canonical } from './aliases.ts';
import { CATALOG } from './library/catalog.ts';
import { WORDS } from './library/words.ts';
import { CONTROL_GLYPHS, GLYPH_NAMES, isMark } from './names.ts';

/** The words a project's name or notes are full of that say nothing about what it is. */
const QUIET = new Set(
  (
    'a an and are as at be been but by can do for from get got has have he her his i if in into is it its just me more my no not of ' +
    'on or our out she so than that the their them then there these they this those to too up us was we were what when where which ' +
    'who will with you your about after all also any back before being both each few how like make many most much new next now ' +
    'only other over same should some such very via want way well would app apps project projects thing things stuff work working ' +
    'plan plans idea ideas version v1 v2 v3 beta alpha test tests todo misc etc inc ltd llc co com www http https'
  ).split(' '),
);

type Entry = { name: string; base: string; parts: readonly string[]; words: readonly string[]; set: 0 | 1 | 2; brand: boolean; at: number };

let index: { entries: Entry[]; byKey: Map<string, number[]> } | null = null;

/** The catalog and its words read once, into each icon and a map from every word and name part to the icons that hold it. */
function indexed(): NonNullable<typeof index> {
  if (index !== null) return index;
  const lines = WORDS.split('\n');
  const entries: Entry[] = [];
  const outline = new Map<string, number>();
  let at = 0;
  for (const [category, , names] of CATALOG) {
    for (const name of names.split(' ')) {
      const set = name.startsWith('tbf-') ? 2 : name.startsWith('tb-') ? 1 : 0;
      const base = name.slice(set === 2 ? 4 : set === 1 ? 3 : 0);
      const words = (lines[at] ?? '').split(' ').filter(Boolean);
      entries.push({ name, base, parts: base.split('-'), words, set, brand: category === 'brands', at });
      if (set === 1) outline.set(base, at);
      at++;
    }
  }
  /* A FILLED ICON IS FOUND BY ITS OUTLINE TWIN'S WORDS, which the generator does not write twice. */
  for (const e of entries) if (e.set === 2 && e.words.length === 0 && outline.has(e.base)) e.words = entries[outline.get(e.base)!]!.words;
  const byKey = new Map<string, number[]>();
  const add = (key: string, i: number) => {
    const held = byKey.get(key);
    if (held === undefined) byKey.set(key, [i]);
    else if (held[held.length - 1] !== i) held.push(i);
  };
  entries.forEach((e, i) => {
    add(e.base, i);
    for (const p of e.parts) add(p, i);
    for (const w of e.words) add(w, i);
  });
  return (index = { entries, byKey });
}

/** A word and the forms it may stand for: `cakes` → `cake`, `stories` → `story`, `boxes` → `box`, `baking` → `bak`, `bake`. */
function forms(word: string): string[] {
  const out = [word];
  if (word.length > 4 && word.endsWith('ies')) out.push(`${word.slice(0, -3)}y`);
  if (word.length > 4 && /(?:ch|sh|x|ss|z)es$/u.test(word)) out.push(word.slice(0, -2));
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) out.push(word.slice(0, -1));
  if (word.length > 5 && word.endsWith('ing')) out.push(word.slice(0, -3), `${word.slice(0, -3)}e`);
  if (word.length > 4 && word.endsWith('er')) out.push(word.slice(0, -2), word.slice(0, -1));
  return out;
}

/** The words of a text worth matching, lower case, each once, the filler left out. */
function wordsIn(text: string): string[] {
  const seen = new Set<string>();
  for (const w of text.toLowerCase().split(/[^a-z0-9]+/u)) if (w.length >= 2 && !QUIET.has(w) && !/^\d+$/u.test(w)) seen.add(w);
  return [...seen];
}

/**
 * The last words of a name that make it a variant of another icon, `bot-off` of `bot`: such an icon fits half as well, so
 * a row of suggestions is eight things rather than one thing eight ways.
 */
const VARIANT = new Set(
  'off x plus minus check up down left right cog dollar euro heart pin share star bolt code exclamation question search pause play cancel edit spark sparkles filled dashed slash 2 3 4 5'.split(
    ' ',
  ),
);

/** How well one word fits one icon: its name, the start of its name, a part of its name, or a tag. */
function fit(e: Entry, word: string): number {
  const variant = e.parts.length > 1 && VARIANT.has(e.parts[e.parts.length - 1]!) ? 0.5 : 1;
  if (e.base === word) return 8;
  if (e.parts[0] === word) return 5 * variant;
  if (e.parts.includes(word)) return 3 * variant;
  return e.words.includes(word) ? 2 * variant : 0;
}

/**
 * Whether an icon may be offered: never a control, nor a Tabler drawing of one. Every icon here is in the catalog, so it
 * is one whatever this host has learnt of the library: a bundled name is asked of `isMark`, any other only whether its
 * name, less Tabler's prefix, is a control's.
 */
function offered(e: Entry): boolean {
  if (GLYPH_NAMES.has(e.name)) return isMark(e.name);
  return !CONTROL_GLYPHS.has(e.base) && !CONTROL_GLYPHS.has(canonical(e.base));
}

export type SuggestOptions = {
  /** Words that say less than the text does, a project's notes beside its name: each counts half. */
  about?: string;
  /** Offer Tabler's filled icons too. */
  filled?: boolean;
  /** Offer a brand's logo where the words name it. On unless `false`. */
  brands?: boolean;
};

/**
 * The `n` icons that best fit `text`, best first, by their names as an `icon:` takes them (`cake`, `tb-paw`). Fewer, or
 * none, where fewer fit: nothing is offered for a fit of no word.
 */
export function suggestIcons(text: string, n = 6, opts: SuggestOptions = {}): string[] {
  const { entries, byKey } = indexed();
  const score = new Map<number, number>();
  const weigh = (words: readonly string[], weight: number) => {
    /* THE FIRST WORDS SAY MOST: `Coffee shop` is coffee before it is a shop. */
    for (const [k, word] of words.entries()) {
      const w = weight * (1 + (words.length - k) * 0.05);
      /* EACH WORD COUNTS ONCE FOR AN ICON, by its best form. */
      const best = new Map<number, number>();
      for (const form of forms(word)) {
        const said = Object.hasOwn(MARK_WORDS, form) ? MARK_WORDS[form as keyof typeof MARK_WORDS] : null;
        for (const key of said === null ? [form] : [form, said]) {
          for (const i of byKey.get(key) ?? []) {
            const e = entries[i]!;
            const f = key === said ? (e.name === said ? 8 : 0) : fit(e, form);
            if (f > (best.get(i) ?? 0)) best.set(i, f);
          }
        }
      }
      for (const [i, f] of best) score.set(i, (score.get(i) ?? 0) + f * w);
    }
  };
  const named = wordsIn(text);
  weigh(named, 1);
  if (opts.about) weigh(wordsIn(opts.about).filter((w) => !named.includes(w)), 0.5);
  const brands = opts.brands !== false;
  return [...score]
    .filter(([i]) => {
      const e = entries[i]!;
      if (e.set === 2 && !opts.filled) return false;
      /* A BRAND ONLY BY ITS OWN NAME: `discord` finds Discord's logo, `chat` does not. */
      if (e.brand && (!brands || !named.includes(e.parts[1] ?? ''))) return false;
      return offered(e);
    })
    .sort(([a, sa], [b, sb]) => {
      const x = entries[a]!;
      const y = entries[b]!;
      return sb - sa || x.set - y.set || x.parts.length - y.parts.length || x.base.length - y.base.length || x.at - y.at;
    })
    .slice(0, Math.max(0, n))
    .map(([i]) => entries[i]!.name);
}

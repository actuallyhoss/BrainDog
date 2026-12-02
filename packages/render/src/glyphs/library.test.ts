/**
 * The library (`library.ts`, `library-load.ts`, `suggest.ts` and the generated `library/`): every Lucide and Tabler
 * icon by name, fetched in shards.
 *
 * WHAT A GENERATOR COULD GET WRONG WITH NO TYPE ERROR: a shard that does not hold the run of places its start says, or a
 * place that draws another name's icon (the picker would draw the wrong icons, or none); a directory that gives a name
 * the wrong place (a mark drawn wrong, or empty for good); a drawing off the 24 box or one that does not parse; a name
 * the kernel's copy lacks (a project counted as wearing no picture); an alias that shadows an icon of the same name; a
 * name written in a shard, where its place already says it. Each is held here.
 *
 * THE LAST TESTS CHANGE WHAT THE MODULE HAS LEARNT, so they come last: a fetching host first, then one that knows all.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { ALIASES, canonical } from './aliases.ts';
import { CATALOG, LIBRARY_FROM } from './library/catalog.ts';
import { WORDS } from './library/words.ts';
import { DIRS, SHARDS, STARTS } from './library/table.ts';
import { CONTROL_GLYPHS, GLYPH_NAMES, isMark } from './names.ts';
import { dirOf, indexCatalog, placeFor, shardAt, shardFor } from './library-load.ts';
import { isFilledGlyph, learnWholeLibrary, libraryHas, libraryLater, libraryPath, libraryShaped, loadLibrary } from './library.ts';
import { suggestIcons } from './suggest.ts';
import { glyphName, glyphPaint } from '../inline.ts';
import { markOf } from '../cards.ts';

const LISTED = CATALOG.flatMap(([, , names]) => names.split(' '));
const FETCHED = LISTED.filter((n) => !GLYPH_NAMES.has(n));

/* ── the catalog ──────────────────────────────────────────────────────────── */

test('THE CATALOG NAMES EVERY ICON ONCE, each written as an `icon:` is, and the count is the libraries\' own', () => {
  assert.equal(new Set(LISTED).size, LISTED.length, 'a name is listed twice');
  for (const name of LISTED) assert.ok(libraryShaped(name), `${name} is no library name`);
  assert.ok(LISTED.length > 8500 && LISTED.length < 10000, `${LISTED.length} icons`);
  assert.equal(LISTED.filter((n) => n.startsWith('tbf-')).length > 1000, true, "Tabler's filled icons are there");
  assert.deepEqual(Object.keys(LIBRARY_FROM), ['lucide', 'tabler']);
  /* EVERY GLYPH THE BUNDLE DRAWS IS BROWSED TOO, so the picker offers the set's own `rocket` beside Tabler's. */
  for (const name of ['rocket', 'house', 'trash-2', 'music', 'bike']) assert.ok(LISTED.includes(name), name);
});

test('EVERY ICON HAS ITS LINE OF WORDS, in the catalog\'s order', () => {
  const lines = WORDS.split('\n');
  assert.equal(lines.length, LISTED.length);
  assert.match(lines[LISTED.indexOf('cake')]!, /birthday/u);
});

test('THE CATEGORIES ARE NAMED IN WORDS, a heading each, Brands and Filled last', () => {
  const labels = CATALOG.map(([, label]) => label);
  assert.equal(new Set(labels).size, labels.length);
  assert.deepEqual(labels.slice(-2), ['Brands', 'Filled']);
  for (const label of labels) assert.match(label, /^[A-Z][a-z]+(?: [a-z]+)*$|^AI$/u, label);
  const [, , filled] = CATALOG.at(-1)!;
  assert.ok(filled.split(' ').every((n) => n.startsWith('tbf-')), 'Filled holds only filled icons');
});

/* ── the shards and the directories ───────────────────────────────────────── */

test('EACH SHARD HOLDS THE CATALOG\'S NEXT RUN OF PLACES, less what the bundle draws, as `indexCatalog` reads it', async () => {
  assert.equal(SHARDS.length, STARTS.length);
  assert.equal(STARTS[0], 0);
  indexCatalog(LISTED);
  let at = 0;
  for (const [n, load] of SHARDS.entries()) {
    const { default: shard } = await load();
    assert.ok(Array.isArray(shard) && shard.length > 0, `shard ${n} is a list of drawings`);
    assert.equal(STARTS[n], at, `shard ${n} starts where the one before it ended`);
    for (const [i, name] of FETCHED.slice(at, at + shard.length).entries()) {
      assert.equal(placeFor(name), at + i, name);
      assert.equal(shardFor(name), n, name);
      assert.equal(shardAt(at + i), n, name);
    }
    at += shard.length;
  }
  assert.equal(at, FETCHED.length, 'every fetched icon is drawn, and nothing more');
});

test('EVERY DIRECTORY GIVES EACH NAME ITS PLACE, and `dirOf` finds it', async () => {
  const seen = new Set<string>();
  for (const [key, load] of Object.entries(DIRS)) {
    const prefix = /^tbf?-/u.exec(key)?.[0] ?? '';
    for (const entry of (await load()).default.split(' ')) {
      const [base, place] = entry.split(':') as [string, string];
      const name = prefix + base;
      assert.equal(dirOf(name), key, name);
      assert.equal(Number.parseInt(place, 36), placeFor(name), name);
      seen.add(name);
    }
  }
  assert.equal(seen.size, FETCHED.length, 'a fetched icon no directory lists');
});

test('A SHARD IS DRAWINGS ALONE: no name is written there, since its place says whose each is', () => {
  for (const file of readdirSync(new URL('./library/shards/', import.meta.url))) {
    const text = readFileSync(new URL(`./library/shards/${file}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//u, '');
    assert.doesNotMatch(text, /'[a-z][a-z0-9-]*':/u, `${file} names an icon`);
  }
});

test('A SHARD AND A DIRECTORY ARE SMALL: a mark costs a few kilobytes, never the catalog', () => {
  const at = new URL('./library/', import.meta.url);
  for (const folder of ['shards', 'dirs']) {
    for (const file of readdirSync(new URL(`${folder}/`, at))) {
      const bytes = readFileSync(new URL(`${folder}/${file}`, at)).length;
      assert.ok(bytes < 40_000, `${folder}/${file} is ${bytes} bytes`);
    }
  }
});

/* ── the drawings ─────────────────────────────────────────────────────────── */

/**
 * Every point a path's pen lands on, for the box check. Not a curve's control points: Tabler's own `carambola` pulls a
 * curve toward a point well outside the box and the curve stays inside, and a whole element displaced moves its ends.
 */
function points(d: string): [number, number][] {
  const arity: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/gu) ?? [];
  const out: [number, number][] = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let i = 0;
  let cmd = '';
  while (i < tokens.length) {
    if (/[a-zA-Z]/u.test(tokens[i]!)) cmd = tokens[i++]!;
    const c = cmd.toLowerCase();
    if (arity[c] === undefined) throw new Error(`unknown command ${cmd} in ${d}`);
    if (c === 'z') {
      [x, y] = [sx, sy];
      continue;
    }
    let args: number[];
    if (c === 'a') {
      /* AN ARC'S FLAGS MAY RUN TOGETHER (`011`), so they are read a digit at a time. */
      const nums: number[] = [];
      while (nums.length < 7) {
        const t = tokens[i++]!;
        if ((nums.length === 3 || nums.length === 4) && /^[01]{2,}/u.test(t)) {
          for (const ch of t.slice(0, 2)) nums.push(Number(ch));
          if (t.length > 2) nums.push(Number(t.slice(2)));
        } else nums.push(Number(t));
      }
      args = nums.slice(0, 7);
    } else args = tokens.slice(i, (i += arity[c]!)).map(Number);
    if (args.some((v) => Number.isNaN(v))) throw new Error(`a number is missing in ${d}`);
    const rel = cmd !== cmd.toUpperCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    if (c === 'h') x = ox + args[0]!;
    else if (c === 'v') y = oy + args[0]!;
    else if (c === 'a') [x, y] = [ox + args[5]!, oy + args[6]!];
    else [x, y] = [ox + args[args.length - 2]!, oy + args[args.length - 1]!];
    if (c === 'm') {
      [sx, sy] = [x, y];
      cmd = rel ? 'l' : 'L';
    }
    out.push([x, y]);
  }
  return out;
}

test('EVERY DRAWING PARSES, opens with an absolute move and sits in the 24 box', async () => {
  const off: string[] = [];
  for (const [n, load] of SHARDS.entries()) {
    for (const [i, d] of (await load()).default.entries()) {
      const name = FETCHED[STARTS[n]! + i]!;
      assert.equal(d[0], 'M', `${name} opens with "${d[0]}"`);
      const pts = points(d);
      if (pts.some(([x, y]) => x < -0.6 || x > 24.6 || y < -0.6 || y > 24.6)) off.push(name);
    }
  }
  assert.deepEqual(off, []);
});

test("A FILLED ICON IS FILLED, every other one a line, in both renderers' paint", () => {
  assert.equal(isFilledGlyph('tbf-heart'), true);
  assert.equal(isFilledGlyph('tb-heart'), false);
  assert.equal(isFilledGlyph('heart'), false);
  assert.deepEqual(glyphPaint('tbf-heart'), { fill: 'currentColor', stroke: 'none' });
  assert.deepEqual(glyphPaint('heart'), {});
});

/* ── the names, against the rest of the set ───────────────────────────────── */

test('NO ALIAS IS A LIBRARY NAME: the name as written wins, so no word stands in for an icon that has its own', () => {
  const listed = new Set(LISTED);
  assert.deepEqual(Object.keys(ALIASES).filter((a) => listed.has(a) && !GLYPH_NAMES.has(a)), []);
});

test("THE KERNEL'S COPY HOLDS EVERY FETCHED NAME, and no other", async () => {
  const { LIBRARY_GLYPHS } = (await import(new URL('../../../kernel/src/glyph-library.ts', import.meta.url).href)) as { LIBRARY_GLYPHS: readonly string[] };
  assert.deepEqual([...LIBRARY_GLYPHS].sort(), [...FETCHED].sort());
});

test('THE LICENCES TRAVEL WITH THE ICONS', () => {
  const notice = readFileSync(new URL('./NOTICE', import.meta.url), 'utf8');
  assert.match(notice, /Tabler Icons/u);
  assert.match(notice, /Copyright \(c\) 2020-2026 Paweł Kuna/u);
  assert.match(notice, /lucide-static 1\.86\.0/u);
  for (const file of ['catalog.ts', 'words.ts', 'table.ts', 'shards/0.ts', 'dirs/a.ts']) {
    const head = readFileSync(new URL(`./library/${file}`, import.meta.url), 'utf8').slice(0, 900);
    assert.match(head, /GENERATED/u, file);
    assert.match(head, /Lucide, ISC License, and from Tabler Icons, MIT License/u, file);
  }
});

/* ── suggestions ──────────────────────────────────────────────────────────── */

test('SUGGESTIONS FIT THE WORDS, best first, and the same words give the same icons', () => {
  assert.equal(suggestIcons('Dog walking')[0], 'dog');
  assert.ok(suggestIcons('Bakery', 6, { about: 'cakes and bread' }).includes('cake'));
  assert.equal(suggestIcons('Coffee shop')[0], 'coffee');
  assert.deepEqual(suggestIcons('Pet adoption', 4, { about: 'cats and dogs' }), suggestIcons('Pet adoption', 4, { about: 'cats and dogs' }));
  assert.deepEqual(suggestIcons('Zzzqqq'), [], 'no word fits, nothing is offered');
  assert.deepEqual(suggestIcons('the and of'), [], 'filler is no word');
  assert.equal(suggestIcons('Rocket', 3).length, 3);
});

test('NEVER A CONTROL, A FILLED ICON UNASKED, OR A BRAND THE WORDS DO NOT NAME', () => {
  for (const word of ['close', 'search', 'edit', 'trash', 'settings', 'menu']) {
    for (const name of suggestIcons(word, 12)) assert.ok(!CONTROL_GLYPHS.has(canonical(name.replace(/^tbf?-/u, ''))), `${name} for ${word}`);
  }
  assert.ok(suggestIcons('heart', 30).every((n) => !n.startsWith('tbf-')));
  assert.ok(suggestIcons('heart', 30, { filled: true }).some((n) => n.startsWith('tbf-')));
  assert.ok(suggestIcons('Podcast', 30).every((n) => !n.startsWith('tb-brand-')), 'a podcast is not one brand');
  assert.ok(suggestIcons('Discord bot', 30).includes('tb-brand-discord'));
  assert.ok(!suggestIcons('Discord bot', 30, { brands: false }).includes('tb-brand-discord'));
});

/* ── a host that fetches, then one that knows every name ──────────────────── */

test('A HOST THAT FETCHES draws a name it has not learnt as a glyph arriving, then knows it', async () => {
  assert.equal(libraryHas('cake'), false, 'a host that never said it fetches knows the bundle alone');
  assert.equal(glyphName('cake'), null);
  libraryLater();
  assert.equal(libraryHas('cake'), null);
  assert.equal(glyphName('cake'), 'cake', 'a name not yet answered is a glyph arriving');
  assert.equal(libraryHas('Cake'), false, 'never a name with a capital');
  await loadLibrary(['cake', 'tb-paw', 'tbf-heart', 'qqkoala']);
  assert.equal(libraryHas('cake'), true);
  assert.equal(libraryHas('qqkoala'), false);
  assert.equal(glyphName('qqkoala'), null);
  /* EACH NAME DRAWS ITS OWN ICON, the drawing found by its place: Lucide's cake, Tabler's paw and its filled heart. */
  assert.match(libraryPath('cake') ?? '', /^M20 21v-8a2 2 0 0 0-2-2H6/u);
  assert.match(libraryPath('tb-paw') ?? '', /^M14\.7 13\.5c-1\.1 -2/u);
  assert.match(libraryPath('tbf-heart') ?? '', /^M6\.979 3\.074a6 6 0 0 1 4\.988 1\.425/u);
});

test('A HOST THAT KNOWS EVERY NAME: the library name wins over a word, and a word nothing draws is a letter', () => {
  learnWholeLibrary(FETCHED);
  assert.equal(markOf('cake', 'Oxbow.gg'), 'cake');
  assert.equal(markOf('Cake', 'Oxbow.gg'), 'cake');
  assert.equal(markOf('tb-paw', 'Oxbow.gg'), 'tb-paw');
  assert.equal(markOf('koala', 'Oxbow.gg'), 'O');
  assert.equal(markOf('tb-x', 'Oxbow.gg'), 'O', "Tabler's cross is Lucide's, and a control");
  assert.equal(isMark('tb-pencil'), true, 'a Tabler drawing named for a control is still a picture the record takes');
});

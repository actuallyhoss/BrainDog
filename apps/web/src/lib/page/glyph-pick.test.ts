/**
 * The picker's reading of the set and the library, and the kernel's copy of the names held to the renderer's, so the
 * install and the drawer cannot drift: an icon the picker offers is one the kernel installs.
 *
 * THE KERNEL'S LEAF IS READ BY ITS ADDRESS, as `marks-unknown.test.ts` reads the renderer's: the kernel's package entry
 * does not export it, and the app's own code never imports it (`glyphListsAgree` takes the copy as an argument).
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { GLYPH_LIST, glyphFault } from '@braindog/kernel';
import { CATALOG } from 'braindog-render/glyphs/catalog';
import { GLYPH_NAMES, isMark } from 'braindog-render/glyphs/names';
import { learnWholeLibrary } from 'braindog-render/glyphs/library';
import {
  GLYPH_WORDS,
  ROW_HEIGHTS,
  glyphListsAgree,
  pickerCategories,
  pickerFind,
  pickerIcon,
  pickerNames,
  pickerRows,
  placeOf,
  recentRead,
  recentWith,
  rendererGlyphList,
  rowAt,
  stepRow,
} from './glyph-pick.ts';

/* THE PICKER TEACHES THE LIBRARY EVERY NAME IT HOLDS, as `GlyphPicker.svelte` does when it opens. */
learnWholeLibrary(pickerNames().filter((n) => !GLYPH_NAMES.has(n)));

test("the kernel's list is the renderer's names, the library's and the aliases, word for word and in order", () => {
  assert.deepEqual([...GLYPH_LIST], [...rendererGlyphList()]);
  assert.equal(glyphListsAgree(GLYPH_LIST), true);
  assert.equal(glyphListsAgree([...GLYPH_LIST, 'rokcet']), false, 'a name the renderer does not draw');
  assert.equal(glyphListsAgree(GLYPH_LIST.slice(1)), false, 'a name the copy lost');
});

test('every icon of the catalog is offered once, under its category, and each installs', () => {
  const names = pickerNames();
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.length > 8500, `${names.length} icons`);
  for (const name of ['rocket', 'cake', 'tb-paw', 'tbf-heart', 'house']) assert.ok(names.includes(name), name);
  for (const name of names) {
    assert.match(name, /^[a-z][a-z0-9-]{0,31}$/u, `${name} fails the install's shape`);
    assert.equal(glyphFault(name), null, `${name} is refused`);
  }
  assert.ok(!names.includes('arrowUp'), 'a spelling with a capital is never offered');
  const categories = pickerCategories();
  assert.deepEqual(categories.map((c) => c.id), CATALOG.map(([id]) => id));
  assert.equal(categories.reduce((n, c) => n + c.names.length, 0), names.length);
  for (const c of categories) {
    assert.ok(c.label.length > 0 && c.label[0] === c.label[0]!.toUpperCase(), c.label);
    assert.doesNotMatch(c.label, /—/u, 'no em dash in a heading');
    assert.ok(names.includes(c.icon) || GLYPH_NAMES.has(c.icon), `${c.id} is drawn by ${c.icon}`);
  }
});

test('a mark is never offered a control, under any of its names', () => {
  const marks = pickerFind('', true);
  for (const control of ['x', 'pencil', 'trash-2', 'chevron-right', 'tb-x', 'tb-pencil']) {
    assert.ok(!marks.includes(control), control);
    assert.ok(pickerFind('', false).includes(control) || !pickerIcon(control), `${control} stays a tile's icon`);
  }
  for (const name of marks.slice(0, 400)) assert.equal(isMark(name), true, name);
  assert.ok(pickerCategories(true).every((c) => c.names.every((n) => !pickerIcon(n)!.control)));
});

test('a word finds by name first, then an alias, then a tag', () => {
  assert.equal(pickerFind('cake')[0], 'cake');
  assert.equal(pickerFind('Rocket ')[0], 'rocket', 'case and spaces do not matter');
  assert.ok(pickerFind('invoice').includes('receipt-text'), 'an alias finds its glyph');
  assert.ok(pickerFind('home').slice(0, 3).includes('house'), "the shell's name finds the glyph it stands for");
  assert.ok(pickerFind('birthday').includes('cake'), 'a tag finds it');
  assert.ok(pickerFind('trending up').includes('trending-up'), 'a space reads as a dash');
  assert.ok(pickerFind('paw').includes('tb-paw'));
  assert.deepEqual(pickerFind('qqqqzzzz'), [], 'a word no icon holds finds nothing');
  const dog = pickerFind('dog');
  assert.ok(dog.indexOf('dog') < dog.indexOf('tb-dog'), "Lucide's drawing before Tabler's");
  assert.ok(dog.indexOf('tb-dog') < (dog.indexOf('tbf-dog') === -1 ? Infinity : dog.indexOf('tbf-dog')), 'the outline before the filled');
});

test('the grid lays each section out in rows, and the arrow keys walk them', () => {
  const sections = [
    { id: 'a', label: 'A', icon: 'cake', names: ['cake', 'rocket', 'house', 'dog', 'cat'] },
    { id: 'b', label: 'B', icon: 'dog', names: ['tb-paw', 'tbf-heart'] },
  ];
  const { rows, order, height } = pickerRows(sections, 2);
  assert.deepEqual(rows.map((r) => r.kind), ['head', 'icons', 'icons', 'icons', 'head', 'icons']);
  assert.deepEqual(order, ['cake', 'rocket', 'house', 'dog', 'cat', 'tb-paw', 'tbf-heart']);
  assert.equal(height, ROW_HEIGHTS.head * 2 + ROW_HEIGHTS.icons * 4);
  assert.equal(rowAt(rows, 0), 0);
  assert.equal(rowAt(rows, ROW_HEIGHTS.head + 1), 1);
  assert.equal(rowAt(rows, height + 500), rows.length - 1);
  assert.deepEqual(placeOf(rows, 3), { row: 2, col: 1 });
  assert.equal(stepRow(rows, 1, 1), 3, 'down a row, same column');
  assert.equal(stepRow(rows, 3, 1), 4, 'to the last of a shorter row');
  assert.equal(stepRow(rows, 4, 1), 5, 'across a heading into the next section');
  assert.equal(stepRow(rows, 5, -1), 4);
  assert.equal(stepRow(rows, 0, -1), 0, 'the top row stays');
});

test('recent picks are kept newest first, the catalog\'s only, and a bad keep is none', () => {
  assert.deepEqual(recentRead(JSON.stringify(['cake', 'not-an-icon-qq', 'tb-paw'])), ['cake', 'tb-paw']);
  assert.deepEqual(recentRead('{nope'), []);
  assert.deepEqual(recentRead(null), []);
  assert.deepEqual(recentWith(['cake', 'tb-paw'], 'tb-paw'), ['tb-paw', 'cake']);
  assert.equal(recentWith(Array.from({ length: 40 }, (_, i) => `x${i}`), 'cake').length, 16);
});

test('the words have no em dash', () => {
  for (const said of [GLYPH_WORDS.find, GLYPH_WORDS.nothing('cake'), GLYPH_WORDS.count(9000), GLYPH_WORDS.suggested, GLYPH_WORDS.recent])
    assert.ok(!said.includes('—'), said);
  assert.equal(GLYPH_WORDS.count(1), '1 icon');
  assert.equal(GLYPH_WORDS.count(9034), '9,034 icons');
});

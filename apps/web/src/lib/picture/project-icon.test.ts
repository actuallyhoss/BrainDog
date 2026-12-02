/**
 * A project is drawn by its icon, not by a picture it holds (his word of 2 December): `pictureOfRow` and `pictureNow`
 * draw a project's picture only where its mark is a letter; a person's and an organisation's are drawn as before. A
 * picture chosen for a project takes its icon off, and an icon chosen takes its picture off.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import '../record/fixtures/fill.ts';
import { REGISTERS } from '../record/held.ts';
import { drawsGlyph, glyphOf, pictureHeldBy, pictureOfRow, projectList } from './picture.ts';
import { glyphPatch, picturePatch } from './picture-patch.ts';
import { holdPicture, pictureNow } from './pictures.svelte.ts';
import { learnLibrary, libraryLater } from 'braindog-render/glyphs/library';

const SHA = 'a'.repeat(64);
const FILE = { sha256: SHA, mime: 'image/png', bytes: 10, name: 'picture.png' };

/* A LIST OF PEOPLE THAT KEEPS A FACE, beside the sample's projects. */
REGISTERS.folk = {
  id: 'folk',
  name: 'Folk',
  title: 'name',
  meets: {},
  identity: { mark: 'mark', picture: 'picture' },
  fields: [
    { id: 'name', type: 'text' },
    { id: 'mark', type: 'text' },
    { id: 'picture', type: 'file' },
  ],
} as never;

test('THE PROJECTS ARE things AND THE LIST RUNS ARE PLACED IN', () => {
  assert.equal(projectList('things'), true);
  assert.equal(projectList('folk'), false);
  assert.equal(projectList('nothing-here'), false);
});

test('A MARK DRAWS A GLYPH WHEN IT NAMES ONE, the bundle\'s or the library\'s', () => {
  assert.equal(drawsGlyph('rocket'), true);
  assert.equal(glyphOf('Rocket'), 'rocket');
  assert.equal(drawsGlyph('K'), false);
  assert.equal(drawsGlyph(''), false);
  assert.equal(drawsGlyph(null), false);
  assert.equal(drawsGlyph('x'), false, 'a control is never a mark');
});

test('A PROJECT WEARING AN ICON IS NOT DRAWN BY ITS PICTURE; one wearing a letter is, and a person always is', () => {
  const picture = REGISTERS.things?.identity?.picture;
  assert.equal(typeof picture, 'string', 'the sample projects keep a picture');
  if (typeof picture !== 'string') return;
  assert.equal(pictureOfRow('things', { name: 'Kiln', mark: 'rocket', [picture]: FILE }), null);
  assert.equal(pictureHeldBy('things', { name: 'Kiln', mark: 'rocket', [picture]: FILE }), SHA, 'still held');
  assert.equal(pictureOfRow('things', { name: 'Kiln', mark: 'K', [picture]: FILE }), SHA);
  assert.equal(pictureOfRow('things', { name: 'Kiln', [picture]: FILE }), SHA);
  assert.equal(pictureOfRow('folk', { name: 'Wren', mark: 'rocket', picture: FILE }), SHA, 'a face stays');
});

test('pictureNow, HANDED THE MARK, DRAWS THE ICON; what this tab just wrote comes first', () => {
  assert.equal(pictureNow('things#7', SHA, 'rocket'), null);
  assert.equal(pictureNow('things#7', SHA, 'K'), SHA);
  assert.equal(pictureNow('things#7', SHA), SHA, 'a drawer that hands no mark draws as before');
  assert.equal(pictureNow('folk#2', SHA, 'rocket'), SHA);
  holdPicture('things#8', SHA);
  assert.equal(pictureNow('things#8', null, 'rocket'), SHA, 'a picture just chosen is drawn at once');
});

test('A PICTURE CHOSEN FOR A PROJECT TAKES ITS ICON OFF; AN ICON CHOSEN TAKES ITS PICTURE OFF', () => {
  const things = REGISTERS.things;
  assert.ok(things?.identity?.picture && things.identity.mark, 'the sample projects keep a picture and a mark');
  const { picture, mark } = things!.identity as { picture: string; mark: string };
  assert.deepEqual(picturePatch('things', FILE as never), { [picture]: FILE, [mark]: null });
  assert.deepEqual(picturePatch('things', null), { [picture]: null }, 'taking a picture off leaves the icon');
  assert.deepEqual(picturePatch('folk', FILE as never), { picture: FILE }, 'a face keeps its mark');
  const target = { register: 'things', seq: 3, name: 'Kiln', round: false, picture: null, mark: 'K' };
  assert.deepEqual(glyphPatch(target, 'rocket'), { [mark]: 'rocket', [picture]: null }, 'a logo nobody saw goes too');
  assert.deepEqual(glyphPatch({ ...target, register: 'folk' }, 'rocket'), { mark: 'rocket' });
});

test('A MARK STILL ARRIVING KEEPS THE PICTURE WITH THE ROW, and the drawer, which hears the library, decides', () => {
  const picture = REGISTERS.things?.identity?.picture as string;
  libraryLater();
  const row = { name: 'Kiln', mark: 'tb-kiln-x', [picture]: FILE };
  assert.equal(pictureOfRow('things', row), SHA, 'not known to be an icon yet, so the row keeps its picture');
  assert.equal(pictureNow('things#9', SHA, 'tb-kiln-x'), null, 'drawn as the icon arriving');
  learnLibrary([['tb-kiln-x', false]]);
  assert.equal(pictureNow('things#9', SHA, 'tb-kiln-x'), SHA, 'no such icon: the picture comes back');
  learnLibrary([['tb-kiln-y', true]]);
  assert.equal(pictureOfRow('things', { ...row, mark: 'tb-kiln-y' }), null, 'known to be one: the icon');
});

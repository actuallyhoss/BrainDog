/** One project, one pin: every form a pin was kept in points at its project, and a pin is kept in one form only. */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { slugify } from '@braindog/kernel';

import { pinAddress, pinHref, pinSlug, pinTargets, pinnedKeys, pinsAt, pinsWith, slugOfName, tidyPins, type PinProject } from './pin-match.ts';

/* MADE-UP PROJECTS: one the record lists a named page for, two it opens by the row, and two that share a name. */
const kiln: PinProject = { key: 'things#2', href: '/p/kiln', name: 'Kiln' };
const glaze: PinProject = { key: 'things#5', href: '/p/things%235', name: 'Glaze shop' };
const clay: PinProject = { key: 'things#8', href: '/p/things%238', name: 'Clay.co' };
const tideA: PinProject = { key: 'things#11', href: '/p/things%2311', name: 'Tidewater' };
const tideB: PinProject = { key: 'things#12', href: '/p/things%2312', name: 'tidewater' };
const all = [kiln, glaze, clay, tideA, tideB];

test('a name makes the page the record makes of it, by the record’s own rule', () => {
  for (const name of ['Kiln', 'Glaze shop', 'Clay.co', '  Tide--water!! ', 'iOS app 2', 'Café', '---', '']) assert.equal(slugOfName(name), slugify(name), name);
});

test('a pin’s address is read through its encoding, and a row’s screen as its spoken id', () => {
  assert.equal(pinSlug('/p/things%235'), 'things#5');
  assert.equal(pinSlug('/p/things#5'), 'things#5', 'kept unencoded, the # is the slug’s');
  assert.equal(pinSlug('/r/things/5'), 'things#5');
  assert.equal(pinSlug('/p/kiln'), 'kiln');
  assert.equal(pinSlug('/p/kiln?view=board'), 'kiln');
  assert.equal(pinSlug('/settings'), null);
  assert.equal(pinSlug('/p/'), null);
  assert.equal(pinSlug('/p/%E0%A4%A'), '%E0%A4%A', 'a broken encoding is read as it is');
});

test('a pin is kept at the row as a page, and a page’s address is encoded once', () => {
  assert.equal(pinAddress('things#5'), '/p/things%235');
  assert.equal(pinHref('things#5'), '/p/things%235', 'a slug from the address bar, decoded');
  assert.equal(pinHref('things%235'), '/p/things%235', 'and one still encoded');
  assert.equal(pinHref('/p/kiln'), '/p/kiln');
});

test('every form a pin was kept in points at its project', () => {
  const pins = ['/p/kiln', '/p/things%232', '/p/things#5', '/r/things/8', '/p/clay-co', '/p/glaze-shop'];
  assert.deepEqual(pinTargets(pins, all), ['things#2', 'things#2', 'things#5', 'things#8', 'things#8', 'things#5']);
  assert.deepEqual([...pinnedKeys(pins, all)].sort(), ['things#2', 'things#5', 'things#8']);
});

test('a pin under a name the project no longer has, or a name two share, points at none', () => {
  assert.deepEqual(pinTargets(['/p/old-name', '/p/tidewater'], all), [null, null]);
  assert.deepEqual(pinTargets(['/p/tidewater-12', '/p/tidewater-11'], all), ['things#12', 'things#11'], 'the address the record numbers for a shared name');
});

test('a page another project opens on now is that project’s, before any name', () => {
  const renamed: PinProject = { key: 'things#40', href: '/p/kiln-old', name: 'Kiln' };
  const was: PinProject = { key: 'things#41', href: '/p/kiln', name: 'Kiln works' };
  assert.deepEqual(pinTargets(['/p/kiln'], [renamed, was]), ['things#41']);
});

test('pinning keeps the project once at its address; unpinning takes every form of it', () => {
  const pins = ['/p/kiln', '/p/things#2', '/p/glaze-shop'];
  assert.deepEqual(pinsAt(kiln, pins, all), ['/p/kiln', '/p/things#2']);
  assert.deepEqual(pinsWith(pins, kiln, false, all), ['/p/glaze-shop']);
  assert.deepEqual(pinsWith(pins, clay, true, all), [...pins, '/p/things%238']);
  assert.deepEqual(pinsWith([], glaze, true), ['/p/things%235'], 'with no other project to tell it apart from');
  assert.deepEqual(pinsAt(glaze, ['/p/things%235']), ['/p/things%235']);
});

test('the kept pins are tidied once: one form a project, where it was first pinned, and the rest left as they are', () => {
  const pins = ['/p/kiln', '/p/old-name', '/p/things#5', '/p/things%232', '/r/things/8', '/p/things%235', '/p/old-name'];
  assert.deepEqual(tidyPins(pins, all), ['/p/things%232', '/p/old-name', '/p/things%235', '/p/things%238']);
  assert.equal(tidyPins(['/p/things%232', '/p/old-name'], all), null, 'already tidy: nothing to write');
  assert.equal(tidyPins([], all), null);
});

test('a pin kept under a name the project’s row had before points at it, and the tidy keeps it at its address', () => {
  const potter: PinProject = { ...glaze, was: ['Glaze', 'Old name'] };
  const projects = [kiln, potter, clay, tideA, tideB];
  assert.deepEqual(pinTargets(['/p/old-name', '/p/glaze', '/p/old-name-5'], projects), ['things#5', 'things#5', 'things#5']);
  assert.deepEqual(tidyPins(['/p/kiln', '/p/old-name'], projects), ['/p/things%232', '/p/things%235']);
  assert.deepEqual(pinsWith(['/p/old-name'], potter, false, projects), [], 'unpinned in that form too');
});

test('a name a project has now is never another’s by its past, and a former name two rows had is neither’s', () => {
  const renamed: PinProject = { key: 'things#20', href: '/p/things%2320', name: 'Furnace', was: ['Kiln'] };
  assert.deepEqual(pinTargets(['/p/kiln'], [kiln, renamed]), ['things#2']);
  const a: PinProject = { key: 'things#21', href: '/p/things%2321', name: 'North', was: ['Studio'] };
  const b: PinProject = { key: 'things#22', href: '/p/things%2322', name: 'South', was: ['Studio'] };
  assert.deepEqual(pinTargets(['/p/studio', '/p/studio-22'], [a, b]), [null, 'things#22']);
  assert.deepEqual(pinTargets(['/p/tidewater'], [{ ...tideA, was: ['Harbour'] }, tideB, { key: 'things#30', href: '/p/things%2330', name: 'Bay', was: ['Tidewater'] }]), [null], 'shared now, so no past name decides it');
});

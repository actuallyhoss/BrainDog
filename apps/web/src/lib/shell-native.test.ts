/** The shell door as the native apps hear it: the tab bar's places and the Mac's Toggle Sidebar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

/* THE NATIVE APP PUTS ITS SHELL ON THE WINDOW BEFORE ANY SCRIPT RUNS, so this one is there before `shell.ts` loads. */
const said: unknown[][] = [];
const heard = new Map<string, (arg?: string) => void>();
(globalThis as { __BRAINDOG_SHELL__?: unknown }).__BRAINDOG_SHELL__ = {
  kind: 'ios',
  places: (...args: unknown[]) => void said.push(args),
  on: (event: string, fn: (arg?: string) => void) => {
    heard.set(event, fn);
    return () => heard.delete(event);
  },
};
const { onShell, pinPlaces, shellPlaces } = await import('./shell.ts');

const today = { key: 'today', href: '/', label: 'Today', icon: 'today' };
const work = { key: 'work', href: '/?work', label: 'Work', icon: 'work', tone: 'needs' as const, count: 3 };
const agents = { key: 'section:Agents', href: '/p/agents', label: 'Agents', icon: 'session', tone: 'live' as const, count: 1 };
const more = { key: 'menu', href: '/?menu', label: 'More', icon: 'more' };

test('the tabs go to native with what each wears, More last, and every place for the Mac', () => {
  const money = { key: 'section:Money', href: '/p/money', label: 'Money', icon: 'money' };
  shellPlaces([today, work, agents, more], [today, work, agents, money]);
  assert.equal(said.length, 1);
  const [tabs, all] = said[0] as [unknown[], unknown[]];
  assert.deepEqual(tabs, [today, work, agents, more]);
  assert.deepEqual(all, [today, work, agents, money]);
});

test('the same places are not said twice, and a count that moves is said again', () => {
  shellPlaces([today, work, agents, more], [today, work, agents]);
  const before = said.length;
  shellPlaces([today, work, agents, more], [today, work, agents]);
  assert.equal(said.length, before);
  shellPlaces([today, { ...work, count: 4 }, agents, more], [today, work, agents]);
  assert.equal(said.length, before + 1);
  const [tabs] = said.at(-1) as [{ count?: number }[]];
  assert.equal(tabs[1]?.count, 4);
});

test('only what native reads rides along, and a count is a whole number from zero', () => {
  const extra = { ...work, count: -2.5, near: ['/?work', '/decide', 'https://elsewhere.example/'], exact: true } as typeof work;
  shellPlaces([today, extra], []);
  const [tabs] = said.at(-1) as [Record<string, unknown>[]];
  assert.deepEqual(tabs[1], { key: 'work', href: '/?work', label: 'Work', icon: 'work', near: ['/?work', '/decide'], tone: 'needs', count: 0 });
  assert.equal('count' in (tabs[0] ?? {}), false);
});

test("his pins go to native for the iPad's sidebar, and a pin that moves is said again", () => {
  const kiln = { key: 'pin:things#2', href: '/p/kiln', label: 'Kiln', icon: 'projects' };
  shellPlaces([today, work, agents, more], [today, work, agents], [kiln]);
  const [, , pins] = said.at(-1) as [unknown[], unknown[], unknown[]];
  assert.deepEqual(pins, [kiln]);
  const before = said.length;
  shellPlaces([today, work, agents, more], [today, work, agents], [kiln]);
  assert.equal(said.length, before);
  shellPlaces([today, work, agents, more], [today, work, agents], []);
  assert.equal(said.length, before + 1);
  /* NOT KNOWN YET IS SAID AS SUCH, never as none: the app keeps the pins it drew. */
  shellPlaces([today, work, agents, more], [today, work, agents], null);
  assert.equal((said.at(-1) as unknown[])[2], null);
});

test('a pin is named by the project it points at, in the order pinned, each once, and a pin at nothing is left out', () => {
  const projects = [
    { key: 'things#2', href: '/p/kiln', name: 'Kiln' },
    { key: 'things#5', href: '/p/things%235', name: 'Garden site' },
  ];
  const places = pinPlaces(['/p/things%235', '/p/kiln', '/r/things/2', '/p/nowhere'], projects);
  assert.deepEqual(
    places.map(({ key, href, label, icon }) => ({ key, href, label, icon })),
    [
      { key: 'pin:things#5', href: '/p/things%235', label: 'Garden site', icon: 'projects' },
      { key: 'pin:things#2', href: '/p/kiln', label: 'Kiln', icon: 'projects' },
    ],
  );
  assert.deepEqual(pinPlaces([], projects), []);
});

test('a pin says the mark the sidebar draws it with: its glyph, its letter and its colour, or its letter alone', () => {
  const projects = [
    { key: 'things#2', href: '/p/kiln', name: 'Kiln', mark: 'rocket', hue: 265 },
    { key: 'things#5', href: '/p/garden', name: 'garden site', mark: '', hue: null },
    { key: 'things#7', href: '/p/shed', name: 'Shed', mark: 'cube', hue: 185 },
  ];
  const [kiln, garden, shed] = pinPlaces(['/p/kiln', '/p/garden', '/p/shed'], projects);
  assert.deepEqual(kiln, { key: 'pin:things#2', href: '/p/kiln', label: 'Kiln', icon: 'projects', glyph: 'rocket', letter: 'K', slot: 'blue' });
  assert.deepEqual(garden, { key: 'pin:things#5', href: '/p/garden', label: 'garden site', icon: 'projects', letter: 'G', slot: 'slate' });
  /* A NAME THE SET KNOWS BY ANOTHER is said as the set names it, the one native holds. */
  assert.equal(shed?.glyph, 'box');
  assert.equal(shed?.slot, 'teal');
  /* ONLY WHAT NATIVE READS RIDES ALONG: one letter, a glyph's name, a slot's. */
  shellPlaces([today, work], [today, work], [{ ...kiln!, letter: 'Kx', glyph: '<svg>', slot: 'Blue!' }]);
  const [, , pins] = said.at(-1) as [unknown, unknown, Record<string, unknown>[]];
  assert.equal(pins[0]?.letter, 'K');
  assert.equal(pins[0]?.glyph, undefined);
  assert.equal(pins[0]?.slot, undefined);
});

test("the Mac's Toggle Sidebar is heard as `side`", () => {
  let folded = 0;
  const stop = onShell('side', () => void (folded += 1));
  heard.get('side')?.();
  assert.equal(folded, 1);
  stop();
  assert.equal(heard.has('side'), false);
});

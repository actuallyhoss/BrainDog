#!/usr/bin/env node
/**
 * Builds the glyph library: every Lucide icon and every Tabler icon, as data this repository keeps.
 *
 *   node packages/render/scripts/glyph-library.mjs \
 *     --lucide <unpacked lucide-static> --lucide-categories <lucide.dev/api/categories as a file> \
 *     --tabler <unpacked @tabler/icons>
 *
 * COPIED IN, NEVER DEPENDED ON, as `core.ts` and `set.ts` were: `npm pack lucide-static` and `npm pack @tabler/icons`
 * into a scratch folder, and Lucide's categories saved from https://lucide.dev/api/categories. Nothing here is a
 * dependency and `pnpm-lock.yaml` does not change. To take newer sets, unpack them and run this again; the tests in
 * `src/glyphs/library.test.ts` say whether what it wrote still holds.
 *
 * WHAT IT WRITES, every file headed GENERATED but the one JSON file, which holds no comment:
 *   - `src/glyphs/library/catalog.json`: every icon's name by category, in the order the picker shows them, with each
 *     category's id and heading; `catalog.ts` beside it reads it, typed.
 *   - `src/glyphs/library/words.ts`: each icon's search words (its tags), a line per icon in the catalog's order.
 *   - `src/glyphs/library/shards/<n>.ts`: the drawings, a few dozen to a file, in the catalog's order and with no name.
 *   - `src/glyphs/library/dirs/<key>.ts`: each name once, with its place among the drawings.
 *   - `src/glyphs/library/table.ts`: where each shard's run of places starts, and the dynamic imports that fetch one
 *     file at a time.
 *   - `packages/kernel/src/glyph-library.ts`: the names alone, the kernel's copy, since the kernel imports no renderer.
 *
 * THE NAMES ARE THE SETS' DATA, AND ARE WRITTEN AS DATA. Lucide's and Tabler's names (`bot-message-square`) and
 * categories (`People`) are whatever their authors called them, so they are never a key or a value in code that
 * looks like it branches on one: the catalog is a JSON file, a directory holds its names in one string, and a shard
 * holds drawings alone, each found by its place. That also keeps every name out of the shards, where it was written a
 * second time for nothing.
 *
 * WHAT CHANGES ON THE WAY IN, and nothing else does:
 *   - Each icon becomes ONE `d` string in the 24 box, the way `core.ts` stores Lucide's: circles, ellipses, rects, lines,
 *     polylines and polygons rewritten as the same shapes in path commands, and an element that opened with a relative
 *     `m` opening with `M`, its later pairs kept relative.
 *   - Lucide's filled dot (a circle of radius half a unit with `fill`) becomes a zero-length stroke, as `core.ts` draws
 *     `tag`'s; a filled circle of radius 1 stays a circle, which the stroke closes into the same disc. A Tabler outline
 *     icon's small filled parts stay as their outlines, which the stroke fills.
 *   - Tabler names take `tb-` (outline) and `tbf-` (filled), so a Tabler drawing never shadows a Lucide one of the same
 *     name. A Tabler outline icon whose drawing is TRULY Lucide's (the same segments, in any order and direction) is
 *     left out: its Lucide name draws it. A name longer than 32 characters, prefix included, is left out, because an
 *     `icon:` is at most 32 (`declare.ts`).
 */

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const RENDER = join(HERE, '..');
const GLYPHS = join(RENDER, 'src', 'glyphs');
const OUT = join(GLYPHS, 'library');
const KERNEL = join(RENDER, '..', 'kernel', 'src', 'glyph-library.ts');

/** What a shard holds at most: small enough that a screen of the picker or a sidebar of marks fetches little it does
    not draw, and large enough that a screen is a handful of requests. About 3 KB a shard once brotli has it. */
const SHARD_BYTES = 12_000;
const SHARD_MOST = 64;
/** The longest name an `icon:` may be (`declare.ts` GLYPH). */
const LONGEST = 32;

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  if (at < 0 || !process.argv[at + 1]) throw new Error(`--${name} <path> is needed`);
  return process.argv[at + 1];
};
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));

const LUCIDE = arg('lucide');
const TABLER = arg('tabler');
const lucideNodes = json(join(LUCIDE, 'icon-nodes.json'));
const lucideTags = json(join(LUCIDE, 'tags.json'));
const lucideCats = json(arg('lucide-categories'));
const lucideVersion = json(join(LUCIDE, 'package.json')).version;
const tablerMeta = json(join(TABLER, 'icons.json'));
const tablerOutline = json(join(TABLER, 'tabler-nodes-outline.json'));
const tablerFilled = json(join(TABLER, 'tabler-nodes-filled.json'));
const tablerVersion = json(join(TABLER, 'package.json')).version;

/* ── paths ─────────────────────────────────────────────────────────────── */

const ARITY = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** A path read into commands, each with its numbers and where it ends in the text. Arc flags are read a character at
    a time, since `a1 1 0 011 1` is legal and a number regex reads `011` as eleven. */
function parse(d) {
  const out = [];
  let i = 0;
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++;
  };
  const number = () => {
    skip();
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(d.slice(i));
    if (!m) throw new Error(`expected a number at ${i} in "${d}"`);
    i += m[0].length;
    return Number(m[0]);
  };
  const flag = () => {
    skip();
    const c = d[i];
    if (c !== '0' && c !== '1') throw new Error(`expected an arc flag at ${i} in "${d}"`);
    i++;
    return Number(c);
  };
  skip();
  while (i < d.length) {
    const cmd = d[i];
    const arity = ARITY[cmd.toLowerCase()];
    if (arity === undefined) throw new Error(`unknown command "${cmd}" at ${i} in "${d}"`);
    i++;
    if (arity === 0) {
      out.push({ cmd, args: [], end: i });
      skip();
      continue;
    }
    const args = [];
    do {
      for (let k = 0; k < arity; k++) args.push(cmd.toLowerCase() === 'a' && (k === 3 || k === 4) ? flag() : number());
      skip();
    } while (i < d.length && /[-+.\d]/.test(d[i]));
    out.push({ cmd, args, end: i });
  }
  return out;
}

const num = (v) => {
  const r = Math.round(v * 1000) / 1000;
  return String(r === 0 ? 0 : r);
};

/** A path that may follow another: one that opened with a relative `m` opens with `M`, its later pairs as `l`. */
function absoluteStart(d) {
  const t = d.trim();
  if (t[0] !== 'm') return t;
  const [first] = parse(t);
  const [x, y, ...rest] = first.args;
  return `M${num(x)} ${num(y)}${rest.length ? `l${rest.map(num).join(' ')}` : ''}${t.slice(first.end).trimStart() ? ` ${t.slice(first.end).trim()}` : ''}`.replace(/ ([a-zA-Z])/gu, '$1');
}

const circle = (cx, cy, rx, ry) => {
  const half = (dx) => `a${num(rx)} ${num(ry)} 0 1 0 ${num(dx)} 0`;
  return `M${num(cx - rx)} ${num(cy)}${half(2 * rx)}${half(-2 * rx)}`;
};

function rect(a) {
  const x = Number(a.x ?? 0);
  const y = Number(a.y ?? 0);
  const w = Number(a.width);
  const h = Number(a.height);
  let rx = a.rx === undefined ? undefined : Number(a.rx);
  let ry = a.ry === undefined ? undefined : Number(a.ry);
  rx ??= ry ?? 0;
  ry ??= rx;
  rx = Math.min(rx, w / 2);
  ry = Math.min(ry, h / 2);
  if (rx === 0 || ry === 0) return `M${num(x)} ${num(y)}h${num(w)}v${num(h)}h${num(-w)}z`;
  const arc = (dx, dy) => `a${num(rx)} ${num(ry)} 0 0 1 ${num(dx)} ${num(dy)}`;
  return (
    `M${num(x + rx)} ${num(y)}h${num(w - 2 * rx)}${arc(rx, ry)}v${num(h - 2 * ry)}${arc(-rx, ry)}` +
    `h${num(2 * rx - w)}${arc(-rx, -ry)}v${num(2 * ry - h)}${arc(rx, -ry)}z`
  );
}

const points = (s) => s.trim().split(/[\s,]+/u).map(Number);

/** One element of an icon as path commands. */
function element([tag, a]) {
  switch (tag) {
    case 'path':
      return absoluteStart(a.d);
    case 'circle': {
      const [cx, cy, r] = [Number(a.cx), Number(a.cy), Number(a.r)];
      /* LUCIDE'S FILLED DOT, the zero-length stroke `core.ts` draws `tag`'s with. */
      if (a.fill && a.fill !== 'none' && r <= 0.5) return `M${num(cx)} ${num(cy)}h.01`;
      return circle(cx, cy, r, r);
    }
    case 'ellipse':
      return circle(Number(a.cx), Number(a.cy), Number(a.rx), Number(a.ry));
    case 'rect':
      return rect(a);
    case 'line':
      return `M${num(Number(a.x1))} ${num(Number(a.y1))}L${num(Number(a.x2))} ${num(Number(a.y2))}`;
    case 'polyline':
    case 'polygon': {
      const p = points(a.points);
      const rest = [];
      for (let k = 2; k < p.length; k += 2) rest.push(`${num(p[k])} ${num(p[k + 1])}`);
      return `M${num(p[0])} ${num(p[1])}L${rest.join(' ')}${tag === 'polygon' ? 'z' : ''}`;
    }
    default:
      throw new Error(`no way to draw <${tag}>`);
  }
}

/** An icon's elements as one `d`. An element that only boxes the icon (Tabler's old invisible `M0 0h24v24H0z`) is dropped. */
const oneD = (nodes) =>
  nodes
    .filter(([tag, a]) => !(tag === 'path' && a.stroke === 'none' && (a.fill === 'none' || a.fill === undefined)))
    .map(element)
    .join('');

/* ── the same drawing, in any order and direction ─────────────────────── */

const r2 = (v) => {
  const r = Math.round(v * 100) / 100;
  return r === 0 ? 0 : r;
};

/** Every segment a path draws, absolute and in a direction of its own choosing, for comparing two drawings. */
function segments(d) {
  const out = [];
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cx = null;
  let cy = null;
  let qx = null;
  let qy = null;
  const line = (x1, y1) => {
    if (r2(x) !== r2(x1) || r2(y) !== r2(y1)) out.push(['L', [r2(x), r2(y), r2(x1), r2(y1)]]);
    else out.push(['D', [r2(x), r2(y)]]);
  };
  for (const { cmd, args } of parse(d)) {
    const c = cmd.toLowerCase();
    const rel = cmd === c;
    const n = ARITY[c];
    for (let k = 0; k < (n === 0 ? 1 : args.length / n); k++) {
      const a = args.slice(k * n, k * n + n);
      const ox = rel ? x : 0;
      const oy = rel ? y : 0;
      let curve = null;
      let quad = null;
      if (c === 'z') {
        if (r2(x) !== r2(sx) || r2(y) !== r2(sy)) line(sx, sy);
        x = sx;
        y = sy;
      } else if (c === 'm') {
        if (k === 0) {
          x = ox + a[0];
          y = oy + a[1];
          sx = x;
          sy = y;
        } else {
          line(ox + a[0], oy + a[1]);
          x = ox + a[0];
          y = oy + a[1];
        }
      } else if (c === 'l' || c === 'h' || c === 'v') {
        const nx = c === 'v' ? x : ox + a[0];
        const ny = c === 'h' ? y : c === 'v' ? oy + a[0] : oy + a[1];
        line(nx, ny);
        x = nx;
        y = ny;
      } else if (c === 'c' || c === 's') {
        const [c1x, c1y] = c === 'c' ? [ox + a[0], oy + a[1]] : cx === null ? [x, y] : [2 * x - cx, 2 * y - cy];
        const rest = c === 'c' ? a.slice(2) : a;
        const [c2x, c2y, ex, ey] = [ox + rest[0], oy + rest[1], ox + rest[2], oy + rest[3]];
        out.push(['C', [x, y, c1x, c1y, c2x, c2y, ex, ey].map(r2)]);
        curve = [c2x, c2y];
        x = ex;
        y = ey;
      } else if (c === 'q' || c === 't') {
        const [q1x, q1y] = c === 'q' ? [ox + a[0], oy + a[1]] : qx === null ? [x, y] : [2 * x - qx, 2 * y - qy];
        const [ex, ey] = c === 'q' ? [ox + a[2], oy + a[3]] : [ox + a[0], oy + a[1]];
        out.push(['Q', [x, y, q1x, q1y, ex, ey].map(r2)]);
        quad = [q1x, q1y];
        x = ex;
        y = ey;
      } else if (c === 'a') {
        const [ex, ey] = [ox + a[5], oy + a[6]];
        out.push(['A', [r2(x), r2(y), r2(a[0]), r2(a[1]), r2(a[2]), a[3], a[4], r2(ex), r2(ey)]]);
        x = ex;
        y = ey;
      }
      [cx, cy] = curve ?? [null, null];
      [qx, qy] = quad ?? [null, null];
    }
  }
  return out.map(([kind, v]) => {
    const flip = kind === 'L' ? [v[2], v[3], v[0], v[1]]
      : kind === 'C' ? [v[6], v[7], v[4], v[5], v[2], v[3], v[0], v[1]]
      : kind === 'Q' ? [v[4], v[5], v[2], v[3], v[0], v[1]]
      : kind === 'A' ? [v[7], v[8], v[2], v[3], v[4], v[5], 1 - v[6], v[0], v[1]]
      : v;
    const a = `${kind}${v.join(',')}`;
    const b = `${kind}${flip.join(',')}`;
    return a < b ? a : b;
  });
}

const signature = (d) => segments(d).sort().join(' ');

/* ── categories ───────────────────────────────────────────────────────── */

/** The picker's categories, in the order it shows them: the things a project is likely to be first. */
const CATEGORIES = [
  ['development', 'Development'], ['ai', 'AI'], ['devices', 'Devices'], ['media', 'Media'], ['games', 'Games'],
  ['money', 'Money'], ['shopping', 'Shopping'], ['food', 'Food and drink'], ['home', 'Home'], ['buildings', 'Buildings'],
  ['transport', 'Transport'], ['travel', 'Travel'], ['maps', 'Maps'], ['nature', 'Nature'], ['animals', 'Animals'],
  ['weather', 'Weather'], ['sports', 'Sports'], ['health', 'Health'], ['science', 'Science'], ['education', 'Education'],
  ['people', 'People'], ['social', 'Social'], ['emoji', 'Faces'], ['communication', 'Messages'], ['files', 'Files'],
  ['charts', 'Charts'], ['time', 'Time'], ['tools', 'Tools'], ['security', 'Security'], ['design', 'Design'],
  ['photos', 'Photos'], ['text', 'Text'], ['letters', 'Letters and numbers'], ['math', 'Math'], ['shapes', 'Shapes'],
  ['interface', 'Interface'], ['arrows', 'Arrows'], ['brands', 'Brands'], ['filled', 'Filled'],
];
const KNOWN = new Set(CATEGORIES.map(([id]) => id));

/** Lucide's categories (lucide.dev), onto the picker's. */
const FROM_LUCIDE = {
  text: 'text', development: 'development', arrows: 'arrows', cursors: 'arrows', layout: 'interface', design: 'design',
  devices: 'devices', connectivity: 'devices', files: 'files', multimedia: 'media', gaming: 'games', social: 'social',
  account: 'people', people: 'people', accessibility: 'people', navigation: 'maps', 'letters-digits': 'letters',
  communication: 'communication', mail: 'communication', notifications: 'communication', 'food-beverage': 'food',
  travel: 'travel', math: 'math', photography: 'photos', home: 'home', transportation: 'transport', logistics: 'transport',
  time: 'time', finance: 'money', security: 'security', shapes: 'shapes', tools: 'tools', shopping: 'shopping',
  medical: 'health', science: 'science', charts: 'charts', weather: 'weather', sports: 'sports', buildings: 'buildings',
  emoji: 'emoji', education: 'education', nature: 'nature', sustainability: 'nature', animals: 'animals', ai: 'ai',
};

/** Tabler's categories onto the picker's. `System` is sorted by the icon's own name below. */
const FROM_TABLER = {
  Text: 'text', Development: 'development', Math: 'math', Devices: 'devices', Health: 'health', Nature: 'nature',
  Sport: 'sports', Design: 'design', Communication: 'communication', Vehicles: 'transport', Map: 'maps', Media: 'media',
  Letters: 'letters', Symbols: 'shapes', Photography: 'photos', Food: 'food', Games: 'games', Document: 'files',
  Buildings: 'buildings', Arrows: 'arrows', Badges: 'shapes', 'E-commerce': 'shopping', Animals: 'animals',
  Computers: 'devices', Laundry: 'home', Extensions: 'files', Shapes: 'shapes', Numbers: 'letters', Brand: 'brands',
  Charts: 'charts', Electrical: 'tools', Weather: 'weather', Database: 'development', Currencies: 'money', Gender: 'people',
  'Version control': 'development', Gestures: 'people', Logic: 'math', Mood: 'emoji', Zodiac: 'nature',
};

/** A Tabler `System` icon by the first word of its name, where Lucide draws no icon of that name. */
const SYSTEM_WORDS = {
  clock: 'time', calendar: 'time', time: 'time', alarm: 'time', hourglass: 'time', history: 'time', hours: 'time',
  lock: 'security', shield: 'security', password: 'security', fingerprint: 'security', id: 'security', forbid: 'security',
  user: 'people', users: 'people', friends: 'people', face: 'people', vip: 'people',
  bell: 'communication', notification: 'communication', inbox: 'communication',
  pointer: 'arrows', star: 'social', cloud: 'development', library: 'education', scale: 'tools', barcode: 'shopping',
  ad: 'media', luggage: 'travel', lifebuoy: 'tools', ladder: 'tools', gauge: 'charts', meter: 'charts', graph: 'charts',
  analyze: 'charts', square: 'shapes', cube: 'shapes', blob: 'shapes', wave: 'shapes', flag: 'maps', pin: 'maps',
};

function lucideCategory(name) {
  for (const c of lucideCats[name] ?? []) if (FROM_LUCIDE[c]) return FROM_LUCIDE[c];
  return 'interface';
}

function tablerCategory(name, meta) {
  if (meta.category && meta.category !== 'System' && FROM_TABLER[meta.category]) return FROM_TABLER[meta.category];
  if (lucideNodes[name]) return lucideCategory(name);
  return SYSTEM_WORDS[name.split('-')[0]] ?? 'interface';
}

/* ── words ─────────────────────────────────────────────────────────────── */

/** Words that find nothing a reader means: the filler of a tag and the words every variant of an icon repeats. */
const QUIET = new Set([
  'and', 'the', 'for', 'with', 'of', 'to', 'in', 'on', 'or', 'an', 'it', 'is', 'by', 'at', 'as', 'be', 'up', 'no',
  'icon', 'icons', 'symbol', 'sign', 'shape', 'outline', 'line', 'variant', 'alternative', 'alt', 'logo', 'brand',
  'disabled', 'inactive', 'unavailable', 'enabled', 'active', 'filled', 'solid', 'character', 'alphabet', 'typography',
  'uppercase', 'lowercase', 'initial', 'digit', 'numeral', 'direction',
]);
/** The most words an icon keeps: its tags come most telling first. */
const MOST_WORDS = 10;

/** The search words of an icon: its tags, split into words, lower case, none its own name already says. */
function wordsOf(name, tags) {
  const own = new Set(name.replace(/^tbf?-/u, '').split('-'));
  const out = [];
  for (const tag of tags) {
    for (const w of String(tag).toLowerCase().split(/[^a-z0-9]+/u)) {
      if (w.length < 2 || own.has(w) || QUIET.has(w) || out.includes(w)) continue;
      out.push(w);
    }
  }
  return out.slice(0, MOST_WORDS);
}

/* ── the sets ──────────────────────────────────────────────────────────── */

/** The names `core.ts` and `set.ts` draw, which the bundle carries and no shard repeats. */
const bundled = new Map();
for (const file of ['core.ts', 'set.ts']) {
  const src = readFileSync(join(GLYPHS, file), 'utf8');
  for (const m of src.matchAll(/^ {2}'([a-z0-9-]+)': '([^']+)'/gmu)) bundled.set(m[1], m[2]);
}
/** And the app's own names (`APP` in `names.ts`), which `GLYPH_NAMES` holds with them: a name the app draws is never
    fetched, whatever Lucide draws under it. */
const named = new Set(bundled.keys());
{
  const src = readFileSync(join(GLYPHS, 'names.ts'), 'utf8');
  const app = /const APP = \[([\s\S]*?)\] as const;/u.exec(src);
  if (!app) throw new Error('names.ts holds no APP list');
  for (const m of app[1].replace(/\/\*[\s\S]*?\*\//gu, '').matchAll(/'([A-Za-z0-9-]+)'/gu)) named.add(m[1]);
}

/** Lucide's drawing now of a name it has since renamed, found by the SVG it still ships under the old name. */
const svgBodies = new Map();
const svgBody = (name) => {
  if (!svgBodies.has(name)) {
    let body = null;
    try {
      body = readFileSync(join(LUCIDE, 'icons', `${name}.svg`), 'utf8').replace(/class="[^"]*"/u, '').replace(/<!--[^>]*-->/u, '');
    } catch {
      body = null;
    }
    svgBodies.set(name, body);
  }
  return svgBodies.get(name);
};
const lucideTwinOf = (old) => {
  const body = svgBody(old);
  if (body === null) return null;
  for (const name of Object.keys(lucideNodes)) if (svgBody(name) === body) return name;
  return null;
};

/** Every icon: its name, the set it is from, its drawing, its category and its words. */
const icons = [];
const lucideSigs = new Map();

for (const name of Object.keys(lucideNodes).sort()) {
  if (name.length > LONGEST) continue;
  const d = oneD(lucideNodes[name]);
  lucideSigs.set(signature(d), name);
  icons.push({ name, base: name, from: 0, d, category: lucideCategory(name), words: wordsOf(name, lucideTags[name] ?? []) });
}

/* A BUNDLED NAME LUCIDE HAS SINCE RENAMED (`trash-2`, `music`) is still drawn from the bundle under its own name, and
   browsed in the category of the drawing that replaced it. */
for (const name of bundled.keys()) {
  if (lucideNodes[name]) continue;
  const twin = lucideTwinOf(name);
  icons.push({ name, base: name, from: 0, d: null, category: twin ? lucideCategory(twin) : 'interface', words: wordsOf(name, twin ? [twin, ...(lucideTags[twin] ?? [])] : []) });
}

const twinsSkipped = [];
for (const base of Object.keys(tablerOutline).sort()) {
  const name = `tb-${base}`;
  if (name.length > LONGEST) continue;
  const d = oneD(tablerOutline[base]);
  const same = lucideSigs.get(signature(d));
  if (same) {
    twinsSkipped.push(`${name} = ${same}`);
    continue;
  }
  const meta = tablerMeta[base] ?? {};
  icons.push({ name, base, from: 1, d, category: tablerCategory(base, meta), words: wordsOf(name, meta.tags ?? []) });
}

for (const base of Object.keys(tablerFilled).sort()) {
  const name = `tbf-${base}`;
  if (name.length > LONGEST) continue;
  const meta = tablerMeta[base] ?? {};
  /* NO WORDS OF ITS OWN: a filled icon is found by its outline twin's (`tb-<name>`), which the reader looks up. */
  icons.push({ name, base, from: 2, d: oneD(tablerFilled[base]), category: 'filled', words: tablerOutline[base] ? [] : wordsOf(name, meta.tags ?? []) });
}

for (const icon of icons) if (!KNOWN.has(icon.category)) throw new Error(`${icon.name} is in no category the picker shows (${icon.category})`);
const names = new Set();
for (const icon of icons) {
  if (names.has(icon.name)) throw new Error(`${icon.name} twice`);
  if (!/^[a-z][a-z0-9-]*$/u.test(icon.name)) throw new Error(`${icon.name} is no glyph name`);
  names.add(icon.name);
}

/* ── the order the picker shows them in ───────────────────────────────── */

/* BY CATEGORY, THEN BY NAME WITHOUT ITS PREFIX, Lucide's before Tabler's: `cake` and `tb-cake` side by side. */
const browse = CATEGORIES.map(([id, label]) => ({
  id,
  label,
  icons: icons.filter((i) => i.category === id).sort((a, b) => (a.base < b.base ? -1 : a.base > b.base ? 1 : a.from - b.from)),
})).filter((c) => c.icons.length > 0);
const ordered = browse.flatMap((c) => c.icons);

/* THE SHARDS: the picker's order, less what the bundle already draws, cut once a shard holds SHARD_BYTES of drawings or
   SHARD_MOST icons, whichever comes first, so a filled icon's long drawing makes its shard hold fewer. AN ICON'S PLACE is
   where it stands in that order, from 0: shard `n` holds the drawings of the places from `starts[n]` on, in order, and
   no name, since a directory says each name's place and so does the catalog's order (`indexCatalog`). */
const shardable = ordered.filter((i) => !named.has(i.name));
for (const i of shardable) if (i.d === null) throw new Error(`${i.name} has no drawing`);
const shards = [];
const starts = [];
let open = [];
let bytes = 0;
shardable.forEach((i, place) => {
  if (open.length === 0) starts.push(place);
  open.push(i);
  bytes += i.d.length;
  if (bytes >= SHARD_BYTES || open.length >= SHARD_MOST) {
    shards.push(open);
    open = [];
    bytes = 0;
  }
});
if (open.length) shards.push(open);

/* ── writing ─────────────────────────────────────────────────────────── */

const GENERATED = (what) =>
  `/**\n * GENERATED by \`packages/render/scripts/glyph-library.mjs\` from lucide-static ${lucideVersion} and @tabler/icons ${tablerVersion}.\n * Do not edit by hand: change the script and run it again.\n *\n * ${what}\n *\n * Drawings from Lucide, ISC License, and from Tabler Icons, MIT License; see \`packages/render/src/glyphs/NOTICE\`.\n */\n\n`;

const q = (s) => `'${s.replace(/\\/gu, '\\\\').replace(/'/gu, "\\'").replace(/\n/gu, '\\n')}'`;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'shards'), { recursive: true });
mkdirSync(join(OUT, 'dirs'), { recursive: true });

/* THE DIRECTORIES: each name's place, by the name's set and its first letter, or its first two where one letter holds
   more than DIR_MOST names (Tabler's `brand-` icons), so a page that draws one mark fetches a few hundred bytes to find
   it rather than the whole catalog. `dirOf` in `library-load.ts` finds a name's directory the same way: its two
   letters' key where there is one, else its one letter's. */
const DIR_MOST = 400;
const prefixOf = (name) => /^tbf?-/u.exec(name)?.[0] ?? '';
const keyOf = (name, letters) => prefixOf(name) + name.slice(prefixOf(name).length, prefixOf(name).length + letters);
const byLetter = new Map();
shardable.forEach((i, place) => {
  const key = keyOf(i.name, 1);
  if (!byLetter.has(key)) byLetter.set(key, []);
  byLetter.get(key).push([i.name, place]);
});
const dirs = new Map();
for (const [key, entries] of byLetter) {
  for (const [name, place] of entries) {
    const at = entries.length > DIR_MOST ? keyOf(name, 2) : key;
    if (!dirs.has(at)) dirs.set(at, []);
    dirs.get(at).push(`${name.slice(prefixOf(name).length)}:${place.toString(36)}`);
  }
}
const dirKeys = [...dirs.keys()].sort();

/* THE CATALOG, AS JSON: the versions, then a category a line, its id, its heading and its names in one string. */
writeFileSync(
  join(OUT, 'catalog.json'),
  `{\n  "from": ${JSON.stringify({ lucide: lucideVersion, tabler: tablerVersion })},\n  "categories": [\n` +
    browse.map((c) => `    ${JSON.stringify([c.id, c.label, c.icons.map((i) => i.name).join(' ')])}`).join(',\n') +
    `\n  ]\n}\n`,
);

writeFileSync(
  join(OUT, 'catalog.ts'),
  GENERATED(
    "The catalog, read from `catalog.json`: every icon the library names, by the picker's category and in the order it\n * shows them, Lucide's by their own names, Tabler's outline icons as `tb-<name>` and its filled ones as `tbf-<name>`.\n * The names of each category are one string, a space between, so the file stays small.",
  ) +
    `import CATALOG_FILE from './catalog.json' with { type: 'json' };\n\n` +
    `/** The sets this was built from. */\nexport const LIBRARY_FROM: Readonly<{ lucide: string; tabler: string }> = CATALOG_FILE.from;\n\n` +
    `/** Each category: its id, its heading, and its icons' names. */\n` +
    `export const CATALOG: readonly (readonly [id: string, label: string, names: string])[] = CATALOG_FILE.categories as [string, string, string][];\n`,
);

writeFileSync(
  join(OUT, 'words.ts'),
  GENERATED(
    "Each icon's search words, its tags as Lucide and Tabler give them, split into words: one line per icon, in the\n * catalog's order, so no name is written twice. A word its own name already says is left out.",
  ) + `export const WORDS = ${q(ordered.map((i) => i.words.join(' ')).join('\n'))};\n`,
);

shards.forEach((shard, n) => {
  writeFileSync(
    join(OUT, 'shards', `${n}.ts`),
    GENERATED(
      `Shard ${n}: the drawings of places ${starts[n]} to ${starts[n] + shard.length - 1}, in the catalog's order, one \`d\` each in the 24 box.\n * A drawing carries no name: its place says whose it is (\`library-load.ts\`).`,
    ) + `const SHARD: readonly string[] = [\n${shard.map((i) => `  ${q(i.d)},\n`).join('')}];\n\nexport default SHARD;\n`,
  );
});

for (const key of dirKeys) {
  writeFileSync(
    join(OUT, 'dirs', `${key}.ts`),
    GENERATED(
      `The directory of \`${key}\`: each name that starts so, without its set's prefix, and its place among the drawings\n * (base 36), which says the shard that draws it and where.`,
    ) + `export default ${q(dirs.get(key).sort().join(' '))};\n`,
  );
}

writeFileSync(
  join(OUT, 'table.ts'),
  GENERATED(
    'The shards and the directories, each a dynamic import, so a bundler makes each its own file named by its hash and a\n * page fetches only the ones it draws. Reached only through `../library-load.ts`, itself a dynamic import.',
  ) +
    `/** Where each shard's run of places starts: shard \`n\` draws the places from \`STARTS[n]\` up to the next one's. */\n` +
    `export const STARTS: readonly number[] = [${starts.join(', ')}];\n\n` +
    `/** Each shard's drawings in place order, and no name. */\n` +
    `export const SHARDS: readonly (() => Promise<{ default: readonly string[] }>)[] = [\n` +
    shards.map((_, n) => `  () => import('./shards/${n}.ts'),\n`).join('') +
    `];\n\n` +
    `/** Each directory by its key, the name's set and first letter or two (\`dirOf\` in \`library-load.ts\`). No key, no name. */\n` +
    `export const DIRS: Readonly<Record<string, () => Promise<{ default: string }>>> = {\n` +
    dirKeys.map((key) => `  ${q(key)}: () => import('./dirs/${key}.ts'),\n`).join('') +
    `};\n`,
);

/* THE KERNEL'S COPY: every library name, the sets in turn and each sorted, as `libraryNames` in the renderer says them. */
const bySet = (from) => icons.filter((i) => i.from === from && !named.has(i.name)).map((i) => i.name.replace(/^tbf?-/u, '')).sort();
writeFileSync(
  KERNEL,
  GENERATED(
    "The library's names and no drawing: THE KERNEL'S COPY of `packages/render/src/glyphs/library/catalog.json`, since the\n * kernel imports no renderer. `test/marks-unknown.test.ts` holds the two equal name for name. Lucide's names that\n * `core.ts` and `set.ts` already hold are in `marks.ts`'s own list and not repeated here.",
  ) +
    `/** Lucide's names, then Tabler's outline names without \`tb-\`, then its filled names without \`tbf-\`. */\n` +
    `const LUCIDE = ${q(bySet(0).join(' '))};\nconst TABLER = ${q(bySet(1).join(' '))};\nconst FILLED = ${q(bySet(2).join(' '))};\n\n` +
    `/** Every name the library adds to the bundled set: Lucide's, then \`tb-\` and \`tbf-\` Tabler's, each set sorted. */\n` +
    "export const LIBRARY_GLYPHS: readonly string[] = [\n  ...LUCIDE.split(' '),\n  ...TABLER.split(' ').map((n) => `tb-${n}`),\n  ...FILLED.split(' ').map((n) => `tbf-${n}`),\n];\n",
);

const sizes = shards.map((s) => s.reduce((n, i) => n + i.d.length + 6, 0));
console.log(
  `glyph library: ${icons.length} icons (${icons.filter((i) => i.from === 0).length} Lucide, ${icons.filter((i) => i.from === 1).length} Tabler outline, ` +
    `${icons.filter((i) => i.from === 2).length} Tabler filled), ${named.size} named by the bundle and the app, ${shards.length} shards ` +
    `(${Math.min(...sizes)} to ${Math.max(...sizes)} bytes), ${twinsSkipped.length} Tabler twins of Lucide left out`,
);
if (process.argv.includes('--twins')) console.log(twinsSkipped.join('\n'));

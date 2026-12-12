/**
 * `skill zip`: BrainDog's Agent Skill as the zip claude.ai takes (Customize, Skills, Upload), and the site serves at
 * `/braindog-skill.zip` for Claude Duet and claude.ai.
 *
 *   node tools/skill/zip.mjs [--check]
 *
 * It reads `skills/braindog/SKILL.md` and writes `apps/site/static/braindog-skill.zip`: one folder, `braindog/`, holding
 * `SKILL.md`, which is the shape the upload asks for. `--check` writes nothing and exits 1 when the committed zip is not
 * what this would write, so a skill edited without its zip is caught.
 *
 * THE SAME TEXT MAKES THE SAME BYTES, on any machine and any day: the entries are stored, not compressed, so no zlib
 * build can change them; their time is fixed at the zip format's first day; their order and their modes are fixed;
 * and nothing about the machine (owner, extra fields, a comment) is written. The skill is a few kilobytes either way.
 *
 * REFUSED BEFORE ANYTHING IS WRITTEN, with the rule it broke: a front matter without `name: braindog`, or a
 * `description` longer than the 200 characters claude.ai takes. The description is the one text every app reads to
 * decide when to load the skill, and an upload over the limit is turned away with no reason given.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKILL = join(ROOT, 'skills', 'braindog', 'SKILL.md');
const OUT = join(ROOT, 'apps', 'site', 'static', 'braindog-skill.zip');
/** The longest description claude.ai takes for an uploaded skill. */
const MOST = 200;

/** The front matter's `name` and `description`, read as plain `key: value` lines, which is how this file writes them. */
export function frontOf(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/u.exec(text);
  if (m === null) return null;
  const out = {};
  for (const line of m[1].split(/\r?\n/u)) {
    const kv = /^([a-z_-]+):\s*(.*)$/u.exec(line);
    if (kv !== null) out[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/u, '$2');
  }
  return out;
}

/** What is wrong with the skill for an upload, in one sentence, or null. */
export function wrongWith(text) {
  const front = frontOf(text);
  if (front === null) return 'SKILL.md has no front matter between two --- lines.';
  if (front.name !== 'braindog') return `SKILL.md's name is ${JSON.stringify(front.name ?? '')}, and the zip's folder is braindog, so it must be braindog.`;
  const description = front.description ?? '';
  if (description === '') return 'SKILL.md has no description, which is how an app knows when to load it.';
  const length = [...description].length;
  if (length > MOST) return `SKILL.md's description is ${String(length)} characters, and claude.ai takes ${String(MOST)} at most.`;
  return null;
}

/* ── the zip, by hand: two entries, stored ─────────────────────────────── */

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** 1 Jan 1980, 00:00: the first moment a zip can say, so the bytes never carry the day they were made. */
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
/** Made on Unix (3), zip 2.0 (20), so the modes below are read as Unix modes. */
const MADE_BY = (3 << 8) | 20;
const NEEDS = 20;

/** The zip of `entries`, each `{ name, bytes, mode }`, a name ending in `/` being a folder. */
export function zipOf(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, bytes, mode } of entries) {
    const file = Buffer.from(name, 'utf8');
    const crc = crc32(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(NEEDS, 4);
    local.writeUInt16LE(0x0800, 6); /* names in UTF-8 */
    local.writeUInt16LE(0, 8); /* stored */
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(file.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, file, bytes);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(MADE_BY, 4);
    central.writeUInt16LE(NEEDS, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(bytes.length, 20);
    central.writeUInt32LE(bytes.length, 24);
    central.writeUInt16LE(file.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(name.endsWith('/') ? 0 : 1, 36); /* 1 for a text file, 0 for the folder */
    central.writeUInt32LE((((name.endsWith('/') ? 0o040000 : 0o100000) | mode) << 16 | (name.endsWith('/') ? 0x10 : 0)) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, file);
    offset += local.length + file.length + bytes.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** The skill's zip, from its text. */
export const skillZip = (text) =>
  zipOf([
    { name: 'braindog/', bytes: Buffer.alloc(0), mode: 0o755 },
    { name: 'braindog/SKILL.md', bytes: Buffer.from(text, 'utf8'), mode: 0o644 },
  ]);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const text = readFileSync(SKILL, 'utf8');
  const wrong = wrongWith(text);
  if (wrong !== null) {
    console.error(`${wrong} Nothing was written.`);
    process.exit(1);
  }
  const zip = skillZip(text);
  const where = relative(ROOT, OUT);
  if (check) {
    let held = null;
    try {
      held = readFileSync(OUT);
    } catch {
      /* None yet is not the same. */
    }
    if (held === null || !held.equals(zip)) {
      console.error(`${where} is not what skills/braindog/SKILL.md makes. Run node tools/skill/zip.mjs and commit it.`);
      process.exit(1);
    }
    console.log(`${where} is skills/braindog/SKILL.md as it stands.`);
  } else {
    writeFileSync(OUT, zip);
    console.log(`Wrote ${where}, ${String(zip.length)} bytes: braindog/SKILL.md, its description ${String([...frontOf(text).description].length)} characters.`);
  }
}

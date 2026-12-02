/**
 * `braindog shot <file> [--name <name>]`: put a screenshot in the record's file store, for a page to show.
 *
 * A PAGE NAMES ITS PICTURES BY THE HASH THE FILE DOOR ANSWERED. An agent writing a recap with `writePage` sends
 * `{ picture: { sha256 } }`, and the record fills in the rest from the stored bytes; this is how the bytes get there.
 * It prints one line of JSON, the picture as the page tool takes it, so an agent can paste it whole.
 *
 * ONLY A PICTURE A PAGE DRAWS: a PNG, JPEG, GIF, WebP or AVIF, read by its first bytes and not its name. Anything else
 * is refused here rather than stored and refused later by the page.
 *
 * UP TO 2 MB IT GOES IN AS A PICTURE; LARGER, UP TO 25 MB, AS A NAMED FILE, which the door keeps the same way. A
 * full-page screenshot at three pixels to a point is often the larger kind.
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { fixOf, refused, type Result } from '@braindog/ports';

import { printable } from './clip.ts';
import { budgetOf, clientFor, hostsPath, target, type Target } from './http.ts';
import { refuse } from './json.ts';
import { kindOf, PICTURE_MOST } from './picture.ts';
import type { AgentIo } from './skills.ts';

const USAGE =
  'braindog shot puts a screenshot in BrainDog for a page to show, and prints the picture to name in it: braindog shot <file> [--name <name>] [--host <host>]. A PNG, JPEG, GIF, WebP or AVIF.';

/** The most a named file may be, as the file door holds it (`ATTACHED_MOST`). */
const NAMED_MOST = 25 * 1024 * 1024;

/** The types a page draws, by what `kindOf` calls them. */
const MIMES: Readonly<Record<string, string>> = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' };

/** A picture's width and height from its header, for a PNG, a JPEG or a GIF; `null` for any other. */
export function shotSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (i: number): number => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
  const u32 = (i: number): number => (((b[i] ?? 0) << 24) >>> 0) + ((b[i + 1] ?? 0) << 16) + ((b[i + 2] ?? 0) << 8) + (b[i + 3] ?? 0);
  const sized = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);
  const ext = kindOf(b)?.ext;
  if (ext === 'png' && b.length >= 24) return sized(u32(16), u32(20));
  if (ext === 'gif' && b.length >= 10) return sized((b[6] ?? 0) | ((b[7] ?? 0) << 8), (b[8] ?? 0) | ((b[9] ?? 0) << 8));
  if (ext === 'jpg') {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1] ?? 0;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return sized(u16(i + 7), u16(i + 5));
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        i += 2;
        continue;
      }
      i += 2 + u16(i + 2);
    }
  }
  return null;
}

/** `braindog shot`, and its exit code: 0 stored, 1 refused, 3 unreachable. */
export async function shotCommand(args: string[], io: AgentIo): Promise<number> {
  let values: { name?: string | undefined; host?: string | undefined };
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({ args, strict: true, allowPositionals: true, options: { name: { type: 'string' }, host: { type: 'string' } } }));
  } catch {
    io.say(USAGE);
    return 1;
  }
  const [given] = positionals;
  if (given === undefined || positionals.length > 1) {
    io.say(USAGE);
    return 1;
  }
  const path = resolve(io.cwd, given);
  if (!existsSync(path) || !statSync(path).isFile()) {
    io.say(`There is no file at ${printable(given)}.`);
    return 1;
  }
  if (statSync(path).size > NAMED_MOST) {
    io.say(`${printable(given)} is larger than 25 MB. Take a smaller screenshot and try again.`);
    return 1;
  }
  const bytes = new Uint8Array(readFileSync(path));
  const kind = kindOf(bytes);
  const mime = kind === null ? undefined : MIMES[kind.ext];
  if (mime === undefined) {
    io.say(`${printable(given)} is ${kind === null ? 'not a picture' : `a ${kind.called}`}, and a page shows a PNG, JPEG, GIF, WebP or AVIF. Take a screenshot as one of those.`);
    return 1;
  }
  const name = (values.name ?? basename(given)).trim() || `shot.${kind!.ext}`;

  let to: Target;
  try {
    to = target(values.host, io.env, hostsPath(io.env));
  } catch (e) {
    io.say(e instanceof Error ? e.message : 'No BrainDog host could be read.');
    return 1;
  }
  const headers = await io.headers(to.key);
  const client = clientFor(to, async () => headers, AbortSignal.timeout(budgetOf(io.env) * 4));
  const kept: Result<{ sha256: string; mime: string; bytes: number }> = bytes.length > PICTURE_MOST ? await client.putFile(bytes, name) : await client.putFile(bytes);
  if (!kept.ok) return refuse(io, kept, refused(kept) && kept.refusal.code === 'UNREACHABLE' ? `${to.key} did not answer, so nothing was stored.` : printable(fixOf(kept)));
  const size = shotSize(bytes);
  const picture = { sha256: kept.value.sha256, mime, bytes: kept.value.bytes, name, ...(size === null ? {} : size) };
  io.answer?.({ value: { picture } });
  io.out(JSON.stringify({ picture }));
  return 0;
}

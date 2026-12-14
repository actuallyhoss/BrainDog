/**
 * The page tool: `writePage` writes a recap, a plan or a report as typed blocks, and `docPages` lists every one, or one
 * project's alone (`project`, by its handle or its name), which a project's page asks for rather than the record's all.
 *
 * AN AGENT SENDS DATA AND BRAINDOG DRAWS IT. The blocks are the kinds `kernel/src/kinds/recap.ts` checks (lede, numbers,
 * prose, asks, shipped, compare, shots, next, dates, provenance), with `section` between parts and at most two `drawn`
 * blocks for what no kind can draw. The agent picks no colour, font or layout; the app draws the charts, the slider,
 * the phone version and dark mode from what was sent.
 *
 * THE WHOLE WRITE IS REFUSED, EVERY FAULT NAMED. A kernel install says the first thing wrong; an agent fixing one
 * fault a call would send a page of twenty blocks back twenty times. So every block is checked here first, each fault
 * named by where it is (`blocks[3] numbers: parts[0].value ...`) with its fix, and nothing is written until none is left.
 *
 * A PICTURE IS ONE THE FILE STORE HOLDS. The agent puts the file in first (`braindog shot <file>`, or PUT /api/files)
 * and names it by its sha256; the tool reads the stored bytes, keeps only a PNG, JPEG, GIF, WebP or AVIF, and fills in
 * its type, size, name and, for a PNG, JPEG or GIF, its width and height, so the page knows its shape before it loads.
 *
 * A NEW VERSION OF THE RUN'S OWN PAGE. The page is stamped with the run that wrote it (`doc.by`, S883), when, and what
 * the run row says of it, and installed as the next version, signed by the run: History says who wrote each version.
 * A page another run wrote is not this run's to write over, and a page that is not a recap, plan or report is nobody's
 * to write over with this tool.
 *
 * PUBLISHED DIRECTLY WHILE THE OWNER LETS IT (`PAGES_DIRECT_PREF`, on unless he turns it off). Off, the page is asked
 * of him as any other change is, through `propose`, and lands when he says yes. A member who is not an owner always
 * asks.
 */

import type { Refusal, Result } from '@braindog/ports';
import { ok } from '@braindog/ports';
import { CUSTOM_MOST, DOC_KINDS, KIND_KEYS, PICTURE_MIMES, RECAP_KINDS, digest, docFault, jcs, recapFaults, slugify, type Declaration, type Json, type Kernel, type RecapResolved } from '@braindog/kernel';
/* A PLAN'S OWN KINDS (`kernel/src/kinds/plan.ts`): checked as a recap's are, and its decisions held to the live version. */
import { PLAN_KINDS, planAgainst, planFaults } from '@braindog/kernel';

import { madeName } from './page-made.ts';
import type { CallContext, PrefKey } from '../index.ts';
import type { RecordDeps } from './index.ts';

type Raw = Record<string, unknown>;

/** The owner's switch: absent or `true`, an agent's page is published as it is written; `false`, it is asked first. */
export const PAGES_DIRECT_PREF = 'agents.write_pages' satisfies PrefKey;

/** The record writing a page itself (`recaps.ts`): published as it is, signed BrainDog, and only ever over its own. */
export const RECORD_WRITER = 'braindog:recaps';

/** Where the page tool keeps the questions it asked, by id, each with the page's address and the sum of the bytes asked. */
export const PAGES_ASKED = 'braindog:pages';

/**
 * Whether an answered question is one the page tool asked, and asks to install the very page it wrote: then the install
 * is the tool's own (`DeclaredBy.stamped`), and the page keeps the `doc.by` and `doc.made` it wrote. Any other question,
 * a run's own `propose` naming itself included, installs no page that says who wrote it.
 */
export async function askedHere(kernel: Pick<Kernel, 'prefsOf'>, suggestion: string | undefined, body: unknown): Promise<boolean> {
  if (suggestion === undefined) return false;
  const kept = kernel.prefsOf(PAGES_ASKED)[suggestion] as { sum?: unknown } | undefined;
  if (kept === undefined || typeof kept.sum !== 'string') return false;
  try {
    return (await digest(jcs(body as Json))) === kept.sum;
  } catch {
    return false;
  }
}

/** The most blocks one page holds. */
export const PAGE_BLOCKS_MOST = 24;

/** The most faults one refusal lists by name; the rest are counted. */
export const FAULTS_SAID = 12;

/** The most pages `docPages` lists. */
export const DOC_PAGES_MOST = 200;

/**
 * The most pages one `docPages` reads whole for the questions still waiting on them (`waitsOn`): a page is read as its
 * reader reads it, every block, so two hundred in one call was two hundred page reads. Only a page naming a question
 * still open is read at all; past this many, the list stops there and says where to go on from (`next`).
 */
export const DOC_PAGES_READ = 25;

/** Where a `docPages` list goes on from: the last page it listed, by when it was written and its address. */
const CURSOR = /^([^|]*)\|([a-z][a-z0-9-]{0,62})$/u;
const QUESTION = /^SG[1-9][0-9]*$/u;

/** Every question a page's blocks name by its id, wherever they name it. */
function questionsIn(v: unknown, out: Set<string>): Set<string> {
  if (typeof v === 'string') {
    if (QUESTION.test(v)) out.add(v);
  } else if (Array.isArray(v)) for (const x of v) questionsIn(x, out);
  else if (v !== null && typeof v === 'object') for (const x of Object.values(v)) questionsIn(x, out);
  return out;
}

/** What `writePage` takes. */
export type WritePageArgs = {
  /** The page's address, `recap-kiln-2026-12-02`. Absent, one is made from the kind, the project and the day. */
  page?: string;
  title: string;
  doc: { kind: 'recap' | 'plan' | 'report'; project?: string | { ref?: string; name: string }; period?: { from: string; to: string } };
  blocks: Raw[];
};

/** What `writePage` answers: the page it wrote and where it opens, or the question it asked in its place. */
export type PageWritten = {
  page: string;
  version: number;
  url: string;
  blocks: number;
  /** The questions on the page still waiting on somebody. */
  waits: number;
  /** When the owner asks first: the question the page waits on, `SG12`. */
  proposed?: string;
};

/** One recap, plan or report as Pages lists it. */
export type DocPage = {
  slug: string;
  title: string;
  kind: string;
  project: string | null;
  project_ref: string | null;
  by: string | null;
  /** The session that wrote it, by its name (`Checkout`), as the page's head says it; `null` for a person. */
  who: string | null;
  version: number;
  written: string | null;
  period: { from: string; to: string } | null;
  lede: string | null;
  /** When the page says the next one is written, from its provenance block; `null` where it says none. */
  next_at: string | null;
  waits: number;
};

const TAKES = ['page', 'title', 'doc', 'blocks'] as const;
const DOC_TAKES = ['kind', 'project', 'period'] as const;
const STAMPED = ['by', 'written', 'made'] as const;

/** The kinds a page written with this tool holds: a recap's ten, a section between parts, and the escape. */
const PAGE_KINDS: readonly string[] = [...RECAP_KINDS, ...PLAN_KINDS, 'section', 'drawn'];

/** The keys every block may carry beside its kind's own. */
const COMMON = ['kind', 'key', 'heading', 'body', 'icon'] as const;
const SECTION_KEYS = [...COMMON, 'tone'] as const;

const SHA = /^[0-9a-f]{64}$/u;
const RUN = /^S[1-9][0-9]*$/u;
const PAGE = /^[a-z][a-z0-9-]{0,62}$/u;
const ROW_REF = /^([a-z][a-z0-9_]*)#([1-9][0-9]*)$/u;

const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown, most: number): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= most;
const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/* ── pictures ──────────────────────────────────────────────────────────── */

/** A picture's type read off its first bytes, or `null` for anything a page does not draw. */
export function pictureMime(b: Uint8Array): (typeof PICTURE_MIMES)[number] | null {
  const at = (i: number, ...v: number[]): boolean => v.every((x, j) => b[i + j] === x);
  const ascii = (i: number, t: string): boolean => [...t].every((c, j) => b[i + j] === c.charCodeAt(0));
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) return 'image/gif';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  if (ascii(4, 'ftyp') && (ascii(8, 'avif') || ascii(8, 'avis'))) return 'image/avif';
  return null;
}

/**
 * A picture's width and height in pixels, read from its header where that is cheap: a PNG's IHDR, a JPEG's frame
 * marker, a GIF's screen. `null` for any other, or a header that does not say.
 */
export function pictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (i: number): number => ((b[i] ?? 0) << 8) | (b[i + 1] ?? 0);
  const u32 = (i: number): number => (((b[i] ?? 0) << 24) >>> 0) + ((b[i + 1] ?? 0) << 16) + ((b[i + 2] ?? 0) << 8) + (b[i + 3] ?? 0);
  const sized = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : null);
  const mime = pictureMime(b);
  if (mime === 'image/png' && b.length >= 24) return sized(u32(16), u32(20));
  if (mime === 'image/gif' && b.length >= 10) return sized((b[6] ?? 0) | ((b[7] ?? 0) << 8), (b[8] ?? 0) | ((b[9] ?? 0) << 8));
  if (mime === 'image/jpeg') {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1] ?? 0;
      /* A FRAME'S START, ANY OF THE SOFn BUT THE THREE THAT ARE NOT ONE (DHT, JPG, DAC). */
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

/** Where a block names pictures: each place as a path from the block, and the object holding it. */
function picturePlaces(block: Raw): { holder: Raw; at: string }[] {
  const out: { holder: Raw; at: string }[] = [];
  const shots = (v: unknown, at: string): void => {
    if (Array.isArray(v)) v.forEach((s, i) => isObject(s) && 'picture' in s && out.push({ holder: s, at: `${at}[${i}].picture` }));
  };
  const pairs = (v: unknown, at: string): void => {
    if (Array.isArray(v))
      v.forEach((p, i) => {
        if (!isObject(p)) return;
        for (const side of ['before', 'after'] as const) {
          const s = p[side];
          if (isObject(s) && 'picture' in s) out.push({ holder: s, at: `${at}[${i}].${side}.picture` });
        }
      });
  };
  /* THE KEY A SHOTS OR COMPARE BLOCK HOLDS ITS PICTURES UNDER, read off the kernel's grammar (`kinds/keys.ts`). */
  const listed = KIND_KEYS.shots[0];
  if (block.kind === 'shots') shots(block[listed], listed);
  if (block.kind === 'compare') pairs(block[listed], listed);
  if (block.kind === 'shipped') {
    shots(block.shots, 'shots');
    pairs(block.compare, 'compare');
  }
  /* A STAGE OF A PLAN'S ROADMAP MAY SHOW WHAT IT MAKES. */
  if (block.kind === 'stages' && Array.isArray(block.parts)) block.parts.forEach((s, i) => isObject(s) && 'picture' in s && out.push({ holder: s, at: `parts[${i}].picture` }));
  return out;
}

/** A copy deep enough that filling a picture never writes into what the caller sent. */
const copied = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export function methods(deps: RecordDeps) {
  const { kernel, sql, guard, scoped, readable, no, clock, tail } = deps;

  /** The stored picture a call names, filled from the store, or why it is not one. */
  const pictureOf = async (given: unknown, ctx: CallContext): Promise<Raw | string> => {
    const said = typeof given === 'string' ? { sha256: given } : isObject(given) ? given : null;
    const sha256 = said === null ? null : said.sha256;
    if (said === null || typeof sha256 !== 'string' || !SHA.test(sha256))
      return 'is not a stored picture. Put the file in first (braindog shot <file> prints it), then name it by its sha256: { sha256 }.';
    const store = deps.visuals;
    if (store === undefined) return 'names a picture, and this BrainDog keeps no files. Leave the pictures out, or say what they showed in a check.';
    /* A FILE THE CALLER IS KEPT FROM IS ONE THAT IS NOT HERE, in the same words, so the answer says nothing of it. */
    if (deps.fileHeld(sha256, ctx)) return `names ${sha256.slice(0, 12)}…, and no file is kept under that sha256. Put it in first with braindog shot <file>.`;
    const bytes = store.getFile === undefined ? null : await store.getFile(sha256);
    const held = bytes === null ? await store.file(sha256) : { bytes: bytes.byteLength, mime: pictureMime(bytes) ?? 'application/octet-stream' };
    if (held === null) return `names ${sha256.slice(0, 12)}…, and no file is kept under that sha256. Put it in first with braindog shot <file>.`;
    const mime = bytes === null ? held.mime : pictureMime(bytes);
    if (mime === null || !(PICTURE_MIMES as readonly string[]).includes(mime))
      return `names a file that is not a picture. A page draws a PNG, JPEG, GIF, WebP or AVIF; take a screenshot of it instead.`;
    const size = bytes === null ? null : pictureSize(bytes);
    const name = isText(said.name, 120) ? said.name : `picture.${mime.slice('image/'.length).replace('jpeg', 'jpg')}`;
    const width = Number.isInteger(said.width) && (said.width as number) > 0 ? (said.width as number) : size?.width;
    const height = Number.isInteger(said.height) && (said.height as number) > 0 ? (said.height as number) : size?.height;
    return { sha256, mime, bytes: held.bytes, name, ...(width === undefined ? {} : { width }), ...(height === undefined ? {} : { height }) };
  };

  /** The run a token writes in, found or opened, by its spoken name, and its row; `null` for a person. */
  const runOf = (ctx: CallContext): { spoken: string; fields: Raw } | null => {
    if (ctx.principal.kind !== 'token' || deps.writer === undefined) return null;
    const found = kernel.runFor(deps.writer(ctx) as never);
    return found.ok ? { spoken: found.value.spoken, fields: found.value.run.fields as Raw } : null;
  };

  /** The person a call speaks for: a person, or the one behind a token. */
  const personOf = (ctx: CallContext): string | null =>
    ctx.principal.kind === 'person' ? ctx.principal.id : ctx.principal.kind === 'token' ? ctx.principal.person : null;

  /** Whether the record itself writes, as `recaps.ts` does: no run, no person, never asked first. */
  const recordWrites = (ctx: CallContext): boolean => ctx.principal.kind === 'system' && ctx.principal.id === RECORD_WRITER;

  /** Whether the caller is an owner of the record, in person or through his own key. */
  const ownerCalls = (ctx: CallContext): boolean => {
    const who = personOf(ctx);
    return who !== null && kernel.access(who)?.level === 'owner';
  };

  /** A project named by its handle (`projects#3`, its spoken name) or its name, as the page heads it. */
  const projectOf = (ctx: CallContext, given: unknown): { ref?: string; name: string } | string | null => {
    if (given === undefined || given === null) return null;
    if (isObject(given)) {
      if (!isText(given.name, 80)) return 'doc.project: is a project by its handle, projects#3, or its name.';
      return given.ref === undefined ? { name: given.name.trim() } : projectOf(ctx, given.ref);
    }
    if (!isText(given, 80)) return 'doc.project: is a project by its handle, projects#3, or its name.';
    const said = given.trim();
    const row = ROW_REF.test(said) || /^[A-Z]{1,4}[1-9][0-9]*$/u.test(said) ? kernel.get(said) : null;
    if (row !== null && row.seq !== null && deps.sightOf(ctx, `entry:${row.id}`) !== null) return { ref: `${row.register}#${row.seq}`, name: kernel.titleOfRow(row.id) ?? said };
    if (row !== null || ROW_REF.test(said)) return `doc.project: there is no project ${said} you can see. Name it by its handle or its name.`;
    return { name: said };
  };

  /** The live page declaration at an address, parsed, or `null`. */
  const liveAt = (slug: string): { version: number; body: Raw } | null => {
    const row = sql.one<{ version: number; body: string }>("SELECT version, body FROM declaration WHERE id = ? AND kind = 'page' AND superseded_at IS NULL AND retired = 0", `page.${slug}`);
    return row === undefined || row === null ? null : { version: row.version, body: JSON.parse(row.body) as Raw };
  };

  /** What the next version may not do to the live one's decisions (`planAgainst`), each said with its way out. */
  const against = (slug: string, blocks: readonly Raw[]): string[] => {
    const live = liveAt(slug);
    return live === null || !Array.isArray(live.body.blocks) ? [] : planAgainst(live.body.blocks, blocks).map((f) => `blocks: ${f.fix}`);
  };

  /**
   * Why this caller may not write over the page at an address, or `null` when it is new or theirs. The record writes over
   * a page it wrote itself, and only ONE OF THE SAME PROJECT: a recap is written to its project's own address, and a
   * page the record wrote for another project is not this one's to replace, whatever its address says.
   */
  const notTheirs = (ctx: CallContext, slug: string, run: string | null, project: { ref?: string; name: string } | null): string | null => {
    const live = liveAt(slug);
    if (live === null) return null;
    const doc = live.body.doc;
    if (!isObject(doc)) return `page: ${slug} is a page of the record, not a recap, plan or report, so this tool does not write over it. Name a new page:.`;
    if (recordWrites(ctx)) {
      if (doc.by !== undefined || !isObject(doc.made) || doc.made.record !== true) return `page: ${slug} was not written by BrainDog, so BrainDog does not write over it.`;
      const was = isObject(doc.project) && typeof doc.project.ref === 'string' ? doc.project.ref : null;
      const same = project === null ? doc.project === undefined : project.ref !== undefined && was === project.ref;
      return same ? null : `page: ${slug} is BrainDog's page for another project, so BrainDog does not write over it.`;
    }
    if (ownerCalls(ctx) && ctx.principal.kind === 'person') return null;
    if (run !== null && doc.by === run) return null;
    return `page: ${slug} was written by ${typeof doc.by === 'string' ? doc.by : 'somebody else'}, so this run does not write over it. Name a new page:, or leave page: out.`;
  };

  /** The questions a page's blocks name that still wait, read as the caller reads the page. */
  const waitsOn = (ctx: CallContext, slug: string): number => {
    const read = deps.pageFor?.(ctx, slug);
    if (read === undefined || !read.ok) return 0;
    const open = new Set<string>();
    for (const b of read.value.blocks) {
      const resolved = (b as { resolved?: unknown }).resolved;
      if (!isObject(resolved)) continue;
      for (const [ref, r] of Object.entries(resolved as Record<string, RecapResolved>)) if ('open' in r && r.open) open.add(ref);
    }
    return open.size;
  };

  /** Whether the caller may open a page `kernel.pages()` lists, as `seesPage` in `index.ts` says (`page-versions.ts`). */
  const opens = (ctx: CallContext, p: { registers: string[]; about: { register: string; seq?: number | null } | null }): boolean =>
    (p.registers.length === 0 || p.registers.some((id) => readable(ctx, id) === null)) && p.about === null;

  return {
    async writePage(args: WritePageArgs | undefined, ctx: CallContext): Promise<Result<PageWritten>> {
      const stop = scoped(ctx, 'propose');
      if (stop) return { ok: false, refusal: stop };
      const a = (isObject(args) ? args : {}) as Raw;
      const stray = Object.keys(a).find((k) => !(TAKES as readonly string[]).includes(k));
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something writePage takes. It takes ${TAKES.join(', ')}.`, { at: stray, allowed: [...TAKES] });

      const faults: { at: string; fix: string }[] = [];
      const fault = (at: string, fix: string): void => void faults.push({ at, fix });

      /* ── the page's head ── */
      if (!isText(a.title, 120)) fault('title', 'title: is the page\'s title, a few words, such as "Week of 30 Nov".');
      const docIn = a.doc;
      let kind: string | null = null;
      let project: { ref?: string; name: string } | null = null;
      if (!isObject(docIn)) fault('doc', 'doc: is { kind: recap, plan or report, project, period: { from, to } }.');
      else {
        for (const key of Object.keys(docIn)) {
          if ((STAMPED as readonly string[]).includes(key)) fault(`doc.${key}`, `doc.${key}: is written by BrainDog from the run that sends the page. Leave it out.`);
          else if (!(DOC_TAKES as readonly string[]).includes(key)) fault(`doc.${key}`, `doc.${key}: is not a key of doc:. It takes ${DOC_TAKES.join(', ')}. When the next recap writes itself goes on the provenance block, as next_at:.`);
        }
        if (typeof docIn.kind === 'string' && (DOC_KINDS as readonly string[]).includes(docIn.kind)) kind = docIn.kind;
        else fault('doc.kind', `doc.kind: is ${DOC_KINDS.join(', ')}.`);
        const p = projectOf(ctx, docIn.project);
        if (typeof p === 'string') fault('doc.project', p);
        else project = p;
        if (docIn.period !== undefined) {
          const f = docFault({ kind: kind ?? 'recap', period: docIn.period });
          if (f) fault(f.at ?? 'doc.period', f.fix);
        }
      }
      let slug: string | null = null;
      if (a.page !== undefined) {
        if (typeof a.page !== 'string' || !PAGE.test(a.page)) fault('page', 'page: is the page\'s address, small letters, digits and dashes, such as recap-kiln-2026-12-02. Leave it out to have one made.');
        else slug = a.page;
      }

      /* ── every block, each fault named ── */
      const given = Array.isArray(a.blocks) ? a.blocks : null;
      if (given === null || given.length === 0) fault('blocks', 'blocks: is the page, a list of blocks: a lede first, provenance last.');
      else if (given.length > PAGE_BLOCKS_MOST) fault('blocks', `blocks: holds ${given.length}, and a page holds at most ${PAGE_BLOCKS_MOST}. Fold the smaller areas into one shipped block each, or split the page.`);
      const blocks: Raw[] = [];
      for (const [i, b] of (given ?? []).slice(0, PAGE_BLOCKS_MOST).entries()) {
        const where = `blocks[${i}]`;
        if (!isObject(b)) {
          fault(where, `${where}: is a block, { kind, ... }.`);
          continue;
        }
        const block = copied(b);
        blocks.push(block);
        const k = block.kind;
        if (typeof k !== 'string' || !PAGE_KINDS.includes(k)) {
          fault(`${where}.kind`, `${where}.kind: ${typeof k === 'string' ? `${k} is not a kind a page is written in` : 'is missing'}. It is one of ${PAGE_KINDS.join(', ')}.`);
          continue;
        }
        const keys: readonly string[] = k === 'section' ? SECTION_KEYS : [...COMMON, ...((KIND_KEYS as Readonly<Record<string, readonly string[]>>)[k] ?? [])];
        for (const key of Object.keys(block))
          if (!keys.includes(key)) fault(`${where}.${key}`, `${where} ${k}: ${key}: is not a key of a ${k} block. It takes ${keys.filter((x) => x !== 'kind').join(', ')}.`);
        if (k === 'section' && !isText(block.heading, 80)) fault(`${where}.heading`, `${where} section: heading: is the part's name, a few words, such as What shipped.`);
        /* THE PICTURES, FILLED FROM THE STORE BEFORE THE BLOCK IS CHECKED, so a stored one passes and an unstored one is
           named once, here, and not again by the kernel's own check. */
        const named = new Set<string>();
        for (const place of picturePlaces(block)) {
          const got = await pictureOf(place.holder.picture, ctx);
          if (typeof got === 'string') {
            named.add(place.at);
            fault(`${where}.${place.at}`, `${where} ${k}: ${place.at} ${got}`);
          } else place.holder.picture = got;
        }
        if ((RECAP_KINDS as readonly string[]).includes(k))
          for (const f of recapFaults(block)) {
            if (f.at !== undefined && named.has(f.at)) continue;
            fault(`${where}.${f.at ?? ''}`.replace(/\.$/u, ''), `${where} ${k}: ${f.fix}`);
          }
        if ((PLAN_KINDS as readonly string[]).includes(k))
          for (const f of planFaults(block)) {
            if (f.at !== undefined && named.has(f.at)) continue;
            fault(`${where}.${f.at ?? ''}`.replace(/\.$/u, ''), `${where} ${k}: ${f.fix}`);
          }
      }

      /* ── the page's own rules ── */
      if (blocks.length > 0) {
        if (blocks[0]!.kind !== 'lede') fault('blocks[0]', 'blocks[0]: a page opens with its lede, the page in two or three sentences. Put a lede block first.');
        const last = blocks.length - 1;
        const at = blocks.findIndex((b) => b.kind === 'provenance');
        if (at < 0) fault('blocks', 'blocks: a page ends with a provenance block, what was read for it and what was not checked. Add one last.');
        else if (at !== last || blocks.filter((b) => b.kind === 'provenance').length > 1) fault(`blocks[${at}]`, `blocks[${at}]: provenance is the page's last block, and there is one. Move it to the end.`);
        blocks.forEach((b, i) => {
          if (i > 0 && b.kind === 'prose' && blocks[i - 1]!.kind === 'prose') fault(`blocks[${i}]`, `blocks[${i}]: two prose blocks in a row read as one wall. Make them one, or put a section between them.`);
        });
        const drawn = blocks.filter((b) => b.kind === 'drawn').length;
        if (drawn > CUSTOM_MOST) fault('blocks', `blocks: holds ${drawn} drawn blocks, and a page holds at most ${CUSTOM_MOST}. Say the rest with the kinds a page is written in.`);
      }

      const run = runOf(ctx);
      if (slug !== null) {
        const theirs = notTheirs(ctx, slug, run?.spoken ?? null, project);
        if (theirs) fault('page', theirs);
        else for (const f of against(slug, blocks)) fault('blocks', f);
      }

      if (faults.length > 0) {
        const said = faults.slice(0, FAULTS_SAID).map((f, i) => `${i + 1}. ${f.fix}`);
        const more = faults.length > FAULTS_SAID ? ` And ${faults.length - FAULTS_SAID} more of the same kinds.` : '';
        const head = faults.length === 1 ? 'One thing is wrong, so nothing was written:' : `${faults.length} things are wrong, so nothing was written:`;
        return { ok: false, refusal: { code: 'DECLARATION_INVALID', fix: `${head} ${said.join(' ')}${more}`, at: faults[0]!.at } as Refusal };
      }

      /* ── who wrote it, and where it goes ── */
      const nowIso = new Date(clock.now()).toISOString();
      if (project === null && run !== null && typeof run.fields.project === 'string' && run.fields.project !== '') {
        const p = projectOf(ctx, run.fields.project);
        if (p !== null && typeof p !== 'string') project = p;
      }
      if (slug === null) {
        const stem = slugify(`${kind}-${project === null ? 'all' : project.name}-${nowIso.slice(0, 10)}`).slice(0, 56).replace(/-+$/u, '');
        /* ONLY THE SAME PAGE IS WRITTEN OVER: a run's page of the day under another title is another page, so it takes the
           next address. Two subagents of one run each wrote a report on one project on 14 Dec, and the second one's
           report became the first one's next version. The record's own recaps keep their one address a day. */
        const title = (a.title as string).trim();
        const samePage = (at: string): boolean => {
          const live = liveAt(at);
          return live === null || recordWrites(ctx) || (typeof live.body.title === 'string' && live.body.title.trim() === title);
        };
        for (let n = 1; n <= 50 && slug === null; n++) {
          const tried = n === 1 ? stem : `${stem}-${n}`;
          if (notTheirs(ctx, tried, run?.spoken ?? null, project) === null && samePage(tried)) slug = tried;
        }
        if (slug === null) return no('OUT_OF_BOUNDS', 'Fifty pages of this kind were written for this project today. Name the page with page:.', { at: 'page' });
        /* A PAGE MADE FOR THE DAY MAY BE THIS RUN'S OWN OF THE MORNING, so its decisions are held to it too. */
        const kept = against(slug, blocks);
        if (kept.length > 0) return no('DECLARATION_INVALID', `${kept.length === 1 ? 'One thing is wrong' : `${kept.length} things are wrong`}, so nothing was written: ${kept.map((f, i) => `${i + 1}. ${f}`).join(' ')}`, { at: 'blocks' });
      }
      const made: Raw = {};
      if (run !== null) for (const key of ['agent', 'client', 'model'] as const) if (isText(run.fields[key], 60)) made[key] = run.fields[key];
      /* THE SESSION BY ITS NAME, which the page says it was written by: the run's own title (`doing`). */
      if (run !== null && isText(run.fields.doing, 80)) made.name = run.fields.doing;
      if (recordWrites(ctx)) Object.assign(made, { name: 'BrainDog', record: true });
      const doc: Raw = {
        kind,
        ...(project === null ? {} : { project }),
        ...(isObject(docIn) && docIn.period !== undefined ? { period: docIn.period } : {}),
        ...(run === null ? {} : { by: run.spoken }),
        written: nowIso,
        ...(Object.keys(made).length === 0 ? {} : { made }),
      };
      const decl: Declaration = { id: `page.${slug}`, kind: 'page', body: { page: slug, title: (a.title as string).trim(), doc, blocks } as never };
      const actor = run?.spoken ?? personOf(ctx) ?? 'system';
      const url = `/p/${slug}`;

      /* ── published, or asked: a token that may only ask (propose) asks, whatever the switch says ── */
      const owner = personOf(ctx);
      const direct = recordWrites(ctx) || (ownerCalls(ctx) && scoped(ctx, 'write') === null && (ctx.principal.kind === 'person' || owner === null || kernel.prefsOf(owner)[PAGES_DIRECT_PREF] !== false));
      if (!direct) {
        const asked = kernel.propose(
          { question: `Publish the ${kind} "${clip((a.title as string).trim(), 80)}"?`, body_kind: 'change', body: { declaration_id: decl.id, to: decl } } as never,
          { ...(deps.writer?.(ctx) ?? { actor }), sees: (list: string, id: string) => deps.sight.mayWrite(ctx, list, id) } as never,
        );
        if (!asked.ok) return asked as Result<never>;
        const id = String((asked.value as { id: unknown }).id);
        /* KEPT AS THIS TOOL'S OWN QUESTION, with the bytes it asked, so his yes installs the page it wrote (`askedHere`). */
        kernel.setPref(PAGES_ASKED, id, { page: slug, sum: await digest(jcs(decl.body as unknown as Json)) });
        return tail(ok({ page: slug, version: liveAt(slug)?.version ?? 0, url, blocks: blocks.length, waits: 0, proposed: id }));
      }
      /* STAMPED: THE ONE INSTALL A PAGE'S `by` AND `made` ARRIVE BY, which this tool wrote itself just above (`signedPage`). */
      const installed = await kernel.install([decl], undefined, { actor, stamped: true });
      if (!installed.ok) return installed as Result<never>;
      const version = installed.value.find((d) => d.id === decl.id)?.version ?? liveAt(slug)?.version ?? 1;
      return tail(ok({ page: slug, version, url, blocks: blocks.length, waits: waitsOn(ctx, slug) }));
    },

    async docPages(args: Raw | undefined, ctx: CallContext): Promise<Result<{ pages: DocPage[]; next?: string }>> {
      const stop = guard(ctx, 'read');
      if (stop) return { ok: false, refusal: stop };
      const a = (isObject(args) ? args : {}) as Raw;
      const stray = Object.keys(a).find((k) => k !== 'cursor' && k !== 'project');
      if (stray !== undefined) return no('FIELD_UNKNOWN', `${stray} is not something docPages takes. It takes project:, a project by its handle or its name, and cursor:, the next a list ended with; or nothing.`, { at: stray, allowed: ['project', 'cursor'] });
      const given = a.cursor;
      const from = given === undefined ? null : typeof given === 'string' ? CURSOR.exec(given) : null;
      if (given !== undefined && from === null) return no('VALUE_MALFORMED', 'cursor: is the next a docPages list ended with, as it gave it.', { at: 'cursor' });
      const projectAsked = a.project === undefined || a.project === null ? null : a.project;
      if (projectAsked !== null && !isText(projectAsked, 80)) return no('VALUE_MALFORMED', 'project is a project by its handle, projects#3, or its name.', { at: 'project' });
      /* ONE PROJECT'S PAGES: those naming it by its handle or its name. One the caller cannot see has none. */
      const want = projectAsked === null ? null : projectOf(ctx, projectAsked);
      if (typeof want === 'string') return ok({ pages: [] });
      const seen = new Set(kernel.pages().filter((p) => opens(ctx, p)).map((p) => p.slug));
      /* THE RUN THAT WROTE EACH, BY ITS NAME, IS THE OWNER'S TO READ (`page-made.ts`). */
      const owner = ownerCalls(ctx);
      const rows = sql.all<{ version: number; body: string; created_at: string }>(
        "SELECT version, body, created_at FROM declaration WHERE kind = 'page' AND superseded_at IS NULL AND retired = 0 AND json_extract(body, '$.doc') IS NOT NULL",
      );
      const named = new Map<string, Set<string>>();
      const pages: DocPage[] = rows.flatMap((r) => {
        const body = JSON.parse(r.body) as Raw;
        const doc = body.doc;
        const slug = typeof body.page === 'string' ? slugify(body.page) : '';
        if (!isObject(doc) || slug === '' || !seen.has(slug)) return [];
        const project = isObject(doc.project) && typeof doc.project.name === 'string' ? doc.project : null;
        const period = isObject(doc.period) && typeof doc.period.from === 'string' && typeof doc.period.to === 'string' ? { from: doc.period.from, to: doc.period.to } : null;
        const lede = Array.isArray(body.blocks) ? body.blocks.find((b) => isObject(b) && b.kind === 'lede') : undefined;
        const said = Array.isArray(body.blocks) ? [...body.blocks].reverse().find((b) => isObject(b) && b.kind === 'provenance') : undefined;
        const made = isObject(doc.made) ? doc.made : null;
        named.set(slug, questionsIn(body.blocks, new Set()));
        return [
          {
            slug,
            title: typeof body.title === 'string' ? body.title : slug,
            kind: typeof doc.kind === 'string' ? doc.kind : 'report',
            project: project === null ? null : String(project.name),
            project_ref: project !== null && typeof project.ref === 'string' ? project.ref : null,
            by: typeof doc.by === 'string' && RUN.test(doc.by) ? doc.by : null,
            who: madeName(made, owner),
            version: r.version,
            written: typeof doc.written === 'string' ? doc.written : r.created_at,
            period,
            lede: isObject(lede) && typeof lede.body === 'string' ? clip(lede.body.trim(), 160) : null,
            next_at: isObject(said) && typeof said.next_at === 'string' ? said.next_at : null,
            waits: 0,
          },
        ];
      });
      const theirs = want === null ? pages : pages.filter((p) => (want.ref !== undefined && p.project_ref === want.ref) || p.project === want.name);
      theirs.sort((x, y) => (y.written ?? '').localeCompare(x.written ?? '') || x.slug.localeCompare(y.slug));
      const after = from === null ? theirs : theirs.filter((p) => (p.written ?? '') < from[1]! || ((p.written ?? '') === from[1] && p.slug > from[2]!));
      /* WHAT WAITS IS READ ONLY WHERE SOMETHING CAN: a question waits on a page only if the page names it and it is still
         open, so a page naming none still open waits on nothing, whoever reads it, and is not read. The rest are read as
         their reader reads them, at most `DOC_PAGES_READ` a call. */
      const asked = [...new Set([...named.values()].flatMap((q) => [...q]))];
      const open = new Set(
        asked.length === 0 ? [] : sql.all<{ id: string }>("SELECT id FROM suggestion WHERE status = 'open' AND id IN (SELECT value FROM json_each(?))", JSON.stringify(asked)).map((r) => r.id),
      );
      const listed: DocPage[] = [];
      let read = 0;
      for (const p of after) {
        if (listed.length >= DOC_PAGES_MOST) break;
        if ([...(named.get(p.slug) ?? [])].some((q) => open.has(q))) {
          if (read >= DOC_PAGES_READ) break;
          read += 1;
          p.waits = waitsOn(ctx, p.slug);
        }
        listed.push(p);
      }
      const last = listed.at(-1);
      return ok({ pages: listed, ...(listed.length < after.length && last !== undefined ? { next: `${last.written ?? ''}|${last.slug}` } : {}) });
    },
  };
}

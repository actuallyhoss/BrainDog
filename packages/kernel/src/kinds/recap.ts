/**
 * THE KINDS A RECAP, A PLAN OR A REPORT IS WRITTEN IN, each a typed block an agent sends as data and BrainDog draws.
 *
 * AN AGENT CHOOSES NO COLOUR, NO FONT AND NO LAYOUT. It says what happened as blocks of a few kinds, and the record
 * checks each one before a word of it is kept: the page in two or three sentences (`lede`), the numbers that matter
 * (`numbers`), a short list that says it all (`prose`), what waits on the person (`asks`), each area that shipped
 * (`shipped`), two pictures of one thing (`compare`), a group of pictures (`shots`), the work after this (`next`),
 * dated events (`dates`) and what was read and what was not (`provenance`). The drawing, the charts, the slider, the
 * phone's version and dark mode are BrainDog's (`packages/render/src/recap.ts`).
 *
 * A NUMBER IS A POINTER, NEVER A TYPED FIGURE. A figure on a page is either bound to the record (`{{tasks.open}}`, a
 * figure's id in braces) or carries where it was read (`source`) and when (`read_at`). A bare `334` is refused, because
 * a number nobody can trace is the one that is wrong a week later and still looks right.
 *
 * A PICTURE IS A STORED FILE, never an address: `{ sha256, mime, bytes, name }`, as the page tool writes it once it has
 * found the bytes in the record's store (`packages/record/src/methods/page-write.ts`). Every check here is one the page
 * tool runs over the whole page and answers together (`recapFaults`), so a write is refused once with every fault in it.
 *
 * A LEAF, as every kind module is: types from the kernel, a helper from `listed.ts`, and the record's reads through `deps`.
 */

import type { Refusal } from '@braindog/ports';

import type { BlockResult, PageBlock, PageDeps, QueueQuestion } from '../pages.ts';
import type { KindModule } from './index.ts';
import { KIND_KEYS } from './keys.ts';
import { invalid } from './listed.ts';

type Raw = Readonly<Record<string, unknown>>;

/** What a page written as a document is: a recap of what happened, a plan of what will, or a report on one question. */
export const DOC_KINDS = ['recap', 'plan', 'report'] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** The kinds this file reads, in the order a recap is usually written. */
export const RECAP_KINDS = ['lede', 'numbers', 'prose', 'asks', 'shipped', 'compare', 'shots', 'next', 'dates', 'provenance'] as const;
export type RecapKind = (typeof RECAP_KINDS)[number];

/** The four tones a word on a page may carry. Red is for what is late or failing; the record chooses no other colour. */
export const RECAP_TONES = ['good', 'warn', 'bad', 'info'] as const;

/** The small charts a number may carry, each drawn by BrainDog from the figure's own values. */
export const NUMBER_CHARTS = ['dots', 'bars', 'range', 'two', 'share'] as const;

/** Who has to act on a step: the person, the agents, or someone else. */
export const NEXT_WHO = ['you', 'agents', 'others'] as const;

/** The two shapes a picture is: a phone's screen, standing, or a wide one. */
export const SHOT_SHAPES = ['phone', 'wide'] as const;

/** The pictures a page draws, read off the bytes when they were stored, never off what anybody says they are. */
export const PICTURE_MIMES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif'] as const;

/** The most words one sentence of a page says. Past sixty a sentence is two. */
export const SENTENCE_WORDS = 60;
/** The most sentences a lede says. */
export const LEDE_SENTENCES = 3;
/** The most numbers one block draws: two rows of three. */
export const NUMBERS_MOST = 6;
/** The most of anything one block lists: lines, asks, pictures, dates, groups. */
export const RECAP_LIST_MOST = 24;
/** The most steps a `next` block draws across its groups. */
export const NEXT_STEPS_MOST = 60;
/** The most pairs of pictures one `compare` block switches between. */
export const PAIRS_MOST = 4;
/** The most bars a number's chart draws. */
export const BARS_MOST = 6;
/** The most dots a number's dots draw one by one; `share` draws more as a grid. */
export const DOTS_MOST = 24;
/** The most custom blocks (`drawn`) one page written by the page tool may carry. A third becomes a real kind. */
export const CUSTOM_MOST = 2;

/** A question by its spoken id (`SG12`) or a row by its handle (`tasks#12`): what `asks` and `next` name. */
const QUESTION_REF = /^SG[1-9][0-9]*$/u;
const ROW_REF = /^([a-z][a-z0-9_]*)#([1-9][0-9]*)$/u;
/**
 * A day, `2026-12-04`, or a moment, `2026-12-04T16:00:00Z`. A MOMENT SAYS ITS ZONE, `Z` or an offset: one written without
 * reads as another hour to every reader in another zone, and a page is drawn on phones, in mail and on shared pages that
 * know nothing of where it was written. The renderer reads one kept from before as the record's own time.
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const MOMENT = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2}))?$/u;
/** A block's key, as `block-keys.ts` `BLOCK_KEY` has it: what a number's `jump` and a line's `jump` name. */
const KEY = /^[a-z][a-z0-9_-]{0,47}$/u;
const SHA256 = /^[0-9a-f]{64}$/u;
/** A run by its handle, `S883`: who wrote the page. */
const RUN = /^S[1-9][0-9]*$/u;

/** A picture as the page keeps it. */
export type Picture = { sha256: string; mime: string; bytes: number; name: string };

/** What a ref on a page reads as, for the reader: a task, a question, or nothing she may see. */
export type Resolved =
  | {
      kind: 'task';
      ref: string;
      title: string;
      state: string | null;
      done: boolean;
      due?: string | null;
      /** The row as a tick writes it back: its list, its number and the version read. */
      row: { register: string; seq: number; version: number };
    }
  | {
      kind: 'ask';
      ref: string;
      title: string;
      /** What answering does, one line, or why it was asked. */
      effect: string;
      /** The kind of body, `options` or `change`, which a reader words as "Your sign-off" or "Your call". */
      asks: string;
      open: boolean;
      at: string;
      options: { key: string; label: string; recommended: boolean }[];
      by?: string;
    }
  | { kind: 'missing'; ref: string };

/* ── the small words ───────────────────────────────────────────────────── */

const isText = (v: unknown, most = 400): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= most;
const isList = (v: unknown): v is readonly unknown[] => Array.isArray(v);
const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Whether `text` is bound to the record: it holds a `{{…}}` for the read to fill. */
export const isBound = (v: unknown): boolean => typeof v === 'string' && /\{\{[^{}]+\}\}/u.test(v);

/** Whether `v` is a number as somebody typed it: a number, or words that are only a number and its unit. */
const typedNumber = (v: unknown): boolean =>
  typeof v === 'number' || (typeof v === 'string' && !isBound(v) && /\d/u.test(v) && /^[^A-Za-z]{0,3}[\d.,\s]+[%A-Za-z\s]{0,8}$/u.test(v.trim()));

/** The sentence of `text` that says more than `SENTENCE_WORDS` words, or `null`. */
export function longSentence(text: string): string | null {
  for (const s of text.split(/(?<=[.!?])\s+/u)) if (s.split(/\s+/u).filter(Boolean).length > SENTENCE_WORDS) return s;
  return null;
}

const sentences = (text: string): number => text.split(/(?<=[.!?])\s+/u).filter((s) => s.trim() !== '').length;

/** A line of words, or one with a `jump:` to another block: what `prose`, `provenance` and `proof` list. */
function lineText(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (isObject(v) && typeof v.text === 'string') return v.text;
  return null;
}

/* ── the faults, every one ─────────────────────────────────────────────── */

type Faults = Refusal[];

const PICTURE_SAID =
  'is not a stored picture. Put the file in first (braindog shot <file> prints its sha256), then name it by that sha256, and the page tool keeps it as a picture.';

/** A picture's fault: anything but a stored PNG, JPEG, GIF, WebP or AVIF. */
export function pictureFault(v: unknown, at: string): Refusal | null {
  if (!isObject(v) || typeof v.sha256 !== 'string' || !SHA256.test(v.sha256)) return invalid(`${at} ${PICTURE_SAID}`, at);
  if (typeof v.mime !== 'string' || !(PICTURE_MIMES as readonly string[]).includes(v.mime))
    return invalid(`${at} is a ${String(v.mime)} file, and a page draws only pictures: PNG, JPEG, GIF, WebP or AVIF.`, at, PICTURE_MIMES);
  if (!isWhole(v.bytes) || typeof v.name !== 'string') return invalid(`${at} ${PICTURE_SAID}`, at);
  return null;
}

/** The faults of a list: missing, empty, too long. `null` when it is a list of one to `most`. */
function listFault(v: unknown, at: string, most: number, said: string): Refusal | null {
  if (!isList(v) || v.length === 0) return invalid(`${at}: ${said}`, at);
  if (v.length > most) return invalid(`${at}: holds ${v.length}, and a block holds at most ${most}. Fold the rest into fewer, or split the block.`, at);
  return null;
}

function textFault(v: unknown, at: string, said: string, most = 400): Refusal | null {
  if (!isText(v, most)) return invalid(`${at}: ${said}`, at);
  const long = longSentence(v);
  return long === null ? null : invalid(`${at}: a sentence says more than ${SENTENCE_WORDS} words ("${long.slice(0, 48)}…"). Make it two.`, at);
}

function toneFault(v: unknown, at: string): Refusal | null {
  return v === undefined || (typeof v === 'string' && (RECAP_TONES as readonly string[]).includes(v)) ? null : invalid(`${at}: is one of ${RECAP_TONES.join(', ')}.`, at, RECAP_TONES);
}

function dayFault(v: unknown, at: string, moment = false): Refusal | null {
  if (typeof v === 'string' && (moment ? MOMENT : DAY).test(v) && realMoment(v)) return null;
  if (moment && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/u.test(v))
    return invalid(`${at}: ${v} says no zone. Add Z for UTC or the offset it was written in, such as ${v}Z or ${v}+02:00.`, at);
  return invalid(`${at}: is ${moment ? 'a moment, 2026-12-04T16:00:00Z, or a day' : 'a day'}, 2026-12-04.`, at);
}

/** Whether a day or a moment that has the shape is one the calendar has: no 30 February, no 25 o'clock. */
function realMoment(v: string): boolean {
  const [y, m, d] = [Number(v.slice(0, 4)), Number(v.slice(5, 7)), Number(v.slice(8, 10))];
  const day = new Date(Date.UTC(y, m - 1, d));
  if (day.getUTCFullYear() !== y || day.getUTCMonth() !== m - 1 || day.getUTCDate() !== d) return false;
  if (v.length === 10) return true;
  const [hh, mm, ss] = [Number(v.slice(11, 13)), Number(v.slice(14, 16)), v[16] === ':' ? Number(v.slice(17, 19)) : 0];
  return hh < 24 && mm < 60 && ss < 60 && !Number.isNaN(Date.parse(v.replace(' ', 'T')));
}

function refFault(v: unknown, at: string, questions: boolean): Refusal | null {
  if (typeof v === 'string' && (ROW_REF.test(v) || (questions && QUESTION_REF.test(v)))) return null;
  return invalid(`${at}: names ${questions ? 'a question by its id, SG12, or a task by its handle' : 'a task by its handle'}, tasks#12.`, at);
}

/**
 * A link's address: https, or a path inside the record. NOT `//host` OR `/\\host`, which start with a slash and are
 * another host to the browser (the renderer's `safeHref` says why), and no control character anywhere, which the URL
 * parser drops before it reads the address.
 */
const linkable = (v: unknown): boolean =>
  typeof v === 'string' && !/\p{Cc}/u.test(v) && (/^https:\/\/[^\s]+$/u.test(v) || /^\/[^\s/\\][^\s]*$/u.test(v));

/**
 * ONE NUMBER'S FAULTS. Its value is bound or it says where it was read and when; its `from` and `of` hold by the same
 * rule; its chart has what that chart draws.
 */
function numberFaults(f: unknown, at: string): Faults {
  if (!isObject(f)) return [invalid(`${at}: is a number: { label, value, source, read_at } or { label, value: "{{a figure}}" }.`, at)];
  const out: Faults = [];
  const push = (r: Refusal | null): void => void (r && out.push(r));
  push(textFault(f.label, `${at}.label`, 'is what the number counts, a few words.', 48));
  const sourced = isText(f.source, 160) && typeof f.read_at === 'string' && dayFault(f.read_at, `${at}.read_at`, true) === null;
  for (const key of ['value', 'from', 'of'] as const) {
    const v = f[key];
    if (v === undefined) {
      if (key === 'value') push(invalid(`${at}.value: is the number. Bind it, value: "{{a figure}}", or give it with source: and read_at:.`, `${at}.value`));
      continue;
    }
    if (typeof v !== 'number' && typeof v !== 'string') push(invalid(`${at}.${key}: is a number or a figure in braces.`, `${at}.${key}`));
    else if (!isBound(v) && !sourced)
      push(
        invalid(
          `${at}.${key}: ${String(v)} is a typed number with nothing behind it. Bind it to the record ({{tasks.open}}, or a figure's id in braces), or say where it was read with source: and when with read_at:.`,
          `${at}.${key}`,
        ),
      );
  }
  if (f.source !== undefined && !isText(f.source, 160)) push(invalid(`${at}.source: is where the number was read, a few words.`, `${at}.source`));
  if (f.read_at !== undefined) push(dayFault(f.read_at, `${at}.read_at`, true));
  push(toneFault(f.tone, `${at}.tone`));
  if (f.line !== undefined) push(textFault(f.line, `${at}.line`, 'is one short line under the number.', 160));
  if (f.unit !== undefined && !isText(f.unit, 12)) push(invalid(`${at}.unit: is a short unit, such as min or %.`, `${at}.unit`));
  if (f.icon !== undefined && !isText(f.icon, 40)) push(invalid(`${at}.icon: is a glyph's name.`, `${at}.icon`));
  if (f.jump !== undefined && !(typeof f.jump === 'string' && KEY.test(f.jump))) push(invalid(`${at}.jump: is the key of the block it opens.`, `${at}.jump`));
  if (f.chart === undefined) return out;
  if (typeof f.chart !== 'string' || !(NUMBER_CHARTS as readonly string[]).includes(f.chart)) {
    push(invalid(`${at}.chart: is one of ${NUMBER_CHARTS.join(', ')}.`, `${at}.chart`, NUMBER_CHARTS));
    return out;
  }
  if (f.chart === 'dots') {
    const fault = listFault(f.dots, `${at}.dots`, DOTS_MOST, `the dots chart draws one dot a thing: dots: [good, good, warn].`);
    if (fault) push(fault);
    else
      (f.dots as unknown[]).forEach((d, i) => {
        if (!(typeof d === 'string' && (RECAP_TONES as readonly string[]).includes(d))) push(invalid(`${at}.dots[${i}]: is one of ${RECAP_TONES.join(', ')}.`, `${at}.dots`, RECAP_TONES));
      });
  }
  if (f.chart === 'bars') {
    const fault = listFault(f.bars, `${at}.bars`, BARS_MOST, 'the bars chart draws rows: bars: [{ label, value }].');
    if (fault) push(fault);
    else
      (f.bars as unknown[]).forEach((b, i) => {
        if (!isObject(b) || !isText(b.label, 32)) push(invalid(`${at}.bars[${i}]: is { label, value }.`, `${at}.bars`));
        else if (!(typeof b.value === 'number' || isBound(b.value)) || (typeof b.value === 'number' && !sourced))
          push(invalid(`${at}.bars[${i}].value: is a number the figure's source: and read_at: stand behind, or a figure in braces.`, `${at}.bars`));
      });
  }
  if ((f.chart === 'range' || f.chart === 'two') && f.from === undefined)
    push(invalid(`${at}.from: is the number before, which the ${f.chart} chart draws against the value.`, `${at}.from`));
  if (f.chart === 'share' && f.of === undefined) push(invalid(`${at}.of: is the whole, which the share chart draws the value as part of.`, `${at}.of`));
  return out;
}

/** A shipped area's chart: rows of numbers with their source, and a whole split into parts. */
function areaChartFaults(c: unknown, at: string): Faults {
  if (!isObject(c)) return [invalid(`${at}: is { heading, bars: [{ label, value, note }], source, read_at }.`, at)];
  const out: Faults = [];
  const sourced = isText(c.source, 160) && typeof c.read_at === 'string' && dayFault(c.read_at, `${at}.read_at`, true) === null;
  if (!sourced) out.push(invalid(`${at}: says where its numbers were read with source: and when with read_at:.`, `${at}.source`));
  const bars = listFault(c.bars, `${at}.bars`, BARS_MOST, 'is the rows: bars: [{ label, value, note }].');
  if (bars) out.push(bars);
  else for (const [i, b] of (c.bars as unknown[]).entries()) if (!isObject(b) || !isText(b.label, 40) || typeof b.value !== 'number') out.push(invalid(`${at}.bars[${i}]: is { label, value, note }.`, `${at}.bars`));
  if (c.split !== undefined) {
    const s = c.split;
    if (!isObject(s) || listFault(s.parts, `${at}.split.parts`, BARS_MOST, '') !== null) out.push(invalid(`${at}.split: is { heading, parts: [{ label, value }] }.`, `${at}.split`));
    else for (const [i, p] of (s.parts as unknown[]).entries()) if (!isObject(p) || !isText(p.label, 32) || typeof p.value !== 'number') out.push(invalid(`${at}.split.parts[${i}]: is { label, value }.`, `${at}.split`));
  }
  return out;
}

function picturesFaults(v: unknown, at: string): Faults {
  const fault = listFault(v, at, RECAP_LIST_MOST, 'is the pictures: [{ picture, label, caption }].');
  if (fault) return [fault];
  const out: Faults = [];
  (v as unknown[]).forEach((s, i) => {
    if (!isObject(s)) return void out.push(invalid(`${at}[${i}]: is { picture, label, caption }.`, at));
    const p = pictureFault(s.picture, `${at}[${i}].picture`);
    if (p) out.push(p);
    if (s.caption !== undefined && !isText(s.caption, 160)) out.push(invalid(`${at}[${i}].caption: is a short line under the picture.`, at));
    if (s.label !== undefined && !isText(s.label, 24)) out.push(invalid(`${at}[${i}].label: is a word or two on the picture, such as Live.`, at));
  });
  return out;
}

function pairsFaults(v: unknown, at: string): Faults {
  const fault = listFault(v, at, PAIRS_MOST, 'is the pairs: [{ label, before: { picture, caption }, after: { picture, caption } }].');
  if (fault) return [fault];
  const out: Faults = [];
  (v as unknown[]).forEach((pair, i) => {
    if (!isObject(pair)) return void out.push(invalid(`${at}[${i}]: is { label, before, after }.`, at));
    for (const side of ['before', 'after'] as const) {
      const s = pair[side];
      if (!isObject(s)) out.push(invalid(`${at}[${i}].${side}: is { picture, caption }.`, at));
      else {
        const p = pictureFault(s.picture, `${at}[${i}].${side}.picture`);
        if (p) out.push(p);
        if (s.caption !== undefined && !isText(s.caption, 160)) out.push(invalid(`${at}[${i}].${side}.caption: is a short line.`, at));
      }
    }
    if (pair.label !== undefined && !isText(pair.label, 24)) out.push(invalid(`${at}[${i}].label: is the pair's name, a word or two, such as Dark.`, at));
  });
  return out;
}

function linesFaults(v: unknown, at: string, said: string): Faults {
  const fault = listFault(v, at, RECAP_LIST_MOST, said);
  if (fault) return [fault];
  const out: Faults = [];
  (v as unknown[]).forEach((line, i) => {
    const text = lineText(line);
    const f = text === null ? invalid(`${at}[${i}]: is a line of words.`, at) : textFault(text, `${at}[${i}]`, 'is a line of words.', 600);
    if (f) out.push(f);
    if (isObject(line) && line.jump !== undefined && !(typeof line.jump === 'string' && KEY.test(line.jump))) out.push(invalid(`${at}[${i}].jump: is the key of the block it opens.`, at));
    if (isObject(line) && line.href !== undefined && !linkable(line.href)) out.push(invalid(`${at}[${i}].href: is an https address.`, at));
  });
  return out;
}

const HEADING = (b: Raw, kind: string, need: boolean): Refusal | null =>
  b.heading === undefined && !need ? null : textFault(b.heading, 'heading', `is the ${kind} block's heading, a few words.`, 80);

/** A question named a second time in one list: each is drawn once, at its own place on the page. */
const onceFault = (list: readonly unknown[], i: number, at: string): Refusal | null =>
  list.indexOf(list[i]) < i ? invalid(`${at}: ${String(list[i])} is named above already. Name each question once.`, at) : null;

/**
 * Every fault of one block of these kinds, in the order its keys are read. Empty when it is right.
 *
 * `twice` is false only for a page already kept: a question named twice in one block is refused when it is written, and
 * a kept page that names one twice is still drawn, once.
 */
export function recapFaults(block: Raw, twice = true): Faults {
  const out: Faults = [];
  const push = (r: Refusal | null): void => void (r && out.push(r));
  const b = block;
  switch (b.kind as RecapKind) {
    case 'lede': {
      push(textFault(b.body, 'body', 'is the page in two or three sentences.', 900));
      if (typeof b.body === 'string' && sentences(b.body) > LEDE_SENTENCES) push(invalid(`body: says ${sentences(b.body)} sentences, and a lede says at most ${LEDE_SENTENCES}. Put the rest in prose.`, 'body'));
      break;
    }
    case 'numbers': {
      push(HEADING(b, 'numbers', false));
      const fault = listFault(b.parts, 'parts', NUMBERS_MOST, 'is the numbers: [{ label, value, source, read_at, chart }].');
      if (fault) push(fault);
      else (b.parts as unknown[]).forEach((f, i) => out.push(...numberFaults(f, `parts[${i}]`)));
      break;
    }
    case 'prose': {
      push(HEADING(b, 'prose', false));
      out.push(...linesFaults(b.parts, 'parts', 'is the sentences: [{ text, jump }], or plain lines.'));
      break;
    }
    case 'asks': {
      push(HEADING(b, 'asks', false));
      const fault = listFault(b.parts, 'parts', RECAP_LIST_MOST, 'is what waits on the person, by id: [SG12, SG13].');
      if (fault) push(fault);
      else (b.parts as unknown[]).forEach((r, i) => push(refFault(r, `parts[${i}]`, true) ?? (twice ? onceFault(b.parts as unknown[], i, `parts[${i}]`) : null)));
      break;
    }
    case 'shipped': {
      push(HEADING(b, 'shipped', true));
      if (b.state !== undefined) {
        const s = b.state;
        if (!isObject(s) || !isText(s.word, 48)) push(invalid('state: is { word, tone }, such as { word: Live, tone: good }.', 'state'));
        else push(toneFault(s.tone, 'state.tone'));
      }
      if (b.since !== undefined) push(dayFault(b.since, 'since', true));
      if (b.at !== undefined && !isText(b.at, 120)) push(invalid('at: is where it is live, an address or a few words.', 'at'));
      if (b.body !== undefined) push(textFault(b.body, 'body', 'is what changed, one or two sentences.', 600));
      if (b.lines !== undefined) out.push(...linesFaults(b.lines, 'lines', 'is the changes, one line each.'));
      if (b.refs !== undefined) {
        const fault = listFault(b.refs, 'refs', RECAP_LIST_MOST, 'is the pull requests or commits: ["#998", { label: "#999", href }].');
        if (fault) push(fault);
        else
          (b.refs as unknown[]).forEach((r, i) => {
            if (isText(r, 40)) return;
            if (isObject(r) && isText(r.label, 40) && (r.href === undefined || linkable(r.href))) return;
            push(invalid(`refs[${i}]: is a pull request, "#998", or { label, href }.`, 'refs'));
          });
      }
      if (b.shots !== undefined) out.push(...picturesFaults(b.shots, 'shots'));
      if (b.compare !== undefined) out.push(...pairsFaults(b.compare, 'compare'));
      if (b.shots_note !== undefined && !isText(b.shots_note, 120)) push(invalid('shots_note: is one line on the pictures, such as No before: new page.', 'shots_note'));
      if (b.chart !== undefined) out.push(...areaChartFaults(b.chart, 'chart'));
      if (b.proof !== undefined) {
        const fault = listFault(b.proof, 'proof', RECAP_LIST_MOST, 'is what was checked and what was not: [{ ok, text }].');
        if (fault) push(fault);
        else (b.proof as unknown[]).forEach((c, i) => {
          if (!isObject(c) || typeof c.ok !== 'boolean' || !isText(c.text, 240)) push(invalid(`proof[${i}]: is { ok: true or false, text, href }.`, 'proof'));
          else if (c.href !== undefined && !linkable(c.href)) push(invalid(`proof[${i}].href: is an https address or a path in the record.`, 'proof'));
        });
      }
      if (b.asks !== undefined) {
        const fault = listFault(b.asks, 'asks', RECAP_LIST_MOST, 'is the questions this area asks, by id: [SG12].');
        if (fault) push(fault);
        else (b.asks as unknown[]).forEach((r, i) => push(refFault(r, `asks[${i}]`, true) ?? (twice ? onceFault(b.asks as unknown[], i, `asks[${i}]`) : null)));
      }
      if (b.side !== undefined && typeof b.side !== 'boolean') push(invalid('side: true draws the proof beside the words.', 'side'));
      /* ITS PICTURES' SHAPE AND WHETHER ITS PAIRS ARE ONE SCREEN, as a shots and a compare block say them. */
      if (b.shape !== undefined && !(SHOT_SHAPES as readonly unknown[]).includes(b.shape)) push(invalid(`shape: is the shape of its shots, ${SHOT_SHAPES.join(' or ')}.`, 'shape', SHOT_SHAPES));
      if (b.like !== undefined && typeof b.like !== 'boolean') push(invalid('like: true says each pair in compare: is the same screen, so a slider can cross them.', 'like'));
      /* A SHIPPED AREA WITH NOTHING BEHIND IT IS REFUSED: a pull request, a link, a picture, or a line in `proof` that says it
         was not checked. "It works" with none of those is the sentence a recap must not say. */
      const backed =
        (isList(b.refs) && b.refs.length > 0) ||
        linkable(typeof b.at === 'string' && !b.at.startsWith('/') && !b.at.startsWith('https://') ? `https://${b.at}` : b.at) ||
        (isList(b.shots) && b.shots.length > 0) ||
        (isList(b.compare) && b.compare.length > 0) ||
        (isList(b.proof) && b.proof.some((c) => isObject(c) && c.ok === false));
      if (!backed) push(invalid('This area has no proof. Add refs:, a link in at:, shots: or compare:, or a line in proof: with ok: false that says what was not checked.', 'refs'));
      break;
    }
    case 'compare': {
      push(HEADING(b, 'compare', false));
      out.push(...pairsFaults(b.parts, 'parts'));
      if (b.shape !== undefined && !(SHOT_SHAPES as readonly unknown[]).includes(b.shape)) push(invalid(`shape: is ${SHOT_SHAPES.join(' or ')}.`, 'shape', SHOT_SHAPES));
      if (b.like !== undefined && typeof b.like !== 'boolean') push(invalid('like: true says the two are the same screen, so a slider can cross them.', 'like'));
      break;
    }
    case 'shots': {
      push(HEADING(b, 'shots', false));
      out.push(...picturesFaults(b.parts, 'parts'));
      if (b.shape !== undefined && !(SHOT_SHAPES as readonly unknown[]).includes(b.shape)) push(invalid(`shape: is ${SHOT_SHAPES.join(' or ')}.`, 'shape', SHOT_SHAPES));
      if (b.show !== undefined && !(isWhole(b.show) && b.show > 0)) push(invalid('show: is how many pictures show before the rest fold, a whole number.', 'show'));
      break;
    }
    case 'next': {
      push(HEADING(b, 'next', false));
      const fault = listFault(b.parts, 'parts', RECAP_LIST_MOST, 'is the groups: [{ title, who: you, parts: [tasks#12, SG4, { text, due }] }].');
      if (fault) {
        push(fault);
        break;
      }
      let steps = 0;
      (b.parts as unknown[]).forEach((g, i) => {
        const at = `parts[${i}]`;
        if (!isObject(g)) return void push(invalid(`${at}: is { title, who, parts }.`, at));
        push(textFault(g.title, `${at}.title`, 'is the group, a few words, such as Today.', 80));
        if (g.who !== undefined && !(NEXT_WHO as readonly unknown[]).includes(g.who)) push(invalid(`${at}.who: is ${NEXT_WHO.join(', ')}.`, `${at}.who`, NEXT_WHO));
        const f = listFault(g.parts, `${at}.parts`, RECAP_LIST_MOST, 'is the steps: tasks by handle, questions by id, or { text, due }.');
        if (f) return void push(f);
        (g.parts as unknown[]).forEach((s, j) => {
          steps += 1;
          if (typeof s === 'string') return void push(refFault(s, `${at}.parts[${j}]`, true));
          if (!isObject(s)) return void push(invalid(`${at}.parts[${j}]: is a task, tasks#12, a question, SG4, or { text, due }.`, at));
          push(textFault(s.text, `${at}.parts[${j}].text`, 'is the step, a line.', 240));
          if (s.due !== undefined) push(dayFault(s.due, `${at}.parts[${j}].due`, true));
        });
      });
      if (steps > NEXT_STEPS_MOST) push(invalid(`parts: holds ${steps} steps, and a block draws at most ${NEXT_STEPS_MOST}. Link the rest in Work.`, 'parts'));
      break;
    }
    case 'dates': {
      push(HEADING(b, 'dates', false));
      const fault = listFault(b.parts, 'parts', RECAP_LIST_MOST, 'is the dated events: [{ on: 2026-12-04, text }].');
      if (fault) push(fault);
      else
        (b.parts as unknown[]).forEach((e, i) => {
          if (!isObject(e)) return void push(invalid(`parts[${i}]: is { on, text }.`, 'parts'));
          push(dayFault(e.on, `parts[${i}].on`));
          push(textFault(e.text, `parts[${i}].text`, 'is what happens that day, a line.', 240));
        });
      break;
    }
    case 'provenance': {
      push(HEADING(b, 'provenance', false));
      out.push(...linesFaults(b.read, 'read', 'is what was read for this page, a line each.'));
      if (b.unchecked !== undefined && !(isList(b.unchecked) && b.unchecked.length === 0)) out.push(...linesFaults(b.unchecked, 'unchecked', 'is what was not checked, a line each.'));
      push(dayFault(b.read_at, 'read_at', true));
      if (b.read_from !== undefined && !isText(b.read_from, 40)) push(invalid('read_from: is what was read live, a few words, such as live ops.', 'read_from'));
      if (b.next_at !== undefined) push(dayFault(b.next_at, 'next_at', true));
      break;
    }
  }
  return out;
}

/* ── the page's own `doc:` ─────────────────────────────────────────────── */

/** The keys of a page's `doc:`. `by`, `written` and `made` are the page tool's, written from the run that sent it. */
export const DOC_KEYS = ['kind', 'project', 'period', 'by', 'written', 'made'] as const;

/**
 * What is wrong with a page's `doc:`, the head of a page written as a document, or `null`. The page tool writes `by`,
 * `written` and `made` itself; a person installing a page may leave them out.
 */
export function docFault(doc: unknown): Refusal | null {
  const at = 'doc';
  if (!isObject(doc)) return invalid('doc: is { kind: recap, project, period: { from, to } }.', at);
  for (const key of Object.keys(doc))
    if (!(DOC_KEYS as readonly string[]).includes(key)) return invalid(`doc.${key}: is not a key of doc:. It says ${DOC_KEYS.join(', ')}.`, `doc.${key}`, DOC_KEYS);
  if (typeof doc.kind !== 'string' || !(DOC_KINDS as readonly string[]).includes(doc.kind)) return invalid(`doc.kind: is ${DOC_KINDS.join(', ')}.`, 'doc.kind', DOC_KINDS);
  if (doc.project !== undefined && !(isObject(doc.project) && isText(doc.project.name, 80) && (doc.project.ref === undefined || (typeof doc.project.ref === 'string' && ROW_REF.test(doc.project.ref)))))
    return invalid('doc.project: is { ref: projects#3, name }, the project the page is about.', 'doc.project');
  if (doc.period !== undefined) {
    const p = doc.period;
    if (!isObject(p)) return invalid('doc.period: is { from, to }, two days.', 'doc.period');
    const f = dayFault(p.from, 'doc.period.from') ?? dayFault(p.to, 'doc.period.to');
    if (f) return f;
    if (String(p.from) > String(p.to)) return invalid('doc.period: from is after to.', 'doc.period');
  }
  if (doc.by !== undefined && !(typeof doc.by === 'string' && RUN.test(doc.by))) return invalid('doc.by: is the run that wrote the page, S883.', 'doc.by');
  if (doc.written !== undefined) {
    const f = dayFault(doc.written, 'doc.written', true);
    if (f) return f;
  }
  if (doc.made !== undefined && !isObject(doc.made)) return invalid('doc.made: is what the page tool knows of the run that wrote it.', 'doc.made');
  return null;
}

/**
 * Whether a page's declaration says who wrote it: `doc.by`, the run, or `doc.made`, what the page tool knew of it.
 *
 * BRAINDOG WRITES BOTH ITSELF, as the page is written (`page-write.ts`), and nobody else may: a page that says a run or
 * the record wrote it is believed, and the record writes over a page it wrote. So the kernel installs such a page only
 * from the page tool, from a question that tool asked, or as a version the page already had (`DeclaredBy.stamped`).
 */
export function signedPage(body: unknown): boolean {
  if (!isObject(body) || !isObject(body.doc)) return false;
  return body.doc.by !== undefined || body.doc.made !== undefined;
}

/**
 * Whether a page's declaration says the record wrote it itself (`doc.made.record`, `recaps.ts`).
 *
 * SUCH A PAGE IS THE OWNER'S ALONE. The record composes it from everything it holds, task titles on every work list, the
 * runs and the key numbers, as plain words that no reader's cut reaches, so `registersOf` names it `OWNER_ALONE` and the
 * record shows it to the owner and to nobody else. Asked of the body as stored, so a page that only claims it is held
 * back too, never shown.
 */
export function writtenByRecord(body: unknown): boolean {
  if (!isObject(body) || !isObject(body.doc)) return false;
  const made = body.doc.made;
  return isObject(made) && made.record === true;
}

/* ── what the read fills ───────────────────────────────────────────────── */

/**
 * The words of a numbers block the read fills from the record: each number's value, before and whole, and its bars.
 * `pages.ts` `pathsOf` reads them as it reads a heading, so `{{tasks.open}}` in a number is answered in `values`.
 */
export function recapTexts(block: Raw): string[] {
  if (block.kind !== 'numbers' || !isList(block.parts)) return [];
  const out: string[] = [];
  for (const f of block.parts) {
    if (!isObject(f)) continue;
    for (const v of [f.value, f.from, f.of]) if (typeof v === 'string') out.push(v);
    if (isList(f.bars)) for (const b of f.bars) if (isObject(b) && typeof b.value === 'string') out.push(b.value);
  }
  return out;
}

/** The refs a block names, which the read turns into what each is now. */
function refsOf(block: Raw): string[] {
  const out = new Set<string>();
  const add = (v: unknown): void => void (typeof v === 'string' && (ROW_REF.test(v) || QUESTION_REF.test(v)) && out.add(v));
  if (block.kind === 'asks' && isList(block.parts)) block.parts.forEach(add);
  if (block.kind === 'shipped' && isList(block.asks)) block.asks.forEach(add);
  if (block.kind === 'next' && isList(block.parts)) for (const g of block.parts) if (isObject(g) && isList(g.parts)) g.parts.forEach(add);
  return [...out];
}

/** How a question's body asks, in the word a page says it with. */
function questionOf(q: QueueQuestion & { status?: string }): Resolved {
  return {
    kind: 'ask',
    ref: q.id,
    title: q.question,
    effect: q.does ?? q.why ?? '',
    asks: q.kind,
    open: (q.status ?? 'open') === 'open',
    at: q.at,
    options: q.options.map((o) => ({ key: o.key, label: o.label, recommended: o.recommended === true })),
    ...(q.run?.name ? { by: q.run.name } : {}),
  };
}

/**
 * EACH REF AS THE READER MAY SEE IT. A task by its handle is read through `deps.list`, which holds the reader's own
 * sight, so a row kept from her reads as `missing`; a question through `deps.questionsNamed`, which does the same.
 */
export function resolveRefs(deps: PageDeps, refs: readonly string[]): Record<string, Resolved> {
  const out: Record<string, Resolved> = {};
  const questions = refs.filter((r) => QUESTION_REF.test(r));
  const asked = questions.length > 0 && deps.questionsNamed ? deps.questionsNamed(questions) : [];
  const byId = new Map(asked.map((q) => [q.id, q]));
  const shapes = new Map((deps.lists?.() ?? []).map((l) => [l.id, l]));
  for (const ref of refs) {
    const q = byId.get(ref);
    if (q) {
      out[ref] = questionOf(q);
      continue;
    }
    const m = ROW_REF.exec(ref);
    if (!m) {
      out[ref] = { kind: 'missing', ref };
      continue;
    }
    const register = m[1]!;
    const seq = Number(m[2]);
    const got = deps.schemaOf(register) === null ? null : deps.list({ register, where: { field: 'seq', is: seq } as never, limit: 1 });
    const row = got !== null && got.ok ? got.value.rows[0] : undefined;
    if (!row) {
      out[ref] = { kind: 'missing', ref };
      continue;
    }
    const titleField = deps.titleOf(register);
    const title = titleField !== null && typeof row.fields[titleField] === 'string' ? String(row.fields[titleField]) : ref;
    const shape = shapes.get(register);
    /* A DEADLINE IS A DAY FIELD, as every other reader of one takes it: a text field marked as one would hand the page
       "next week" to draw as a day. And only a day it holds is said. */
    const deadline = shape?.fields.find((f) => f.deadline === true && f.type === 'day' && !f.retired)?.id;
    const said = deadline !== undefined ? row.fields[deadline] : undefined;
    const due = typeof said === 'string' && DAY.test(said.slice(0, 10)) && realMoment(said.slice(0, 10)) ? said : null;
    out[ref] = {
      kind: 'task',
      ref,
      title,
      state: row.state,
      done: row.state !== null && (shape?.done ?? []).includes(row.state),
      due,
      row: { register, seq, version: row.version },
    };
  }
  return out;
}

/* ── the modules ───────────────────────────────────────────────────────── */

/** What none of these kinds reads: they read no list, so a source, rows, columns or a filter would be drawn without. */
const UNREAD = ['source', 'authored', 'columns', 'where', 'order', 'limit', 'cells'] as const;

function moduleOf(kind: RecapKind): KindModule {
  return {
    keys: KIND_KEYS[kind],
    validate(block, ctx) {
      for (const key of UNREAD)
        if (Object.hasOwn(block, key) && block[key] !== undefined)
          return invalid(`A ${kind} block is written out in the page and reads no list, so it does nothing with ${key}:. Take it off.`, key);
      /* A BARE BLOCK INSTALLS AND IS REFUSED WHEN IT IS READ, as every kind is (`kind-project.test.ts`): what it says is
         asked of it once there is something to say. */
      const bare = KIND_KEYS[kind].every((key) => block[key] === undefined) && block.body === undefined;
      if (bare && ctx.stage === 'install') return null;
      return recapFaults(block, ctx.stage !== 'read')[0] ?? null;
    },
    read(deps: PageDeps, block: PageBlock, base: BlockResult): BlockResult {
      const refs = refsOf(block as Raw);
      if (refs.length === 0) return base;
      return { ...base, resolved: resolveRefs(deps, refs) } as BlockResult;
    },
  };
}

export const lede = moduleOf('lede');
export const numbers = moduleOf('numbers');
export const prose = moduleOf('prose');
export const asks = moduleOf('asks');
export const shipped = moduleOf('shipped');
export const compare = moduleOf('compare');
export const shots = moduleOf('shots');
export const next = moduleOf('next');
export const dates = moduleOf('dates');
export const provenance = moduleOf('provenance');

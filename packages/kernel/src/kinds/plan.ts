/**
 * THE KINDS A PLAN IS WRITTEN IN, beside the recap's (`recap.ts`): the calls it makes, the stages it passes through,
 * what it costs, how it fails, what it leaves out, what nobody knows yet, and what carried over from the last version.
 *
 * AN AGENT CHOOSES NO COLOUR, NO FONT AND NO LAYOUT, as in a recap. It sends each of these as data, the record checks
 * every key of it, and BrainDog draws the ledger, the roadmap to scale, the range bars and the folds
 * (`packages/render/src/plan.ts`).
 *
 * A DECISION IS SUPERSEDED, NEVER EDITED. Each one has a number; the next version of the page keeps it word for word or
 * writes a new one that `replaces` it (`planAgainst`, which the page tool asks of the live version). So an answer given
 * to decision 4 is an answer to what decision 4 said, in every version that holds it.
 *
 * A PASS MARK IS A TARGET UNTIL IT IS READ. A stage passes when its marks are met; a mark's `pass` is the target the plan
 * sets, and its `reading` is today's number, bound to the record (`{{a-figure}}`) or carrying where and when it was read.
 * A mark with no reading is drawn as a target, never as progress.
 *
 * A NUMBER IS A POINTER OR CARRIES ITS SOURCE AND TIME, exactly as a recap's: a cost typed as a bare `4000` is refused
 * unless its row or its block says where it was read and when.
 *
 * A LEAF, as every kind module is: types from the kernel, a helper from `listed.ts` and `recap.ts`, and the record's
 * reads through `deps`.
 */

import type { Refusal } from '@braindog/ports';

import type { BlockResult, PageBlock, PageDeps } from '../pages.ts';
import type { KindModule } from './index.ts';
import { KIND_KEYS } from './keys.ts';
import { invalid } from './listed.ts';
import { isBound, longSentence, pictureFault, resolveRefs, SENTENCE_WORDS } from './recap.ts';

type Raw = Readonly<Record<string, unknown>>;

/** The kinds this file reads, in the order a plan is usually written. */
export const PLAN_KINDS = ['decisions', 'stages', 'costs', 'risks', 'leftout', 'unknowns', 'carried'] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];

/** Where a stage stands: not begun, under way, its marks met, or stopped at its go-or-stop day. */
export const STAGE_STATES = ['planned', 'running', 'done', 'stopped'] as const;

/** Which way a mark is met: at its pass or more (minutes played), or at its pass or less (a delay). */
export const MARK_AIMS = ['more', 'less'] as const;

/** What happened to one thing between two versions, as the carried block says it. */
export const CARRIED_HOW = ['changed', 'moved', 'dropped', 'kept', 'added'] as const;

/** The two answers a decision takes on the page: it stays as written, or he says what it should be instead. */
export const DECISION_WORDS = ['agree', 'change'] as const;
export type DecisionWord = (typeof DECISION_WORDS)[number];

/** The most decisions one ledger holds. */
export const DECISIONS_MOST = 40;
/** How many decisions show before the rest fold, unless the block says `show`. */
export const DECISIONS_SHOWN = 3;
/** The most stages one roadmap draws to scale. */
export const STAGES_MOST = 8;
/** The most marks one stage passes on. */
export const MARKS_MOST = 8;
/** The most rows one cost block draws. */
export const COSTS_MOST = 8;
/** How many risks show before the rest fold, unless the block says `show`. */
export const RISKS_SHOWN = 4;
/** The most rows of anything else one plan block lists. */
export const PLAN_LIST_MOST = 24;
/** The most rows a carried block lists: every change between two versions. */
export const CARRIED_MOST = 60;

const QUESTION_REF = /^SG[1-9][0-9]*$/u;
const DAY = /^\d{4}-\d{2}-\d{2}$/u;
const MOMENT = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/u;
const KEY = /^[a-z][a-z0-9_-]{0,47}$/u;
const CURRENCY = /^[A-Z]{3}$/u;

/* ── the small words ───────────────────────────────────────────────────── */

const isText = (v: unknown, most = 400): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= most;
const isList = (v: unknown): v is readonly unknown[] => Array.isArray(v);
const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const isWhole = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

type Faults = Refusal[];

function textFault(v: unknown, at: string, said: string, most = 400): Refusal | null {
  if (!isText(v, most)) return invalid(`${at}: ${said}`, at);
  const long = longSentence(v);
  return long === null ? null : invalid(`${at}: a sentence says more than ${SENTENCE_WORDS} words ("${long.slice(0, 48)}…"). Make it two.`, at);
}

function dayFault(v: unknown, at: string, moment = false): Refusal | null {
  if (typeof v === 'string' && (moment ? MOMENT : DAY).test(v) && !Number.isNaN(Date.parse(v.length === 10 ? `${v}T00:00:00Z` : v))) return null;
  return invalid(`${at}: is ${moment ? 'a moment, 2026-12-04T16:00:00Z, or a day' : 'a day'}, 2026-12-04.`, at);
}

function listFault(v: unknown, at: string, most: number, said: string): Refusal | null {
  if (!isList(v) || v.length === 0) return invalid(`${at}: ${said}`, at);
  if (v.length > most) return invalid(`${at}: holds ${v.length}, and a block holds at most ${most}. Fold the rest into fewer, or split the block.`, at);
  return null;
}

const askFault = (v: unknown, at: string): Refusal | null =>
  v === undefined || (typeof v === 'string' && QUESTION_REF.test(v)) ? null : invalid(`${at}: names the question it waits on by its id, SG12.`, at);

const jumpFault = (v: unknown, at: string): Refusal | null =>
  v === undefined || (typeof v === 'string' && KEY.test(v)) ? null : invalid(`${at}: is the key of the block it opens.`, at);

const showFault = (v: unknown): Refusal | null =>
  v === undefined || (isWhole(v) && v > 0) ? null : invalid('show: is how many show before the rest fold, a whole number.', 'show');

/** Whether a row or its block says where its numbers were read (`source`) and when (`read_at`). */
const sourcedBy = (o: unknown): boolean => isObject(o) && isText(o.source, 160) && typeof o.read_at === 'string' && dayFault(o.read_at, 'read_at', true) === null;

/** The faults of `source` and `read_at` where a row or a block gives them. */
function sourceFaults(o: Raw, at: string): Faults {
  const out: Faults = [];
  if (o.source !== undefined && !isText(o.source, 160)) out.push(invalid(`${at}source: is where the numbers were read, a few words.`, `${at}source`));
  if (o.read_at !== undefined) {
    const f = dayFault(o.read_at, `${at}read_at`, true);
    if (f) out.push(f);
  }
  if ((o.source === undefined) !== (o.read_at === undefined))
    out.push(invalid(`${at}${o.source === undefined ? 'source' : 'read_at'}: goes with ${o.source === undefined ? 'read_at' : 'source'}. Say both, where the numbers were read and when.`, `${at}source`));
  return out;
}

/**
 * ONE NUMBER THAT IS READ, NOT SET: a cost, a reading. Bound to the record, or typed with a source and a time on itself
 * or on what holds it (`backed`).
 */
function readFault(v: unknown, at: string, backed: boolean, said: string): Refusal | null {
  if (typeof v !== 'number' && typeof v !== 'string') return invalid(`${at}: ${said}`, at);
  if (typeof v === 'number' && !Number.isFinite(v)) return invalid(`${at}: ${said}`, at);
  if (typeof v === 'string' && !isBound(v)) return invalid(`${at}: is a number or a figure in braces, {{a-figure}}.`, at);
  if (typeof v === 'number' && !backed)
    return invalid(
      `${at}: ${String(v)} is a typed number with nothing behind it. Bind it to the record ({{a-figure}}), or say where it was read with source: and when with read_at:.`,
      at,
    );
  return null;
}

/* ── each kind ─────────────────────────────────────────────────────────── */

/** The ledger's faults: each decision numbered once, with its call, what it suggests, why, and what would change it. */
function decisionsFaults(b: Raw, out: Faults): void {
  const push = (r: Refusal | null): void => void (r && out.push(r));
  const fault = listFault(b.parts, 'parts', DECISIONS_MOST, 'is the decisions: [{ n, call, says, why, unless }].');
  if (fault) return void push(fault);
  const numbers = new Set<number>();
  (b.parts as unknown[]).forEach((d, i) => {
    const at = `parts[${i}]`;
    if (!isObject(d)) return void push(invalid(`${at}: is { n, call, says, why, unless }.`, at));
    if (!(isWhole(d.n) && d.n > 0)) push(invalid(`${at}.n: is the decision's number, 1 or more. It keeps that number in every version.`, `${at}.n`));
    else if (numbers.has(d.n)) push(invalid(`${at}.n: ${d.n} is used twice. Each decision has its own number.`, `${at}.n`));
    else numbers.add(d.n);
    push(textFault(d.call, `${at}.call`, 'is the call, one short line, such as "The free part comes first".', 160));
    push(textFault(d.says, `${at}.says`, 'is what is suggested, a sentence or two.', 600));
    push(textFault(d.why, `${at}.why`, 'is why, a few sentences.', 900));
    push(textFault(d.unless, `${at}.unless`, 'is what would change it, a sentence or two.', 600));
    push(askFault(d.ask, `${at}.ask`));
    if (d.replaces !== undefined && !(isWhole(d.replaces) && d.replaces > 0 && d.replaces !== d.n))
      push(invalid(`${at}.replaces: is the number of the decision this one takes the place of.`, `${at}.replaces`));
  });
  push(showFault(b.show));
}

/** One mark's faults: a person's call, or a number with its target, the way it is met and today's reading. */
function markFaults(m: unknown, at: string): Faults {
  if (typeof m === 'string') return m.trim() === '' ? [invalid(`${at}: is a mark, a line or { text, pass, aim, unit, reading }.`, at)] : [];
  if (!isObject(m)) return [invalid(`${at}: is a mark, a line or { text, pass, aim, unit, reading }.`, at)];
  const out: Faults = [];
  const push = (r: Refusal | null): void => void (r && out.push(r));
  push(textFault(m.text, `${at}.text`, 'is what is measured, a line, such as "Players who come back the next day".', 160));
  push(askFault(m.ask, `${at}.ask`));
  if (m.pass === undefined) {
    for (const key of ['aim', 'of', 'unit', 'stop', 'reading'] as const)
      if (m[key] !== undefined) push(invalid(`${at}.${key}: goes with pass:, the target. A mark without one is a person's call.`, `${at}.${key}`));
    return out;
  }
  if (!isNumber(m.pass)) push(invalid(`${at}.pass: is the target, a number the plan sets.`, `${at}.pass`));
  if (m.aim !== undefined && !(MARK_AIMS as readonly unknown[]).includes(m.aim)) push(invalid(`${at}.aim: is more or less: met at pass or more, or at pass or less.`, `${at}.aim`, MARK_AIMS));
  if (m.of !== undefined && !(isNumber(m.of) && m.of > 0)) push(invalid(`${at}.of: is the whole the target is out of, such as 10 for 6 of 10.`, `${at}.of`));
  if (isNumber(m.of) && isNumber(m.pass) && m.pass > m.of) push(invalid(`${at}.pass: is more than of:, the whole it is out of.`, `${at}.pass`));
  if (m.unit !== undefined && !isText(m.unit, 12)) push(invalid(`${at}.unit: is a short unit, such as min or ms.`, `${at}.unit`));
  if (m.stop !== undefined) {
    if (!isNumber(m.stop)) push(invalid(`${at}.stop: is the number past which the stage stops.`, `${at}.stop`));
    else if (isNumber(m.pass) && (m.aim === 'less' ? m.stop < m.pass : m.stop > m.pass))
      push(invalid(`${at}.stop: is on the wrong side of pass:. It is ${m.aim === 'less' ? 'over' : 'under'} the target.`, `${at}.stop`));
  }
  if (m.reading !== undefined) push(readFault(m.reading, `${at}.reading`, sourcedBy(m), "is today's number, a figure in braces, or a number with source: and read_at:."));
  out.push(...sourceFaults(m, `${at}.`));
  if (m.note !== undefined) push(textFault(m.note, `${at}.note`, 'is one short line under the mark.', 160));
  return out;
}

/** The roadmap's faults: stages in order of their go-or-stop days, each passing on at least one number. */
function stagesFaults(b: Raw, out: Faults): void {
  const push = (r: Refusal | null): void => void (r && out.push(r));
  const fault = listFault(b.parts, 'parts', STAGES_MOST, 'is the stages: [{ name, on, what, marks }].');
  if (fault) return void push(fault);
  let last: string | null = null;
  (b.parts as unknown[]).forEach((s, i) => {
    const at = `parts[${i}]`;
    if (!isObject(s)) return void push(invalid(`${at}: is { name, on, what, marks }.`, at));
    push(textFault(s.name, `${at}.name`, 'is the stage, a few words.', 60));
    const on = dayFault(s.on, `${at}.on`);
    push(on ? invalid(`${at}.on: is the go-or-stop day, when its marks are read, 2026-12-04.`, `${at}.on`) : null);
    if (s.start !== undefined) {
      push(dayFault(s.start, `${at}.start`));
      if (typeof s.start === 'string' && typeof s.on === 'string' && s.start > s.on) push(invalid(`${at}.start: is after on:. A stage starts before its go-or-stop day.`, `${at}.start`));
    }
    if (on === null && typeof s.on === 'string') {
      if (last !== null && s.on < last) push(invalid(`${at}.on: is before the stage above it. Stages go in the order their days come.`, `${at}.on`));
      last = s.on;
    }
    if (s.state !== undefined && !(STAGE_STATES as readonly unknown[]).includes(s.state)) push(invalid(`${at}.state: is ${STAGE_STATES.join(', ')}.`, `${at}.state`, STAGE_STATES));
    if (s.what !== undefined) push(textFault(s.what, `${at}.what`, 'is what the stage makes, a sentence or two.', 600));
    if (s.fail !== undefined) push(textFault(s.fail, `${at}.fail`, 'is what happens if its marks are not met, a sentence.', 300));
    if (s.picture !== undefined) push(pictureFault(s.picture, `${at}.picture`));
    push(jumpFault(s.key, `${at}.key`));
    const marks = listFault(s.marks, `${at}.marks`, MARKS_MOST, 'is what it passes on: [{ text, pass, aim, unit, reading }]. A stage with no mark passes on nothing.');
    if (marks) return void push(marks);
    (s.marks as unknown[]).forEach((m, j) => out.push(...markFaults(m, `${at}.marks[${j}]`)));
    if (!(s.marks as unknown[]).some((m) => isObject(m) && m.pass !== undefined))
      push(invalid(`${at}.marks: says no number. A stage passes on at least one measured mark: { text, pass, reading: "{{a-figure}}" }.`, `${at}.marks`));
  });
}

/** One cost row's faults: a low and a high, each bound or read somewhere at some time. */
function rangeFaults(r: unknown, at: string, backed: boolean, needsLabel = true): Faults {
  if (!isObject(r)) return [invalid(`${at}: is { label, low, high }.`, at)];
  const out: Faults = [];
  const push = (f: Refusal | null): void => void (f && out.push(f));
  if (needsLabel || r.label !== undefined) push(textFault(r.label, `${at}.label`, 'is what the money is for, a few words.', 48));
  const sourced = backed || sourcedBy(r);
  push(readFault(r.low, `${at}.low`, sourced, 'is the least it costs, a number or a figure in braces.'));
  push(readFault(r.high, `${at}.high`, sourced, 'is the most it costs, a number or a figure in braces.'));
  if (isNumber(r.low) && isNumber(r.high) && r.low > r.high) push(invalid(`${at}.low: is more than high:. Low is the least it costs.`, `${at}.low`));
  out.push(...sourceFaults(r, `${at}.`));
  if (r.on !== undefined) push(dayFault(r.on, `${at}.on`));
  if (r.line !== undefined) push(textFault(r.line, `${at}.line`, 'is one line on what the money buys.', 240));
  return out;
}

function costsFaults(b: Raw, out: Faults): void {
  const push = (r: Refusal | null): void => void (r && out.push(r));
  if (b.basis !== undefined && !sourcedBy(b.basis)) push(invalid('basis: is where every number below was read and when: { source, read_at }.', 'basis'));
  const backed = sourcedBy(b.basis);
  const fault = listFault(b.parts, 'parts', COSTS_MOST, 'is what it costs, step by step: [{ label, low, high, on, line }].');
  if (fault) push(fault);
  else (b.parts as unknown[]).forEach((r, i) => out.push(...rangeFaults(r, `parts[${i}]`, backed)));
  if (b.whole !== undefined) {
    out.push(...rangeFaults(b.whole, 'whole', backed));
    const was = isObject(b.whole) ? b.whole.was : undefined;
    if (was !== undefined) out.push(...rangeFaults(was, 'whole.was', backed));
  }
  if (b.currency !== undefined && !(typeof b.currency === 'string' && CURRENCY.test(b.currency))) push(invalid('currency: is the money it is said in, by its code, such as USD.', 'currency'));
}

function rowsFaults(b: Raw, out: Faults, kind: 'risks' | 'leftout' | 'unknowns'): void {
  const push = (r: Refusal | null): void => void (r && out.push(r));
  const shape = { risks: '[{ text, sign, then }]', leftout: '[{ text, why }]', unknowns: '[{ text, why, ask, by }]' }[kind];
  const fault = listFault(b.parts, 'parts', PLAN_LIST_MOST, `is the ${kind === 'leftout' ? 'things left out' : kind === 'risks' ? 'ways it fails' : 'open questions'}: ${shape}.`);
  if (fault) return void push(fault);
  (b.parts as unknown[]).forEach((r, i) => {
    const at = `parts[${i}]`;
    if (typeof r === 'string' && kind !== 'risks') return void push(textFault(r, at, 'is a line.', 240));
    if (!isObject(r)) return void push(invalid(`${at}: is ${shape.slice(2, -2)}.`, at));
    push(textFault(r.text, `${at}.text`, kind === 'risks' ? 'is what goes wrong, a few words.' : 'is the thing, a line.', kind === 'risks' ? 120 : 240));
    if (kind === 'risks') {
      push(textFault(r.sign, `${at}.sign`, 'is the first sign of it, a line.', 240));
      push(textFault(r.then, `${at}.then`, 'is what happens then, a sentence or two.', 300));
      return;
    }
    if (r.why !== undefined) push(textFault(r.why, `${at}.why`, 'is why, a sentence.', 300));
    if (kind === 'unknowns') {
      push(askFault(r.ask, `${at}.ask`));
      if (r.by !== undefined) push(dayFault(r.by, `${at}.by`));
    }
  });
  if (kind === 'risks') push(showFault(b.show));
}

function carriedFaults(b: Raw, out: Faults): void {
  const push = (r: Refusal | null): void => void (r && out.push(r));
  const fault = listFault(b.parts, 'parts', CARRIED_MOST, 'is what carried over: [{ how: changed, was, now, jump }].');
  if (fault) push(fault);
  else
    (b.parts as unknown[]).forEach((r, i) => {
      const at = `parts[${i}]`;
      if (!isObject(r)) return void push(invalid(`${at}: is { how, was, now, jump }.`, at));
      if (!(CARRIED_HOW as readonly unknown[]).includes(r.how)) push(invalid(`${at}.how: is ${CARRIED_HOW.join(', ')}.`, `${at}.how`, CARRIED_HOW));
      if (r.how !== 'added') push(textFault(r.was, `${at}.was`, 'is what it was, a line.', 300));
      else if (r.was !== undefined) push(invalid(`${at}.was: an added thing was nothing before. Take was: off.`, `${at}.was`));
      if (r.how === 'changed' || r.how === 'moved' || r.how === 'added') push(textFault(r.now, `${at}.now`, 'is what it is now, a line.', 300));
      else if (r.now !== undefined) push(textFault(r.now, `${at}.now`, 'is a line on why, or what took its place.', 300));
      push(jumpFault(r.jump, `${at}.jump`));
    });
  if (b.also !== undefined) {
    const f = listFault(b.also, 'also', PLAN_LIST_MOST, 'is what else is the same, a line each.');
    if (f) push(f);
    else (b.also as unknown[]).forEach((l, i) => push(textFault(l, `also[${i}]`, 'is a line.', 240)));
  }
}

/** Every fault of one block of these kinds, in the order its keys are read. Empty when it is right. */
export function planFaults(block: Raw): Faults {
  const out: Faults = [];
  if (block.heading !== undefined) {
    const f = textFault(block.heading, 'heading', `is the ${String(block.kind)} block's heading, a few words.`, 80);
    if (f) out.push(f);
  }
  switch (block.kind as PlanKind) {
    case 'decisions':
      decisionsFaults(block, out);
      break;
    case 'stages':
      stagesFaults(block, out);
      if (block.body !== undefined) {
        const f = textFault(block.body, 'body', 'is one line under the roadmap.', 400);
        if (f) out.push(f);
      }
      break;
    case 'costs':
      costsFaults(block, out);
      break;
    case 'risks':
    case 'leftout':
    case 'unknowns':
      rowsFaults(block, out, block.kind as 'risks' | 'leftout' | 'unknowns');
      break;
    case 'carried':
      carriedFaults(block, out);
      break;
  }
  return out;
}

/* ── one version against the one before ────────────────────────────────── */

/** The decisions a page's blocks hold, by number. */
export function decisionsOf(blocks: readonly unknown[]): Map<number, Raw> {
  const out = new Map<number, Raw>();
  for (const b of blocks) if (isObject(b) && b.kind === 'decisions' && isList(b.parts)) for (const d of b.parts) if (isObject(d) && isWhole(d.n)) out.set(d.n, d);
  return out;
}

/** The words of a decision that may never change under its number. */
const DECIDED = ['call', 'says', 'why', 'unless'] as const;

/**
 * WHAT A NEW VERSION MAY NOT DO TO THE LIVE ONE: change a decision under its number, or drop one nothing replaces. Each
 * fault names the decision and the way to say it instead. Empty when the page is new or keeps its word.
 */
export function planAgainst(live: readonly unknown[], next: readonly unknown[]): Faults {
  const was = decisionsOf(live);
  if (was.size === 0) return [];
  const now = decisionsOf(next);
  const replaced = new Set([...now.values()].flatMap((d) => (isWhole(d.replaces) ? [d.replaces] : [])));
  const top = Math.max(0, ...was.keys(), ...now.keys());
  const out: Faults = [];
  for (const [n, d] of was) {
    const kept = now.get(n);
    if (kept === undefined) {
      if (!replaced.has(n))
        out.push(invalid(`decision ${n} is on the live page and not in this one. A decision is never dropped: keep it as it is, or write the one that takes its place with replaces: ${n}.`, 'parts'));
      continue;
    }
    const moved = DECIDED.filter((k) => kept[k] !== d[k]);
    if (moved.length > 0)
      out.push(
        invalid(
          `decision ${n} says ${moved.join(', ')} differently from the live page. A decision is superseded, never edited: keep ${n} as it was and write the new one as ${top + 1}, with replaces: ${n}.`,
          'parts',
        ),
      );
  }
  return out;
}

/* ── what changed between two versions ─────────────────────────────────── */

/** One thing that changed between two versions of a page, as "since you last read" and the version picker say it. */
export type PageChange =
  | { how: 'added' | 'dropped' | 'changed'; on: 'block'; label: string; kind: string; key: string }
  | { how: 'added'; on: 'decision'; n: number; label: string; replaces: number | null; key: string }
  | { how: 'added' | 'dropped' | 'changed'; on: 'stage'; label: string; key: string }
  | { how: 'moved'; on: 'stage'; label: string; was: string; now: string; key: string };

/** What a block is called across versions: its key, else its kind and heading, else its kind and place among its kind. */
export function blockIdentity(blocks: readonly unknown[]): string[] {
  const seen = new Map<string, number>();
  return blocks.map((b) => {
    if (!isObject(b)) return '';
    if (typeof b.key === 'string' && b.key !== '') return `key:${b.key}`;
    const base = `${String(b.kind)}:${typeof b.heading === 'string' ? b.heading.trim().toLowerCase() : ''}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}#${n}`;
  });
}

/** One block of each version under the same name, in the newer version's order with dropped ones where they stood. */
export type BlockPair = { id: string; before: Raw | null; after: Raw | null; same: boolean };

/** Every block of two versions, paired by what each is called (`blockIdentity`). */
export function pairBlocks(before: readonly unknown[], after: readonly unknown[]): BlockPair[] {
  const a = blockIdentity(before);
  const b = blockIdentity(after);
  const old = new Map(a.map((id, i) => [id, before[i] as Raw]));
  const out: BlockPair[] = [];
  const used = new Set<string>();
  let k = 0;
  const flushTo = (stop: number): void => {
    for (; k < stop; k++) {
      const id = a[k]!;
      if (!b.includes(id) && !used.has(id)) {
        used.add(id);
        out.push({ id, before: before[k] as Raw, after: null, same: false });
      }
    }
  };
  b.forEach((id, i) => {
    const at = a.indexOf(id);
    /* A NEW BLOCK TAKES THE PLACE OF A DROPPED ONE right where it stood, so the dropped one is said first. */
    flushTo(at >= 0 ? at : Math.min(a.length, k + 1));
    if (at >= 0) k = Math.max(k, at + 1);
    const was = old.get(id) ?? null;
    used.add(id);
    out.push({ id, before: was, after: after[i] as Raw, same: was !== null && same(was, after[i]) });
  });
  flushTo(a.length);
  return out;
}

/** Whether two blocks say the same, whatever order their keys were written in. */
function same(x: unknown, y: unknown): boolean {
  if (x === y) return true;
  if (isList(x) && isList(y)) return x.length === y.length && x.every((v, i) => same(v, y[i]));
  if (isObject(x) && isObject(y)) {
    const kx = Object.keys(x).filter((k) => x[k] !== undefined);
    const ky = Object.keys(y).filter((k) => y[k] !== undefined);
    return kx.length === ky.length && kx.every((k) => same(x[k], y[k]));
  }
  return false;
}

const anchorKey = (b: Raw | null, id: string): string => (b !== null && typeof b.key === 'string' ? b.key : id);
const labelOf = (b: Raw): string => (typeof b.heading === 'string' && b.heading.trim() !== '' ? b.heading.trim() : String(b.kind));

/**
 * WHAT CHANGED BETWEEN TWO VERSIONS OF A PAGE, worked out by BrainDog and never written by the agent: blocks added,
 * dropped or changed, decisions new or replacing one, stages new, dropped, changed or moved to another day. A block's
 * own parts are said where a plan reads them (decisions, stages); any other block is said once, by its heading.
 */
export function pageChanges(before: readonly unknown[], after: readonly unknown[]): PageChange[] {
  const out: PageChange[] = [];
  for (const p of pairBlocks(before, after)) {
    if (p.same) continue;
    const key = anchorKey(p.after ?? p.before, p.id);
    if (p.after === null) {
      out.push({ how: 'dropped', on: 'block', label: labelOf(p.before!), kind: String(p.before!.kind), key });
      continue;
    }
    if (p.before === null) {
      out.push({ how: 'added', on: 'block', label: labelOf(p.after), kind: String(p.after.kind), key });
      continue;
    }
    if (p.after.kind === 'decisions') {
      const was = decisionsOf([p.before]);
      for (const [n, d] of decisionsOf([p.after]))
        if (!was.has(n)) out.push({ how: 'added', on: 'decision', n, label: String(d.call ?? ''), replaces: isWhole(d.replaces) ? d.replaces : null, key });
      continue;
    }
    if (p.after.kind === 'stages') {
      const name = (s: unknown): string => (isObject(s) && typeof s.name === 'string' ? s.name.trim().toLowerCase() : '');
      const was = new Map((isList(p.before.parts) ? p.before.parts : []).map((s) => [name(s), s as Raw]));
      const now = isList(p.after.parts) ? (p.after.parts as Raw[]) : [];
      for (const s of now) {
        const w = was.get(name(s));
        const label = String(s.name ?? '');
        if (w === undefined) out.push({ how: 'added', on: 'stage', label, key });
        else {
          if (w.on !== s.on && typeof w.on === 'string' && typeof s.on === 'string') out.push({ how: 'moved', on: 'stage', label, was: w.on, now: s.on, key });
          const rest = (x: Raw): Raw => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'on'));
          if (!same(rest(w), rest(s))) out.push({ how: 'changed', on: 'stage', label, key });
        }
      }
      const names = new Set(now.map(name));
      for (const [n, w] of was) if (!names.has(n)) out.push({ how: 'dropped', on: 'stage', label: String(w.name ?? ''), key });
      const rest = (x: Raw): Raw => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'parts'));
      if (!same(rest(p.before), rest(p.after))) out.push({ how: 'changed', on: 'block', label: labelOf(p.after), kind: 'stages', key });
      continue;
    }
    out.push({ how: 'changed', on: 'block', label: labelOf(p.after), kind: String(p.after.kind), key });
  }
  return out;
}

/* ── what the read fills ───────────────────────────────────────────────── */

/** The words of a plan block the read fills from the record: each mark's reading and each cost bound to a figure. */
export function planTexts(block: Raw): string[] {
  const out: string[] = [];
  const add = (v: unknown): void => void (typeof v === 'string' && isBound(v) && out.push(v));
  if (block.kind === 'stages' && isList(block.parts))
    for (const s of block.parts) if (isObject(s) && isList(s.marks)) for (const m of s.marks) if (isObject(m)) add(m.reading);
  if (block.kind === 'costs') {
    const rows = [...(isList(block.parts) ? block.parts : []), block.whole, isObject(block.whole) ? block.whole.was : undefined];
    for (const r of rows) if (isObject(r)) (add(r.low), add(r.high));
  }
  return out;
}

/** The questions a plan block names, which the read turns into what each is now. */
function asksOf(block: Raw): string[] {
  const out = new Set<string>();
  const add = (v: unknown): void => void (typeof v === 'string' && QUESTION_REF.test(v) && out.add(v));
  const parts = isList(block.parts) ? block.parts : [];
  if (block.kind === 'decisions' || block.kind === 'unknowns') for (const p of parts) if (isObject(p)) add(p.ask);
  if (block.kind === 'stages') for (const s of parts) if (isObject(s) && isList(s.marks)) for (const m of s.marks) if (isObject(m)) add(m.ask);
  return [...out];
}

/* ── the modules ───────────────────────────────────────────────────────── */

/** What none of these kinds reads: they read no list, so a source, rows, columns or a filter would be drawn without. */
const UNREAD = ['source', 'authored', 'columns', 'where', 'order', 'limit', 'cells'] as const;

function moduleOf(kind: PlanKind): KindModule {
  return {
    keys: KIND_KEYS[kind],
    validate(block, ctx) {
      for (const key of UNREAD)
        if (Object.hasOwn(block, key) && block[key] !== undefined)
          return invalid(`A ${kind} block is written out in the page and reads no list, so it does nothing with ${key}:. Take it off.`, key);
      const bare = KIND_KEYS[kind].every((key) => block[key] === undefined);
      if (bare && ctx.stage === 'install') return null;
      return planFaults(block)[0] ?? null;
    },
    read(deps: PageDeps, block: PageBlock, base: BlockResult): BlockResult {
      const refs = asksOf(block as Raw);
      if (refs.length === 0) return base;
      return { ...base, resolved: resolveRefs(deps, refs) } as BlockResult;
    },
  };
}

export const decisions = moduleOf('decisions');
export const stages = moduleOf('stages');
export const costs = moduleOf('costs');
export const risks = moduleOf('risks');
export const leftout = moduleOf('leftout');
export const unknowns = moduleOf('unknowns');
export const carried = moduleOf('carried');

/**
 * A PLAN AS THIS READER STANDS WITH IT: what changed since the version they last read, the decisions they answered and
 * how many are answered of all, and any two versions side by side. The record keeps the reading and the answers
 * (`packages/record/src/methods/page-read.ts`) and works out what changed; this lays it out for the frame
 * (`DocView.svelte`, `PlanSince.svelte`, `VersionCompare.svelte`), so it is tested without a browser.
 *
 * WHAT CHANGED IS BRAINDOG'S, never the agent's: blocks added, dropped or changed, decisions new or replacing one,
 * stages moved, and the decisions answered since, in Work or on another device.
 */

import { createClient } from '@braindog/client';
import { pairBlocks } from '@braindog/kernel/page-pairs';
import { decisionPlace, decisionsCount, decisionsPlan, stagePlaces, type RecapOptions } from 'braindog-render';

import { DOC_WORDS, placeOf } from './doc.ts';

type Raw = Readonly<Record<string, unknown>>;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const whole = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null);

/* ── what the record answers ───────────────────────────────────────────── */

export type Answer = { word: 'agree' | 'change'; said: string | null };

export type PlanVersion = { version: number; at: string; by: string | null; live: boolean; blocks: Raw[] };

/** One change between the version read and the live one, as the record works it out (the kernel's `PageChange`). */
export type Change = { how: string; on: string; label: string; key: string; kind?: string; n?: number; replaces?: number | null; was?: string; now?: string };

export type PlanState = {
  version: number;
  read: number | null;
  read_at: string | null;
  changes: Change[];
  done: number[];
  answers: Record<string, Answer>;
  versions: PlanVersion[];
};

/** The record's answer, narrowed: a record on another build is read, never trusted. */
export function planStateOf(v: unknown): PlanState | null {
  if (!isObject(v) || whole(v.version) === null) return null;
  const answers: Record<string, Answer> = {};
  if (isObject(v.answers))
    for (const [n, a] of Object.entries(v.answers)) if (isObject(a) && (a.word === 'agree' || a.word === 'change')) answers[n] = { word: a.word, said: str(a.said) };
  return {
    version: v.version as number,
    read: whole(v.read),
    read_at: str(v.read_at),
    changes: list(v.changes).flatMap((c) => (isObject(c) && typeof c.how === 'string' && typeof c.on === 'string' ? [c as unknown as Change] : [])),
    done: list(v.done).flatMap((n) => (whole(n) === null ? [] : [n as number])),
    answers,
    versions: list(v.versions).flatMap((x) =>
      isObject(x) && whole(x.version) !== null ? [{ version: x.version as number, at: String(x.at ?? ''), by: str(x.by), live: x.live === true, blocks: list(x.blocks).filter(isObject) }] : [],
    ),
  };
}

const client = (base: string, io?: typeof fetch) => createClient({ base, ...(io ? { fetch: io } : {}) });

/** The plan as this reader stands with it, or null where the record cannot say. */
export async function planState(base: string, page: string, io?: typeof fetch): Promise<PlanState | null> {
  const out = await client(base, io)
    .call<unknown>('pagePlan', { page })
    .catch(() => null);
  return out && out.ok ? planStateOf(out.value) : null;
}

/** This reader read this version, with these decisions answered as they read it. */
export async function markRead(base: string, page: string, version: number, done: readonly number[], io?: typeof fetch): Promise<boolean> {
  const out = await client(base, io)
    .call<unknown>('pageRead', { page, version, done: [...done] })
    .catch(() => null);
  return out?.ok === true;
}

/**
 * His answer to one decision, or `null` to take it back. Resolves to the fix where the record refused it.
 *
 * `block` is the decisions block's place among the page's blocks, from 0; `decided` the decision Work wrote where the
 * page answered the question too; `dry`, with `null`, asks whether it may be taken back and changes nothing. A take-back
 * answers the decision Work wrote with it (`decided`), which the caller takes back in Work too.
 */
export async function answerDecision(
  base: string,
  page: string,
  n: number,
  word: 'agree' | 'change' | null,
  said: string | null,
  how: { block?: number | undefined; decided?: string | null | undefined; dry?: boolean } = {},
  io?: typeof fetch,
): Promise<{ ok: true; decided: string | null } | { ok: false; fix: string }> {
  const where = { page, n, ...(how.block === undefined ? {} : { block: how.block }) };
  const args = word === null ? { ...where, undo: true, ...(how.dry ? { dry: true } : {}) } : { ...where, word, ...(said ? { said } : {}), ...(how.decided ? { decided: how.decided } : {}) };
  const out = await client(base, io)
    .call<unknown>('planAnswer', args)
    .catch(() => null);
  if (out?.ok) return { ok: true, decided: isObject(out.value) ? str(out.value.decided) : null };
  return { ok: false, fix: out && 'refusal' in out ? out.refusal.fix : 'BrainDog could not be reached, so the answer was not kept.' };
}

/* ── the page with his answers on it ───────────────────────────────────── */

/** The numbers a decisions block holds, as written (its answer where the record answered it, else the block). */
const numbersOf = (b: { kind: string }): number[] => {
  if (b.kind !== 'decisions') return [];
  const answer = (b as { answer?: unknown }).answer;
  const said = isObject(answer) ? answer : (b as Raw);
  return list(said.parts).flatMap((d) => (isObject(d) && whole(d.n) !== null ? [d.n as number] : []));
};

/**
 * WHERE ONE DECISION'S ANSWER IS KEPT, by the record's rule (`page-read.ts` `answerSlot`): its number, for the first
 * decisions block on the page that holds it; for a later block that numbers one the same, its place and the number.
 */
export function answerSlot(blocks: readonly { kind: string }[], at: number, n: number): string {
  const first = blocks.findIndex((b) => numbersOf(b).includes(n));
  return first === -1 || first === at ? String(n) : `${at}:${n}`;
}

/**
 * Each decisions block with his answers laid on it (`replies`), as the renderer reads them: each block its own, so two
 * blocks that number a decision the same are answered apart.
 */
export function withAnswers<B extends { kind: string }>(blocks: readonly B[], answers: Readonly<Record<string, Answer>>): B[] {
  if (Object.keys(answers).length === 0) return [...blocks];
  return blocks.map((b, at) => {
    if (b.kind !== 'decisions') return b;
    const answer = (b as { answer?: unknown }).answer;
    const replies: Record<string, Answer> = {};
    for (const n of numbersOf(b)) {
      const a = answers[answerSlot(blocks, at, n)];
      if (a) replies[String(n)] = a;
    }
    return isObject(answer) ? { ...b, answer: { ...answer, replies } } : b;
  });
}

/** How many decisions on the page are answered, of all that stand: the rail's "N of M decisions answered". */
export function decisionsTally(raw: readonly Raw[], o: RecapOptions): { answered: number; of: number } {
  let answered = 0;
  let of = 0;
  for (const b of raw) {
    if (b.kind !== 'decisions') continue;
    const c = decisionsCount(b, o);
    answered += c.answered;
    of += c.of;
  }
  return { answered, of };
}

/** The decisions answered now, by number: what this reading leaves as answered (`pageRead`'s `done`). */
export function answeredNow(raw: readonly Raw[], o: RecapOptions): number[] {
  const out: number[] = [];
  for (const b of raw) {
    if (b.kind !== 'decisions') continue;
    const p = decisionsPlan(b, o);
    for (const d of [...p.shown, ...p.rest]) if (d.state === 'agreed' || d.state === 'change' || d.state === 'decided') out.push(d.n);
  }
  return out.sort((a, b) => a - b);
}

/* ── since you last read ───────────────────────────────────────────────── */

export const SINCE_WORDS = {
  title: 'Since you last read',
  /** "version 2, yesterday" */
  read: (v: number, when: string | null): string => (when ? `version ${v}, ${when}` : `version ${v}`),
  how: { changed: 'Changed', added: 'New', dropped: 'Dropped', moved: 'Moved', decided: 'Decided' } as Readonly<Record<string, string>>,
  count: { changed: 'changed', added: 'new', dropped: 'dropped', moved: 'dates moved', decided: 'decided', kept: 'kept' } as Readonly<Record<string, string>>,
  every: (n: number): string => `Every change, ${n} in all`,
  fewer: 'Show fewer',
  decision: (n: number, call: string): string => `Decision ${n}, ${call}`,
  replacing: (n: number, call: string, was: number): string => `Decision ${n}, ${call}, in place of decision ${was}`,
  stage: (name: string): string => `The ${name} stage`,
  stageMoved: (name: string, was: string, now: string): string => `${name} moved from ${was} to ${now}.`,
  part: (label: string): string => label,
  decidedAs: (n: number, call: string, word: string): string => `Decision ${n}, ${call}: ${word}`,
  agreed: 'you agreed',
  changeAsked: 'you asked for a change',
  decided: 'decided in Work',
} as const;

const TONE: Readonly<Record<string, string | null>> = { changed: 'info', added: 'good', dropped: 'bad', moved: 'warn', decided: 'good' };
/** The order the counts are said in; `kept` is the blocks the two versions say the same. */
const COUNTED = ['changed', 'added', 'moved', 'dropped', 'decided'] as const;
/** How many rows show before the rest fold under "Every change". */
export const SINCE_SHOWN = 6;

export type SinceRow = { how: string; word: string; tone: string | null; text: string; place: string | null };
export type Since = { title: string; read: string; counts: { n: number; word: string }[]; shown: SinceRow[]; rest: SinceRow[]; more: string };

/** The place a change jumps to on the live page: the decision, the stage, or the part. */
function placeFor(c: Change, raw: readonly Raw[]): string | null {
  const block = raw.find((b) => (typeof b.key === 'string' && b.key === c.key) || `${String(b.kind)}:${typeof b.heading === 'string' ? b.heading.trim().toLowerCase() : ''}` === c.key) ?? null;
  /* AS THE RENDERER PLACES THEM (`decisionPlace`, `stagePlaces`), under the block's own place on the page. */
  if (c.on === 'decision' && whole(c.n) !== null) return decisionPlace(block ?? {}, c.n!);
  if (c.on === 'stage' && block) {
    const parts = list(block.parts).filter(isObject);
    const i = parts.findIndex((s) => typeof s.name === 'string' && s.name.trim().toLowerCase() === c.label.trim().toLowerCase());
    if (i >= 0) return stagePlaces(block)[i] ?? null;
  }
  return block && c.how !== 'dropped' ? placeOf(block) : null;
}

/** A day said short, `30 Jan`, for a stage that moved. */
const dayShort = (iso: string | undefined): string => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/u.test(iso)) return iso ?? '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(Date.parse(`${iso}T12:00:00Z`));
};

/**
 * WHAT CHANGED SINCE THIS READER LAST READ, or null on a first read and once the live version is the one they read.
 * Each change is one row: what happened in its word and colour, what it is, and where it is on the page; the decisions
 * answered since they read come after, and past the first few the rest fold under how many there are.
 */
export function sinceOf(plan: PlanState | null, raw: readonly Raw[], o: RecapOptions, when: (iso: string) => string): Since | null {
  if (!plan || plan.read === null || plan.read >= plan.version) return null;
  const rows: SinceRow[] = [];
  const row = (how: string, text: string, place: string | null): void => void rows.push({ how, word: SINCE_WORDS.how[how] ?? how, tone: TONE[how] ?? null, text, place });
  for (const c of plan.changes) {
    const place = placeFor(c, raw);
    if (c.on === 'decision') row(c.how, c.replaces ? SINCE_WORDS.replacing(c.n ?? 0, c.label, c.replaces) : SINCE_WORDS.decision(c.n ?? 0, c.label), place);
    else if (c.on === 'stage') row(c.how, c.how === 'moved' ? SINCE_WORDS.stageMoved(c.label, dayShort(c.was), dayShort(c.now)) : SINCE_WORDS.stage(c.label), place);
    else row(c.how, SINCE_WORDS.part(c.label === c.kind ? (DOC_WORDS.outlineOf[c.kind] ?? c.label) : c.label), place);
  }
  /* THE DECISIONS ANSWERED SINCE, in Work or elsewhere: answered now and not when they last read. */
  const done = new Set(plan.done);
  for (const b of raw) {
    if (b.kind !== 'decisions') continue;
    const p = decisionsPlan(b, o);
    for (const d of [...p.shown, ...p.rest]) {
      if (done.has(d.n) || (d.state !== 'agreed' && d.state !== 'change' && d.state !== 'decided')) continue;
      const word = d.state === 'agreed' ? SINCE_WORDS.agreed : d.state === 'change' ? SINCE_WORDS.changeAsked : SINCE_WORDS.decided;
      row('decided', SINCE_WORDS.decidedAs(d.n, d.call, word), d.anchor);
    }
  }
  if (rows.length === 0) return null;
  const read = plan.versions.find((v) => v.version === plan.read);
  const live = plan.versions.find((v) => v.version === plan.version);
  const kept = read && live ? compareRows(read.blocks, live.blocks).filter((r) => r.same).length : 0;
  const counts = [
    ...COUNTED.flatMap((how) => {
      const n = rows.filter((r) => r.how === how).length;
      return n === 0 ? [] : [{ n, word: SINCE_WORDS.count[how]! }];
    }),
    ...(kept > 0 ? [{ n: kept, word: SINCE_WORDS.count.kept! }] : []),
  ];
  const fold = rows.length > SINCE_SHOWN + 1;
  return {
    title: SINCE_WORDS.title,
    read: SINCE_WORDS.read(plan.read, read?.at ? when(read.at) : plan.read_at ? when(plan.read_at) : null),
    counts,
    shown: fold ? rows.slice(0, SINCE_SHOWN) : rows,
    rest: fold ? rows.slice(SINCE_SHOWN) : [],
    more: SINCE_WORDS.every(rows.length),
  };
}

/* ── the rail's version line ───────────────────────────────────────────── */

const SAID = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/**
 * "Version 3 of three today.": which version this is, of how many, and "today" when every one was written today. The
 * version's number is said apart, so the frame can set it in bold.
 */
export function versionLine(version: number, versions: readonly PlanVersion[], today: (iso: string) => boolean): { n: string; rest: string } {
  const of = versions.length;
  const all = of > 0 && versions.every((v) => today(v.at));
  return { n: String(version), rest: `of ${SAID[of - 1] ?? String(of)}${all ? ' today' : ''}.` };
}

/* ── two versions side by side ─────────────────────────────────────────── */

export const COMPARE_WORDS = {
  title: 'Two versions side by side',
  from: 'From',
  to: 'To',
  version: (v: PlanVersion, when: string): string => `Version ${v.version}${v.live ? ', live' : ''}, ${when}`,
  onlyChanged: 'Only what changed',
  every: 'Every block',
  which: 'Which blocks',
  close: 'Close',
  tag: (v: PlanVersion): string => `Version ${v.version}${v.live ? ', live' : ''}`,
  none: 'Not in this version',
  identical: 'These two versions say the same.',
} as const;

/** One block of each version, as the compare view lays it: what it is called, the two sides and whether they differ. */
export type ComparedRow = { id: string; label: string; before: Raw | null; after: Raw | null; same: boolean };

/** Two versions' blocks, paired by what each block is called, in the newer one's order (`@braindog/kernel/page-pairs`). */
export function compareRows(before: readonly Raw[], after: readonly Raw[]): ComparedRow[] {
  /* EACH ROW ITS OWN ID, which the view keys its rows by: two blocks kept under one key pair under one name. */
  const seen = new Map<string, number>();
  return pairBlocks(before, after).map((p) => {
    const b = p.after ?? p.before ?? {};
    const n = (seen.get(p.id) ?? 0) + 1;
    seen.set(p.id, n);
    return { id: n === 1 ? p.id : `${p.id}#${n}`, label: str(b.heading) ?? DOC_WORDS.outlineOf[String(b.kind)] ?? String(b.kind ?? ''), before: p.before, after: p.after, same: p.same };
  });
}

/**
 * THE HOST AS THE COMPARE VIEW LENDS IT: what draws (a stored picture, the links to a task and to Work) and nothing that
 * acts, so no ask is answered, no step ticked and no decision answered from an older version.
 */
export function stillHost<O extends RecapOptions>(o: O): O {
  if (!o.recap) return o;
  const { answer: _answer, tick: _tick, decide: _decide, ...draws } = o.recap;
  return { ...o, recap: draws };
}

/**
 * A block of an older version, drawn as the live page draws it: with what the record answers today for what it names,
 * and his answers on its decisions. With no place of its own, so the two sides lend the page no second set of anchors.
 */
export function asOfToday(block: Raw, live: readonly Raw[]): Raw {
  const resolved: Record<string, unknown> = {};
  let replies: unknown;
  for (const b of live) {
    if (isObject(b.resolved)) Object.assign(resolved, b.resolved);
    /* HIS ANSWERS FROM THE LIVE BLOCK THAT IS THIS ONE: the one under its key, else the first. */
    if (b.kind === 'decisions' && isObject(b.replies) && (replies === undefined || (typeof block.key === 'string' && b.key === block.key))) replies = b.replies;
  }
  const { anchor: _anchor, ...rest } = block;
  return { ...rest, resolved, ...(block.kind === 'decisions' && replies !== undefined ? { replies } : {}) };
}

/**
 * How far one reader has read a plan, and what they answered on it: `pagePlan` reads it, `pageRead` marks a version
 * read, `planAnswer` keeps an answer to one decision.
 *
 * "WHAT CHANGED SINCE YOU LAST READ" IS WORKED OUT HERE, never written by the agent. The reader's last-read version is
 * kept on the record, so it follows them to every device, and set against the live version block by block
 * (`kernel/src/kinds/plan.ts` `pageChanges`): blocks added, dropped or changed, decisions new or replacing one, stages
 * moved to another day. The numbers of the decisions answered when they last read come back too, so the frame says
 * which were answered since.
 *
 * KEPT AMONG THE READER'S OWN PREFERENCES BY THE RECORD ALONE (`PAGES_READ`), as `record.opened` is, so it is not in
 * `PREF_KEYS` and no `setPref` reaches it. One key, a page each, the oldest let go past `PAGES_KEPT`.
 *
 * AN ANSWER TO A DECISION IS HIS, ON THE PAGE. Agree keeps it as written; Change sends his words to the session that
 * wrote the plan, as an instruction to its run (`kernel.instruct`), which rewrites the plan as a new version. A decision
 * that is also a question of the record (`ask: SG12`) is answered there too by the page (the same answer Work shows);
 * what is kept here is what the page says of it, and the decision Work wrote (`decided`), which Undo takes back with it.
 *
 * EACH DECISIONS BLOCK ANSWERS FOR ITS OWN NUMBERS (`answerSlot`): two blocks that both number a decision 1 are two
 * decisions, and an answer to one is never laid on the other.
 */

import { DECISION_WORDS, pageChanges, slugify, type DecisionWord, type PageChange, type WriteContext } from '@braindog/kernel';
import type { Refusal, Result } from '@braindog/ports';
import { ok } from '@braindog/ports';

import type { CallContext } from '../index.ts';
import type { RecordDeps } from './index.ts';

type Raw = Record<string, unknown>;

/** The reader's own memory of the plans they read, kept by the record and never by `setPref`. */
export const PAGES_READ = 'pages.read';

/** The most pages one reader's memory keeps, the least lately read let go first. */
export const PAGES_KEPT = 200;

/** The most versions `pagePlan` lists, newest first. */
export const PLAN_VERSIONS_SHOWN = 50;

/** The most words of a change he asks for. */
const SAID_MOST = 600;

/** One answer to one decision, as the page keeps it. */
export type PlanAnswer = {
  word: DecisionWord;
  /** What it should be instead, in his words, on a change. */
  said?: string;
  at: string;
  /** The version he answered on. */
  v: number;
  /** The instruction his change went to the session as, and the run it went to. */
  sent?: { id: string; run: string };
  /** The decision Work wrote where the page answered the question too (`D12`), which Undo takes back with it. */
  decided?: string;
};

/**
 * WHERE ONE DECISION'S ANSWER IS KEPT: its number, for the first decisions block on the page that holds that number; for
 * a later block that numbers one the same, the block's place on the page and the number, `3:1`. `at` is the block's
 * place among the page's blocks, from 0. The page draws its answers by the same rule (`apps/web` `withAnswers`).
 */
export function answerSlot(blocks: readonly unknown[], at: number, n: number): string {
  const first = blocks.findIndex((b) => isObject(b) && b.kind === 'decisions' && Array.isArray(b.parts) && b.parts.some((d) => isObject(d) && d.n === n));
  return first === -1 || first === at ? String(n) : `${at}:${n}`;
}

/** The instruction states a run holds: his change is being made, so the answer that sent it stands. */
const TAKEN = ['working', 'needs_you'] as const;

/** One page in the reader's memory. */
type Remembered = { v?: number; at?: string; done?: number[]; answers?: Record<string, PlanAnswer> };

/** One version of a plan as the version picker lists it. */
export type PlanVersion = { version: number; at: string; by: string | null; live: boolean; blocks: unknown[] };

/** What `pagePlan` answers. */
export type PagePlan = {
  page: string;
  version: number;
  /** The version this reader last read, or `null` for a first read. */
  read: number | null;
  read_at: string | null;
  /** What changed between the version they last read and the live one; empty when they read the live one. */
  changes: PageChange[];
  /** The decisions that were answered when they last read, by number. */
  done: number[];
  answers: Record<string, PlanAnswer>;
  versions: PlanVersion[];
};

const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v: unknown, most: number): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= most;

export function methods(deps: RecordDeps) {
  const { kernel, sql, guard, no, clock, tail } = deps;

  const stray = (args: Raw, takes: readonly string[]): Refusal | null => {
    const key = Object.keys(args).find((k) => !takes.includes(k));
    return key === undefined ? null : { code: 'FIELD_UNKNOWN', fix: `${key} is not something this call takes. It takes ${takes.join(', ')}.`, at: key, allowed: [...takes] };
  };

  /** Every version of a page written as a document, newest first, or `null` where there is none. */
  const versionsOf = (slug: string): { version: number; at: string; body: Raw; live: boolean }[] =>
    sql
      .all<{ version: number; body: string; created_at: string; superseded_at: string | null }>(
        "SELECT version, body, created_at, superseded_at FROM declaration WHERE id = ? AND kind = 'page' AND retired = 0 ORDER BY version DESC LIMIT ?",
        `page.${slug}`,
        PLAN_VERSIONS_SHOWN,
      )
      .map((r) => ({ version: r.version, at: r.created_at, body: JSON.parse(r.body) as Raw, live: r.superseded_at === null }));

  const blocksOf = (body: Raw): unknown[] => (Array.isArray(body.blocks) ? body.blocks : []);

  /** The page a call names, as this caller may open it, or why not: the read `pageFor` answers is the reader's sight. */
  const opened = (ctx: CallContext, given: unknown): { slug: string; live: { version: number; body: Raw }; all: ReturnType<typeof versionsOf> } | Refusal => {
    if (!isText(given, 80)) return { code: 'REQUIRED_MISSING', fix: 'page: is the page, by its address.', at: 'page' };
    const slug = slugify(given);
    const read = deps.pageFor?.(ctx, slug);
    if (read !== undefined && !read.ok) return 'refusal' in read ? read.refusal : { code: 'ROW_UNKNOWN', fix: `There is no page called ${slug}.`, at: 'page' };
    const all = versionsOf(slug);
    const live = all.find((v) => v.live);
    if (live === undefined || !isObject(live.body.doc)) return { code: 'ROW_UNKNOWN', fix: `There is no recap, plan or report called ${slug}.`, at: 'page' };
    return { slug, live, all };
  };

  /** The person a call is for: a person in the app, never a token. */
  const personOf = (ctx: CallContext): string | null => (ctx.principal.kind === 'person' ? ctx.principal.id : null);

  const memoryOf = (person: string): Record<string, Remembered> => {
    const kept = kernel.prefsOf(person)[PAGES_READ];
    return isObject(kept) ? (kept as Record<string, Remembered>) : {};
  };

  /** One page's memory written back, the least lately read pages let go past `PAGES_KEPT`. */
  const remember = (person: string, slug: string, page: Remembered): void => {
    const all = { ...memoryOf(person), [slug]: page };
    const kept = Object.entries(all)
      .sort(([, x], [, y]) => String(y.at ?? '').localeCompare(String(x.at ?? '')))
      .slice(0, PAGES_KEPT);
    kernel.setPref(person, PAGES_READ, Object.fromEntries(kept));
  };

  return {
    /**
     * A plan as one reader stands with it: the live version, the version they last read and what changed since, the
     * answers they gave on it, and every version with its blocks for the picker. READ+, writing nothing.
     */
    async pagePlan(args: Raw | undefined, ctx: CallContext): Promise<Result<PagePlan>> {
      const stop = guard(ctx, 'read');
      if (stop) return { ok: false, refusal: stop };
      const a = isObject(args) ? args : {};
      const extra = stray(a, ['page']);
      if (extra) return { ok: false, refusal: extra };
      const got = opened(ctx, a.page);
      if ('code' in got) return { ok: false, refusal: got };
      const person = personOf(ctx);
      const mine = person === null ? {} : (memoryOf(person)[got.slug] ?? {});
      const read = typeof mine.v === 'number' ? mine.v : null;
      const was = read === null ? undefined : got.all.find((v) => v.version === read);
      const changes = was === undefined || read === got.live.version ? [] : pageChanges(blocksOf(was.body), blocksOf(got.live.body));
      const versions: PlanVersion[] = got.all.map((v) => {
        const doc = isObject(v.body.doc) ? v.body.doc : {};
        return { version: v.version, at: typeof doc.written === 'string' ? doc.written : v.at, by: typeof doc.by === 'string' ? doc.by : null, live: v.live, blocks: blocksOf(v.body) };
      });
      return ok({
        page: got.slug,
        version: got.live.version,
        read,
        read_at: typeof mine.at === 'string' ? mine.at : null,
        changes,
        done: Array.isArray(mine.done) ? mine.done.filter((n) => Number.isInteger(n)) : [],
        answers: isObject(mine.answers) ? mine.answers : {},
        versions,
      });
    },

    /** The reader has read a version of a page, and these decisions stood answered when they did. A person only. */
    async pageRead(args: Raw | undefined, ctx: CallContext): Promise<Result<{ page: string; read: number }>> {
      const stop = guard(ctx, 'read');
      if (stop) return { ok: false, refusal: stop };
      const person = personOf(ctx);
      if (person === null) return no('NEEDS_BROWSER_SESSION', 'What a person has read is theirs; an agent reading a page reads nothing for them.', { at: 'principal' });
      const a = isObject(args) ? args : {};
      const extra = stray(a, ['page', 'version', 'done']);
      if (extra) return { ok: false, refusal: extra };
      const got = opened(ctx, a.page);
      if ('code' in got) return { ok: false, refusal: got };
      const v = a.version;
      if (!(typeof v === 'number' && Number.isInteger(v) && got.all.some((x) => x.version === v)))
        return no('VALUE_MALFORMED', `version: is a version of ${got.slug}, 1 to ${got.live.version}.`, { at: 'version' });
      const done = a.done;
      if (done !== undefined && !(Array.isArray(done) && done.length <= 200 && done.every((n) => Number.isInteger(n) && (n as number) > 0)))
        return no('VALUE_MALFORMED', 'done: is the numbers of the decisions answered as they read, such as [1, 4].', { at: 'done' });
      const mine = memoryOf(person)[got.slug] ?? {};
      remember(person, got.slug, { ...mine, v, at: new Date(clock.now()).toISOString(), ...(done === undefined ? {} : { done: [...new Set(done as number[])].sort((x, y) => x - y) }) });
      return tail(ok({ page: got.slug, read: v }));
    },

    /**
     * His answer to one decision on a plan: agree, or change with what it should be instead, which goes to the session
     * that wrote the plan; or `undo`, which takes his answer back and the change with it while no run has taken it. The
     * owner's, in the app.
     *
     * `block` is the decisions block's place among the page's blocks, from 0, where two blocks number a decision the
     * same; left out, the first block that holds the number. `decided` is the decision Work wrote where the page
     * answered the question too. `dry` with `undo` asks whether it may be taken back and changes nothing: the page asks
     * first, so it never takes back the answer in Work and then hears the page's is held.
     *
     * A CHANGE A RUN HAS TAKEN IS NOT TAKEN BACK HERE: the answer stays, and the refusal says who is making it. One the
     * run already made says so too. One nobody took, or that ran out, goes with the answer.
     */
    async planAnswer(args: Raw | undefined, ctx: CallContext): Promise<Result<{ page: string; n: number; answer: PlanAnswer | null; to: string | null; decided?: string }>> {
      const person = personOf(ctx);
      if (person === null) return no('NEEDS_BROWSER_SESSION', 'A decision on a plan is answered by the person, in BrainDog.', { at: 'principal' });
      const stop = guard(ctx, 'owner');
      if (stop) return { ok: false, refusal: stop };
      const a = isObject(args) ? args : {};
      const extra = stray(a, ['page', 'n', 'word', 'said', 'undo', 'block', 'decided', 'dry']);
      if (extra) return { ok: false, refusal: extra };
      const got = opened(ctx, a.page);
      if ('code' in got) return { ok: false, refusal: got };
      const n = a.n;
      const blocks = blocksOf(got.live.body);
      const given = a.block;
      if (given !== undefined && !(typeof given === 'number' && Number.isInteger(given) && isObject(blocks[given]) && (blocks[given] as Raw).kind === 'decisions'))
        return no('VALUE_MALFORMED', `block: is the place of a decisions block on ${got.slug}, from 0.`, { at: 'block' });
      const at = typeof given === 'number' ? given : blocks.findIndex((b) => isObject(b) && b.kind === 'decisions' && Array.isArray(b.parts) && b.parts.some((d) => isObject(d) && d.n === n));
      const parts = at >= 0 && isObject(blocks[at]) && Array.isArray((blocks[at] as Raw).parts) ? ((blocks[at] as Raw).parts as unknown[]) : [];
      const decision = typeof n === 'number' ? (parts.find((d) => isObject(d) && d.n === n) as Raw | undefined) : undefined;
      if (decision === undefined) return no('ROW_UNKNOWN', `There is no decision ${String(n)} on ${got.slug}.`, { at: 'n' });
      if (a.decided !== undefined && !(typeof a.decided === 'string' && /^D[1-9][0-9]*$/u.test(a.decided)))
        return no('VALUE_MALFORMED', 'decided: is the decision Work wrote for it, such as D12.', { at: 'decided' });
      const mine = memoryOf(person)[got.slug] ?? {};
      const answers = { ...(isObject(mine.answers) ? mine.answers : {}) };
      const key = answerSlot(blocks, at, n as number);
      if (a.undo === true) {
        const was = answers[key];
        const told = was?.sent ? kernel.instruction(was.sent.id) : null;
        if (was?.sent && told !== null) {
          if ((TAKEN as readonly string[]).includes(told.state))
            return no('TRANSITION_ILLEGAL', `${told.taken_by ?? was.sent.run} is already making that change, so the answer stands. Tell it to stop from Agents first.`, { at: 'undo' });
          if (told.state === 'done') return no('TRANSITION_ILLEGAL', `${told.taken_by ?? was.sent.run} already made that change, so the answer stands.`, { at: 'undo' });
        }
        const decided = was?.decided;
        if (a.dry === true) return ok({ page: got.slug, n: n as number, answer: null, to: null, ...(decided ? { decided } : {}) });
        if (was?.sent && told !== null && (told.state === 'sent' || told.state === 'seen')) {
          const back = kernel.withdrawInstruction({ actor: person, principal: { kind: 'person' } } as WriteContext, was.sent.id);
          if (!back.ok) return back as Result<never>;
        }
        delete answers[key];
        remember(person, got.slug, { ...mine, answers });
        return tail(ok({ page: got.slug, n: n as number, answer: null, to: null, ...(decided ? { decided } : {}) }));
      }
      if (a.dry !== undefined) return no('VALUE_MALFORMED', 'dry: goes with undo, to ask whether an answer may be taken back.', { at: 'dry' });
      if (!(DECISION_WORDS as readonly unknown[]).includes(a.word)) return no('ENUM_VALUE_UNKNOWN', `word: is ${DECISION_WORDS.join(' or ')}.`, { at: 'word', allowed: DECISION_WORDS });
      const word = a.word as DecisionWord;
      if (word === 'change' && !isText(a.said, SAID_MOST)) return no('REQUIRED_MISSING', `said: is what it should be instead, in your words, at most ${SAID_MOST} letters.`, { at: 'said' });
      if (word === 'agree' && a.said !== undefined) return no('VALUE_MALFORMED', 'said: goes with a change. Agree keeps the decision as written.', { at: 'said' });
      const doc = isObject(got.live.body.doc) ? got.live.body.doc : {};
      const run = typeof doc.by === 'string' && /^S[1-9][0-9]*$/u.test(doc.by) ? doc.by : null;
      let sent: PlanAnswer['sent'];
      if (word === 'change' && run !== null) {
        const title = typeof got.live.body.title === 'string' ? got.live.body.title : got.slug;
        const told = kernel.instruct({ actor: person, principal: { kind: 'person' } } as WriteContext, {
          said: `On the plan "${title}", decision ${String(n)}, "${String(decision.call)}": ${(a.said as string).trim()}`,
          to_run: run,
        });
        if (!told.ok) return told as Result<never>;
        sent = { id: told.value.id, run };
      }
      const answer: PlanAnswer = {
        word,
        ...(word === 'change' ? { said: (a.said as string).trim() } : {}),
        at: new Date(clock.now()).toISOString(),
        v: got.live.version,
        ...(sent ? { sent } : {}),
        ...(typeof a.decided === 'string' ? { decided: a.decided } : {}),
      };
      answers[key] = answer;
      remember(person, got.slug, { ...mine, answers });
      return tail(ok({ page: got.slug, n: n as number, answer, to: run }));
    },
  };
}

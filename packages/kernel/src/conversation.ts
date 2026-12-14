/**
 * A Claude Code session kept as a conversation (agents rewrite, conversations; kernel migration 49).
 *
 * WHAT A CONVERSATION IS HERE: the lines the session's own hooks wrote, one per moment, each from what Claude Code
 * handed that hook on standard input and from nothing else. His ask; each step the agent took, as the tool, a short
 * safe label, whether it worked, how long it took and how big its answer was, never the answer; a builder started and
 * finished, with the first lines of its report; the context summarised; the turn's answer; the session's start and end.
 * A SESSION'S TRANSCRIPT FILE IS NEVER OPENED, LISTED OR READ, here or on his machine (the `no-transcript` gate).
 *
 * KEPT FOR HIM ALONE. The lines are read by the owner in a browser and by nobody else (`agentsBoard`, `conversation`):
 * no token, no agent and no other member is ever handed one. They travel in his export (`data`), and he forgets one
 * conversation whole (`forgetConvo`).
 *
 * CUT TWICE. The hook cuts every text before it is spooled (`conversation-clean.ts`), and `convoLineOf` cuts it again,
 * with `looksLikeCredential` besides, before a line is kept: a key, a password, an address or a phone number never
 * lands, whatever wrote the line. Every field is read by name, by kind: a field not named below is dropped.
 */

import type { Sql } from '@braindog/ports';

import { clipText, cutText, HIDDEN, hisWords } from './conversation-clean.ts';
import { looksLikeCredential, type Json } from './coerce.ts';

/** The kinds of line, each one moment a hook saw. The table's `CHECK` holds the same list (migration 49). */
export const CONVO_KINDS = ['start', 'ask', 'step', 'doing', 'plan', 'bstart', 'bend', 'answer', 'fail', 'compact', 'notice', 'permit', 'end', 'gap', 'model'] as const;
export type ConvoKind = (typeof CONVO_KINDS)[number];

/** What a step was, so a turn says it in a few groups (Read, Edited, Ran...) and not as two hundred lines. */
export const STEP_GROUPS = ['read', 'search', 'web', 'edit', 'run', 'browser', 'slack', 'record', 'page', 'build', 'msg', 'dep', 'rep', 'other'] as const;
export type StepGroup = (typeof STEP_GROUPS)[number];

/** The kinds of card a step can leave in a turn: a picture, a deploy, a page, a draft, a question. */
export const CARD_KINDS = ['shot', 'deploy', 'page', 'draft', 'asks'] as const;

/** One line as it is kept: the hook's own id for it, when, what kind, and its fields, already cut. */
export type ConvoLine = { id: string; at: string; kind: ConvoKind; body: Record<string, Json> };
/** A kept line with its place in the table, which orders two lines of one instant. */
export type KeptLine = ConvoLine & { seq: number };

/** The most lines one call sends, and the most a conversation's read hands back at once. */
export const CONVO_SEND_MOST = 500;
export const CONVO_READ_MOST = 20_000;

/* THE LONGEST EACH TEXT IS KEPT, in characters: an ask and an answer whole for nearly every turn, a label a line. */
const MOST = { ask: 4_000, answer: 8_000, label: 160, file: 240, report: 600, err: 300, note: 300, item: 200, name: 80 } as const;

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * A text with what reads as a key said `[hidden]`, as `record/src/scrub.ts` `keysHidden` hides it: a word that reads as
 * one, and a line that still reads as one after that.
 */
export function keyless(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      if (!looksLikeCredential(line)) return line;
      const kept = line
        .split(/(\s+)/u)
        .map((word) => (word.trim() !== '' && looksLikeCredential(word) ? HIDDEN : word))
        .join('');
      return looksLikeCredential(kept) ? HIDDEN : kept;
    })
    .join('\n');
}

/** A text cut on both rules and held to `most`; `null` when nothing is left. */
function said(x: unknown, most: number): string | null {
  if (typeof x !== 'string') return null;
  const { text } = clipText(keyless(cutText(x)), most);
  return text === '' ? null : text;
}

const count = (x: unknown, most = 1e9): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), most) : null);
const oneOf = <T extends string>(list: readonly T[], x: unknown): T | null => (typeof x === 'string' && (list as readonly string[]).includes(x) ? (x as T) : null);
const word = (x: unknown, most = 64): string | null => (typeof x === 'string' && x !== '' && x.length <= most && /^[A-Za-z0-9._:@/+-]+$/u.test(x) ? x : null);

/** The fields of a body, each read by `read`, those that read as nothing left out. */
function fields(raw: Record<string, unknown>, read: Record<string, (x: unknown) => Json | null>): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const [key, of] of Object.entries(read)) {
    if (raw[key] === undefined) continue;
    const v = of(raw[key]);
    if (v !== null && v !== '') out[key] = v;
  }
  return out;
}

/** A card a step left, read by its kind, or `null`. */
function cardOf(x: unknown): Json | null {
  if (!isObject(x)) return null;
  const kind = oneOf(CARD_KINDS, x.kind);
  if (kind === null) return null;
  const body =
    kind === 'shot'
      ? fields(x, { caption: (v) => said(v, MOST.label) })
      : kind === 'deploy'
        ? fields(x, { what: (v) => said(v, MOST.label) })
        : kind === 'page'
          ? fields(x, { slug: (v) => word(v, 120), title: (v) => said(v, MOST.label), type: (v) => word(v, 40), version: (v) => count(v) })
          : kind === 'draft'
            ? fields(x, { where: (v) => said(v, MOST.name), to: (v) => said(v, MOST.name) })
            : fields(x, { q: (v) => said(v, MOST.report), id: (v) => word(v, 64) });
  return { kind, ...body };
}

/** A plan's items, `[{text, done}]`, at most forty. */
function itemsOf(x: unknown): Json | null {
  if (!Array.isArray(x)) return null;
  const items = x
    .slice(0, 40)
    .filter(isObject)
    .map((i) => ({ text: said(i.text, MOST.item), done: i.done === true }))
    .filter((i): i is { text: string; done: boolean } => i.text !== null);
  return items;
}

const yes = (x: unknown): boolean | null => (typeof x === 'boolean' ? x : null);

/** What each kind keeps, field by field. Anything else a line carries is dropped. */
const READ: Record<ConvoKind, Record<string, (x: unknown) => Json | null>> = {
  start: { src: (x) => oneOf(['startup', 'resume', 'clear', 'compact', 'fork'] as const, x), model: (x) => word(x, 80) },
  ask: { text: (x) => said(x, MOST.ask), pics: (x) => count(x, 99), cut: yes, cmd: yes },
  step: {
    tool: (x) => word(x, 120),
    label: (x) => said(x, MOST.label),
    g: (x) => oneOf(STEP_GROUPS, x),
    ok: yes,
    ms: (x) => count(x),
    size: (x) => count(x),
    file: (x) => said(x, MOST.file),
    a: (x) => word(x, 64),
    err: (x) => said(x, MOST.err),
    d: (x) => said(x, MOST.label),
    card: cardOf,
    ba: (x) => word(x, 64),
    bname: (x) => said(x, MOST.name),
    bsteps: (x) => count(x),
    btok: (x) => count(x),
    bms: (x) => count(x),
  },
  doing: {
    tool: (x) => word(x, 120),
    label: (x) => said(x, MOST.label),
    a: (x) => word(x, 64),
    q: (x) => said(x, MOST.report),
    opts: (x) => (Array.isArray(x) ? x.slice(0, 6).flatMap((o) => ((t) => (t === null ? [] : [t]))(said(o, MOST.name))) : null),
  },
  plan: { items: itemsOf, op: (x) => oneOf(['add', 'done'] as const, x), id: (x) => word(x, 64), text: (x) => said(x, MOST.item) },
  bstart: { a: (x) => word(x, 64), name: (x) => said(x, MOST.name) },
  bend: { a: (x) => word(x, 64), name: (x) => said(x, MOST.name), report: (x) => said(x, MOST.report) },
  answer: { text: (x) => said(x, MOST.answer), cut: yes },
  fail: { text: (x) => said(x, MOST.note), why: (x) => word(x, 40) },
  compact: { phase: (x) => oneOf(['pre', 'post'] as const, x), trigger: (x) => oneOf(['manual', 'auto'] as const, x), size: (x) => count(x) },
  notice: { type: (x) => word(x, 40), text: (x) => said(x, MOST.note) },
  permit: { tool: (x) => word(x, 120), label: (x) => said(x, MOST.label) },
  end: { reason: (x) => word(x, 40) },
  gap: { n: (x) => count(x), why: (x) => word(x, 40) },
  model: { from: (x) => word(x, 80), to: (x) => word(x, 80) },
};

/**
 * One line as the hook sent it (`{ id, t, k, ...fields }`), read into what is kept, or `null` for one that is not a
 * line: no id, an unknown kind. A time that does not read, or that is past `now` by more than five minutes, is `now`.
 */
export function convoLineOf(raw: unknown, now: number): ConvoLine | null {
  if (!isObject(raw)) return null;
  const id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{6,64}$/u.test(raw.id) ? raw.id : null;
  const kind = oneOf(CONVO_KINDS, raw.k);
  if (id === null || kind === null) return null;
  const ms = typeof raw.t === 'string' ? Date.parse(raw.t) : NaN;
  const at = new Date(Number.isFinite(ms) && ms <= now + 300_000 ? ms : now).toISOString();
  const body = fields(raw, READ[kind]);
  /* AN ASK IS HIS WORDS ALONE, whatever command sent it: a client's own turn is no ask (`hisWords`). */
  if (kind === 'ask') {
    const said = hisWords(typeof body.text === 'string' ? body.text : '');
    if (said === '') return null;
    body.text = said;
  }
  return { id, at, kind, body };
}

/** Lines kept for `run`, each once by its id: answers how many were new. */
export function keepConvo(sql: Sql, run: string, lines: readonly ConvoLine[]): number {
  let added = 0;
  sql.transactionSync(() => {
    for (const l of lines) {
      const before = sql.one<{ n: number }>('SELECT count(*) AS n FROM convo_line WHERE run = ? AND lid = ?', run, l.id)?.n ?? 0;
      if (before > 0) continue;
      sql.exec('INSERT INTO convo_line (run, lid, at, kind, body) VALUES (?, ?, ?, ?, ?)', run, l.id, l.at, l.kind, JSON.stringify(l.body));
      added++;
      /* A NEW PROMPT BEGINS A STRETCH (14 Dec): his words are the one thing that says the session is at a new piece of work,
         so `stretch_at` moves to when he spoke, in place, and only forward. A call after an hour's quiet used to move it, and
         a session waiting on its builders lost the step it had left (`leftFreshStep`). */
      if (l.kind === 'ask')
        sql.exec(
          "UPDATE entry SET fields = json_set(fields, '$.stretch_at', ?) WHERE id = ? AND json_extract(fields, '$.stretch_at') IS NOT NULL AND json_extract(fields, '$.stretch_at') < ?",
          l.at,
          run,
          l.at,
        );
    }
  });
  return added;
}

/** A run's lines in the order they happened, `from` and `to` as instants, at most `most`, the latest kept. */
export function convoOf(sql: Sql, run: string, opts: { from?: string; to?: string; most?: number } = {}): KeptLine[] {
  const most = Math.max(1, Math.min(opts.most ?? CONVO_READ_MOST, CONVO_READ_MOST));
  const rows = sql.all<{ seq: number; lid: string; at: string; kind: string; body: string }>(
    `SELECT seq, lid, at, kind, body FROM convo_line WHERE run = ? AND at >= ? AND at <= ? ORDER BY at DESC, seq DESC LIMIT ?`,
    run,
    opts.from ?? '',
    opts.to ?? '9999',
    most,
  );
  return rows
    .reverse()
    .map((r) => {
      let body: Record<string, Json> = {};
      try {
        const parsed = JSON.parse(r.body) as unknown;
        if (isObject(parsed)) body = parsed as Record<string, Json>;
      } catch {
        /* A body that does not read is an empty one; the line still says when and what. */
      }
      return { seq: r.seq, id: r.lid, at: r.at, kind: r.kind as ConvoKind, body };
    });
}

/** The runs that kept lines since `since`, each with how many, its first and its last. */
export function convoRuns(sql: Sql, since: string): { run: string; n: number; first: string; last: string }[] {
  return sql.all<{ run: string; n: number; first: string; last: string }>(
    'SELECT run, count(*) AS n, min(at) AS first, max(at) AS last FROM convo_line WHERE at >= ? GROUP BY run ORDER BY last DESC',
    since,
  );
}

/** Whether `run` kept any line at all, at any time. */
export const hasConvo = (sql: Sql, run: string): boolean => sql.one<{ n: number }>('SELECT count(*) AS n FROM (SELECT 1 FROM convo_line WHERE run = ? LIMIT 1)', run)?.n === 1;

/**
 * How long a conversation's line is kept, in days, and the most lines one sweep lets go. A finished automation run is
 * kept ninety days (`flow.ts` `pruneRuns`), and a session's lines are the same kind of thing: what an agent did, read
 * on its page while it matters. Without a rule the table only grew, a line a step of every session, for good.
 */
export const CONVO_KEPT_DAYS = 90;
export const CONVO_PRUNE_MOST = 5_000;

/**
 * The lines older than `CONVO_KEPT_DAYS`, at most `CONVO_PRUNE_MOST` of them, the oldest first, let go: the hourly sweep
 * takes the next. By `convo_line_at`, so a sweep with nothing old reads one step of the index. Answers how many went.
 */
export function pruneConvo(sql: Sql, nowMs: number): number {
  const before = new Date(nowMs - CONVO_KEPT_DAYS * 86_400_000).toISOString();
  const old = sql.all<{ seq: number }>('SELECT seq FROM convo_line WHERE at < ? ORDER BY at LIMIT ?', before, CONVO_PRUNE_MOST);
  if (old.length > 0) sql.exec('DELETE FROM convo_line WHERE seq IN (SELECT value FROM json_each(?))', JSON.stringify(old.map((r) => r.seq)));
  return old.length;
}

/** Every line of `run` taken away: "Forget this conversation". Answers how many went. */
export function forgetConvo(sql: Sql, run: string): number {
  const n = sql.one<{ n: number }>('SELECT count(*) AS n FROM convo_line WHERE run = ?', run)?.n ?? 0;
  sql.exec('DELETE FROM convo_line WHERE run = ?', run);
  return n;
}


/**
 * One thing waiting on the reader's word, in the one shape Needs you draws and answers in place (`AskRow.svelte`).
 *
 * FOUR KINDS, ONE ROW. A question or a decision the record holds (`governance.open`), answered with one of its options
 * (`decide`); a message an agent sent back that needs the reader (an instruction answered `needs_you`), answered with a
 * reply; a task handed back to check or blocked, answered by moving its state; and a tool permission a session waits on
 * (`permit.ts`), answered to that session's hook and never a decision. Each says the question, who asked
 * and when, what answering does, and the answers, the one it would take by default first.
 *
 * PLAIN DATA, so a page can hand an `AskItem` to the same row (Lane P's pages reuse it): nothing here reads the network.
 * PURE: `ask.test.ts` holds each.
 */

import type { QueueQuestion } from '@braindog/kernel';

import type { Fields } from '../record/schema.ts';
import type { ToldNeed } from '../record/told-live.ts';
import type { Shape } from './board.ts';
import type { SessionLine, TaskRow } from './whose.ts';

export type AskAnswer = {
  key: string;
  label: string;
  /** The answer it takes if nobody says otherwise: drawn first, filled. */
  primary?: boolean;
  /** What happens when it is pressed, said after. */
  said?: string | null;
  /** It cannot be taken back. */
  hard?: boolean;
  /** For a task: the change it writes. */
  patch?: Fields;
  /** For a message: this answer opens a line to type the reply in. */
  typed?: boolean;
};

export type AskItem = {
  kind: 'asked' | 'told' | 'task' | 'permit';
  /** The question, short. */
  q: string;
  /** What answering does, or the context it was asked in, in a line or two. */
  effect: string | null;
  /** Who asked: a session's name and its run, a rule, a person. */
  from: { name: string; run: string | null } | null;
  /** When it was asked, as an instant. */
  at: string | null;
  /** Why it needs the reader in two words, where the record says: "Your money", "Hard to undo". */
  you: string | null;
  /** What it holds up, as `whose.ts` worked it out: "an agent waits on it". */
  held: string | null;
  /** Its project, by number, for the mark and name beside it. */
  project: number | null;
  answers: AskAnswer[];
  /** One short line under the answers, where one of the usual answers is not offered and the record says why. */
  note?: string | null;
  /**
   * For a task: its number, the version it was read at, so the change is written over what was read, and what it held
   * before, so the change can be put back.
   */
  task?: { seq: number; version?: number | undefined; was: Fields } | undefined;
};

/** The recommended answer first, the rest in the order they came. */
const firstPrimary = (answers: AskAnswer[]): AskAnswer[] => [...answers.filter((a) => a.primary), ...answers.filter((a) => !a.primary)];

/** Why a question needs the reader, where the record says: money it moves, or an answer that cannot be taken back. */
function youOf(q: Pick<QueueQuestion, 'options'> & { money?: unknown }): string | null {
  if (q.money !== undefined && q.money !== null) return 'Your money';
  if (q.options.some((o) => o.hard === true || (o.files?.length ?? 0) > 0)) return 'Hard to undo';
  return null;
}

const LINK = /\bhttps?:\/\/\S+/u;

/**
 * A question as its row asks it: its first sentence, with a sentence that only points at a link left out (the panel
 * and the question's own page hold the link). What it says after that is handed back as `rest`.
 */
export function questionOf(text: string): { q: string; rest: string | null } {
  const plain = text.replace(/\s+/gu, ' ').trim();
  const sentences = plain.split(/(?<=[.?!])\s+(?=["“(\p{Lu}\d])/u);
  const kept = sentences.filter((x) => !LINK.test(x));
  if (kept.length === 0) return { q: plain.replace(new RegExp(LINK.source, 'gu'), '').replace(/[\s:]+$/u, '').trim() || plain, rest: null };
  return { q: kept[0]!, rest: kept.length > 1 ? kept.slice(1).join(' ') : null };
}

/** A question or decision the record holds. `asker` names who filed it where no session did ("Claude Code", a person). */
export function askOfQuestion(q: QueueQuestion, sessions: readonly SessionLine[], project: number | null, held: string | null, asker: string | null = null): AskItem {
  const run = q.run?.id ?? null;
  const session = run === null ? null : (sessions.find((s) => s.run === run) ?? null);
  const pick = q.options.find((o) => o.recommended) ?? null;
  const asked = questionOf(q.question);
  const effect = (q.does?.trim() || pick?.because?.trim() || q.why?.trim() || asked.rest || '') || null;
  return {
    kind: 'asked',
    q: asked.q,
    effect,
    from: session ? { name: session.name, run } : run !== null ? { name: asker ?? 'An agent', run } : asker ? { name: asker, run: null } : null,
    at: q.at ?? null,
    you: youOf(q as QueueQuestion & { money?: unknown }),
    held,
    project: project ?? session?.project ?? null,
    answers: firstPrimary(q.options.map((o) => ({ key: o.key, label: o.label, primary: o.recommended, said: o.because?.trim() || null, ...(o.hard ? { hard: true } : {}) }))),
  };
}

/** A message an agent sent back that needs the reader. */
export function askOfMessage(n: ToldNeed, at: string | null, project: number | null, held: string | null): AskItem {
  const quick = n.quick.map((label, i) => ({ key: `q${i}`, label, primary: i === 0 }));
  return {
    kind: 'told',
    q: n.line,
    effect: n.about && n.about !== n.line ? n.about : null,
    from: { name: n.who, run: null },
    at,
    you: null,
    held,
    project,
    answers: [...quick, { key: 'reply', label: quick.length > 0 ? 'Say more' : 'Reply', typed: true, primary: quick.length === 0 }],
  };
}

/**
 * A task handed back to check, or blocked, that is the reader's to move: Looks done or Send back, Unblocked or Drop.
 * SEND BACK goes to the agent that had it, as Doing, where one did; else it is open again.
 */
export function askOfTask(t: TaskRow, s: Shape, held: string | null, project: number | null): AskItem | null {
  if (!s.state) return null;
  const state = String(t.fields[s.state] ?? '');
  const title = String(t.fields[s.title] ?? '').trim();
  const dropped = s.done.find((v) => v !== s.tickTo) ?? null;
  const agent = s.agent ? String(t.fields[s.agent] ?? '').trim() : '';
  const taken = s.states.includes('doing') ? 'doing' : s.fresh;
  const blocked = state !== 'review' && s.waiting.includes(state) && state !== s.waiting[0];
  const answers: AskAnswer[] = blocked
    ? [
        ...(s.fresh ? [{ key: 'open', label: 'Unblocked', primary: true, said: 'Back on your list.', patch: { [s.state]: s.fresh } }] : []),
        ...(dropped ? [{ key: 'drop', label: 'Drop', said: 'Dropped.', patch: { [s.state]: dropped } }] : []),
      ]
    : [
        ...(s.tickTo ? [{ key: 'done', label: 'Looks done', primary: true, said: 'Marked done.', patch: { [s.state]: s.tickTo } }] : []),
        ...(agent !== '' && taken
          ? [{ key: 'back', label: 'Send back', said: 'Sent back to the agent.', patch: { [s.state]: taken } }]
          : s.fresh
            ? [{ key: 'back', label: 'Not yet', said: 'Back on your list.', patch: { [s.state]: s.fresh } }]
            : []),
      ];
  if (answers.length === 0) return null;
  return {
    kind: 'task',
    /* A PLAIN QUESTION, as the mockup asks one ("Do these look like your blobs?"), never a "Check:" or "Unblock:"
       label: the task's own words, then what is asked of them. */
    q: `${title.replace(/[.!?:;,]+$/u, '')}: ${blocked ? 'can it go ahead?' : 'is it done?'}`,
    effect: s.note ? firstLine(t.fields[s.note]) : null,
    from: agent !== '' ? { name: `${agent.charAt(0).toUpperCase()}${agent.slice(1)}`, run: null } : null,
    at: t.updated ?? t.created ?? null,
    you: null,
    held,
    project,
    answers,
    task: { seq: t.seq, version: t.version, was: { [s.state]: state } },
  };
}

/** The first line of a long text, cut at a sentence where one ends near the start. */
export function firstLine(v: unknown, most = 160): string | null {
  if (typeof v !== 'string') return null;
  const line = v.split(/\r?\n/u).map((l) => l.trim()).find((l) => l !== '' && !/^#+\s*$/u.test(l));
  if (!line) return null;
  const plain = line.replace(/^#+\s*/u, '').replace(/\*\*|__|`/gu, '');
  if (plain.length <= most) return plain;
  const cut = plain.slice(0, most);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; '));
  return stop > most / 2 ? cut.slice(0, stop + 1) : `${cut.replace(/\s+\S*$/u, '')}…`;
}

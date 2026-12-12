/**
 * What one line of the owner's "since you last looked" says on its card (Duet build of 12 Dec): who did it, in one
 * title, a line under it, and its tone. `whatsNew` hands every line its card, so Today's card and the bell draw the line
 * as it is said here and never work it out from the log's own words.
 *
 *   - WHO: an agent by its name and its session (Claude Duet, Claude Code), Slash, a person (You for the reader), a
 *     project when the line is the project's own and nobody signed it, else BrainDog itself.
 *   - TITLE: what was done and to what, in plain words: Wrote "Week of 7 Dec", Asked: Add a task from an email?,
 *     Finished "Fix the sitemap".
 *   - SUB: the list it is in.
 *   - TONE: `bad` waits on him (a question), `good` is done or answered, `info` is new, `quiet` a small change.
 */

import type { Sql } from '@braindog/ports';
import { DUET, DUET_NAME, type Kernel } from '@braindog/kernel';

import { personNamed } from './methods/instructions.ts';
import { appOfRun } from './run-verified.ts';

export type NewsWho =
  | { kind: 'agent'; agent: string; name: string; run: string | null }
  | { kind: 'project'; id: string; name: string; mark: string | null; hue: number | null }
  | { kind: 'person'; name: string }
  | { kind: 'record'; name: 'BrainDog' };

export type NewsTone = 'info' | 'good' | 'bad' | 'quiet';

export type NewsCard = { who: NewsWho; title: string; sub: string | null; tone: NewsTone };

/** The run that signed a line, as the log's `run_by` says it. */
type RunBy = { run: string; agent: string; client: string | null };

/** What a card is drawn from: the line as `whatsNew` already holds it. */
export type CardLine = {
  actor: string;
  kind: string;
  target: string | null;
  field: string | null;
  to: unknown;
  note: string | null;
  run_by?: RunBy | null;
  register: string | null;
  seq: number | null;
  title: string | null;
};

/** The longest a title quotes of a row's name or a question. */
const QUOTE_MOST = 80;

const cut = (s: string): string => {
  const one = s.replace(/\s+/gu, ' ').trim();
  return [...one].length > QUOTE_MOST ? `${[...one].slice(0, QUOTE_MOST - 1).join('').trimEnd()}…` : one;
};

/** A state's value as words: `in_progress` is "in progress". */
const stateWords = (v: unknown): string => (typeof v === 'string' ? v.replace(/[_-]+/gu, ' ') : 'another state');

/**
 * The cards of one page of lines, read with one look at each list and each project row they name. `reader` is the
 * person reading, said "You". Never fails: a line it cannot say is said by BrainDog, in its kind's words.
 */
export function newsCards(sql: Sql, kernel: Kernel, reader: string | null, lines: readonly CardLine[]): NewsCard[] {
  const lists = new Map<string, { name: string; done: readonly string[]; projects: boolean } | null>();
  const listOf = (id: string | null) => {
    if (id === null) return null;
    if (!lists.has(id)) {
      const d = kernel.register(id) as { name: string; done?: readonly string[]; scopes?: unknown } | undefined;
      lists.set(id, d ? { name: d.name, done: d.done ?? [], projects: d.scopes !== undefined } : null);
    }
    return lists.get(id) ?? null;
  };
  const people = new Map<string, string>();
  const personOf = (id: string): string => {
    if (id === reader) return 'You';
    if (!people.has(id)) people.set(id, personNamed(sql, id));
    return people.get(id)!;
  };

  const whoOf = (line: CardLine): NewsWho => {
    const run = line.run_by ?? null;
    if (run !== null) {
      const name = run.agent === DUET ? DUET_NAME : (appOfRun({ agent: run.agent, client: run.client }) ?? 'An agent');
      return { kind: 'agent', agent: run.agent, name, run: run.run };
    }
    if (line.actor === 'slash') return { kind: 'agent', agent: 'slash', name: 'Slash', run: null };
    if (line.actor.startsWith('p_')) return { kind: 'person', name: personOf(line.actor) };
    /* A PROJECT'S OWN LINE THAT NOBODY SIGNED (a date it reached, a rule on it): said by the project. */
    const list = listOf(line.register);
    /* ONLY ONE THE READER IS SHOWN: a line whose title was held from her names no project. */
    if (list?.projects === true && line.title !== null && line.target !== null && line.target.startsWith('entry:')) {
      const e = kernel.get(line.target.slice('entry:'.length));
      if (e !== null) {
        const f = e.fields as Record<string, unknown>;
        const mark = ['mark', 'icon', 'glyph'].map((k) => f[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '') ?? null;
        return { kind: 'project', id: kernel.nameOf(e.id), name: kernel.titleOfRow(e.id) ?? kernel.nameOf(e.id), mark, hue: typeof f.hue === 'number' ? f.hue : null };
      }
    }
    return { kind: 'record', name: 'BrainDog' };
  };

  return lines.map((line): NewsCard => {
    const who = whoOf(line);
    const list = listOf(line.register);
    const named = line.title !== null && line.title.trim() !== '' ? cut(line.title) : null;
    const quoted = named === null ? (line.register !== null && line.seq !== null ? 'a row' : 'something') : `“${named}”`;
    const sub = list?.name ?? null;
    switch (line.kind) {
      case 'create':
        return { who, title: `${who.kind === 'agent' ? 'Wrote' : 'Added'} ${quoted}`, sub, tone: 'info' };
      case 'edit':
        return { who, title: `Changed ${quoted}`, sub, tone: 'quiet' };
      case 'state': {
        const done = list !== null && typeof line.to === 'string' && list.done.includes(line.to);
        return done ? { who, title: `Finished ${quoted}`, sub, tone: 'good' } : { who, title: `Moved ${quoted} to ${stateWords(line.to)}`, sub, tone: 'quiet' };
      }
      case 'delete':
      case 'purge':
        return { who, title: `Deleted ${quoted}`, sub, tone: 'quiet' };
      case 'restore':
        return { who, title: `Put back ${quoted}`, sub, tone: 'quiet' };
      case 'link':
        return { who, title: `Linked ${quoted}`, sub, tone: 'quiet' };
      case 'tag':
      case 'untag':
        return { who, title: `${line.kind === 'tag' ? 'Tagged' : 'Untagged'} ${quoted}`, sub, tone: 'quiet' };
      case 'note':
        return { who, title: `Noted on ${quoted}`, sub, tone: 'quiet' };
      case 'suggest':
      case 'propose':
        return { who, title: named === null ? 'Asked you something' : `Asked: ${named}`, sub, tone: 'bad' };
      case 'decide':
        return { who, title: named === null ? 'Answered a question' : `Answered: ${named}`, sub, tone: 'good' };
      case 'resolve':
        return { who, title: named === null ? 'Settled a question' : `Settled: ${named}`, sub, tone: 'quiet' };
      case 'arrive':
        return { who, title: named === null ? 'Something arrived' : `Arrived: ${named}`, sub, tone: 'info' };
      case 'import':
        return { who, title: 'Imported rows', sub, tone: 'info' };
      default: {
        const said = line.note !== null && line.note.trim() !== '' ? cut(line.note) : named ?? line.kind.replace(/[._]+/gu, ' ');
        return { who, title: said.charAt(0).toUpperCase() + said.slice(1), sub, tone: 'quiet' };
      }
    }
  });
}

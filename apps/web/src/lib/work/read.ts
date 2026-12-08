/**
 * Everything the Work screen draws, read in one go: the open tasks, what was finished this week, who the reader is on
 * People, the sessions open now, the questions waiting on the reader, and what agents asked them.
 *
 * EACH THROUGH THE READ IT ALREADY HAS, so nothing new is asked of the record: the list through the shared source
 * (`data/record.ts`, refs turned into numbers with their names and marks), the queue of questions as a page the record
 * draws and holds nowhere (`previewPage`, as Today asks it), the runs open now (`presence`), and what agents handed back
 * (`readToldBack`). A part refused is drawn as empty, never as a broken screen: a guest may read tasks and not People.
 */

import { createClient } from '@braindog/client';
import type { QueueQuestion } from '@braindog/kernel';

import { apiBase } from '../at.ts';
import { open, type Ask } from '../data/record.ts';
import { control, type LiveRun } from '../record/instruct.ts';
import type { Names } from '../record/remote.ts';
import type { Entry, RegisterDecl } from '../record/schema.ts';
import { readToldBack, type ToldBack } from '../record/told-live.ts';
import { addDays, dayIn, shapeOf, type Shape } from './board.ts';
import { readPermits, type PermitOpen } from './permit.ts';
import { TASKS } from './list.ts';
import { refNo, type SessionLine, type SessionState } from './whose.ts';

export type WorkRead = {
  decl: RegisterDecl;
  shape: Shape;
  /** Every task not finished. */
  open: Entry[];
  /** Finished in the last seven days, the latest first. */
  done: Entry[];
  names: Names;
  /** The reader's own People rows, by number. */
  me: ReadonlySet<number>;
  sessions: SessionLine[];
  /** The questions waiting on the reader, ranked by the record, and how many wait in all. */
  questions: QueueQuestion[];
  asked: number;
  told: ToldBack | null;
  /** The tool permissions his sessions wait on now, one per ask (`permit.ts`). */
  permits: PermitOpen[];
  /** `false` where the tasks list could not be read and only what waits on the reader was (`readWorkOrNeeds`). */
  tasks?: boolean;
};

/** How many pages of open tasks one read walks: fifteen hundred tasks. */
const PAGES = 15;
/** The most questions one queue answers. */
const QUESTIONS = 20;

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

async function allOpen(register: string, ask: Ask): Promise<{ entries: Entry[]; names: Names } | null> {
  const src = await open();
  const entries: Entry[] = [];
  let names: Names | null = null;
  let cursor: string | null = null;
  for (let i = 0; i < PAGES; i++) {
    const got = await src.page(register, ask, cursor);
    if (!got.ok) return names === null ? null : { entries, names };
    entries.push(...got.value.entries);
    names = got.value.names;
    cursor = got.value.cursor;
    if (cursor === null) break;
  }
  return names === null ? null : { entries, names };
}

/** The People rows that are the reader: `self` on the list Owner points at. */
async function meOf(shape: Shape): Promise<Set<number>> {
  if (!shape.owner) return new Set();
  const client = createClient({ base: apiBase() });
  const got = await client.list({ register: shape.owner.to, where: 'self is true', limit: 5, fields: ['self'] }).catch(() => null);
  if (!got?.ok) return new Set();
  const rows = (got.value as { rows?: { seq?: unknown }[] }).rows ?? [];
  return new Set(rows.map((r) => r.seq).filter((n): n is number => typeof n === 'number'));
}

/** A run's state as Work says it: asking, working, ready to read, gone quiet, or ended. */
export function stateOfRun(r: Pick<LiveRun, 'state' | 'asked' | 'stopped'>): SessionState {
  if (r.asked) return 'needs_you';
  if (r.state === 'ended') return 'ended';
  if (r.stopped) return 'stopped';
  if (r.state === 'working' || r.state === 'thinking') return 'working';
  if (r.state === 'gone') return 'silent';
  return 'ready';
}

/** The state in a few words for a row: "Working, 14 min in", "Waits on your answer". */
export function wordOfRun(r: Pick<LiveRun, 'for_s' | 'quiet_s'>, state: SessionState): string {
  const mins = (s: number) => Math.max(1, Math.round(s / 60));
  switch (state) {
    case 'needs_you':
      return 'Waits on your answer';
    case 'working':
      return r.for_s >= 60 * 60 * 3 ? 'Working' : `Working, ${mins(r.for_s)} min in`;
    case 'ready':
      return 'Done, ready to read';
    case 'check':
      return 'Done, check it';
    case 'silent':
      return typeof r.quiet_s === 'number' ? `Silent for ${mins(r.quiet_s)} min` : 'Gone quiet';
    case 'stopped':
      return 'Stopped';
    case 'ended':
      return 'Ended';
  }
}

/** The project a run or a message says, by number: `things#3`, or its name. */
export function projectOfHandle(said: string | null, names: Names, to: string | null): number | null {
  if (!said || !to) return null;
  const spoken = new RegExp(`^${to}#(\\d+)$`, 'u').exec(said);
  if (spoken) return Number(spoken[1]);
  const want = said.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '');
  for (const [key, title] of names) {
    if (!key.startsWith(`${to}#`)) continue;
    if (title.trim().toLowerCase().replace(/[^a-z0-9]+/gu, '') === want) return Number(key.slice(to.length + 1));
  }
  return null;
}

/** The runs open now, as Work reads them. */
export function sessionsOf(runs: readonly LiveRun[], names: Names, shape: Shape): SessionLine[] {
  const to = shape.project?.to ?? null;
  return runs.map((r) => {
    const state = stateOfRun(r);
    const project = projectOfHandle(r.project, names, to);
    const pname = project !== null && to ? names.get(`${to}#${project}`) : null;
    const task = r.task ? /#(\d+)$/u.exec(r.task) : null;
    return {
      run: r.run,
      /* BY ITS PROJECT, as the rows beside it name their own: "Kiln session". A run's own title is what it is doing. */
      name: pname ? `${pname} session` : r.agent ? `${r.agent.charAt(0).toUpperCase()}${r.agent.slice(1)} session` : 'A session',
      state,
      word: wordOfRun(r, state),
      task: task ? Number(task[1]) : null,
      project,
    };
  });
}

/** The queue of open questions, as the record ranks it, drawn as a page it holds nowhere. `null` when it cannot be read. */
async function questionsOf(): Promise<{ questions: QueueQuestion[]; asked: number } | null> {
  const client = createClient({ base: apiBase() });
  const body = { page: 'asked-of-you', title: 'Needs you', blocks: [{ kind: 'queue', heading: 'Needs you', source: 'governance.open', limit: QUESTIONS }] };
  const out = await client.call<{ blocks?: unknown }>('previewPage', { body }).catch(() => null);
  if (!out?.ok) return null;
  const blocks = (Array.isArray(out.value.blocks) ? out.value.blocks : []) as { kind?: string; queue?: unknown; matched?: unknown }[];
  const queue = blocks.find((b) => b.kind === 'queue');
  const questions = queue && Array.isArray(queue.queue) ? (queue.queue as QueueQuestion[]).filter((q) => Array.isArray(q.options)) : [];
  const asked = typeof queue?.matched === 'number' ? Math.max(queue.matched, questions.length) : questions.length;
  return { questions, asked };
}

/**
 * Work, read. `null` when the tasks list itself could not be read; any other part refused is read as empty.
 */
/**
 * Work's read. `needsOnly` READS WHAT CAN NEED THE READER AND NOTHING ELSE, for the shell's badge (`needs-count.ts`): only
 * a task in one of the list's waiting states can ask the reader (`asksTheReader`), and whether one does is its own row's
 * to say, so the open tasks are asked in those states alone, and the week's finished tasks and the runs open now, which
 * no count reads, are not asked. Counted by the same rules, the number is Work's (`needs-count.test.ts`). Every task not
 * finished was up to fifteen pages of two hundred, read again once a minute on every screen but Today and Work.
 */
export async function readWork(today: string, needsOnly = false): Promise<WorkRead | null> {
  const src = await open();
  const schema = await src.schema(TASKS);
  if (!schema.ok) return null;
  const decl = schema.value;
  const shape = shapeOf(decl);
  const notDone: Ask = { filters: shape.state && shape.done.length > 0 ? [{ field: shape.state, op: 'not-in', values: [...shape.done] }] : [], q: '' };
  const waiting: Ask | null = shape.state && shape.waiting.length > 0 ? { filters: [{ field: shape.state, op: 'in', values: [...shape.waiting] }], q: '' } : null;
  const doneAsk: Ask | null =
    !needsOnly && shape.state && shape.tickTo
      ? { filters: [{ field: shape.state, op: 'in', values: [shape.tickTo] }], q: '', ...(shape.finished ? { sort: { field: shape.finished, dir: 'desc' as const } } : {}) }
      : null;
  const [openRead, doneRead, me, runs, queue, told, permits] = await Promise.all([
    /* WITH NO WAITING STATE NO TASK ASKS THE READER, so the count reads none. */
    needsOnly ? (waiting ? allOpen(TASKS, waiting) : Promise.resolve({ entries: [], names: new Map() as Names })) : allOpen(TASKS, notDone),
    doneAsk ? src.page(TASKS, doneAsk, null).catch(() => null) : Promise.resolve(null),
    meOf(shape),
    needsOnly
      ? Promise.resolve(null)
      : control(apiBase())
          .presence()
          .catch(() => null),
    questionsOf(),
    readToldBack(apiBase()).catch(() => null),
    readPermits(apiBase()),
  ]);
  if (openRead === null) return null;
  const asked = queue ?? { questions: [], asked: 0 };
  const weekAgo = addDays(today, -7);
  const done =
    doneRead?.ok && shape.finished
      ? doneRead.value.entries.filter((e) => dayIn(e.fields[shape.finished!]) >= weekAgo)
      : [];
  const names = openRead.names;
  return {
    decl,
    shape,
    open: openRead.entries,
    done,
    names,
    me,
    sessions: runs?.ok ? sessionsOf(runs.value, names, shape) : [],
    questions: asked.questions,
    asked: asked.asked,
    told,
    permits,
    tasks: true,
  };
}

/**
 * Work, read; and where the tasks list cannot be read (a record without one, a reader it is not shared with), what waits
 * on the reader all the same: the questions, the permissions sessions wait on and what agents asked back, with no tasks
 * (`tasks: false`), so Needs you always has a home. `null` when not even those could be read.
 */
export async function readWorkOrNeeds(today: string, needsOnly = false): Promise<WorkRead | null> {
  const work = await readWork(today, needsOnly).catch(() => null);
  if (work !== null) return work;
  const decl = { id: TASKS, title: '', fields: [] } as unknown as RegisterDecl;
  const shape = shapeOf(decl);
  const names: Names = new Map();
  const [runs, queue, told, permits] = await Promise.all([
    control(apiBase())
      .presence()
      .catch(() => null),
    questionsOf(),
    readToldBack(apiBase()).catch(() => null),
    readPermits(apiBase()).catch(() => []),
  ]);
  if (queue === null) return null;
  return {
    decl,
    shape,
    open: [],
    done: [],
    names,
    me: new Set(),
    sessions: runs?.ok ? sessionsOf(runs.value, names, shape) : [],
    questions: queue.questions,
    asked: queue.asked,
    told,
    permits,
    tasks: false,
  };
}

/** The task a question is about, by number, where it names one on this list: `tasks#12`. */
export function taskOfQuestion(q: Pick<QueueQuestion, 'about' | 'list'>): number | null {
  if (!q.about) return null;
  const m = /^([a-z_][a-z0-9_]*)#(\d+)$/u.exec(q.about.trim());
  return m && m[1] === TASKS ? Number(m[2]) : null;
}

/** A task's number from a spoken name, `tasks#12`, or a number. */
export const taskNo = (v: unknown): number | null => (typeof v === 'string' ? (/#(\d+)$/u.exec(v) ? Number(/#(\d+)$/u.exec(v)![1]) : refNo(v)) : refNo(v));

export { text as textOf };

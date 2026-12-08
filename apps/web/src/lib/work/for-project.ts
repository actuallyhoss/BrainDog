/**
 * WORK AS ONE PROJECT'S PAGE READS IT (`page/ProjectSheet.svelte`): the same sections by whose move, the same asks and
 * the same words, so the page says of its own work what Work and Today say. The page loads it through `page-writes.ts`,
 * the one file of the page's that names this folder, the first time it opens.
 *
 * ITS OWN READ, NARROWED BY THE RECORD (review of 3 Dec): the page ran Work's whole read, every open task of the record
 * over up to fifteen pages, on opening and on every move of the record. `readProjectWork` asks the record for this
 * project's open tasks alone, and for the questions about it, its tasks and its runs open now, so one about the project
 * itself is never lost behind the record's first twenty. It is never kept under Work's name: it is not Work's whole read.
 */

import { createClient } from '@braindog/client';
import type { QueueQuestion } from '@braindog/kernel';

import { apiBase } from '../at.ts';
import { open, type Ask } from '../data/record.ts';
import { control } from '../record/instruct.ts';
import type { Names } from '../record/remote.ts';
import type { Entry, Filter } from '../record/schema.ts';
import { readToldBack } from '../record/told-live.ts';
import { shapeOf, type Shape } from './board.ts';
import { TASKS } from './list.ts';
import { readPermits } from './permit.ts';
import { sessionsOf, type WorkRead } from './read.ts';
import { PROJECT_WORK_KEPT, questionsWhere, type ProjectAt } from '../page/project-sheet.ts';
import { keptAnswer } from '../data/kept.ts';

/* WHAT THE PAGE TAKES FROM HERE BESIDE ITS READ: what needs the reader, the row that answers one, and Work's kept read. */
export { default as AskRow } from './AskRow.svelte';
export { WORK_KEPT, needsOf } from './needs.ts';

/** How many pages of one project's open tasks one read walks. */
const PAGES = 5;
/** The most questions one queue answers. */
const QUESTIONS = 20;

async function walk(ask: Ask): Promise<{ entries: Entry[]; names: Names } | null> {
  const src = await open();
  const entries: Entry[] = [];
  let names: Names | null = null;
  let cursor: string | null = null;
  for (let i = 0; i < PAGES; i++) {
    const got = await src.page(TASKS, ask, cursor);
    if (!got.ok) return names === null ? null : { entries, names };
    entries.push(...got.value.entries);
    names = got.value.names;
    cursor = got.value.cursor;
    if (cursor === null) break;
  }
  return names === null ? null : { entries, names };
}

/** The People rows that are the reader: `self` on the list Owner points at, as Work reads them. */
async function meOf(shape: Shape): Promise<Set<number>> {
  if (!shape.owner) return new Set();
  const got = await createClient({ base: apiBase() })
    .list({ register: shape.owner.to, where: 'self is true', limit: 5, fields: ['self'] })
    .catch(() => null);
  if (!got?.ok) return new Set();
  const rows = (got.value as { rows?: { seq?: unknown }[] }).rows ?? [];
  return new Set(rows.map((r) => r.seq).filter((n): n is number => typeof n === 'number'));
}

/** The open questions the queue answers for those sentences, each once, in the order the record ranks them. */
async function questionsOf(wheres: readonly string[]): Promise<QueueQuestion[]> {
  const blocks = wheres.map((where) => ({ kind: 'queue', heading: 'Needs you', source: 'governance.open', where, limit: QUESTIONS }));
  const out = await createClient({ base: apiBase() })
    .call<{ blocks?: unknown }>('previewPage', { body: { page: 'asked-of-you', title: 'Needs you', blocks } })
    .catch(() => null);
  if (!out?.ok || !Array.isArray(out.value.blocks)) return [];
  const by = new Map<string, QueueQuestion>();
  for (const b of out.value.blocks as { queue?: unknown }[])
    for (const q of Array.isArray(b.queue) ? (b.queue as QueueQuestion[]) : []) if (Array.isArray(q.options) && !by.has(q.id)) by.set(q.id, q);
  return [...by.values()];
}

/**
 * One project's work, read: its open tasks, who the reader is, the runs open now, the questions about it, and what
 * agents sent back and the permissions they wait on (which the page narrows to it as Work does). `null` where the tasks
 * could not be read or are not filed under this list of projects.
 */
/** How long a project's work asked as its page opened waits for the sheet to take it. */
const EARLY_MS = 15_000;
/** A project's work asked as its page opened (`p/[slug]/+page.ts`), by record and row, with the version it was asked at. */
const early = new Map<string, { at: number; version: number | null; got: Promise<WorkRead | null> }>();

/**
 * ASKED AS THE PAGE OPENS, BESIDE THE PAGE'S OWN READ: the sheet that draws it mounts only once the page has answered,
 * and its work then went out after it, a second wait behind the first. The sheet takes this read (`takeEarly`) where
 * the record has not moved since it was asked.
 */
export function askProjectWork(base: string, at: ProjectAt, version: number | null): void {
  const key = `${base} ${at.spoken}`;
  /* NOR WHERE THE SHEET HOLDS ITS OWN READ AT THIS VERSION, which it draws and asks nothing for. */
  if (keptAnswer(PROJECT_WORK_KEPT, key, version)?.fresh === true) return;
  const was = early.get(key);
  if (was !== undefined && was.version === version && Date.now() - was.at < EARLY_MS) return;
  early.set(key, { at: Date.now(), version, got: readProjectWork(at).catch(() => null) });
}

/** The work asked as the page opened, once, where it was asked at `version` and not long ago; `null` otherwise. */
export function takeEarly(base: string, spoken: string, version: number | null): Promise<WorkRead | null> | null {
  const key = `${base} ${spoken}`;
  const was = early.get(key);
  early.delete(key);
  return was !== undefined && was.version === version && Date.now() - was.at < EARLY_MS ? was.got : null;
}

export async function readProjectWork(at: ProjectAt): Promise<WorkRead | null> {
  const src = await open();
  const schema = await src.schema(TASKS);
  if (!schema.ok) return null;
  const decl = schema.value;
  const shape = shapeOf(decl);
  if (shape.project?.to !== at.register) return null;
  const filters: Filter[] = [{ field: shape.project.field, op: 'in', values: [String(at.seq)] }];
  if (shape.state && shape.done.length > 0) filters.push({ field: shape.state, op: 'not-in', values: [...shape.done] });
  const [tasks, me, runs, told, permits] = await Promise.all([
    walk({ filters, q: '' }),
    meOf(shape),
    control(apiBase())
      .presence()
      .catch(() => null),
    readToldBack(apiBase()).catch(() => null),
    readPermits(apiBase()),
  ]);
  if (tasks === null) return null;
  const sessions = runs?.ok ? sessionsOf(runs.value, tasks.names, shape) : [];
  const questions = await questionsOf(
    questionsWhere(
      at,
      TASKS,
      tasks.entries.map((e) => e.seq),
      sessions.filter((s) => s.project === at.seq).map((s) => s.run),
    ),
  );
  return { decl, shape, open: tasks.entries, done: [], names: tasks.names, me, sessions, questions, asked: questions.length, told, permits };
}

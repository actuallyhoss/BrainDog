/**
 * THE MONTH BOARD'S FACTS, READ OFF THE RECORD AS IT STANDS (`month-compose.ts` lays them out): one project's work, or
 * every project's, for one month. Nobody writes the board and nothing of it is kept; it is read again whenever the
 * record has moved, and a second look at the same record is the first one handed back.
 *
 * WHAT IT READS, EACH FOUND BY ITS SHAPE AND NEVER BY ITS ID:
 * - the work: every list that says who holds a row (`hand`), with a state, done states and a link to the projects, as
 *   the recaps read it; its due day is its `deadline:` day, its parts are its link to its own list, and who it waits on
 *   is a link to the people labelled so;
 * - what shipped: a task's own finished day, and the deploys its runs made, from the cards their conversations kept;
 * - its dates: rows of any list that links to the projects and holds a `deadline:` day, not yet done;
 * - its pictures: the newest picture attached to the task or to a run that worked it, or on a page such a run wrote.
 *
 * A SIGNAL THE RECORD DOES NOT HOLD IS LEFT OUT, never made up: a deploy with no run on the project, a meeting with no
 * link to it, a task with no picture.
 */

import { attachedSaid, sessionDeclaration, type Entry, type RegisterDecl } from '@braindog/kernel';

import { DO_LIMITS } from '@braindog/ports';

import { addDays, localOf, startOf } from './recap-compose.ts';

/* A LIST IN AN `IN (...)` IS ASKED IN PARTS THE RECORD'S SQLITE TAKES: a Durable Object binds at most `variableNumber`
   values in one statement, and one more is the list's own name. */
const PART = DO_LIMITS.variableNumber - 1;
import type { RecordDeps } from './index.ts';
import { composeMonth, monthDays, monthOf, stagingSaid, type DatedFact, type DeployFact, type ItemFact, type MonthBoard, type Named, type Stage } from './month-compose.ts';

const RUN = sessionDeclaration().body as unknown as { id: string; title: string };
const RUN_PROJECT = 'project';
const RUN_TASK = 'task';
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;
const SHA = /^[0-9a-f]{64}$/u;

/** The most rows of one work list one board reads; the rest are the oldest and say least about this month. */
const ROWS_MOST = 3000;
/** The most boards one record keeps in hand, each for the record as it stood. */
const KEPT_MOST = 12;

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

type WorkList = { id: string; name: string; state: string; done: readonly string[]; tick: string | null; taken: string | null; link: string; due: string | null; finished: string | null; parent: string | null; waits: string | null };

/* THE BOARDS IN HAND, BY RECORD: one isolate may hold several records, so each keeps its own. */
const kept = new WeakMap<object, Map<string, MonthBoard>>();

export function monthBoard(deps: Pick<RecordDeps, 'kernel' | 'sql' | 'clock'>) {
  const { kernel, sql, clock } = deps;
  const zone = (): string => sql.one<{ tz: string | null }>('SELECT tz FROM record LIMIT 1')?.tz ?? 'UTC';
  const registers = (): [string, RegisterDecl][] => [...kernel.registers()];
  const home = (): string | null => registers().find(([, r]) => r.scopes !== undefined)?.[0] ?? null;

  /** The lists that hold a project's work, read as the recaps read them, with the fields the board needs. */
  const workLists = (projects: string): WorkList[] =>
    registers().flatMap(([id, r]) => {
      if (id === RUN.id || r.hand === undefined || r.state === undefined || (r.done ?? []).length === 0) return [];
      const live = r.fields.filter((f) => !f.retired);
      const link = live.find((f) => f.type === 'ref' && f.to === projects);
      if (link === undefined) return [];
      const label = (f: { id: string; label?: string | undefined }) => `${f.id} ${f.label ?? ''}`;
      const due = live.find((f) => f.type === 'day' && (f as { deadline?: unknown }).deadline === true && f.id !== r.finished) ?? null;
      const parent = live.find((f) => f.type === 'ref' && f.to === id) ?? null;
      const owner = live.find((f) => f.id === r.hand?.person);
      const waits = live.find((f) => f.type === 'ref' && f.id !== owner?.id && (owner === undefined || f.to === (owner as { to?: string }).to) && /waiting|blocked.?by|waits/iu.test(label(f))) ?? null;
      const done = r.done ?? [];
      return [{ id, name: r.name, state: r.state, done, tick: done.includes('done') ? 'done' : (done[0] ?? null), taken: r.hand.taken ?? null, link: link.id, due: due?.id ?? null, finished: r.finished ?? null, parent: parent?.id ?? null, waits: waits?.id ?? null }];
    });

  /** The lists beside the work that link to the projects and hold a day something falls due, with their done states. */
  const datedLists = (projects: string, work: readonly string[]): { id: string; name: string; link: string; day: string; state: string | null; done: readonly string[] }[] =>
    registers().flatMap(([id, r]) => {
      if (id === RUN.id || work.includes(id)) return [];
      const live = r.fields.filter((f) => !f.retired);
      const link = live.find((f) => f.type === 'ref' && f.to === projects);
      const day = live.find((f) => f.type === 'day' && (f as { deadline?: unknown }).deadline === true);
      if (link === undefined || day === undefined) return [];
      return [{ id, name: r.name, link: link.id, day: day.id, state: r.state ?? null, done: r.done ?? [] }];
    });

  /** The stage a state says on a work list, and whether it is held up; `null` for a dropped row. */
  const stageOf = (l: WorkList, st: string | null, e: Entry): { stage: Stage; blocked: boolean } | null => {
    if (st !== null && l.done.includes(st)) return st === l.tick ? { stage: 'live', blocked: false } : null;
    if (st !== null && st === l.taken) return { stage: 'building', blocked: false };
    if (st !== null && /review|check|verify|qa/iu.test(st)) return { stage: 'check', blocked: false };
    if (st !== null && /block|wait|stuck|hold/iu.test(st)) {
      /* HELD UP ON THE STEP IT WAS ON: the state it left for this one, read off its own history. */
      const was = sql.one<{ from_v: string | null }>("SELECT from_v FROM event WHERE target = ? AND field = ? AND kind IN ('state', 'edit') ORDER BY rowid DESC LIMIT 1", `entry:${e.id}`, l.state)?.from_v;
      let before: unknown = null;
      try {
        before = was ? JSON.parse(was) : null;
      } catch {
        before = null;
      }
      const prior = typeof before === 'string' && before !== st ? stageOf(l, before, e) : null;
      /* ONE THAT WAS NEVER ANYTHING ELSE IS HELD UP BEFORE IT BEGAN. */
      return { stage: prior === null || prior.stage === 'live' ? 'planned' : prior.stage, blocked: true };
    }
    return { stage: 'planned', blocked: false };
  };

  /**
   * THE NEWEST PICTURE TIED TO EACH TASK: attached to the task, attached to a run that worked it, or on a page such a run
   * wrote. By the task's id; a task with none is not in the answer.
   */
  const picturesOf = (tasks: readonly Entry[]): Map<string, string> => {
    const out = new Map<string, { sha: string; at: string }>();
    if (tasks.length === 0) return new Map();
    const take = (task: string, sha: string, at: string) => {
      const was = out.get(task);
      if (was === undefined || was.at < at) out.set(task, { sha, at });
    };
    const handles = new Map<string, string>();
    for (const t of tasks) {
      handles.set(t.id, t.id);
      if (t.seq !== null) handles.set(`${t.register}#${t.seq}`, t.id);
    }
    const runs = new Map<string, { task: string; spoken: string }>();
    const keys = [...handles.keys()];
    for (let i = 0; i < keys.length; i += PART) {
      const part = keys.slice(i, i + PART);
      for (const r of sql.all<{ id: string; task: string }>(
        `SELECT id, json_extract(fields, '$.${RUN_TASK}') AS task FROM entry WHERE register = ? AND deleted_at IS NULL AND json_extract(fields, '$.${RUN_TASK}') IN (${part.map(() => '?').join(',')})`,
        RUN.id,
        ...part,
      ))
        runs.set(r.id, { task: handles.get(r.task)!, spoken: kernel.nameOf(r.id) });
    }
    /* WHAT WAS ATTACHED, to the task or to its runs: each attachment's standing version, if it is a picture. */
    const owners = new Map<string, string>([...tasks.map((t): [string, string] => [`entry:${t.id}`, t.id]), ...[...runs].map(([run, r]): [string, string] => [`entry:${run}`, r.task])]);
    const targets = [...owners.keys()];
    for (let i = 0; i < targets.length; i += PART) {
      const part = targets.slice(i, i + PART);
      const lines = sql.all<{ target: string; field: string; ts: string; to_v: string | null }>(
        `SELECT target, field, ts, to_v FROM event WHERE kind = 'note' AND field LIKE 'attached:%' AND target IN (${part.map(() => '?').join(',')}) ORDER BY rowid`,
        ...part,
      );
      const standing = new Map<string, { sha: string; at: string; picture: boolean } | null>();
      for (const l of lines) {
        const said = attachedSaid(l.to_v);
        const key = `${l.target} ${l.field}`;
        if (said === null) continue;
        if ('sha256' in said) standing.set(key, { sha: said.sha256, at: l.ts, picture: said.kind === 'picture' });
        else if ('gone' in said) standing.set(key, null);
      }
      for (const [key, v] of standing) if (v !== null && v.picture) take(owners.get(key.split(' ')[0]!)!, v.sha, v.at);
    }
    /* WHAT A RUN THAT WORKED IT PUT ON A PAGE IT WROTE: the page's first picture, as of when it was written. */
    const spoken = new Map([...runs.values()].map((r) => [r.spoken, r.task]));
    if (spoken.size > 0) {
      const names = [...spoken.keys()];
      for (let i = 0; i < names.length; i += PART) {
        const part = names.slice(i, i + PART);
        for (const p of sql.all<{ body: string }>(
          `SELECT body FROM declaration WHERE kind = 'page' AND superseded_at IS NULL AND retired = 0 AND json_extract(body, '$.doc.by') IN (${part.map(() => '?').join(',')})`,
          ...part,
        )) {
          let body: unknown;
          try {
            body = JSON.parse(p.body);
          } catch {
            continue;
          }
          if (!isObject(body) || !isObject(body.doc)) continue;
          const task = spoken.get(String(body.doc.by));
          const sha = firstPicture(body.blocks);
          const at = text(body.doc.written) ?? '';
          if (task !== undefined && sha !== null) take(task, sha, at);
        }
      }
    }
    return new Map([...out].map(([k, v]) => [k, v.sha]));
  };

  /** The board's facts for one month, for one project or (`about` null) every project. `null` where the project is not one. */
  const factsOf = (aboutSaid: string | null, month: string, nowMs: number) => {
    const tz = zone();
    const today = localOf(nowMs, tz).date;
    const { first, last } = monthDays(month);
    const fromIso = new Date(startOf(first, tz)).toISOString();
    const toIso = new Date(startOf(addDays(last, 1), tz)).toISOString();
    const projects = home();
    if (projects === null) return null;
    const projectRow = aboutSaid === null ? null : kernel.get(aboutSaid);
    if (aboutSaid !== null && (projectRow === null || projectRow.register !== projects || projectRow.seq === null)) return null;
    const named = (row: Entry): Named => ({ ref: `${row.register}#${row.seq}`, name: kernel.titleOfRow(row.id) ?? `${row.register}#${row.seq}` });
    const projectCache = new Map<string, Named | null>();
    const projectOf = (said: unknown): Named | null => {
      const s = text(said);
      if (s === null) return null;
      if (!projectCache.has(s)) {
        const row = kernel.get(s);
        projectCache.set(s, row !== null && row.register === projects && row.seq !== null && row.deleted_at === null ? named(row) : null);
      }
      return projectCache.get(s)!;
    };
    const about = projectRow === null ? null : named(projectRow);
    const mine = (p: Named | null): boolean => (about === null ? p !== null : p?.ref === about.ref);
    const dayOf = (iso: string): string => localOf(Date.parse(iso), tz).date;

    /* ── the work ── */
    const work = workLists(projects);
    const rows: { e: Entry; l: WorkList }[] = [];
    for (const l of work) {
      const filter = projectRow === null ? `json_extract(fields, '$.${l.link}') IS NOT NULL` : `json_extract(fields, '$.${l.link}') IN (?, ?)`;
      const args = projectRow === null ? [] : [projectRow.id, `${projectRow.register}#${projectRow.seq}`];
      /* OPEN, OR DONE IN OR SINCE THE MONTH, OR A PART OF AN OPEN ONE: every row the board can draw, and none it cannot. */
      const done = l.done.map(() => '?').join(',');
      const finished = l.finished === null ? 'NULL' : `json_extract(fields, '$.${l.finished}')`;
      const ids = sql.all<{ id: string }>(
        `SELECT id FROM entry WHERE register = ? AND deleted_at IS NULL AND ${filter}
           AND (coalesce(json_extract(fields, '$.${l.state}'), '') NOT IN (${done}) OR coalesce(${finished}, substr(updated_at, 1, 10)) >= ?
             ${l.parent === null ? '' : `OR json_extract(fields, '$.${l.parent}') IN (SELECT id FROM entry p WHERE p.register = ? AND p.deleted_at IS NULL AND coalesce(json_extract(p.fields, '$.${l.state}'), '') NOT IN (${done}))`})
         ORDER BY updated_at DESC LIMIT ${ROWS_MOST}`,
        l.id,
        ...args,
        ...l.done,
        first,
        ...(l.parent === null ? [] : [l.id, ...l.done]),
      );
      for (const { id } of ids) {
        const e = kernel.get(id);
        if (e !== null && e.seq !== null) rows.push({ e, l });
      }
    }
    const pictures = picturesOf(rows.map((r) => r.e));
    const items: ItemFact[] = [];
    const parentRef = (l: WorkList, e: Entry): string | null => {
      if (l.parent === null) return null;
      const p = text(e.fields[l.parent]);
      const row = p === null ? null : kernel.get(p);
      return row === null || row.seq === null ? null : `${row.register}#${row.seq}`;
    };
    for (const { e, l } of rows) {
      const project = projectOf(e.fields[l.link]);
      if (!mine(project)) continue;
      const st = stageOf(l, text(e.fields[l.state]), e);
      if (st === null) continue;
      const finished = l.finished === null ? null : text(e.fields[l.finished]);
      const due = l.due === null ? null : text(e.fields[l.due]);
      const waits = l.waits === null ? null : text(e.fields[l.waits]);
      items.push({
        ref: `${e.register}#${e.seq}`,
        title: kernel.titleOfRow(e.id) ?? `${e.register}#${e.seq}`,
        stage: st.stage,
        blocked: st.blocked,
        due: due === null ? null : due.slice(0, 10),
        done: st.stage === 'live' ? (finished?.slice(0, 10) ?? dayOf(e.updated_at)) : null,
        parent: parentRef(l, e),
        project,
        picture: pictures.get(e.id) ?? null,
        waits: waits === null ? null : kernel.titleOfRow(waits),
        updated: e.updated_at,
      });
    }

    /* ── the deploys its runs made in the month ── */
    const deploys: DeployFact[] = [];
    const lines = sql.all<{ run: string; at: string; body: string }>(
      "SELECT run, at, body FROM convo_line WHERE kind = 'step' AND at >= ? AND at < ? AND json_extract(body, '$.card.kind') = 'deploy' ORDER BY at",
      fromIso,
      toIso,
    );
    const runOf = new Map<string, { project: Named | null; title: string | null; ref: string | null }>();
    for (const l of lines) {
      let b: Record<string, unknown>;
      try {
        b = JSON.parse(l.body) as Record<string, unknown>;
      } catch {
        continue;
      }
      /* A STEP INSIDE A BUILDER IS THE BUILDER'S, as the conversation counts it (`conversation-turns.ts`). */
      if (b.ok === false || text(b.a) !== null || !isObject(b.card)) continue;
      if (!runOf.has(l.run)) {
        const run = kernel.get(l.run);
        const task = run === null ? null : text(run.fields[RUN_TASK]);
        const taskRow = task === null ? null : kernel.get(task);
        /* A RUN PLACED ON NO PROJECT IS ON ITS TASK'S. */
        const taskList = taskRow === null ? undefined : work.find((w) => w.id === taskRow.register);
        runOf.set(l.run, {
          project: (run === null ? null : projectOf(run.fields[RUN_PROJECT])) ?? (taskRow === null || taskList === undefined ? null : projectOf(taskRow.fields[taskList.link])),
          title: taskRow !== null ? kernel.titleOfRow(taskRow.id) : run === null ? null : text(run.fields[RUN.title]),
          ref: taskRow === null || taskRow.seq === null ? null : `${taskRow.register}#${taskRow.seq}`,
        });
      }
      const run = runOf.get(l.run)!;
      if (!mine(run.project)) continue;
      const what = text(b.card.what) ?? text(b.label) ?? 'Deploy';
      const day = dayOf(l.at);
      if (monthOf(day) !== month) continue;
      deploys.push({ at: l.at, day, what, staging: stagingSaid(`${what} ${text(b.label) ?? ''}`), project: run.project, title: run.title, ref: run.ref });
    }

    /* ── the rows beside the work that fall due in the month ── */
    const dated: DatedFact[] = [];
    for (const d of datedLists(projects, work.map((l) => l.id))) {
      const filter = projectRow === null ? `json_extract(fields, '$.${d.link}') IS NOT NULL` : `json_extract(fields, '$.${d.link}') IN (?, ?)`;
      const args = projectRow === null ? [] : [projectRow.id, `${projectRow.register}#${projectRow.seq}`];
      for (const { id } of sql.all<{ id: string }>(
        `SELECT id FROM entry WHERE register = ? AND deleted_at IS NULL AND ${filter} AND substr(json_extract(fields, '$.${d.day}'), 1, 10) BETWEEN ? AND ? LIMIT 200`,
        d.id,
        ...args,
        first,
        last,
      )) {
        const e = kernel.get(id);
        if (e === null || e.seq === null) continue;
        const st = d.state === null ? null : text(e.fields[d.state]);
        if (st !== null && d.done.includes(st)) continue;
        const project = projectOf(e.fields[d.link]);
        if (!mine(project)) continue;
        dated.push({ day: String(e.fields[d.day]).slice(0, 10), title: kernel.titleOfRow(e.id) ?? `${e.register}#${e.seq}`, ref: `${e.register}#${e.seq}`, project });
      }
    }

    const every =
      about !== null
        ? []
        : sql
            .all<{ id: string }>('SELECT id FROM entry WHERE register = ? AND deleted_at IS NULL ORDER BY seq LIMIT 400', projects)
            .map((r) => kernel.get(r.id))
            .filter((e): e is Entry => e !== null && e.seq !== null)
            .map(named);
    const names = [...work.map((l) => l.name), kernel.register(RUN.id)?.name ?? null, ...datedLists(projects, work.map((l) => l.id)).map((d) => d.name)].filter((n): n is string => typeof n === 'string');
    return { month, today, nowIso: new Date(nowMs).toISOString(), about, items, deploys, dated, projects: every, from: [...new Set(names)] };
  };

  /** What the record holds now, as far as a board can tell: its newest line, row, page and kept conversation. */
  const stamp = (today: string): string => {
    const at = sql.one<Record<string, unknown>>(
      'SELECT (SELECT max(rowid) FROM event) AS e, (SELECT max(rowid) FROM entry) AS r, (SELECT max(rowid) FROM declaration) AS d, (SELECT max(rowid) FROM convo_line) AS c',
    );
    return JSON.stringify([at?.e ?? null, at?.r ?? null, at?.d ?? null, at?.c ?? null, today]);
  };

  return {
    /**
     * One month's board: `about` a project's handle, or nothing for every project; `month` as `2026-12`, or nothing for
     * this one. A string where it cannot be read, which the block says.
     */
    board(q: { about?: unknown; month?: unknown }): MonthBoard | string {
      const nowMs = clock.now();
      const today = localOf(nowMs, zone()).date;
      const month = q.month === undefined || q.month === null ? monthOf(today) : String(q.month);
      if (!MONTH.test(month)) return 'month: is a month, such as 2026-12.';
      const about = q.about === undefined || q.about === null ? null : text(q.about);
      if (q.about !== undefined && q.about !== null && about === null) return 'about: names one project, such as things#1.';
      const key = `${stamp(today)} ${about ?? '*'} ${month}`;
      const held = kept.get(sql) ?? new Map<string, MonthBoard>();
      kept.set(sql, held);
      const was = held.get(key);
      if (was !== undefined) return was;
      const facts = factsOf(about, month, nowMs);
      if (facts === null) return about === null ? 'This record keeps no list of projects.' : `about: ${about} is not one of the projects.`;
      const board = composeMonth(facts);
      held.set(key, board);
      if (held.size > KEPT_MOST) held.delete(held.keys().next().value as string);
      return board;
    },
  };
}

/** The first picture a page's blocks name, by its file's hash, or `null`. */
function firstPicture(v: unknown, depth = 0): string | null {
  if (depth > 6) return null;
  if (Array.isArray(v)) {
    for (const x of v) {
      const got = firstPicture(x, depth + 1);
      if (got !== null) return got;
    }
    return null;
  }
  if (!isObject(v)) return null;
  if (isObject(v.picture) && typeof v.picture.sha256 === 'string' && SHA.test(v.picture.sha256)) return v.picture.sha256;
  for (const x of Object.values(v)) {
    const got = firstPicture(x, depth + 1);
    if (got !== null) return got;
  }
  return null;
}

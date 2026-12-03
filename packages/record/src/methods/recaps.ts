/**
 * Recaps that write themselves (decisions 21 and 22 of the 2 Dec rewrite): the record writes each project's recap
 * itself, from what it holds, through the page tool's own checks (`writePage`, as `RECORD_WRITER`), and never as him.
 *
 * WHEN. On the record's own clock, in the step every alarm already runs (`slashTick`), hourly on a self-host:
 *   - weekly: on Monday from `RECAP_HOUR` in the record's zone, the week before, one page for each project a session
 *     touched that week;
 *   - when a session ends (its run closed, stopped by him, or its end line kept), its project's page for this week,
 *     only when the session shipped something (a deploy or a page) or left a question waiting.
 * Each once: the week and each session are kept as done (`HOLDER`) BEFORE the page is written, so a retry, a second
 * alarm or a tick cut short never writes a second version for the same week or the same session.
 *
 * NEVER PUSHED. No mail, no bell, no notification: the page waits under New to read, like any page.
 *
 * TWO UNREAD, AND IT STOPS. Before writing a project's weekly recap, the last two the record wrote for it are looked up
 * in the owner's own opens (`page.render` by person, migration 47). Neither opened, and the third is not written: the
 * project goes into his `agents.recaps_off` with the time, the project's page says so in one quiet line, and his press
 * there (or in Settings > Agents) takes it out. A project he turned back on starts counting again from nothing.
 *
 * HIS SWITCH FOR ALL OF IT is `agents.write_recaps` (absent is on), in Settings > Agents beside Keep conversations.
 *
 * STANDS ASIDE FROM WHAT A SESSION WROTE. A session may still write its own recap with `writePage`; it writes its own
 * page, signed by its run, and the record never writes over it (`notTheirs` refuses both ways). The record's page names
 * the session's recap on its sources line and links it, and restates none of it: what a session judged and showed is
 * its own, and the record's facts are never passed off as its words.
 */

import { convoOf, liveStateOf, sessionDeclaration, type Entry } from '@braindog/kernel';

import type { CallContext } from '../index.ts';
import { UNBOUNDED, type TickBudget } from '../tick-budget.ts';
import { turnsOf } from './conversation-turns.ts';
import type { RecordDeps } from './index.ts';
import { RECORD_WRITER, methods as pageWrite } from './page-write.ts';
import {
  addDays,
  composeRecap,
  localOf,
  nextWeekly,
  recapSlug,
  startOf,
  unreadRun,
  weekOf,
  weeklyDue,
  type NumberFact,
  type RecapFacts,
  type SessionFact,
  type ShippedFact,
  type Written,
} from './recap-compose.ts';

/** His switch: absent or `true` lets the record write recaps, `false` writes none. */
export const WRITE_RECAPS_PREF = 'agents.write_recaps';
/** The projects whose recaps stopped after two went unread, each to when and its name: `{ "<handle>": { at, name } }`. */
export const RECAPS_OFF_PREF = 'agents.recaps_off';

/** Where the record keeps what it wrote and what it is done with, under no person. */
const HOLDER = 'braindog:recaps';
/** How long after a session ends its recap may still be written; an older end is let go. */
const ENDED_WITHIN_MS = 2 * 86_400_000;
/** How long a done session is remembered, so it is never written twice. */
const KEPT_MS = 30 * 86_400_000;
/** How many weekly recaps of one project are remembered for the unread rule. */
const WRITTEN_KEPT = 4;
/** The most projects one weekly pass writes. */
const PROJECTS_MOST = 40;

/** The kernel's own list of runs. */
const RUN = sessionDeclaration().body as unknown as { id: string; seq_prefix: string; title: string };
/** The run's link to its project and to the task it is on, as the kernel's list of runs declares them. */
const RUN_PROJECT = 'project';
const RUN_TASK = 'task';

type State = {
  /** When the record first took this step: nothing that ended before it is written. */
  since?: number;
  /** The last week whose weekly recaps were written, its Monday. */
  week?: string;
  /** Sessions done with, by run id, to when. */
  runs?: Record<string, number>;
  /** The weekly recaps written, by project id. */
  written?: Record<string, Written[]>;
  /** The projects turned off, by id, to their handle, so a press that turns one back on is seen. */
  off?: Record<string, string>;
  /**
   * The week whose recaps a tick began and did not finish, and the projects still to write, by id (`TickBudget`): each
   * taken off before its page is written, so a tick cut short writes none twice, and the next goes on from here.
   */
  left?: { week: string; ids: string[] };
};

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

export function recaps(deps: RecordDeps) {
  const { kernel, sql, clock } = deps;
  const write = pageWrite(deps).writePage;
  const self: CallContext = { principal: { kind: 'system', id: RECORD_WRITER } };

  const state = (): State => {
    const p = kernel.prefsOf(HOLDER);
    return {
      ...(typeof p.since === 'number' ? { since: p.since } : {}),
      ...(typeof p.week === 'string' ? { week: p.week } : {}),
      runs: isObject(p.runs) ? (p.runs as Record<string, number>) : {},
      written: isObject(p.written) ? (p.written as Record<string, Written[]>) : {},
      off: isObject(p.off) ? (p.off as Record<string, string>) : {},
      ...(isObject(p.left) && typeof p.left.week === 'string' && Array.isArray(p.left.ids) ? { left: { week: p.left.week, ids: p.left.ids.filter((x): x is string => typeof x === 'string') } } : {}),
    };
  };
  const keep = (key: keyof State, value: unknown): void => kernel.setPref(HOLDER, key, value);

  const owner = (): string | null => kernel.members().find((m) => m.level === 'owner' && m.suspended_at === null)?.person_id ?? null;
  const zone = (): string => sql.one<{ tz: string | null }>('SELECT tz FROM record LIMIT 1')?.tz ?? 'UTC';
  const on = (person: string | null): boolean => person !== null && kernel.prefsOf(person)[WRITE_RECAPS_PREF] !== false;
  const offOf = (person: string): Record<string, { at: string; name: string }> => {
    const v = kernel.prefsOf(person)[RECAPS_OFF_PREF];
    return isObject(v) ? (v as Record<string, { at: string; name: string }>) : {};
  };

  /* ── what the record holds ── */

  /** A project row by what a run's link holds (its id or its handle), with its handle and name. */
  const projectOf = (said: unknown): { id: string; ref: string; name: string; row: Entry } | null => {
    const s = text(said);
    const row = s === null ? null : kernel.get(s);
    if (row === null || row.seq === null) return null;
    return { id: row.id, ref: `${row.register}#${row.seq}`, name: kernel.titleOfRow(row.id) ?? `${row.register}#${row.seq}`, row };
  };

  /** The runs at work between two instants: made before the end and changed after the start. */
  /*
   * A SESSION WORKED IN A WEEK when it began in it, kept a line of its conversation in it, or was written in it by anyone
   * but the record. The record's own housekeeping (a quiet session closed on Monday morning) touches a session without
   * it working, and counted as work it gave a project a recap for a week nothing happened in.
   */
  const runsBetween = (fromIso: string, toIso: string): Entry[] =>
    sql
      .all<{ id: string }>(
        `SELECT e.id FROM entry e WHERE e.register = ? AND e.deleted_at IS NULL AND e.created_at < ? AND e.updated_at >= ?
           AND (e.created_at >= ? OR EXISTS (SELECT 1 FROM convo_line c WHERE c.run = e.id AND c.at >= ? AND c.at < ?)
             OR EXISTS (SELECT 1 FROM event v WHERE v.target = 'entry:' || e.id AND v.ts >= ? AND v.ts < ? AND v.actor <> 'system'))
         ORDER BY e.created_at`,
        RUN.id,
        toIso,
        fromIso,
        fromIso,
        fromIso,
        toIso,
        fromIso,
        toIso,
      )
      .map((r) => kernel.get(r.id))
      .filter((e): e is Entry => e !== null);

  /** A session's counts and what it shipped between two instants, from its kept lines. */
  const sessionIn = (run: Entry, fromIso: string, toIso: string): { fact: SessionFact; shipped: ShippedFact[]; theirs: string[] } => {
    const spoken = kernel.nameOf(run.id);
    const name = text(run.fields[RUN.title]);
    const turns = turnsOf(convoOf(sql, run.id, { from: fromIso, to: toIso }));
    const shipped: ShippedFact[] = [];
    const theirs: string[] = [];
    for (const t of turns)
      for (const c of t.cards) {
        if (c.kind === 'deploy' && c.ok) shipped.push({ kind: 'deploy', what: c.what, at: c.at, run: spoken, session: name });
        /* A RECAP ITS SESSION WROTE IS NAMED ON THE SOURCES, NOT SHIPPED: it is the session's own account of the week. */
        if (c.kind === 'page' && c.type === 'recap' && c.slug !== null) theirs.push(c.slug);
        else if (c.kind === 'page') shipped.push({ kind: 'page', title: c.title, slug: c.slug, at: c.at, run: spoken });
      }
    return {
      fact: {
        run: spoken,
        name,
        asks: turns.filter((t) => t.ask !== null).length,
        steps: turns.reduce((n, t) => n + t.work.steps, 0),
        builders: turns.reduce((n, t) => n + t.work.builders.length, 0),
      },
      shipped,
      theirs,
    };
  };

  /**
   * THE LISTS THAT HOLD A PROJECT'S WORK, found by their shape and never their ids: a list that says who holds a row
   * (`hand`), with a state, its done states and a link to the projects. A bill paid or a payment cleared is done too, and
   * is not work that shipped, so a list with no `hand` is not read.
   */
  const workLists = (projectList: string): { id: string; state: string; done: readonly string[]; taken: string | null; finished: string | null; link: string; url: string | null }[] =>
    [...kernel.registers()].flatMap(([id, r]) => {
      if (id === RUN.id || r.hand === undefined || r.state === undefined || (r.done ?? []).length === 0) return [];
      const live = r.fields.filter((f) => !f.retired);
      const link = live.find((f) => f.type === 'ref' && f.to === projectList);
      if (link === undefined) return [];
      return [{ id, state: r.state, done: r.done ?? [], taken: r.hand.taken ?? null, finished: r.finished ?? null, link: link.id, url: live.find((f) => f.type === 'url')?.id ?? null }];
    });

  /** A project's rows on its work lists: done between two instants, and still open. */
  const workOf = (p: { id: string; ref: string; row: Entry }, fromIso: string, toIso: string, days: { from: string; to: string }): { done: ShippedFact[]; open: string[]; taken: string[] } => {
    const done: ShippedFact[] = [];
    const open: { handle: string; at: string }[] = [];
    const taken: string[] = [];
    for (const l of workLists(p.row.register)) {
      const rows = sql.all<{ id: string }>(
        `SELECT id FROM entry WHERE register = ? AND deleted_at IS NULL AND json_extract(fields, '$.${l.link}') IN (?, ?) ORDER BY updated_at DESC LIMIT 400`,
        l.id,
        p.id,
        p.ref,
      );
      for (const { id } of rows) {
        const e = kernel.get(id);
        if (e === null || e.seq === null) continue;
        const handle = `${e.register}#${e.seq}`;
        const st = text(e.fields[l.state]);
        if (st !== null && l.done.includes(st)) {
          /* DONE IN THE WEEK BY THE DAY IT SAYS IT FINISHED, where it keeps one; else by when it last changed. */
          const on = l.finished === null ? null : text(e.fields[l.finished]);
          if (on !== null ? on.slice(0, 10) < days.from || on.slice(0, 10) > days.to : e.updated_at < fromIso || e.updated_at >= toIso) continue;
          const link = l.url === null ? null : text(e.fields[l.url]);
          done.push({ kind: 'task', title: kernel.titleOfRow(e.id) ?? handle, at: e.updated_at, link: link !== null && /^https:\/\/\S+$/u.test(link) ? link : null });
        } else {
          open.push({ handle, at: e.updated_at });
          if (l.taken !== null && st === l.taken) taken.push(handle);
        }
      }
    }
    return { done, open: open.sort((a, b) => b.at.localeCompare(a.at)).map((o) => o.handle), taken };
  };

  /** The questions still waiting that a project's sessions asked, or (`about`) that are about the project, by their ids. */
  const asksOf = (p: { id: string; ref: string }, runs: readonly string[], about = true): string[] => {
    const open = deps.everyOpen?.() ?? kernel.openSuggestions({ apart: 'with' });
    if (!open.ok) return [];
    const by = new Set(runs);
    return open.value
      .filter((s) => by.has(String(s.opened_by ?? '')) || (about && isObject(s.body) && (s.body.about === p.ref || s.body.about === p.id)))
      .sort((a, b) => String(a.opened_at ?? '').localeCompare(String(b.opened_at ?? '')))
      .map((s) => String(s.id))
      .filter((id) => /^SG[1-9][0-9]*$/u.test(id));
  };

  /** A project's key numbers, now and when the week began, each with when it was last read. */
  const numbersOf = (p: { ref: string }, fromIso: string): NumberFact[] => {
    const drawn = kernel.block({ kind: 'kpis', source: 'kpis', for: 'project', about: p.ref } as never) as { kpis?: unknown };
    const all = Array.isArray(drawn.kpis) ? (drawn.kpis as { name?: unknown; unit?: unknown; headline?: unknown; points?: unknown; latest?: unknown }[]) : [];
    const said = (pt: unknown): number | string | null => (isObject(pt) ? (typeof pt.value === 'number' ? pt.value : (text(pt.amount) ?? null)) : null);
    return [...all]
      .sort((a, b) => Number(b.headline === true) - Number(a.headline === true))
      .flatMap((k): NumberFact[] => {
        const latest = isObject(k.latest) ? k.latest : null;
        const now = said(latest);
        const at = latest === null ? null : text(latest.at);
        if (now === null || at === null || text(k.name) === null) return [];
        const before = (Array.isArray(k.points) ? (k.points as unknown[]) : []).filter((pt) => isObject(pt) && typeof pt.at === 'string' && pt.at < fromIso).at(-1);
        return [{ label: text(k.name)!, now, then: said(before), read_at: at, unit: text(k.unit) }];
      });
  };

  /** The recaps a project's sessions wrote themselves between two instants. */
  const theirsOf = (slugs: readonly string[], p: { ref: string; name: string }, fromIso: string, toIso: string): RecapFacts['theirs'] => {
    const rows = sql.all<{ body: string }>(
      "SELECT body FROM declaration WHERE kind = 'page' AND superseded_at IS NULL AND retired = 0 AND json_extract(body, '$.doc.kind') = 'recap' AND json_extract(body, '$.doc.by') IS NOT NULL AND json_extract(body, '$.doc.written') >= ? AND json_extract(body, '$.doc.written') < ?",
      fromIso,
      toIso,
    );
    const out = new Map<string, RecapFacts['theirs'][number]>();
    for (const r of rows) {
      const body = JSON.parse(r.body) as Record<string, unknown>;
      const doc = isObject(body.doc) ? body.doc : {};
      const project = isObject(doc.project) ? doc.project : {};
      const slug = text(body.page);
      if (slug === null || !(slugs.includes(slug) || project.ref === p.ref || (project.ref === undefined && project.name === p.name))) continue;
      out.set(slug, { slug, title: text(body.title) ?? slug, by: text(doc.by) });
    }
    return [...out.values()];
  };

  /** Everything one project's page is written from, for the days between `fromIso` and `toIso`. */
  const factsFor = (p: { id: string; ref: string; name: string; row: Entry }, week: string, upTo: string, fromIso: string, toIso: string, nowMs: number, tz: string): RecapFacts => {
    const runs = runsBetween(fromIso, toIso).filter((r) => projectOf(r.fields[RUN_PROJECT])?.id === p.id);
    const read = runs.map((r) => sessionIn(r, fromIso, toIso));
    const work = workOf(p, fromIso, toIso, { from: week, to: upTo });
    const live = runs.filter((r) => liveStateOf(r as never, nowMs) !== 'ended');
    const onIt = [...live.map((r) => text(r.fields[RUN_TASK])).filter((t): t is string => t !== null && work.open.includes(t)), ...work.taken];
    /* THE SAME DEPLOY TWICE IN A WEEK IS ONE RELEASE, the newest; the same page written again is its newest version. */
    const shipped = new Map<string, ShippedFact>();
    for (const s of [...read.flatMap((x) => x.shipped), ...work.done].sort((a, b) => a.at.localeCompare(b.at)))
      shipped.set(s.kind === 'deploy' ? `d:${s.what}` : s.kind === 'page' ? `p:${s.slug ?? s.title}` : `t:${s.title}`, s);
    return {
      project: { ref: p.ref, name: p.name },
      week,
      upTo,
      nowIso: new Date(nowMs).toISOString(),
      nextAt: nextWeekly(nowMs, tz),
      sessions: read.map((x) => x.fact),
      shipped: [...shipped.values()],
      asks: asksOf(p, runs.map((r) => kernel.nameOf(r.id))),
      next: { agents: [...new Set(onIt)], open: work.open },
      numbers: numbersOf(p, fromIso),
      theirs: theirsOf(read.flatMap((x) => x.theirs), p, fromIso, toIso),
    };
  };

  /**
   * What tells one project's address from every other's (`recapSlug`): its row number on the projects list, the list
   * that declares `scopes:`, and its row's own id on any other, since a number is only one list's.
   */
  const markOf = (row: Entry): string => {
    const home = [...kernel.registers()].find(([, r]) => r.scopes !== undefined)?.[0] ?? null;
    return row.register === home && row.seq !== null ? String(row.seq) : row.id.toLowerCase();
  };

  /** One project's page for one week written, as the record. Answers its address, or why nothing was written. */
  const writeFor = async (p: { id: string; ref: string; name: string; row: Entry }, facts: RecapFacts): Promise<{ slug: string; version: number } | string> => {
    const page = composeRecap(facts);
    const slug = recapSlug(p.name, markOf(p.row), facts.week);
    const out = await write({ page: slug, title: page.title, doc: { kind: 'recap', project: p.ref, period: page.period }, blocks: page.blocks } as never, self);
    if (!out.ok) return 'refusal' in out ? out.refusal.fix : 'the page changed while it was written';
    return { slug, version: out.value.version };
  };

  /** The days the owner opened a page, as the record counts opens. */
  const openedBy =
    (person: string) =>
    (slug: string): string[] =>
      sql.all<{ day: string }>("SELECT day FROM observation_who WHERE kind = 'page.render' AND who = ? AND subject = ?", person, slug).map((r) => r.day);

  /* ── the two passes ── */

  /** The sessions that ended lately and are not done with: closed, stopped by him, or with their end line kept. */
  const endedLately = (nowMs: number, s: State): Entry[] => {
    const since = new Date(Math.max(nowMs - ENDED_WITHIN_MS, s.since ?? nowMs)).toISOString();
    return sql
      .all<{ id: string }>(
        `SELECT e.id FROM entry e WHERE e.register = ? AND e.deleted_at IS NULL AND e.updated_at >= ? AND json_extract(e.fields, '$.${RUN_PROJECT}') IS NOT NULL
           AND (coalesce(e.state, '') NOT IN ('active', 'idle') OR json_extract(e.fields, '$.stopped') = 'stop'
             OR EXISTS (SELECT 1 FROM convo_line c WHERE c.run = e.id AND c.kind = 'end' AND c.at >= ?))`,
        RUN.id,
        since,
        since,
      )
      .filter((r) => s.runs?.[r.id] === undefined)
      .map((r) => kernel.get(r.id))
      .filter((e): e is Entry => e !== null);
  };

  /** Whether anything is due: a week's recaps, or a session that ended. Cheap, for a request's ask (`defer`). */
  const due = (nowMs: number): boolean => {
    if (!on(owner())) return false;
    const s = state();
    return s.since === undefined || (s.left?.ids.length ?? 0) > 0 || weeklyDue(nowMs, zone(), s.week ?? null) !== null || endedLately(nowMs, s).length > 0;
  };

  /**
   * The pass: the sessions that ended, then the week. Answers a line for each page written or let go, and `more` when
   * the tick's budget ran out first (`TickBudget`: a recap written is one unit), so the next tick goes on from there.
   */
  const run = async (nowMs: number, budget: TickBudget = UNBOUNDED): Promise<{ said: string[]; more: boolean }> => {
    const person = owner();
    const tz = zone();
    const said: string[] = [];
    let s = state();
    /* OFF, THE RECORD STILL KEEPS ITS PLACE: turned back on, it writes from then, never the weeks and sessions it missed. */
    if (!on(person)) {
      if (s.since !== undefined && s.since < nowMs) keep('since', nowMs);
      const missed = weeklyDue(nowMs, tz, s.week ?? null);
      if (missed !== null) keep('week', missed);
      if (s.left !== undefined) keep('left', null);
      return { said, more: false };
    }
    /* THE FIRST PASS ONLY MARKS WHERE THE RECORD STANDS: no recap of a week or a session from before the step was here. */
    if (s.since === undefined) {
      keep('since', nowMs);
      keep('week', weeklyDue(nowMs, tz, null) ?? addDays(weekOf(nowMs, tz), -7));
      return { said, more: false };
    }
    const off = offOf(person!);

    /* A PROJECT HE TURNED BACK ON COUNTS AGAIN FROM NOTHING. */
    const written = { ...s.written };
    const kept = { ...s.off };
    for (const [id, ref] of Object.entries(kept))
      if (off[ref] === undefined) {
        delete kept[id];
        delete written[id];
      }
    keep('off', kept);
    keep('written', written);

    /* ── a session's end ── */
    const runs = Object.fromEntries(Object.entries(s.runs ?? {}).filter(([, at]) => nowMs - at < KEPT_MS));
    for (const r of endedLately(nowMs, s)) {
      if (budget.spent()) return { said, more: true };
      runs[r.id] = nowMs;
      keep('runs', runs);
      const p = projectOf(r.fields[RUN_PROJECT]);
      if (p === null || off[p.ref] !== undefined) continue;
      const week = weekOf(nowMs, tz);
      const fromIso = new Date(startOf(week, tz)).toISOString();
      const toIso = new Date(nowMs + 1).toISOString();
      const mine = sessionIn(r, fromIso, toIso);
      /* ITS OWN QUESTIONS ONLY: one about the project that another asked is no reason to write as this one ends. */
      const asked = asksOf(p, [kernel.nameOf(r.id)], false);
      if (mine.shipped.length === 0 && asked.length === 0) continue;
      budget.spend();
      const got = await writeFor(p, factsFor(p, week, localOf(nowMs, tz).date, fromIso, toIso, nowMs, tz));
      said.push(typeof got === 'string' ? `The recap for ${p.name} could not be written: ${got}` : `Wrote ${p.name}'s recap as the session ended (version ${got.version}).`);
    }

    /* ── the week ── */
    s = state();
    /* A WEEK A TICK BEGAN GOES ON FIRST, from the project it stopped at; a new one is begun only once it is done. */
    let left = s.left;
    if (left === undefined || left.ids.length === 0) {
      const due = weeklyDue(nowMs, tz, s.week ?? null);
      if (due === null) return { said, more: false };
      const fromDue = new Date(startOf(due, tz)).toISOString();
      const toDue = new Date(startOf(addDays(due, 7), tz)).toISOString();
      const ids: string[] = [];
      for (const r of runsBetween(fromDue, toDue)) {
        const p = projectOf(r.fields[RUN_PROJECT]);
        if (p !== null && !ids.includes(p.id)) ids.push(p.id);
      }
      left = { week: due, ids: ids.slice(0, PROJECTS_MOST) };
      /* THE WEEK AND WHAT IS LEFT OF IT KEPT TOGETHER, BEFORE ANY PAGE IS WRITTEN. */
      keep('week', due);
      keep('left', left);
    }
    const week = left.week;
    const fromIso = new Date(startOf(week, tz)).toISOString();
    const toIso = new Date(startOf(addDays(week, 7), tz)).toISOString();
    const opened = openedBy(person!);
    while (left.ids.length > 0) {
      if (budget.spent()) return { said, more: true };
      const [id, ...rest] = left.ids;
      left = { week, ids: rest };
      keep('left', rest.length === 0 ? null : left);
      const p = projectOf(id);
      if (p === null || off[p.ref] !== undefined) continue;
      budget.spend();
      const mineWritten = written[p.id] ?? [];
      /* TWO UNREAD: this one is not written, and the project is off until he turns it back on. */
      if (unreadRun(mineWritten, opened)) {
        kernel.setPref(person!, RECAPS_OFF_PREF, { ...offOf(person!), [p.ref]: { at: new Date(nowMs).toISOString(), name: p.name } });
        kept[p.id] = p.ref;
        keep('off', kept);
        said.push(`${p.name}'s weekly recap is off: the last two went unread.`);
        continue;
      }
      const got = await writeFor(p, factsFor(p, week, addDays(week, 6), fromIso, toIso, nowMs, tz));
      if (typeof got === 'string') {
        said.push(`The recap for ${p.name} could not be written: ${got}`);
        continue;
      }
      written[p.id] = [...mineWritten, { week, slug: got.slug, at: new Date(nowMs).toISOString() }].slice(-WRITTEN_KEPT);
      keep('written', written);
      said.push(`Wrote ${p.name}'s recap for the week of ${week} (version ${got.version}).`);
    }
    return { said, more: false };
  };

  return { due, run };
}

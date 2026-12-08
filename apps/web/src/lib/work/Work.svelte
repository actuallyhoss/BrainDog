<!--
  Work: the to-do, sorted by whose move it is.

  ONE LIST, AND EVERY TASK IN EXACTLY ONE PLACE (`whose.ts`). Needs you first, across the top: the questions and decisions
  waiting on the reader, what an agent sent back that needs them, and tasks handed back to check or blocked on them,
  ranked by what each one holds up and answered where they stand (`AskRow`). Under it two columns: the reader's own on
  the left, Today then This week; everything moving without them on the right, With agents (each row tied to the session
  doing it), Waiting on others (who, since when, when to look again), and Later folded by project.

  THE HEAD SAYS HOW MANY ARE THE READER'S, AN AGENT'S AND SOMEBODY ELSE'S, and switches List, Board (by whose move) and
  Dates (by day). Under it the line a task is typed into, which lands in Today unless it says a day or a project; the
  project chips; and, while any task is past its day, the morning sort: one press offers a new day for each in one
  sheet, and nothing moves until it is accepted.

  ON A PHONE THE COLUMNS ARE THREE SEGMENTS: Yours, Moving, Later.

  EVERY WRITE IS THE RECORD'S OWN (`rowWriter`, `decide`, a reply), drawn at once through `run` and said in a toast with
  its Undo. The read is the shared source's and the record's own reads (`read.ts`), kept for the tab (`kept.ts`) so
  coming back draws at once, and read again when the record moves (`listen`).

  THE DECLARED WORK PAGE (`page.work`) STAYS AT `/p/work`, for any record that keeps it, and its keys are the page
  reader's; this screen walks with `j` and `k`, ticks with `x`, opens with Enter or `e`, and `n` goes to the line.

  ADDRESSES: `?work&task=12` opens a task beside the list, `&view=board` or `&view=dates` picks the view, `&sort` opens
  the morning sort.
-->
<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { replaceState } from '$app/navigation';
  import { page as route } from '$app/state';
  import { apiBase, at as inApp } from '$lib/at.ts';
  import { keep, keptAnswer } from '$lib/data/kept.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import { run, type Change } from '$lib/data/optimistic.svelte.ts';
  import { listen } from '$lib/page/listen.svelte.ts';
  import type { Identity } from '$lib/record/api.ts';
  import type { Shell } from '$lib/record/boot-live.ts';
  import { rowWriter } from '$lib/record/rows-write.ts';
  import type { Entry, Fields } from '$lib/record/schema.ts';
  import { rowsAsCards } from '$lib/ui/body.svelte.ts';
  import { toasts } from '$lib/ui/toast.svelte.ts';
  import Button from '$lib/ui/Button.svelte';
  import AgentMark from '$lib/ui/AgentMark.svelte';
  import Face from '$lib/ui/Face.svelte';
  import { agentKindOf } from '$lib/ui/face.ts';
  import HandSheet from '$lib/ui/HandSheet.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import PageHead from '$lib/ui/PageHead.svelte';
  import { frame } from '$lib/shell/frame.svelte.ts';
  import { closed, drew, opened } from '$lib/ui/screen.svelte.ts';
  import Segmented from '$lib/ui/Segmented.svelte';
  import AskRow from './AskRow.svelte';
  import { addDays, dayOf, daySaid, nextMonday } from './board.ts';
  import { captureOf, contextOf, freshFields, projectSaid } from './capture.ts';
  import { TASKS } from './list.ts';
  import { nextAfter, stepTo } from './cursor.ts';
  import Proj from './Proj.svelte';
  import SortSheet from './SortSheet.svelte';
  import TaskPanel from './TaskPanel.svelte';
  import { dropOf, movesOf, pastDue, sectionOf, sessionOf, sortSaid, sortWork, unsortedSaid, waitingOnOf, ownerOf, type Fate, type Move, type Section, type WhoseContext } from './whose.ts';
  import { readWorkOrNeeds, type WorkRead } from './read.ts';
  import { workOf } from '$lib/nav.ts';
  import { WORK_KEPT, needsOf, needsTotal, type Need } from './needs.ts';
  import { drawingNeeds, heardNeeds } from './needs-heard.svelte.ts';
  import { OUT, markNow, marksHeld, stillHeld } from './held.ts';
  import { chipsOf, countsOf, datesOf, laterOf, projectOfTask, shortOf, sinceSaid, sweepSaid, waitSaid, whenSaid, type Whose } from './view.ts';
  import Row, { type Later } from './Row.svelte';

  let { data }: { data: Shell } = $props();

  const KEPT = WORK_KEPT;
  /* THE RECORD'S DAY, KEPT TRUE WHILE THE SCREEN STAYS OPEN: past midnight a new task, Tomorrow and Monday, and every
     section count from the new day. Looked at each minute and when the tab comes back, since a sleeping machine's
     timers stop; a new day reads the list again, so the week's done count moves with it. */
  let today = $state(dayOf(Date.now()));
  $effect(() => {
    const look = (): void => {
      const now = dayOf(Date.now());
      if (now === today) return;
      today = now;
      void load();
    };
    const every = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(every);
      document.removeEventListener('visibilitychange', look);
    };
  });
  const writer = rowWriter(apiBase());
  const phone = $derived(rowsAsCards());

  /* ── the read ─────────────────────────────────────────────────────────── */

  let read = $state.raw<WorkRead | null>(null);
  let refused = $state<string | null>(null);
  let started = 0;
  let reading = 0;

  async function load(): Promise<void> {
    const at = opened();
    const version = live.version;
    const mine = ++started;
    const asked = markNow();
    reading += 1;
    try {
      const got = await readWorkOrNeeds(today);
      if (mine !== started) return closed(true, at);
      /* A REREAD THAT LOST THE TASKS KEEPS THE TASKS SHOWN, as a failed one does: only a first read draws Needs you alone. */
      if (got === null || (got.tasks === false && read !== null && read.tasks !== false)) {
        if (read === null) refused = 'Your tasks could not be read just now.';
        return closed(read !== null, at);
      }
      read = got;
      refused = null;
      /* WHAT WAS ANSWERED OR TICKED HERE IS THE READ'S NOW (`held.ts`): kept only where the read was asked before it
         landed, or it is still being written. A task sent back and handed back again is drawn again at once. */
      answered = marksHeld(answered, asked);
      ticked = stillHeld(ticked, asked, (t) => t.at);
      if (got.tasks !== false) keep(KEPT, apiBase(), version, { ok: true, value: got });
      closed(true, at);
    } finally {
      reading -= 1;
    }
  }

  $effect(() => {
    if (data.refused && !data.offline) return;
    untrack(() => {
      const was = keptAnswer<WorkRead>(KEPT, apiBase(), live.version);
      if (was !== null && was.got.ok) {
        read = was.got.value;
        if (was.fresh) return;
      }
      void load();
    });
  });

  $effect(() => {
    if (read !== null) drew('ready');
  });

  /* A FINGER DOWN, A LINE BEING TYPED OR A WRITE OUT: the re-read waits, so nothing moves under the reader. */
  let pressing = false;
  const typing = (): boolean => {
    const el = document.activeElement;
    return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text');
  };
  listen(
    async () => {
      const y = window.scrollY;
      await load();
      await tick();
      if (window.scrollY !== y) window.scrollTo({ top: y });
    },
    () => pressing || reading > 0 || Object.keys(over).length > 0 || typing(),
  );

  /* ── what the screen draws: the rows as written, ticks held in place ──── */

  /** Fields written and not yet read back, by task. */
  let over = $state<Record<number, Fields>>({});
  /** Tasks ticked here, by the state they had and when the tick landed (`held.ts`), so each stays in its section struck
      through until a read shows it. */
  let ticked = $state<Record<number, { was: string; at: number }>>({});
  /** Tasks added here, said as just added. */
  let added = $state<Record<number, true>>({});
  /** Asks answered here, by key, with when the answer landed, until a read asked after it lands. */
  let answered = $state<Record<string, number>>({});

  const shape = $derived(read?.shape ?? null);
  const names = $derived(read?.names ?? new Map<string, string>());
  const ctx = $derived<WhoseContext>({ today, me: read?.me ?? new Set(), sessions: read?.sessions ?? [] });

  /** Every open task as the screen draws it: what was written laid over it, and a tick placed where it was. */
  const rows = $derived.by<Entry[]>(() => {
    if (!read || !shape) return [];
    return read.open.map((e) => {
      const patch = over[e.seq];
      const was = ticked[e.seq];
      if (!patch && was === undefined) return e;
      const fields = { ...e.fields, ...(patch ?? {}) };
      if (was !== undefined && shape.state) fields[shape.state] = was.was;
      return { ...e, fields };
    });
  });
  const live$ = $derived(rows.filter((r) => ticked[r.seq] === undefined));
  const sorted = $derived(shape ? sortWork(rows, shape, ctx) : null);
  const counts = $derived(shape ? countsOf(sortWork(live$, shape, ctx)) : null);

  /* ── the project chips ────────────────────────────────────────────────── */

  let pick = $state<number | null>(null);
  let allChips = $state(false);
  const chips = $derived(shape ? chipsOf(live$, shape, names) : []);
  const CHIPS = 5;
  const chipsShown = $derived(allChips || phone ? chips : chips.slice(0, CHIPS));
  const proj = (seq: number | null): { name: string; identity: Identity | null } | null => {
    if (seq === null || !shape?.project) return null;
    const key = `${shape.project.to}#${seq}`;
    const name = names.get(key);
    return name ? { name, identity: (names as { marks?: ReadonlyMap<string, Identity> }).marks?.get(key) ?? null } : null;
  };
  const inPick = (seq: number | null): boolean => pick === null || seq === pick;
  const shown = (list: readonly Entry[]): Entry[] => (shape ? list.filter((t) => inPick(projectOfTask(t, shape))) : []);

  /* ── Needs you ────────────────────────────────────────────────────────── */

  /* WORKED OUT IN ONE PLACE (`needs.ts`), so Today's first three are Work's first three. */
  const needs = $derived.by<Need[]>(() => (read && shape && sorted ? needsOf(read, rows, sorted, ctx, (key, t) => answered[key] !== undefined || (t !== undefined && ticked[t.seq] !== undefined)) : []));
  const needsShown = $derived(needs.filter((n) => inPick(n.project)));
  /** Questions the queue holds past the ones it sent. */
  const needsUnread = $derived(read ? Math.max(0, read.asked - read.questions.length) : 0);
  /* THE SHELL'S BADGE SAYS WHAT THIS HEADER SAYS (`needs-heard`), whichever project is picked, and moves as one is answered. */
  $effect(() => drawingNeeds());
  $effect(() => {
    if (read) heardNeeds(needsTotal(read, needs));
  });
  let moreNeeds = $state(false);
  const NEEDS = 3;
  const needsDrawn = $derived(moreNeeds ? needsShown : needsShown.slice(0, NEEDS));
  const needsRest = $derived(needsShown.slice(needsDrawn.length));

  /* ── the morning sort ─────────────────────────────────────────────────── */

  const proposals = $derived(shape ? pastDue(live$, shape, ctx) : []);
  let sorting = $state(route.url.searchParams.has('sort'));
  let swept = $state<{ said: string; undo: () => void } | null>(null);

  function accept(chosen: { task: Entry | { seq: number; fields: Fields; version?: number }; fate: Fate }[]) {
    if (!shape) return;
    const s = shape;
    const moves = movesOf(chosen as never, s, today);
    sorting = false;
    if (moves.length === 0) return;
    const fates = new Map(chosen.map((c) => [c.task.seq, c.fate]));
    /* WHAT LANDED AND WHAT THE RECORD REFUSED, so the sort says only what it moved, and why the rest stayed. */
    type Out = { landed: Entry[]; failed: number; fix: string };
    const many = (list: readonly Move[], field: 'patch' | 'back', versions: Map<number, number>): Change<Out> => ({
      apply: () => {
        for (const m of list) over[m.seq] = { ...(over[m.seq] ?? {}), ...m[field] };
      },
      revert: () => {
        for (const m of list) delete over[m.seq];
      },
      send: async () => {
        const out: Out = { landed: [], failed: 0, fix: '' };
        for (const m of list) {
          const w = await writer.update(TASKS, m.seq, m[field], versions.get(m.seq) ?? m.version);
          if (w.ok) out.landed.push(w.entry);
          else ((out.failed += 1), (out.fix = w.fix));
        }
        return out.landed.length > 0 ? { ok: true, value: out } : { ok: false, fix: out.fix || 'Nothing could be moved just now.' };
      },
      /* THE ONES REFUSED ARE DRAWN WHERE THEY WERE, and the record's sentence says why. */
      settle: (out) => {
        for (const e of out.landed) land(e);
        for (const m of list) delete over[m.seq];
        if (out.failed > 0) toasts.push(unsortedSaid(out.failed, out.fix), { intent: 'warn' });
      },
    });
    const saidOf = (out: Out): string => sortSaid(out.landed.map((e) => fates.get(e.seq) ?? 'later'));
    /* ONLY WHAT LANDED IS PUT BACK, each at the version it landed at. */
    const back = (out: Out): Change<Out> => {
      const seqs = new Set(out.landed.map((e) => e.seq));
      const put = many(
        moves.filter((m) => seqs.has(m.seq)),
        'back',
        new Map(out.landed.map((e) => [e.seq, e.version])),
      );
      return { ...put, settle: (o) => (put.settle?.(o), (swept = null)) };
    };
    void run<Out>({ ...many(moves, 'patch', new Map()), said: saidOf, undo: (out) => back(out) as Change<unknown> }).then((out) => {
      if (out.ok) swept = { said: saidOf(out.value), undo: () => void run<Out>({ ...back(out.value), said: (o) => (o.failed > 0 ? `Put back ${o.landed.length} of ${o.landed.length + o.failed}.` : 'Put back as they were.') }) };
    });
  }

  /* ── writing one task ─────────────────────────────────────────────────── */

  /** A task as the record answered it after a write, in place in the list. */
  function land(e: Entry) {
    if (!read) return;
    const at = read.open.findIndex((r) => r.seq === e.seq);
    read = { ...read, open: at < 0 ? [e, ...read.open] : read.open.map((r) => (r.seq === e.seq ? e : r)) };
  }

  function change(t: { seq: number; version: number }, patch: Fields, back: Fields, said: string): Change<Entry> {
    return {
      apply: () => (over[t.seq] = { ...(over[t.seq] ?? {}), ...patch }),
      revert: () => delete over[t.seq],
      send: async () => {
        const w = await writer.update(TASKS, t.seq, patch, t.version);
        return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
      },
      settle: (e) => (land(e), delete over[t.seq]),
      said,
      undo: (e) => change({ seq: e.seq, version: e.version }, back, patch, '') as Change<unknown>,
    };
  }

  function write(t: Entry, patch: Fields, said: string) {
    const back: Fields = {};
    for (const k of Object.keys(patch)) back[k] = t.fields[k] ?? null;
    if (openSeq === t.seq && shape && patch[shape.state ?? ''] !== undefined) closeTask();
    void run(change(t, patch, back, said));
  }

  function tickTask(t: Entry) {
    if (!shape?.state || !shape.tickTo) return;
    const s = shape;
    const state = s.state!;
    const was = ticked[t.seq];
    if (was !== undefined) {
      /* TAKEN BACK BEFORE THE LIST IS READ AGAIN: the state it had. */
      const now = read?.open.find((r) => r.seq === t.seq) ?? t;
      void run<Entry>({
        apply: () => delete ticked[t.seq],
        revert: () => (ticked[t.seq] = was),
        send: async () => {
          const w = await writer.update(TASKS, t.seq, { [state]: was.was }, now.version);
          return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
        },
        settle: land,
      });
      return;
    }
    const before = String(t.fields[state] ?? s.fresh ?? '');
    if (openSeq === t.seq) closeTask();
    /* HELD WHILE IT IS WRITTEN (`OUT`), and from when it landed after that. */
    const landed = (e: Entry): void => {
      land(e);
      if (ticked[t.seq] !== undefined) ticked[t.seq] = { was: before, at: markNow() };
    };
    void run<Entry>({
      apply: () => (ticked[t.seq] = { was: before, at: OUT }),
      revert: () => delete ticked[t.seq],
      send: async () => {
        const w = await writer.update(TASKS, t.seq, { [state]: s.tickTo! }, t.version);
        return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
      },
      settle: landed,
      said: `Done: ${shortOf(String(t.fields[s.title] ?? ''), 60).short}`,
      undo: (e) => ({
        apply: () => delete ticked[t.seq],
        revert: () => (ticked[t.seq] = { was: before, at: markNow() }),
        send: async () => {
          const w = await writer.update(TASKS, t.seq, { [state]: before }, e.version);
          return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
        },
        settle: land,
      }) as Change<unknown>,
    });
  }

  /** Put a task off to a day: the day it is looked at again where the list says one, else its due day. */
  function putOff(t: Entry, l: Later) {
    const field = shape?.lookAgain ?? shape?.due;
    if (!field) return;
    write(t, { [field]: l.day }, `Off your list until ${l.label === 'Tomorrow' ? 'tomorrow' : daySaid(l.day)}.`);
  }
  const laters = $derived<Later[]>(
    shape?.lookAgain || shape?.due
      ? [
          { label: 'Tomorrow', day: addDays(today, 1) },
          { label: 'Monday', day: nextMonday(today) },
          { label: 'Next month', day: addDays(today, 30) },
        ]
      : [],
  );

  /* ── adding ───────────────────────────────────────────────────────────── */

  let typed = $state('');
  let adding = $state(false);
  let addInput = $state<HTMLInputElement | null>(null);

  async function add(e: SubmitEvent) {
    e.preventDefault();
    const words = typed.trim();
    if (!shape || words === '' || adding) return;
    const s = shape;
    const projects = chips.map((c) => ({ seq: c.seq, name: c.name }));
    const c = captureOf(words, contextOf(s, today, projects));
    if (c.text === '') return;
    if (c.project === null) c.project = projectSaid(c.text, projects);
    const fields = freshFields(c, s, pick);
    /* IT LANDS IN TODAY unless the line said a day: a task with no day fell into Later and was not seen again. */
    if (s.due && !c.due) fields[s.due] = today;
    adding = true;
    const out = await run<Entry>({
      apply: () => undefined,
      revert: () => undefined,
      send: async () => {
        const w = await writer.create(TASKS, fields);
        return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
      },
      settle: (entry) => {
        added[entry.seq] = true;
        land(entry);
        typed = '';
      },
      said: (entry) => {
        const p = proj(projectOfTask(entry, s));
        const due = s.due ? String(entry.fields[s.due] ?? '') : '';
        const where = due === today ? 'Today' : due === '' ? 'Later' : due <= addDays(today, 7) ? 'This week' : `${daySaid(due)}`;
        return `Added to ${where}${p ? `, filed under ${p.name}` : ''}.`;
      },
      undo: (entry) => ({
        apply: () => (over[entry.seq] = { ...(over[entry.seq] ?? {}), ...(s.state && s.done[0] ? { [s.state]: s.done[s.done.length - 1]! } : {}) }),
        revert: () => delete over[entry.seq],
        send: async () => {
          const w = await writer.archive(TASKS, entry.seq, entry.version);
          return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
        },
        settle: () => {
          delete over[entry.seq];
          if (read) read = { ...read, open: read.open.filter((r) => r.seq !== entry.seq) };
        },
      }),
    });
    adding = false;
    if (!out.ok) addInput?.focus();
  }

  /* ── the task beside the list ─────────────────────────────────────────── */

  const asked = (name: string): number | null => {
    const v = route.url.searchParams.get(name);
    return v !== null && /^\d+$/u.test(v) ? Number(v) : null;
  };
  let openSeq = $state<number | null>(asked('task'));
  type View = 'list' | 'board' | 'dates';
  const VIEWS: { key: View; label: string }[] = [
    { key: 'list', label: 'List' },
    { key: 'board', label: 'Board' },
    { key: 'dates', label: 'Dates' },
  ];
  const viewAsked = route.url.searchParams.get('view');
  let view = $state<View>(viewAsked === 'board' || viewAsked === 'dates' ? viewAsked : 'list');
  type Seg = 'yours' | 'moving' | 'later';
  const segAsked = route.url.searchParams.get('seg');
  let seg = $state<Seg>(segAsked === 'moving' || segAsked === 'later' ? segAsked : 'yours');

  function address() {
    const u = new URL(route.url);
    u.searchParams.delete('task');
    u.searchParams.delete('view');
    u.searchParams.delete('sort');
    if (openSeq !== null) u.searchParams.set('task', String(openSeq));
    if (view !== 'list') u.searchParams.set('view', view);
    try {
      replaceState(u, {});
    } catch {
      /* Before the router has started: the address is put right on the next change. */
    }
  }
  const openTask = (seq: number) => ((openSeq = seq), address());
  function closeTask() {
    openSeq = null;
    address();
  }
  const setView = (v: View) => ((view = v), address());

  const opened$ = $derived(openSeq === null ? null : (rows.find((r) => r.seq === openSeq) ?? null));
  const openedSection = $derived<Section | null>(opened$ && shape ? sectionOf(opened$, shape, ctx) : null);
  const openedAsk = $derived(opened$ && openedSection === 'needs' ? (needs.find((n) => n.key === `t:${opened$.seq}`)?.item ?? null) : null);

  /* ── handing to an agent ──────────────────────────────────────────────── */

  let handing = $state<Entry | null>(null);
  let handOpen = $state(false);
  const hand = (t: Entry) => ((handing = t), (handOpen = true));

  /* ── who, and words for a row ─────────────────────────────────────────── */

  /** The reader's name, as the bar's face takes it (`Home.svelte`): the record's name for them, else boot's. */
  const readerName = $derived.by(() => {
    const id = data.me?.person;
    const named = id && data.names && Object.hasOwn(data.names, id) ? (data.names[id] ?? '').trim() : '';
    return named || (data.me?.name ?? '').trim();
  });

  function whoOf(t: Entry): string | null {
    if (!shape) return null;
    const on = waitingOnOf(t, shape);
    if (on !== null && shape.waitingOn && !ctx.me.has(on)) return names.get(`${shape.waitingOn.to}#${on}`) ?? null;
    const owner = ownerOf(t, shape);
    if (owner !== null && shape.owner && !ctx.me.has(owner)) return names.get(`${shape.owner.to}#${owner}`) ?? null;
    return null;
  }
  const titleOf = (t: { fields: Fields }): string => (shape ? shortOf(String(t.fields[shape.title] ?? '')).short : '');
  const dueOf = (t: Entry): string => (shape?.due ? String(t.fields[shape.due] ?? '').slice(0, 10) : '');
  const sessionHref = (r: string): string => `/p/agents?run=${encodeURIComponent(r)}`;
  /** A session that could take one of the reader's own tasks: one open now on its project. */
  function canDo(t: Entry): string | null {
    if (!shape) return null;
    const p = projectOfTask(t, shape);
    const s = p === null ? null : ctx.sessions.find((x) => x.project === p && x.state !== 'ended' && x.state !== 'stopped');
    return s ? `the ${s.name} can do this` : null;
  }

  /* ── the sections, as drawn ───────────────────────────────────────────── */

  const todayRows = $derived(sorted ? shown(sorted.today) : []);
  const weekRows = $derived(sorted ? shown(sorted.week) : []);
  const agentRows = $derived(sorted ? shown(sorted.agents) : []);
  const waitRows = $derived(sorted ? shown(sorted.waiting) : []);
  const laterRows = $derived(sorted ? shown(sorted.later) : []);
  const notTicked = (list: readonly Entry[]): number => list.filter((r) => ticked[r.seq] === undefined).length;
  /* TODAY'S COUNT IS TODAY'S: what slipped past its day stands in the same list, after it, and is counted apart. */
  const lateIn = (list: readonly Entry[]): number => list.filter((r) => ticked[r.seq] === undefined && dueOf(r) !== '' && dueOf(r) < today).length;
  const laterGroups = $derived(shape ? laterOf(laterRows, shape, names) : []);
  /* THE COUNTS OVER ROWS ARE THE ROWS' OWN: under a project chip they count that project, and Yours counts what needs you
     with your own tasks, as its column and its segment draw them. */
  const needsN = $derived(needsShown.length + (pick === null ? needsUnread : 0));
  const yoursN = $derived(needsN + notTicked(todayRows) + notTicked(weekRows));
  /* LATER OPENS ITSELF WHERE THE COLUMN BESIDE IT RUNS ON: folded under a short right column, the board kept a hole
     beside a long Today. A press either way is kept. */
  let laterPressed = $state<boolean | null>(null);
  const laterOpen = $derived(laterPressed ?? notTicked(todayRows) + weekRows.length > agentRows.length + waitRows.length + 6);
  const dates = $derived.by(() => {
    if (!sorted || !shape) return [];
    const placed: { task: Entry; section: Section }[] = [];
    for (const k of ['needs', 'today', 'week', 'agents', 'waiting', 'later'] as const) for (const t of shown(sorted[k])) if (ticked[t.seq] === undefined) placed.push({ task: t, section: k });
    return datesOf(placed, shape, today);
  });
  const doneRows = $derived(read ? shown(read.done) : []);
  const sweep = $derived(sorted && shape ? sweepSaid(proposals, (seq) => sectionOf(rows.find((r) => r.seq === seq)!, shape!, ctx)) : null);
  /* NO TASKS TO DRAW: a record without the list or with nothing in it, or a reader it is not shared with. Needs you is
     drawn all the same, so what waits on the reader has a home (the sidebar draws Work while something waits); where
     the record does hold tasks that could not be read, the screen says so. */
  const holdsTasks = $derived(workOf(data.index.registers) !== null);
  const tasksless = $derived(read !== null && (read.tasks === false || !holdsTasks));
  /* YOURS AS THE YOURS SEGMENT COUNTS IT with no project picked: every thing that needs you, questions too, and Today
     and This week. The line said 24 over a segment of 25, the line leaving the questions out. */
  const yoursAll = $derived(needs.length + needsUnread + (sorted ? notTicked(sorted.today) + notTicked(sorted.week) : 0));
  /* A PART AT NOUGHT IS NOT SAID ("0 waiting on others"): only what holds something. */
  const line = $derived(
    counts && !tasksless
      ? [`${yoursAll} yours`, counts.agents > 0 ? `${counts.agents} with agents` : '', counts.waiting > 0 ? `${counts.waiting} waiting on others` : ''].filter((p) => p !== '').join(' · ')
      : '',
  );

  /* ── keys ─────────────────────────────────────────────────────────────── */

  /* THE ROW CURSOR IS ONLY EVER A ROW YOU CAN SEE (`cursor.ts`): the row `j` or `k` reached, or one focus landed on by the
     keyboard, and only while it holds the focus and is in view. A click elsewhere, a project chip, a view or focus
     moving away lets it go, so `x` and Delete never act on a task that is not shown as selected. Plain: nothing draws it. */
  let cursor: number | null = null;
  const rowEl = (seq: number): HTMLElement | null => document.querySelector<HTMLElement>(`[data-work] [data-task="${seq}"]`);
  const rowOf = (el: EventTarget | null): HTMLElement | null => (el instanceof Element ? el.closest<HTMLElement>('[data-work] [data-task]') : null);
  const inView = (el: HTMLElement): boolean => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
  };
  /* THE ROW'S OWN BUTTON: its title, a board's card itself, or the tick of a row whose title waits on its Undo. */
  const focusRow = (seq: number): void => {
    const el = rowEl(seq);
    if (!el) return;
    cursor = seq;
    const to = el instanceof HTMLButtonElement ? el : (el.querySelector<HTMLElement>('.open:not(:disabled)') ?? el.querySelector<HTMLElement>('.chk'));
    to?.focus();
  };
  function onfocusin(e: FocusEvent): void {
    const row = rowOf(e.target);
    const seq = row ? Number(row.dataset.task) : null;
    if (seq !== null && seq === cursor) return;
    cursor = seq !== null && (e.target as Element).matches(':focus-visible') ? seq : null;
  }
  function onpointerdown(e: PointerEvent): void {
    pressing = true;
    const row = rowOf(e.target);
    if (row === null || Number(row.dataset.task) !== cursor) cursor = null;
  }
  $effect(() => {
    void [pick, view, seg];
    cursor = null;
  });

  function onkey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey || typing() || document.querySelector('dialog[open]:modal')) return;
    const drawn = [...document.querySelectorAll<HTMLElement>('[data-work] [data-task]')];
    const order = drawn.map((el) => Number(el.dataset.task));
    /* SELECTED: drawn, in view, and holding the focus. */
    const el = cursor === null ? null : rowEl(cursor);
    const at = el && inView(el) && el.contains(document.activeElement) ? cursor : null;
    const t = at === null ? null : (rows.find((r) => r.seq === at) ?? null);
    /* WHERE THE CURSOR GOES ONCE THE ROW HAS MOVED: its own button again, or the next row where it left the view. */
    const after = (seq: number): void =>
      void tick().then(() => {
        const next = rowEl(seq) ? seq : nextAfter(order, seq);
        if (next !== null) focusRow(next);
      });
    if (e.key === 'j' || e.key === 'k') {
      const to = stepTo(
        order,
        at,
        e.key === 'j',
        drawn.filter(inView).map((r) => Number(r.dataset.task)),
      );
      if (to === null) return;
      focusRow(to);
    } else if (e.key === 'x' && t && shape && sectionOf(t, shape, ctx) !== 'agents' && sectionOf(t, shape, ctx) !== 'waiting') {
      /* HELD DOWN IT WOULD TICK AND UNTICK IN TURN: one press, one tick. */
      if (!e.repeat) (tickTask(t), after(t.seq));
    } else if ((e.key === 'e' || e.key === 'd' || e.key === 'm') && t) openTask(t.seq);
    else if (e.key === 'n') addInput?.focus();
    else if (e.key === 'Delete' && t && shape?.state && dropOf(shape) !== null) {
      if (!e.repeat) (write(t, { [shape.state]: dropOf(shape)! }, `Dropped: ${titleOf(t)}`), after(t.seq));
    } else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onkey} {onfocusin} {onpointerdown} onpointerup={() => (pressing = false)} onpointercancel={() => (pressing = false)} />

<svelte:head><title>Work</title></svelte:head>

<PageHead title={frame.here || 'To do'} icon="task" sentence={line || undefined} actions={phone || tasksless ? undefined : views} />

{#snippet views()}
  <Segmented role="group" aria-label="View">
    {#each VIEWS as v (v.key)}
      <button type="button" class="segment" data-on={view === v.key ? '' : undefined} aria-pressed={view === v.key} onclick={() => setView(v.key)}>{v.label}</button>
    {/each}
  </Segmented>
{/snippet}

<div class="work" data-work data-view={phone ? 'phone' : view}>
  {#if refused && !read}
    <p class="refused">{refused}</p>
  {:else if tasksless}
    {@render needsTile()}
    {#if holdsTasks && read?.tasks === false}<p class="refused">Your tasks could not be read just now.</p>{:else if needsN === 0}<p class="refused">Nothing needs you.</p>{/if}
  {:else if read && shape && sorted && counts}
    {#if phone}
      <Segmented full role="group" aria-label="Whose move">
        <button type="button" class="segment" data-on={seg === 'yours' ? '' : undefined} aria-pressed={seg === 'yours'} onclick={() => (seg = 'yours')}>Yours · {yoursN}</button>
        <button type="button" class="segment" data-on={seg === 'moving' ? '' : undefined} aria-pressed={seg === 'moving'} onclick={() => (seg = 'moving')}>Moving · {agentRows.length + waitRows.length}</button>
        <button type="button" class="segment" data-on={seg === 'later' ? '' : undefined} aria-pressed={seg === 'later'} onclick={() => (seg = 'later')}>Later · {laterRows.length}</button>
      </Segmented>
    {/if}

    <form class="add" onsubmit={add}>
      <Icon name="plus" />
      <input bind:this={addInput} bind:value={typed} type="text" placeholder="What needs doing?" aria-label="What needs doing?" enterkeyhint="done" autocomplete="off" />
      {#if !phone}<span class="hint">Lands in Today. Say a day or a project and it files itself.</span>{/if}
      <Button size="sm" type="submit" disabled={typed.trim() === '' || adding}>Add</Button>
    </form>

    {#if chips.length > 0}
      <div class="chips" role="group" aria-label="Project">
        <button type="button" class="chip" data-on={pick === null ? '' : undefined} aria-pressed={pick === null} onclick={() => (pick = null)}>All<span class="n">{counts.all}</span></button>
        {#each chipsShown as c (c.seq)}
          {@const p = proj(c.seq)}
          <button type="button" class="chip" data-on={pick === c.seq ? '' : undefined} aria-pressed={pick === c.seq} onclick={() => (pick = pick === c.seq ? null : c.seq)}
            ><Proj name={c.name} identity={p?.identity ?? null} bare />{c.name}<span class="n">{c.n}</span></button
          >
        {/each}
        {#if chipsShown.length < chips.length}<button type="button" class="more-chips" onclick={() => (allChips = true)}>{chips.length - chipsShown.length} more</button>{/if}
      </div>
    {/if}

    {#if !phone && view === 'board'}
      {@render board()}
    {:else if !phone && view === 'dates'}
      {@render datesView()}
    {:else}
      {#if !phone || seg === 'yours'}
        {@render sweepBar()}
      {/if}
      {#if phone}
        <div class="stack">
          {#if seg === 'yours'}
            {@render needsTile()}
            {@render todayTile()}
            {@render weekTile()}
          {:else if seg === 'moving'}
            {@render agentsTile()}
            {@render waitingTile()}
          {:else}
            {@render laterTile(true)}
          {/if}
        </div>
      {:else}
        {@render needsTile()}
        <div class="cols">
          <div class="stack">
            {@render todayTile()}
            {@render weekTile()}
          </div>
          <div class="stack">
            {@render agentsTile()}
            {@render waitingTile()}
            {@render laterTile(false)}
          </div>
        </div>
      {/if}
    {/if}

    <p class="foot"><Icon name="check" size="s" />{doneRows.length >= 50 ? '50 or more' : doneRows.length} done in the last 7 days.</p>
  {/if}
</div>

{#if read && shape}
  <TaskPanel
    open={opened$ !== null && !sorting}
    task={opened$}
    section={openedSection}
    {shape}
    {today}
    project={opened$ ? proj(projectOfTask(opened$, shape)) : null}
    session={opened$ ? sessionOf(opened$, ctx.sessions) : null}
    who={opened$ ? whoOf(opened$) : null}
    since={opened$ ? sinceSaid(opened$, today) : null}
    ask={openedAsk}
    {sessionHref}
    onclose={closeTask}
    onwrite={write}
    ontick={tickTask}
    onhand={hand}
    onanswered={(key, entry) => {
      if (entry) land(entry);
      /* PUT BACK BY ITS UNDO: the task is drawn to answer again, at the version it was put back at. */
      if (key === null) {
        if (entry) delete answered[`t:${entry.seq}`];
      } else if (opened$) ((answered[`t:${opened$.seq}`] = markNow()), closeTask());
    }}
  />
  <SortSheet
    open={sorting}
    {proposals}
    {shape}
    {today}
    projectOf={(p) => proj(projectOfTask(p.task as Entry, shape!))}
    onaccept={accept}
    onclose={() => ((sorting = false), address())}
  />
  {#if handing}<HandSheet bind:open={handOpen} register={TASKS} row={handing} decl={read.decl} onhanded={land} />{/if}
{/if}

{#snippet sweepBar()}
  {#if swept}
    <div class="done-line">
      <Icon name="check" />
      <span>{swept.said}</span>
      <Button weight="bare" size="sm" onclick={swept.undo}>Undo</Button>
    </div>
  {:else if sweep}
    <div class="sweep">
      <Icon name="clock" />
      <p class="sweep-said"><b>{sweep.head}</b> {sweep.rest}</p>
      <Button weight="primary" size="sm" onclick={() => (sorting = true)}>Sort them out</Button>
    </div>
  {/if}
{/snippet}

{#snippet tileHead(icon: 'inbox' | 'today' | 'calendar' | 'session' | 'user-check' | 'clock', title: string, n: number)}
  <Icon name={icon} />
  <h2>{title}</h2>
  <span class="n">{n}</span>
{/snippet}

{#snippet needsTile()}
  {#if needsShown.length > 0 || needsUnread > 0}
    <section class="tile needs" aria-label="Needs you">
      <header class="wh">
        {@render tileHead('inbox', 'Needs you', needsN)}
        {#if !phone}<span class="quiet rank">ranked by what each one holds up</span>{/if}
        {#if needsRest.length > 0}
          <button type="button" class="lk" onclick={() => (moreNeeds = true)}
            >{needsRest.length} more{needsRest.every((n) => n.item.held === null) ? ', none holding anything up today' : ''}<Icon name="chevron" size="s" /></button
          >
        {:else if moreNeeds && needsShown.length > NEEDS}
          <button type="button" class="lk" onclick={() => (moreNeeds = false)}>Fewer</button>
        {/if}
      </header>
      <div class="needs-list" data-grid={phone ? undefined : ''}>
        {#each needsDrawn as n (n.key)}
          <div class="need">
            <AskRow
              id={n.id}
              item={n.item}
              project={proj(n.project)}
              onanswered={(key, entry) => {
                if (entry) land(entry);
                if (key !== null) answered[n.key] = markNow();
                else delete answered[n.key];
              }}
            />
          </div>
        {/each}
      </div>
      {#if needsShown.length === 0}<p class="quiet">The rest are in the queue: <a class="lnk" href={inApp('/decide')}>open it</a>.</p>{/if}
    </section>
  {/if}
{/snippet}

{#snippet own(t: Entry)}
  {@const p = proj(projectOfTask(t, shape!))}
  {@const due = dueOf(t)}
  <Row
    seq={t.seq}
    title={titleOf(t)}
    kind="own"
    project={p}
    when={whenSaid(due, today)}
    late={due !== '' && due < today}
    quiet={added[t.seq] ? 'added just now' : canDo(t)}
    ticked={ticked[t.seq] !== undefined}
    pointer={!phone}
    {laters}
    onopen={() => openTask(t.seq)}
    ontick={() => tickTask(t)}
    onlater={(l) => putOff(t, l)}
    onhand={read && shape?.agent ? () => hand(t) : undefined}
  />
{/snippet}

{#snippet todayTile()}
  {@const late = lateIn(todayRows)}
  {@const onDay = notTicked(todayRows) - late}
  <section class="tile" aria-label="Today">
    <header class="wh">
      {#if late === 0 || onDay > 0}{@render tileHead('today', 'Today', onDay)}{:else}<Icon name="today" /><h2>Today</h2>{/if}
      {#if late > 0}<span class="quiet rank">{onDay > 0 ? 'and ' : ''}{late} past {late === 1 ? 'its' : 'their'} day</span>{/if}
    </header>
    {#if todayRows.length > 0}
      <div class="rows">{#each todayRows as t (t.seq)}{@render own(t)}{/each}</div>
    {:else}
      <p class="quiet">Nothing for today. A task you add lands here.</p>
    {/if}
  </section>
{/snippet}

{#snippet weekTile()}
  {#if weekRows.length > 0}
    <section class="tile" aria-label="This week">
      <header class="wh">{@render tileHead('calendar', 'This week', notTicked(weekRows))}</header>
      <div class="rows">{#each weekRows as t (t.seq)}{@render own(t)}{/each}</div>
    </section>
  {/if}
{/snippet}

{#snippet agentsTile()}
  <section class="tile" aria-label="With agents">
    <header class="wh">
      {@render tileHead('session', 'With agents', agentRows.length)}
      <a class="lk" href={inApp('/p/agents')}>Agents<Icon name="chevron" size="s" /></a>
    </header>
    {#if agentRows.length > 0}
      <div class="rows">
        {#each agentRows as t (t.seq)}
          <Row
            seq={t.seq}
            title={titleOf(t)}
            kind="agent"
            project={proj(projectOfTask(t, shape!))}
            agent={shape?.agent ? String(t.fields[shape.agent] ?? '') : ''}
            session={sessionOf(t, ctx.sessions)}
            onopen={() => openTask(t.seq)}
            onhand={() => hand(t)}
            sessionHref={(r) => inApp(sessionHref(r))}
          />
        {/each}
      </div>
      <p class="quiet">Each row is tied to the session doing it. When one finishes, the task closes with its proof.</p>
    {:else}
      <p class="quiet">No agent has one of these tasks. Hand one over from the task.</p>
    {/if}
  </section>
{/snippet}

{#snippet waitingTile()}
  {#if waitRows.length > 0}
    <section class="tile" aria-label="Waiting on others">
      <header class="wh">{@render tileHead('user-check', 'Waiting on others', waitRows.length)}</header>
      <div class="rows">
        {#each waitRows as t (t.seq)}
          <Row
            seq={t.seq}
            title={titleOf(t)}
            kind="other"
            project={proj(projectOfTask(t, shape!))}
            who={whoOf(t)}
            since={sinceSaid(t, today)}
            wait={waitSaid(t, shape!, today)}
            onopen={() => openTask(t.seq)}
            onnudge={() => openTask(t.seq)}
          />
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet laterTile(always: boolean)}
  {#if laterRows.length > 0}
    <section class="tile later" aria-label="Later">
      <details open={always || laterOpen} ontoggle={(e) => {
        const open = (e.currentTarget as HTMLDetailsElement).open;
        if (open !== laterOpen) laterPressed = open;
      }}>
        <summary class="wh">
          {@render tileHead('clock', 'Later', laterRows.length)}
          {#if !phone}<span class="quiet aside">no day yet, nothing waits on them</span>{/if}
          <span class="chev"><Icon name="chevron" size="s" /></span>
        </summary>
        <div class="lat">
          {#each laterGroups as g (g.project ?? 0)}
            <button type="button" class="latrow" onclick={() => g.project !== null && (pick = g.project)} disabled={g.project === null}>
              {#if g.project !== null}<Proj name={g.name} identity={proj(g.project)?.identity ?? null} size={18} bare />{:else}<span class="nopic" aria-hidden="true"></span>{/if}
              <span class="rt">{g.name}</span>
              <span class="n">{g.n}</span>
              <span class="rs">{g.titles.join(' · ')}</span>
            </button>
          {/each}
        </div>
      </details>
    </section>
  {/if}
{/snippet}

{#snippet card(t: Entry, whose: Whose)}
  {@const p = proj(projectOfTask(t, shape!))}
  {@const s = sessionOf(t, ctx.sessions)}
  <button type="button" class="card" data-task={t.seq} onclick={() => openTask(t.seq)}>
    <span class="rt">{titleOf(t)}</span>
    <span class="rs">
      {#if whose === 'agent'}
        {#if s}<span>{s.name}</span><span class="sep">{' · '}</span><span data-tone={s.state === 'needs_you' ? 'bad' : undefined}>{s.word}</span>{:else if p}<Proj name={p.name} identity={p.identity} /><span class="sep">{' · '}</span><span>not started</span>{:else}<span>not started</span>{/if}
      {:else if whose === 'other'}
        <span>{whoOf(t) ?? 'Somebody else'}</span>{#if sinceSaid(t, today)}<span class="sep">{' · '}</span><span>{sinceSaid(t, today)}</span>{/if}
      {:else}
        {#if p}<Proj name={p.name} identity={p.identity} />{/if}
        {#if dueOf(t)}{#if p}<span class="sep">{' · '}</span>{/if}<span data-tone={dueOf(t) < today ? 'bad' : undefined}>{whenSaid(dueOf(t), today)}</span>{/if}
      {/if}
    </span>
  </button>
{/snippet}

{#snippet column(title: string, n: number, body: import('svelte').Snippet, rest: number)}
  <div class="col">
    <h2 class="col-h">{title}<span class="n">{n}</span></h2>
    {@render body()}
    {#if rest > 0}<p class="quiet">and {rest} more</p>{/if}
  </div>
{/snippet}

{#snippet board()}
  {@const CARDS = 8}
  {@const mine = [...todayRows, ...weekRows].filter((t) => ticked[t.seq] === undefined)}
  {@const asks = needsShown.slice(0, 4)}
  {@const mineShown = mine.slice(0, Math.max(0, CARDS - asks.length))}
  <div class="board">
    {#snippet yours()}
      {#each asks as n (n.key)}
        {@const p = proj(n.project)}
        <div class="card ask">
          <span class="rt">{n.item.q}</span>
          <span class="rs">{#if p}<Proj name={p.name} identity={p.identity} /><span class="sep">{' · '}</span>{/if}<span>needs your answer</span></span>
        </div>
      {/each}
      {#each mineShown as t (t.seq)}{@render card(t, 'you')}{/each}
    {/snippet}
    {#snippet agentsCol()}{#each agentRows.slice(0, CARDS) as t (t.seq)}{@render card(t, 'agent')}{/each}{/snippet}
    {#snippet othersCol()}{#each waitRows.slice(0, CARDS) as t (t.seq)}{@render card(t, 'other')}{/each}{/snippet}
    {#snippet doneCol()}
      {#each doneRows.slice(0, CARDS) as t (t.seq)}
        {@const p = proj(projectOfTask(t, shape!))}
        {@const day = shape?.finished ? String(t.fields[shape.finished] ?? '').slice(0, 10) : ''}
        <div class="card done">
          <span class="rt">{titleOf(t)}</span>
          <span class="rs">{#if p}<Proj name={p.name} identity={p.identity} />{/if}{#if day}{#if p}<span class="sep">{' · '}</span>{/if}<span>{whenSaid(day, today).replace(' over', ' ago')}</span>{/if}</span>
        </div>
      {/each}
    {/snippet}
    {@render column('Yours', yoursN, yours, needsN - asks.length + (mine.length - mineShown.length))}
    {@render column('With agents', agentRows.length, agentsCol, agentRows.length - Math.min(CARDS, agentRows.length))}
    {@render column('Waiting on others', waitRows.length, othersCol, waitRows.length - Math.min(CARDS, waitRows.length))}
    {@render column('Done this week', doneRows.length, doneCol, doneRows.length - Math.min(CARDS, doneRows.length))}
  </div>
{/snippet}

{#snippet datesView()}
  <section class="tile" aria-label="Dates">
    {#if dates.length > 0}
      <div class="dates">
        {#each dates as d (d.day)}
          <div class="day">
            <div class="date">{d.name}<small>{d.date}</small></div>
            <div class="rows">
              {#each d.items as i (i.task.seq)}
                {@const p = proj(projectOfTask(i.task, shape!))}
                <div class="drow" data-task={i.task.seq}>
                  {#if i.whose === 'agent'}<span class="ico" aria-hidden="true"><AgentMark kind={agentKindOf((shape?.agent ? String(i.task.fields[shape.agent] ?? '') : '') || 'claude')} size="s" /></span>{:else if i.whose === 'other'}<span class="ico" aria-hidden="true"><Icon name="user-check" size="s" /></span>{:else}<span class="face" aria-hidden="true"><Face name={readerName || 'You'} you size="m" /></span>{/if}
                  <button type="button" class="open" data-whose={i.whose} onclick={() => openTask(i.task.seq)}>{titleOf(i.task)}</button>
                  {#if p}<span class="rs"><Proj name={p.name} identity={p.identity} /></span>{/if}
                </div>
              {/each}
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <p class="quiet">Nothing has a day from today on.</p>
    {/if}
    <p class="quiet dates-foot">Only things with a real day. A task without one never shows as late.</p>
  </section>
{/snippet}

<style>
  .work {
    container: work / inline-size;
    display: flex;
    flex-direction: column;
    padding: 0 var(--gutter) var(--page-bottom, 40px);
  }

  .refused {
    color: var(--ink-2);
  }

  /* ── the line a task is typed into ── */
  .add {
    display: flex;
    align-items: center;
    gap: 10px;
    block-size: 46px;
    margin-block-end: 12px;
    padding-inline: 14px 6px;
    border-radius: 14px;
    background: var(--tile);
    box-shadow: var(--card);
    color: var(--ink-3);
  }

  .add:focus-within {
    outline: 2px solid var(--focus-ring);
    outline-offset: 1px;
  }

  .add input {
    flex: 1;
    min-inline-size: 0;
    block-size: 40px;
    border: 0;
    /* focus-ok: the whole line takes the ring while it holds the cursor (`.add:focus-within`). */
    outline: none;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-body);
    font-weight: 500;
  }

  .add input::placeholder {
    color: var(--ink-3);
    font-weight: 400;
  }

  .hint {
    font-size: var(--fs-meta);
    color: var(--ink-3);
    white-space: nowrap;
  }

  /* ── project chips ── */
  .chips {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-block-end: 14px;
    padding-block-end: 1px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chips::-webkit-scrollbar {
    display: none;
  }

  .chip {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    block-size: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--g-fill);
    box-shadow: inset 0 0 0 0.5px var(--g-line);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-ctl);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
  }

  .chip .n {
    color: var(--ink-3);
    font-size: var(--fs-cap);
  }

  .chip[data-on] {
    background: var(--ink);
    color: var(--tile);
  }

  .chip[data-on] .n {
    color: inherit;
    opacity: 0.7;
  }

  .more-chips {
    flex: none;
    margin-inline-start: 4px;
    border: 0;
    background: none;
    color: var(--ink-3);
    font: inherit;
    font-size: var(--fs-meta);
    cursor: pointer;
  }

  /* ── the morning sort's bar ── */
  .sweep {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-block-end: 16px;
    padding: 12px 12px 12px 16px;
    border: 1px solid color-mix(in srgb, var(--warn) 22%, transparent);
    border-radius: 14px;
    background: color-mix(in srgb, var(--warn) 9%, var(--tile));
    font-size: var(--fs-ctl);
    line-height: 1.45;
  }

  .sweep > :global(.icon) {
    flex: none;
    color: var(--warn);
  }

  .sweep-said {
    flex: 1;
    margin: 0;
    min-inline-size: 0;
  }

  .sweep-said b {
    font-weight: 600;
  }

  .done-line {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block-end: 16px;
    padding: 10px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--good) 7%, transparent);
    color: var(--ink-2);
    font-size: var(--fs-ctl);
  }

  .done-line > :global(.icon) {
    color: var(--good);
  }

  .done-line span {
    flex: 1;
  }

  /* ── tiles ── */
  /* THE APP'S CARD (`.tile` in `style.css`: its edge drawn by `--card`), at Work's own padding. */
  .tile {
    min-inline-size: 0;
    padding: 16px 18px;
    border-radius: var(--r-tile);
    background: var(--tile);
  }

  .wh {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-inline-size: 0;
    margin-block-end: 8px;
  }

  .wh > :global(.icon:first-child) {
    color: var(--ink-2);
  }

  .wh h2 {
    margin: 0;
    font-size: var(--fs-row);
    font-weight: 600;
    line-height: 20px;
    white-space: nowrap;
  }

  .n {
    color: var(--ink-3);
    font-size: var(--fs-ctl);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .quiet {
    margin: 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .rows + .quiet {
    margin-block-start: 8px;
  }

  .lk {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-inline: auto -6px;
    padding: 4px 6px;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--ink-2);
    font: inherit;
    font-size: var(--fs-ctl);
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
  }

  .lk:hover {
    background: var(--row-wash);
  }

  .lnk {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  .rank {
    margin-inline-start: 2px;
  }

  .rows {
    display: flex;
    flex-direction: column;
    margin-inline: -8px;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-inline-size: 0;
  }

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    align-items: start;
    margin-block-start: 16px;
  }

  /* Two columns only where each keeps a row on two lines: a docked panel leaves one. */
  @container work (min-width: 820px) {
    .cols {
      grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr);
    }
  }

  /* ── Needs you ── */
  .needs-list {
    display: flex;
    flex-direction: column;
  }

  .need {
    display: flex;
    flex-direction: column;
    padding-block: 12px;
    border-block-start: 1px solid var(--sep);
  }

  .need:first-child {
    padding-block-start: 4px;
    border-block-start: 0;
  }

  .need > :global(.ask) {
    flex: 1;
  }

  @container work (min-width: 880px) {
    .needs-list[data-grid] {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .needs-list[data-grid] .need {
      padding: 4px 18px;
      border-block-start: 0;
      border-inline-start: 1px solid var(--sep);
    }

    .needs-list[data-grid] .need:nth-child(3n + 1) {
      padding-inline-start: 0;
      border-inline-start: 0;
    }

    .needs-list[data-grid] .need:nth-child(3n) {
      padding-inline-end: 0;
    }

    .needs-list[data-grid] .need:nth-child(n + 4) {
      margin-block-start: 14px;
      padding-block-start: 14px;
      border-block-start: 1px solid var(--sep);
    }

    .needs-list[data-grid] .need :global(.effect) {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 3;
      line-clamp: 3;
    }
  }

  /* ── Later ── */
  .later details > summary {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    list-style: none;
    cursor: pointer;
  }

  .later details > summary::-webkit-details-marker {
    display: none;
  }

  .aside {
    margin-inline-start: auto;
  }

  .chev {
    display: inline-flex;
    color: var(--ink-3);
    transition: transform 0.15s;
  }

  .aside + .chev {
    margin-inline-start: 0;
  }

  .later details > summary .chev:only-of-type {
    margin-inline-start: auto;
  }

  .later details[open] .chev {
    transform: rotate(90deg);
  }

  .lat {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-block-start: 10px;
  }

  .latrow {
    display: grid;
    grid-template-columns: 18px auto auto minmax(0, 1fr);
    gap: 8px;
    align-items: baseline;
    padding: 5px 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-ctl);
    text-align: start;
    cursor: pointer;
  }

  .latrow:disabled {
    cursor: default;
  }

  .latrow > :global(.proj),
  .nopic {
    align-self: center;
  }

  .latrow .rt {
    font-weight: 500;
  }

  .latrow .n {
    font-size: var(--fs-meta);
  }

  .latrow .rs {
    overflow: hidden;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @container work (max-width: 639px) {
    .latrow {
      grid-template-columns: 18px auto minmax(0, 1fr);
    }

    .latrow .rs {
      grid-column: 2 / -1;
      white-space: normal;
    }
  }

  /* ── the board ── */
  .board {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    align-items: start;
  }

  .col {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-inline-size: 0;
    padding: 12px 10px;
    border: 1px solid var(--sep);
    border-radius: var(--r-tile);
    background: color-mix(in srgb, var(--tile) 55%, transparent);
  }

  .col-h {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 4px 2px;
    color: var(--ink-2);
    font-size: var(--fs-ctl);
    font-weight: 600;
    line-height: 18px;
  }

  .col > .quiet {
    padding: 2px 6px;
  }

  .card {
    display: flex;
    flex-direction: column;
    padding: 10px 12px;
    border: 0;
    border-radius: 12px;
    background: var(--tile);
    box-shadow: var(--card);
    color: var(--ink);
    font: inherit;
    text-align: start;
  }

  button.card {
    cursor: pointer;
  }

  .card.ask {
    border-inline-start: 3px solid var(--red-fill);
  }

  .card .rt {
    font-size: var(--fs-ctl);
    font-weight: 500;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .card.done .rt {
    color: var(--ink-2);
  }

  .card .rs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 6px;
    margin-block-start: 5px;
    color: var(--ink-3);
    font-size: var(--fs-cap);
  }

  [data-tone='bad'] {
    color: var(--red);
  }

  .sep {
    color: var(--ink-3);
  }

  /* ── dates ── */
  .dates {
    display: flex;
    flex-direction: column;
  }

  .day {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr);
    gap: 12px;
    align-items: start;
    padding-block: 8px;
    border-block-start: 1px solid var(--sep);
  }

  .day:first-child {
    border-block-start: 0;
  }

  .date {
    padding-block-start: 10px;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: 600;
    line-height: 1.3;
  }

  .date small {
    display: block;
    color: var(--ink-3);
    font-size: var(--fs-caps);
    font-weight: 500;
  }

  .drow {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 40px;
    padding: 6px 8px;
    border-radius: 10px;
  }

  .drow:hover {
    background: var(--row-wash);
  }

  .drow .open {
    flex: 1;
    min-inline-size: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-body);
    line-height: 1.35;
    text-align: start;
    cursor: pointer;
  }

  .drow .open[data-whose='you'] {
    font-weight: 500;
  }

  .drow .rs {
    flex: none;
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  .ico {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 26px;
    block-size: 26px;
    border-radius: 50%;
    background: var(--soft-fill);
    color: var(--ink-2);
  }

  .face {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 26px;
    block-size: 26px;
  }

  .dates-foot {
    margin-block-start: 10px;
  }

  .foot {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 16px 0 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  /* ── a phone ── */
  .work[data-view='phone'] :global(.segmented) {
    margin-block-end: 10px;
  }

  .work[data-view='phone'] .tile {
    padding: 16px;
  }

  @container work (max-width: 639px) {
    .sweep {
      flex-wrap: wrap;
    }

    .sweep > :global(.btn) {
      margin-inline-start: 30px;
    }

    .board {
      grid-template-columns: repeat(4, 240px);
      overflow-x: auto;
    }
  }
</style>

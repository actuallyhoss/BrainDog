<!--
  WHAT NEEDS YOU, AS WORK READS IT, FOR TODAY'S TOP (the rewrite of 2 Dec): the same items in the same order as Work
  (`needs.ts`), read once and kept for the tab under Work's own name, so opening Work after Today reads nothing again.

  IT DRAWS ONLY THE ROWS (`AskRow`), the first `most` answered where they stand; the tile round them, its heading and
  its foot are Today's, handed the view through `children`. What an agent asked back is left to the foot Today hands
  in, so nothing is said twice.

  YOUR DAY FROM THE SAME READ (`day`): Work's Today rows, yours for today and what slipped past its day, the first five,
  each ticked done where it stands with its Undo, or opened in Work.

  BOTH AS THEY WERE LAST DRAWN WHILE WORK IS READ (`home/tiles-kept.ts`), on a device that drew them before: the rows
  stand where they stood, their presses held until the read is in, and the read's rows take their places by key.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { untrack } from 'svelte';
  import { apiBase } from '$lib/at.ts';
  import { keep, keptAnswer } from '$lib/data/kept.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import { listen } from '$lib/page/listen.svelte.ts';
  import type { Identity } from '$lib/record/api.ts';
  import type { Entry } from '$lib/record/schema.ts';
  import type { AskItem } from './ask.ts';
  import AskRow from './AskRow.svelte';
  import { holdIn } from '$lib/data/held.svelte.ts';
  import { keepTiles, seedTiles, tilesHeld, type KeptNeeds, type KeptTiles } from '$lib/home/tiles-kept.ts';
  import { dayOf } from './board.ts';
  import { WORK_KEPT, needsOf, needsTotal, type DayView, type NeedsView } from './needs.ts';
  import { run, type Change } from '$lib/data/optimistic.svelte.ts';
  import { at as inApp } from '$lib/at.ts';
  import { rowWriter } from '$lib/record/rows-write.ts';
  import { WORK } from '$lib/nav.ts';
  import Icon from '$lib/ui/Icon.svelte';
  import { TASKS } from './list.ts';
  import Proj from './Proj.svelte';
  import { projectOfTask, shortOf, whenSaid } from './view.ts';
  import { OUT } from './held.ts';
  import { drawingNeeds, heardNeeds } from './needs-heard.svelte.ts';
  import { markNow, marksHeld } from './held.ts';
  import { toldHeard, toldNow } from '$lib/home/told-now.svelte.ts';
  import { readWorkOrNeeds, type WorkRead } from './read.ts';
  import { page } from '$app/state';
  import { workOf } from '$lib/nav.ts';
  import { sortWork, type WhoseContext } from './whose.ts';

  let { now, most = 3, children, day }: { now: number; most?: number; children: Snippet<[NeedsView]>; day?: Snippet<[DayView]> } = $props();
  const DAY_MOST = 5;
  const writer = rowWriter(apiBase());

  const today = $derived(dayOf(now));
  let read = $state.raw<WorkRead | null>(null);
  /* ASKED AND ANSWERED OR NOT: a read that failed draws no skeleton for ever, only what the foot knows. */
  let asked = $state(false);
  /* ANSWERED HERE, by key, with when the answer landed, until a read asked after it lands (`held.ts`). */
  let answered = $state<Record<string, number>>({});
  /* THE NEWEST READ ASKED: an older one landing after it is dropped. */
  let started = 0;

  async function load(): Promise<void> {
    const version = live.version;
    const mine = ++started;
    const from = markNow();
    const got = await readWorkOrNeeds(today).catch(() => null);
    if (mine !== started) return;
    asked = true;
    if (got === null) return;
    read = got;
    answered = marksHeld(answered, from);
    keep(WORK_KEPT, apiBase(), version, { ok: true, value: got });
  }

  const ctx = $derived<WhoseContext>({ today, me: read?.me ?? new Set(), sessions: read?.sessions ?? [] });
  const sorted = $derived(read ? sortWork(read.open, read.shape, ctx) : null);
  const needs = $derived.by(() => {
    if (!read || !sorted) return [];
    return needsOf(read, read.open, sorted, ctx, (key) => answered[key] !== undefined);
  });
  /* YOUR DAY: Work's Today, less what was ticked here and is not read back yet. */
  const dayAll = $derived(read && read.tasks !== false && sorted ? sorted.today.filter((t) => answered[`day:${t.seq}`] === undefined) : []);
  const dayDrawn = $derived(dayAll.slice(0, DAY_MOST));
  const dueOf = (t: Entry): string => (read?.shape.due ? String(t.fields[read.shape.due] ?? '').slice(0, 10) : '');
  const titleOf = (t: Entry): string => (read ? String(t.fields[read.shape.title] ?? '').trim() : '');

  /* TICKED HERE, AS WORK TICKS: held out of the list while it is written and until a read shows it, with its Undo. */
  function tick(t: Entry): void {
    const s = read?.shape;
    if (!s?.state || !s.tickTo) return;
    const state = s.state;
    const to = s.tickTo;
    const key = `day:${t.seq}`;
    const before = String(t.fields[state] ?? s.fresh ?? '');
    void run<Entry>({
      apply: () => (answered[key] = OUT),
      revert: () => delete answered[key],
      send: async () => {
        const w = await writer.update(TASKS, t.seq, { [state]: to }, t.version);
        return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
      },
      settle: (e) => {
        land(e);
        if (answered[key] !== undefined) answered[key] = markNow();
      },
      said: `Done: ${shortOf(titleOf(t), 60).short}`,
      undo: (e) =>
        ({
          apply: () => delete answered[key],
          revert: () => (answered[key] = markNow()),
          send: async () => {
            const w = await writer.update(TASKS, t.seq, { [state]: before }, e.version);
            return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
          },
          settle: land,
        }) as Change<unknown>,
    });
  }
  /* WHAT AN AGENT ASKED BACK IS THE FOOT'S, answered there; the rest are drawn here. */
  const mine = $derived(needs.filter((n) => !n.key.startsWith('m:')));
  const drawn = $derived(mine.slice(0, most));

  const proj = (seq: number | null): { name: string; identity: Identity | null } | null => {
    if (seq === null || !read?.shape.project) return null;
    const key = `${read.shape.project.to}#${seq}`;
    const name = read.names.get(key);
    return name ? { name, identity: (read.names as { marks?: ReadonlyMap<string, Identity> }).marks?.get(key) ?? null } : null;
  };

  function land(e: Entry): void {
    if (!read) return;
    const at = read.open.findIndex((r) => r.seq === e.seq);
    read = { ...read, open: at < 0 ? [e, ...read.open] : read.open.map((r) => (r.seq === e.seq ? e : r)) };
  }

  $effect(() => {
    untrack(() => {
      const was = keptAnswer<WorkRead>(WORK_KEPT, apiBase(), live.version);
      if (was !== null && was.got.ok) read = was.got.value;
      if (was === null || !was.fresh) void load();
    });
  });

  /* THE RECORD MOVED: what waits is read again. */
  let busy = 0;
  listen(
    async () => {
      busy += 1;
      try {
        await load();
      } finally {
        busy -= 1;
      }
    },
    () => busy > 0,
  );

  /* WHAT AN AGENT ASKED BACK IS COUNTED AS THE FOOT DRAWS IT, from the shell's list (`told-now`): answered there it leaves
     that list at once, and the count with it. Before the shell has heard it, this read's own. */
  const toldN = $derived(toldHeard() ? toldNow().needs.length : needs.length - mine.length);
  const total = $derived(read ? needsTotal(read, mine) + toldN : 0);
  /* THE SHELL'S BADGE SAYS THIS NUMBER (`needs-heard`), and does not read Work again while this tile is drawn. */
  $effect(() => drawingNeeds());
  $effect(() => {
    if (read) heardNeeds(total);
  });
  /* NOT READ IS NOT NOTHING: a read that failed, or the tasks of a record that holds some, unread, is said as such. */
  const holds = $derived(workOf((page.data as { index?: { registers?: { id: string; count: number }[] } } | undefined)?.index?.registers ?? []) !== null);
  const failed = $derived(!asked ? null : read === null ? 'all' : read.tasks === false && holds ? 'list' : null);
  /* WHAT SLIPPED PAST ITS DAY IS COUNTED APART, as Work's Today counts it. */
  const dayLate = $derived(dayAll.filter((t) => dueOf(t) !== '' && dueOf(t) < today).length);

  /* ── as last drawn, while Work is read (`tiles-kept.ts`) ── */

  let was = $state.raw<KeptTiles | null>(tilesHeld(apiBase()));
  if (was === null) void seedTiles(apiBase()).then((t) => (was = t));
  const kept = $derived(read === null && !asked && was?.needs !== undefined ? was : null);
  type NeedRow = { key: string; id: string; item: AskItem; project: { name: string; identity: Identity | null } | null };
  type DayRow = { seq: number; title: string; due: string; project: { name: string; identity: Identity | null } | null; entry: Entry | null };
  const needRows = $derived<NeedRow[]>(read ? drawn.map((n) => ({ key: n.key, id: n.id, item: n.item, project: proj(n.project) })) : ((kept?.needs as KeptNeeds<AskItem> | null | undefined)?.rows ?? []));
  const dayShown = $derived<DayRow[]>(
    read
      ? dayDrawn.map((t) => ({ seq: t.seq, title: titleOf(t), due: dueOf(t), project: proj(projectOfTask(t, read!.shape)), entry: t }))
      : (kept?.day?.rows ?? []).map((r) => ({ ...r, entry: null })),
  );
  /* WHAT IS DRAWN FROM A READ IS KEPT FOR THE NEXT OPEN: the rows as drawn, never the read. A read that failed keeps nothing. */
  $effect(() => {
    if (!read) return;
    const day = read.tasks === false ? undefined : dayShown.length > 0 ? { rows: dayShown.map(({ entry: _, ...r }) => r), n: dayAll.length, late: dayLate } : null;
    keepTiles({ needs: needRows.length > 0 ? { rows: needRows, total, more: mine.length - drawn.length } : null, ...(day !== undefined ? { day } : {}) }, apiBase());
  });

  const view = $derived<NeedsView>(
    kept
      ? { reading: false, failed: null, total: kept.needs?.total ?? 0, drawn: needRows.length, more: kept.needs?.more ?? 0, rows, kept: true }
      : { reading: read === null && !asked, failed, total, drawn: drawn.length, more: mine.length - drawn.length, rows },
  );
  const dayView = $derived<DayView>(
    kept ? { n: kept.day?.n ?? 0, late: kept.day?.late ?? 0, drawn: dayShown.length, rows: dayRows, kept: true } : { n: dayAll.length, late: dayLate, drawn: dayDrawn.length, rows: dayRows },
  );
</script>

{#snippet dayRows()}
  <div class="day-list" {@attach holdIn(() => read === null)}>
    {#each dayShown as t (t.seq)}
      {@const due = t.due}
      {@const p = t.project}
      <div class="day">
        <button type="button" class="chk tap" aria-label="Done: {t.title}" onclick={() => t.entry && tick(t.entry)}><Icon name="check" size="s" /></button>
        <a class="day-main" href={inApp(`${WORK}&task=${t.seq}`)}>
          <span class="day-t">{t.title}</span>
          {#if p}<span class="day-p"><Proj name={p.name} identity={p.identity} /></span>{/if}
        </a>
        <span class="day-when" data-late={due !== '' && due < today ? '' : undefined}>{whenSaid(due || today, today)}</span>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet rows()}
  <div class="needs-list" {@attach holdIn(() => read === null)}>
    {#each needRows as n (n.key)}
      <!-- A ROW OF THE PAGE'S CURSOR (`PageBody`, `data-home-top`): `j` stops here and a number answers it. -->
      <div class="need" data-row={n.key}>
        <AskRow
          id={n.id}
          item={n.item}
          project={n.project}
          onanswered={(key, entry) => {
            if (entry) land(entry);
            if (key !== null) answered[n.key] = markNow();
            else delete answered[n.key];
          }}
        />
      </div>
    {/each}
  </div>
{/snippet}

{@render children(view)}
{#if day && (read ? read.tasks !== false : kept?.day !== undefined)}{@render day(dayView)}{/if}

<style>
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
    padding-block-start: 0;
    border-block-start: 0;
  }

  .need > :global(.ask) {
    flex: 1;
  }

  .day-list {
    display: flex;
    flex-direction: column;
  }

  .day {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 52px;
    border-block-start: 1px solid var(--sep);
  }

  .day:first-child {
    border-block-start: 0;
  }

  /* THE TICK, Work's own round box: a press marks it done. */
  .chk {
    flex: none;
    display: grid;
    place-items: center;
    inline-size: 22px;
    block-size: 22px;
    padding: 0;
    border: 1.5px solid var(--rule-strong);
    border-radius: 50%;
    background: none;
    color: transparent;
    cursor: pointer;
  }

  @media (hover: hover) and (pointer: fine) {
    .chk:hover {
      border-color: var(--good);
      color: var(--good);
    }
  }

  .day-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-inline-size: 0;
    padding-block: 8px;
    color: var(--ink);
    text-decoration: none;
  }

  .day-t {
    overflow: hidden;
    font-size: var(--fs-body);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .day-p {
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .day-when {
    flex: none;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .day-when[data-late] {
    color: var(--red);
  }

  /* THE ROW CURSOR'S RING, as the page draws it on the board's rows. */
  .need:global([data-row-cursor]) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
    border-radius: var(--r-xs);
  }
</style>

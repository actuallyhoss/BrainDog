<!--
  THE PROJECTS PAGE (`projects-board.ts` works it out, `projects-board-read.ts` reads it): drawn over the page as its own
  screen where the page is the Projects page (`projects-home.ts`), its head and all, and in the slot of the page's block
  over every project (`key: board`) where it is not.

  ITS HEAD (the rewrite of 2 Dec): the name, how many are live, Live or All as one switch, and the red + that adds one.
  Nothing else: Share and the page's "⋯" stay on the pages that are documents, and pinning a project is in its own menu.

  ONE TILE OF ROWS, BY LANE: Earning, then Building, and the ones nothing happened to this week folded under them. Each
  row its mark, its name over its lane, how it is doing in one word with how old its numbers are under it where they
  stopped, ONE short line of where it is (`projects-rows.ts` `lineOf`), its small chart or one short figure, and the way
  in. All adds the parked and the finished under them, each by its lane.

  NO HEADLINE ON THE PAGE: a screen reader still has it as its first line.

  EACH PROJECT WEARS ITS MARK, and for a reader who may change the projects the mark is the picture changer's button
  (4 Nov). Its verbs, pinning among them, are at the pointer: a right-click or a held thumb on the row.

  While the reads are out the page holds its place, so what stands under it does not jump (`BlockSlot.svelte`). ONE READ
  OUT AT A TIME, and the record's moves read it again at most once a quiet period (`projects-reads.ts`). A READ THAT
  FAILED SAYS SO, with Try again, where the page stood blank under its head.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { MediaQuery } from 'svelte/reactivity';
  import { page } from '$app/state';
  import type { PictureTarget } from '$lib/picture/picture.ts';
  import { may } from '$lib/record/may.ts';
  import type { Shell } from '$lib/record/boot-live.ts';
  import { arrive, depart, springy } from '$lib/motion/index.ts';
  import { apiBase, at } from '$lib/at.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import ItemMenu from '$lib/ui/ItemMenu.svelte';
  import { ownMenu } from '$lib/ui/context-menu.ts';
  import Icon from '$lib/ui/Icon.svelte';
  import PageHead from '$lib/ui/PageHead.svelte';
  import ProjectPic from '$lib/ui/ProjectPic.svelte';
  import Waiting from '$lib/ui/Waiting.svelte';
  import Button from '$lib/ui/Button.svelte';
  import { boardPath } from '$lib/month/path.ts';
  import Empty from '$lib/ui/Empty.svelte';
  import { slotStyle } from './project-cards.ts';
  import { liveOf, trailOf, type Board, type BoardRow, type Parked } from './projects-board.ts';
  import { heardLive } from '$lib/shell/live-count.svelte.ts';
  import { ageOf, healthOf, lineOf, rightOf } from './projects-rows.ts';
  import { readBoard } from './projects-board-read.ts';
  import { BOARD_QUIET_MS, coalesced } from './projects-reads.ts';
  import { renames } from '$lib/things/rename.ts';

  let {
    list,
    entries,
    title,
  }: {
    list: string;
    entries: readonly { seq?: unknown; id?: unknown; fields?: Record<string, unknown> }[];
    /** The page's name, where the board is the page and draws its own head. */
    title?: string | undefined;
  } = $props();

  const words = {
    views: 'Which projects',
    live: 'Live',
    all: (n: number) => `All ${n.toLocaleString('en-GB')}`,
    liveWord: 'live',
    add: 'New project',
    month: 'This month, every project',
    foot: 'Health is worked out from each project’s numbers, tasks and runs, then checked against its written status.',
    failed: 'Your projects could not be read',
    retry: 'Try again',
  } as const;

  let board = $state.raw<Board | null>(null);
  let failed = $state(false);
  const said = $derived(`${list}:${entries.map((e) => String(e.seq)).join(',')}`);
  /* A READ THAT FAILED OVER A BOARD ALREADY DRAWN KEEPS IT: only a board never read says it could not be. */
  const reads = coalesced<Board | null>({
    read: () => readBoard(apiBase(), list, entries),
    land: (got) => {
      if (got !== null) board = got;
      failed = got === null && board === null;
      /* AND THE SIDEBAR'S PROJECTS SAYS THE SAME NUMBER (`shell/live-count.svelte.ts`). */
      if (got !== null) heardLive(apiBase(), liveOf(got));
    },
    fail: () => (failed = board === null),
    quiet: BOARD_QUIET_MS,
  });
  $effect(() => {
    void said;
    untrack(() => reads.ask());
  });
  let heard = untrack(() => live.version);
  $effect(() => {
    const now = live.version;
    if (now === heard) return;
    heard = now;
    untrack(() => reads.moved());
  });
  $effect(() => () => reads.stop());
  function retry(): void {
    failed = false;
    reads.ask();
  }

  /* THE SMALL CHART: 120 by 24, as the mockup's row draws it. */
  const W = 120;
  const H = 24;
  const trail = (r: BoardRow) => (r.number.kind === 'kpi' ? trailOf(r.number.points, W, H) : null);
  const inPlay = $derived(board ? board.groups.reduce((n, g) => n + g.rows.length, 0) : 0);
  /* LIVE IS WHAT THE PAGE OPENS ON: in play, less the quiet ones folded under them. */
  const liveCount = $derived(board ? liveOf(board) : 0);
  const shelved = $derived(board ? board.parked.length + board.closed.length : 0);

  /* LIVE, OR ALL OF THEM: the parked and the finished under the ones in play. A record with none in play opens on all. */
  let picked = $state<'live' | 'all' | null>(null);
  const view = $derived(picked ?? (inPlay === 0 ? 'all' : 'live'));

  /* ON A PHONE THE HEAD IS THE NAME AND HOW MANY ARE LIVE, as the mockup draws it: the switch and the + stand under the list. */
  const phone = new MediaQuery('(width < 640px)', false);
  /* A POINTER THAT HOVERS: under a thumb every mark would wear the changer's badge, so the rows leave it to the project's own page. */
  const fine = new MediaQuery('(hover: hover) and (pointer: fine)', true);

  /* THE MARK CHANGES THE PICTURE WHERE THE READER MAY WRITE THE PROJECTS (`PictureChange`): each card's own row, by its key. */
  const writes = $derived(may(page.data as unknown as Shell, 'write', list));
  const adds = $derived(may(page.data as unknown as Shell, 'append', list));
  const changeOf = (key: string, name: string, mark: string, hue: number | null, picture: string | null): PictureTarget | null => {
    const m = /^(.+)#(\d+)$/u.exec(key);
    return writes && fine.current && m ? { register: m[1]!, seq: Number(m[2]), name, round: false, picture, mark, hue } : null;
  };
  const switched = $derived(board !== null && shelved > 0 && inPlay > 0);

  /* A PROJECT'S VERBS AT THE POINTER: a right-click or a held thumb on it, or `⇧F10` (`ownMenu`). */
  let menuRow = $state<{ name: string; href: string } | null>(null);
  let point = $state<{ x: number; y: number; height: number } | null>(null);
</script>

<!-- THE HEAD'S OWN CONTROLS: Live or All, then the red + where the reader may add a project. -->
{#snippet controls()}
  {#if switched}
    <div class="mseg" role="group" aria-label={words.views}>
      <button type="button" class="tap" aria-pressed={view === 'live'} onclick={() => (picked = 'live')}>{words.live}</button>
      <button type="button" class="tap" aria-pressed={view === 'all'} onclick={() => (picked = 'all')}>{words.all(inPlay + shelved)}</button>
    </div>
  {/if}
  {@render month()}
  {#if adds}<a class="gcirc tap" href={at(`/r/${list}?new=1`)} aria-label={words.add} title={words.add}><Icon name="plus" /></a>{/if}
{/snippet}

<!-- EVERY PROJECT'S MONTH, as the record works it out (`month/MonthBoard.svelte`): the one control a phone's head keeps. -->
{#snippet month()}
  <a class="gcirc tap" data-quiet="" href={at(boardPath(null))} aria-label={words.month} title={words.month}><Icon name="calendar" /></a>
{/snippet}

<!--
  ONE PROJECT, ONE ROW: its mark, its name over its lane, how it is doing in a word with how old its numbers are under it,
  its one line, its chart or its figure, and the way in. The name is the link and its press covers the row; the mark
  stands over it.
-->
<!-- `under`: the lane the group's heading already says, so a row under "Earning" does not say Earning again. -->
{#snippet prow(r: BoardRow, under: string)}
  {@const h = healthOf(r)}
  {@const age = ageOf(r)}
  {@const s = trail(r)}
  {@const right = s ? null : rightOf(r)}
  <ProjectPic project={r} size={28} change={changeOf(r.key, r.name, r.mark, r.hue, r.picture)} />
  <span class="p-id">
    <a class="p-name own-dir" href={at(r.href)} {@attach renames(r.href)}>{r.name}</a>
    {#if r.laneWord && r.laneWord !== under}<span class="rs">{r.laneWord}</span>{/if}
  </span>
  <span class="p-health">
    <span class="hw" data-tone={h.tone}><i aria-hidden="true"></i>{h.word}</span>
    {#if age}<span class="age">{age.said}</span>{/if}
  </span>
  <span class="why own-dir">{lineOf(r)}</span>
  <span class="p-mini">
    {#if s}<svg class="trail" data-stale={r.number.kind === 'kpi' && r.number.stale ? '' : undefined} viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true"
        ><path d={s.area} class="sp-area" /><path d={s.line} class="sp-line" /><circle cx={s.end[0]} cy={s.end[1]} r="3" class="sp-end" /></svg
      >{:else if right}<span class="rs num">{right}</span>{/if}
  </span>
  <span class="chev" aria-hidden="true"><Icon name="chevron" size="s" /></span>
{/snippet}

<!-- A PARKED OR FINISHED PROJECT UNDER ALL: its mark, its name over its lane, and what of it still falls due. -->
{#snippet shelfRow(p: Parked)}
  <ProjectPic project={p} size={28} change={changeOf(p.key, p.name, p.mark, p.hue, p.picture)} />
  <span class="p-id">
    <a class="p-name own-dir" href={at(p.href)} {@attach renames(p.href)}>{p.name}</a>
    {#if p.laneWord}<span class="rs">{p.laneWord}</span>{/if}
  </span>
  <span class="p-health"></span>
  <span class="why own-dir" data-warn={p.due ? '' : undefined}>{p.due ?? ''}</span>
  <span class="p-mini"></span>
  <span class="chev" aria-hidden="true"><Icon name="chevron" size="s" /></span>
{/snippet}

{#if title !== undefined}
  <PageHead {title} sentence="" count={board && liveCount > 0 ? liveCount : undefined} countOf={() => words.liveWord} actions={board ? (phone.current ? month : controls) : undefined} beside={phone.current} />
{/if}

{#if board}
  {@const b = board}
  <div class="projects-board" data-page={title !== undefined ? '' : undefined}>
    <h2 class="sr-only own-dir">{b.headline}</h2>
    {#if title === undefined && switched}<div class="b-bar">{@render controls()}</div>{/if}

    <section class="tile b-main" aria-label={words.views}>
      {#each b.groups as g (g.id)}
        {#if g.id === 'quiet'}
          <!-- THE QUIET ONES FOLDED, a press away: nothing happened to them this week, so they say least. -->
          <details class="b-quiet" open={view === 'all' ? true : undefined}>
            <summary class="b-sec-head grp tap"><Icon name="chevron" size="s" />Others still marked {g.name.replace(/, quiet$/u, '')}, {g.rows.length}</summary>
            <ul class="prows">
              {#each g.rows as r (r.key)}
                <li class="prow" style={slotStyle(r.hue)} {@attach ownMenu((p) => ((menuRow = r), (point = p)), r.href)}>{@render prow(r, g.name.replace(/, quiet$/u, ''))}</li>
              {/each}
            </ul>
          </details>
        {:else}
          <h3 class="b-sec-head grp"><Icon name={g.id === 'earning' ? 'badge-dollar-sign' : 'activity'} size="s" />{g.name}</h3>
          <ul class="prows">
            {#each g.rows as r (r.key)}
              <li class="prow" style={slotStyle(r.hue)} {@attach ownMenu((p) => ((menuRow = r), (point = p)), r.href)} in:arrive out:depart animate:flip={springy()}>{@render prow(r, g.name)}</li>
            {/each}
          </ul>
        {/if}
      {/each}
      {#if view === 'all'}
        {#each [{ id: 'parked', name: b.said.parked, rows: b.parked, icon: 'archive' as const }, { id: 'closed', name: b.said.finished, rows: b.closed, icon: 'check' as const }] as shelf (shelf.id)}
          {#if shelf.rows.length > 0}
            <h3 class="b-sec-head grp"><Icon name={shelf.icon} size="s" />{shelf.name}</h3>
            <ul class="prows">
              {#each shelf.rows as p (p.href)}
                <li class="prow shelf" style={slotStyle(p.hue)} {@attach ownMenu((pt) => ((menuRow = p), (point = pt)), p.href)} in:arrive>{@render shelfRow(p)}</li>
              {/each}
            </ul>
          {/if}
        {/each}
      {/if}
    </section>
    {#if title !== undefined && phone.current && (switched || adds)}<div class="b-bar" data-under>{@render controls()}</div>{/if}
    {#if inPlay > 0}<p class="b-foot rs"><Icon name="activity" size="s" />{words.foot}</p>{/if}
  </div>
{:else if !failed}
  <!-- `data-board-reading`: what stands under the board on the page waits unseen until it lands (`BlockSlot.svelte`). -->
  <div class="b-reading" data-board-reading data-page={title !== undefined ? '' : undefined}><Waiting rows={6} /></div>
{:else}
  <div class="b-failed" data-page={title !== undefined ? '' : undefined}><Empty kind="error" compact title={words.failed} actions={again} /></div>
{/if}

{#snippet again()}
  <Button weight="primary" onclick={retry}>{words.retry}</Button>
{/snippet}

<ItemMenu label={menuRow?.name ?? ''} bind:at={point} href={menuRow?.href} />

<style>
  .b-reading {
    display: contents;
  }

  .projects-board {
    container: projects / inline-size;
    display: grid;
    gap: var(--tile-gap);
    min-inline-size: 0;
  }

  /* DRAWN AS THE PAGE, IT KEEPS THE PAGE'S GUTTER AND FOOT, as a page's blocks do (`PageBody`). */
  [data-page] {
    padding: var(--page-head-gap) var(--gutter) var(--page-bottom);
  }

  .b-reading[data-page] {
    display: block;
  }

  .sr-only {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* ── the head's controls ── */
  .b-bar {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
  }

  .b-bar[data-under] {
    justify-content: space-between;
  }

  .mseg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
  }

  .mseg button {
    flex: none;
    block-size: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-meta) / 1 var(--font-ui);
    white-space: nowrap;
    cursor: pointer;
  }

  .mseg button[aria-pressed='true'] {
    background: var(--tile);
    color: var(--ink);
    font-weight: var(--fw-semi);
    box-shadow: var(--shadow-raised);
  }

  /* UNDER A THUMB EACH SEGMENT IS 42 IN A 48 TRACK, as Work's are (`Segmented`): at 30 they were a third short of a press. */
  @media (width < 640px), (pointer: coarse) {
    .mseg button {
      block-size: 42px;
    }
  }

  .gcirc {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 36px;
    block-size: 36px;
    border-radius: 50%;
    background: var(--red-fill);
    color: var(--on-red);
    box-shadow: var(--shadow-raised);
    text-decoration: none;
  }
  /* THE MONTH'S DOOR IS QUIET BESIDE THE RED +: the soft fill the switch beside it stands on. */
  .gcirc[data-quiet] {
    background: var(--soft-fill);
    color: var(--ink-2);
    box-shadow: none;
  }

  /* ── the one tile ── */
  .tile {
    min-inline-size: 0;
    padding: 20px;
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--card);
  }

  .grp {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 14px 0 4px;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
    line-height: 1.4;
  }

  .b-main > .grp:first-child,
  .b-main > .b-quiet:first-child > .grp {
    margin-block-start: 0;
  }

  .b-quiet {
    margin-block-start: 10px;
  }

  .b-quiet > summary {
    list-style: none;
    cursor: pointer;
    border-radius: var(--r-xs);
  }

  .b-quiet > summary::-webkit-details-marker {
    display: none;
  }

  .b-quiet > summary :global(svg) {
    transition: transform var(--d-press, 0.12s) ease;
  }

  .b-quiet[open] > summary :global(svg) {
    transform: rotate(90deg);
  }

  .prows {
    display: grid;
    gap: 0;
    margin: 0 -10px;
    padding: 0;
    list-style: none;
  }

  /* A ROW: 28 for the mark, the name over its lane, the word and its one line under them. From 640px the line stands
     beside the word, then the chart and the way in, as one row. */
  .prow {
    position: relative;
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    padding: 10px;
    border-radius: 12px;
  }

  .prow > :global(:first-child) {
    position: relative;
    z-index: var(--z-raise);
  }

  .p-id {
    display: grid;
    min-inline-size: 0;
  }

  .p-name {
    overflow: hidden;
    color: var(--ink);
    font-size: var(--fs-ctl);
    font-weight: var(--fw-medium);
    line-height: 1.35;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* THE NAME'S PRESS COVERS THE ROW, which is its target under a thumb too (`.tap`'s box is a `::before` as well). */
  .p-name::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  .rs {
    color: var(--ink-3);
    font-size: var(--fs-meta);
    line-height: 1.4;
  }

  .p-health {
    display: grid;
    justify-items: end;
    gap: 1px;
    min-inline-size: 0;
  }

  .hw {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    line-height: 1.4;
    white-space: nowrap;
  }

  .hw i {
    flex: none;
    inline-size: 7px;
    block-size: 7px;
    border-radius: 50%;
    background: currentColor;
  }

  .hw[data-tone='good'] {
    color: var(--good);
  }

  .hw[data-tone='bad'] {
    color: var(--red);
  }

  .hw[data-tone='warn'] {
    color: var(--warn);
  }

  .hw[data-tone='info'] {
    color: var(--info);
  }

  /* HOW OLD ITS NUMBERS ARE, under the word, in the word's own tone. */
  .age {
    color: var(--warn);
    font-size: var(--fs-cap);
    line-height: 1.35;
    white-space: nowrap;
  }

  /* THE ONE LINE: under the name on a phone, the row's width; beside the word from 640px. Two lines at most where the
     column is narrow, as the mockup's first row wraps. */
  .why {
    display: -webkit-box;
    grid-column: 2 / -1;
    margin-block-start: -6px;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: 1.45;
  }

  .why:empty {
    display: none;
  }

  .why[data-warn] {
    color: var(--warn);
  }

  .p-mini,
  .chev {
    display: none;
  }

  .trail {
    display: block;
    inline-size: 100%;
    block-size: 24px;
    overflow: visible;
  }

  .sp-line {
    fill: none;
    stroke: var(--info);
    stroke-width: 1.5;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }

  .sp-area {
    fill: color-mix(in srgb, var(--info) 12%, transparent);
  }

  .sp-end {
    fill: var(--info);
  }

  .trail[data-stale] .sp-line {
    stroke: var(--ink-3);
  }

  .trail[data-stale] .sp-area {
    fill: color-mix(in srgb, var(--ink-3) 12%, transparent);
  }

  .trail[data-stale] .sp-end {
    fill: var(--ink-3);
  }

  .chev {
    color: var(--ink-3);
  }

  .b-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
  }

  @media (hover: hover) and (pointer: fine) {
    .prow:hover {
      background: var(--row-wash);
    }

    .gcirc:not([data-quiet]):hover {
      background: var(--red-fill-hover);
    }
  }

  @container projects (min-width: 640px) {
    .prow {
      grid-template-columns: 28px minmax(0, 190px) 110px minmax(0, 1fr) 120px 16px;
    }

    .p-health {
      justify-items: start;
    }

    .why {
      grid-column: auto;
      margin-block-start: 0;
    }

    /* AN EMPTY LINE STILL HOLDS ITS COLUMN, so the way in stays at the row's end. */
    .why:empty {
      display: block;
    }

    .p-mini,
    .chev {
      display: flex;
      align-items: center;
    }

    .p-mini {
      justify-content: flex-end;
    }
  }
</style>

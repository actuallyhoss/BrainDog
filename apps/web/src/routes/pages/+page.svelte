<!--
  Pages: `/pages`, every recap, plan and report an agent wrote through the page write, newest first.

  AS THE REWRITE'S MOCKUP DRAWS IT: the title with how many pages, how many are new for this reader and how much in them
  waits on the reader; the recaps the pages promise next; the pages new for this reader, each with its first lines;
  then the filter (All, Recaps, Plans, Reports, and a project) over one table of every page. Each row opens the page
  (`/p/<slug>`, drawn by `DocView.svelte`).

  NEW FOR YOU is this device's own: a page written this week and not opened at its version, or one rewritten since it
  was read (`$lib/page/doc-seen.ts`, which also gives the sidebar its count, `pagesNew`).
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { createClient } from '@braindog/client';
  /* THE RECAP'S TILE AND SWITCH (`.pg-tile`, `.pg-seg` in `kinds/recap.css`), so the list is drawn as its pages are. */
  import '@braindog/skin/blocks-kinds.css';
  import { apiBase, at as inApp } from '$lib/at.ts';
  import { titleOf } from '$lib/title.ts';
  import { isNew } from '$lib/page/doc-seen.ts';
  import { knownRow } from '$lib/page/known-project.ts';
  import { storeOf } from '$lib/page/byline.ts';
  import { recordToday, recordZone } from '$lib/record/zone.ts';
  import { drew } from '$lib/ui/screen.svelte.ts';
  import Empty from '$lib/ui/Empty.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import PageHead from '$lib/ui/PageHead.svelte';
  import ProjectPic from '$lib/ui/ProjectPic.svelte';
  import Waiting from '$lib/ui/Waiting.svelte';
  import { readMonth } from '$lib/month/read.ts';
  import { boardPath } from '$lib/month/path.ts';
  import { monthLine, monthSaid } from '$lib/month/words.ts';
  import { PAGES_WORDS as W, bylineOf, cleaned, dayOf, kindCounts, kindOf, madeBy, narrowed, nextRecaps, projectsOf, whenOf, type KindFilter, type Listed } from './pages.ts';

  let pages = $state<Listed[] | null>(null);
  let failed = $state<string | null>(null);
  let kind = $state<KindFilter>('all');
  let project = $state<string | null>(null);

  const now = Date.now();
  const zone = recordZone();
  const opts = { now, zone };
  const store = storeOf();

  /* EACH PROJECT'S MONTH, AS THE RECORD WORKS IT OUT: a page nobody writes, listed for every project that moved this
     month (`$lib/month`), and read again as it is opened. */
  let months = $state.raw<{ ref: string; name: string; line: string }[]>([]);
  let monthName = $state('');
  /* THE FIRST FEW, THEN THE REST ON A PRESS: twenty boards above the pages pushed every page written off the screen. */
  const MONTHS_SHOWN = 6;
  let monthsAll = $state(false);
  onMount(() => {
    void readMonth(null, null).then((r) => {
      if (!('board' in r)) return;
      monthName = monthSaid(r.board.month, r.board.today);
      months = r.board.projects.filter((p) => p.active).map((p) => ({ ref: p.ref, name: p.name, line: monthLine(p.counts.live, p.counts.check, p.ships) }));
    });
  });

  onMount(() => {
    void createClient({ base: apiBase() })
      .docPages()
      .then((out) => {
        if (out.ok) pages = cleaned(out.value.pages as Listed[]);
        else failed = 'refusal' in out ? out.refusal.fix : W.couldNotRead;
      })
      .catch(() => (failed = W.couldNotRead));
  });

  /* ONLY A LIST WITH PAGES IN IT SAYS READY: an empty or refused one is drawn by `Empty`, which says so itself. Calling
     `drew('empty')` or `drew('refused')` from this effect read what it wrote and looped (`effect_update_depth_exceeded`). */
  $effect(() => {
    if (failed === null && pages !== null && pages.length > 0) drew('ready');
  });

  const all = $derived(pages ?? []);
  const fresh = $derived(all.filter((p) => isNew(p, store, now)));
  const freshSlugs = $derived(new Set(fresh.map((p) => p.slug)));
  const waits = $derived(all.reduce((n, p) => n + p.waits, 0));
  const counts = $derived(kindCounts(all));
  const projects = $derived(projectsOf(all));
  const shown = $derived(narrowed(all, kind, project));
  const next = $derived(nextRecaps(all, recordToday(now), zone));
  const markOf = (p: Listed) => (p.project_ref ? knownRow(apiBase(), p.project_ref) : null);
</script>

<svelte:head><title>{titleOf(W.title)}</title></svelte:head>

{#snippet well(p: Listed, size: number)}
  {@const k = markOf(p)}
  {#if p.project}<ProjectPic project={{ name: p.project, mark: k?.mark, hue: k?.hue }} {size} />{:else}<span class="pl-none"><Icon name="doc" size="s" /></span>{/if}
{/snippet}

<!-- WHAT WAITS IS SAID ONLY WHERE SOMETHING DOES: "Nothing waits" down every row said nothing. -->
{#snippet waitWords(p: Listed)}
  <span class="pl-w" data-tone={p.waits > 0 ? 'bad' : undefined}>{W.waits(p.waits)}</span>
{/snippet}

<!-- NO SENTENCE OVER AN EMPTY LIST: "0 pages · 0 new for you" says again what the empty state says. -->
<PageHead title={W.title} sentence={pages === null || all.length === 0 ? '' : W.head(all.length, fresh.length, waits)} />

<!-- THE HEAD PADS ITSELF BY THE GUTTER (`PageHead.svelte`), so the list beside it does and the head stays outside it. -->
<div class="pl">

  {#if months.length > 0 && kind === 'all' && project === null}
    <section class="pg-tile pl-new" aria-labelledby="pl-month-h">
      <div class="pl-th"><Icon name="calendar" size="s" /><h2 id="pl-month-h">{monthName}</h2><span class="pl-n">{months.length}</span></div>
      <div class="pl-nrows">
        {#each monthsAll ? months : months.slice(0, MONTHS_SHOWN) as m (m.ref)}
          {@const k = knownRow(apiBase(), m.ref)}
          <a class="pl-nrow" href={inApp(boardPath(m.ref))}>
            <span class="pl-nwell"><ProjectPic project={{ name: m.name, mark: k?.mark, hue: k?.hue }} size={36} /></span>
            <span class="pl-nmain">
              <span class="pl-nt">{m.name}, {monthName}</span>
              <span class="pl-ng">{m.line}</span>
            </span>
            <span class="pl-nend"><Icon name="chevron-right" size="s" /></span>
          </a>
        {/each}
      </div>
      {#if !monthsAll && months.length > MONTHS_SHOWN}
        <button type="button" class="pl-mmore tap" aria-expanded="false" onclick={() => (monthsAll = true)}>{months.length - MONTHS_SHOWN} more</button>
      {/if}
    </section>
  {/if}

  {#if failed !== null}
    <Empty kind="error" heading title={W.couldNotRead} body={failed === W.couldNotRead ? undefined : failed} />
  {:else if pages === null}
    <Waiting />
  {:else if all.length === 0}
    <Empty kind="no-data-yet" heading title={W.emptyTitle} body={W.emptyBody} />
  {:else}
    {#if next.length > 0}
      <p class="pl-auto"><Icon name="repeat" size="s" /><span><b>{W.next}</b> {next.join(' · ')}</span></p>
    {/if}

    {#if fresh.length > 0 && kind === 'all' && project === null}
      <section class="pg-tile pl-new" aria-labelledby="pl-new-h">
        <div class="pl-th"><Icon name="inbox" size="s" /><h2 id="pl-new-h">{W.newForYou}</h2><span class="pl-n">{fresh.length}</span></div>
        <div class="pl-nrows">
          {#each fresh as p (p.slug)}
            <a class="pl-nrow" href={inApp(`/p/${p.slug}`)}>
              <span class="pl-nwell">{@render well(p, 36)}</span>
              <span class="pl-nmain">
                {#if p.project}<span class="pl-nk">{p.project}</span>{/if}
                <span class="pl-nt">{p.title}</span>
                {#if p.lede}<span class="pl-ng">{p.lede}</span>{/if}
                <span class="pl-nmeta">{bylineOf(p, opts)}</span>
              </span>
              <span class="pl-nend">{@render waitWords(p)}<Icon name="chevron-right" size="s" /></span>
            </a>
          {/each}
        </div>
      </section>
    {/if}

    <div class="pl-filter">
      <div class="pg-seg" role="group" aria-label={W.kinds}>
        <!-- THE TABS ARE WORDED IN THE MARKUP, as Work words its own (Yours, Moving, Later): a tab's word is drawn and never
             read back, and the kind it picks is the value it sets. -->
        <button type="button" aria-pressed={kind === 'all'} onclick={() => (kind = 'all')}>All<span class="n">{counts.all}</span></button>
        <button type="button" aria-pressed={kind === 'recap'} onclick={() => (kind = 'recap')}>Recaps<span class="n">{counts.recap}</span></button>
        <button type="button" aria-pressed={kind === 'plan'} onclick={() => (kind = 'plan')}>Plans<span class="n">{counts.plan}</span></button>
        <button type="button" aria-pressed={kind === 'report'} onclick={() => (kind = 'report')}>Reports<span class="n">{counts.report}</span></button>
      </div>
      {#if projects.length > 0}
        <label class="pl-sel">
          <Icon name="projects" size="s" />
          <select aria-label={W.project} value={project ?? ''} onchange={(e) => (project = e.currentTarget.value === '' ? null : e.currentTarget.value)}>
            <option value="">{W.everyProject}</option>
            {#each projects as name (name)}<option value={name}>{name}</option>{/each}
          </select>
        </label>
      {/if}
    </div>

    <section class="pg-tile pl-lib" aria-label={W.title}>
      <div class="pl-lhead" aria-hidden="true">
        <span>{W.columns.page}</span><span>{W.columns.kind}</span><span>{W.columns.by}</span><span>{W.columns.version}</span><span>{W.columns.when}</span><span>{W.columns.waits}</span>
      </div>
      {#each shown as p (p.slug)}
        <a class="pl-lrow" href={inApp(`/p/${p.slug}`)}>
          <span class="pl-lt">
            <span class="pl-lwell">{@render well(p, 22)}</span>
            <span class="pl-lmain">
              <span class="pl-rt">{#if freshSlugs.has(p.slug)}<i class="pl-un" title={W.notRead}><span class="pl-sr">{W.notRead}</span></i>{/if}{p.title}</span>
              <span class="pl-rs"><span class="pl-wo">{p.project ?? madeBy(p)}</span><span class="pl-po">{[W.kind[kindOf(p)], p.project, W.v(p.version), dayOf(p, opts)].filter(Boolean).join(' · ')}</span></span>
            </span>
          </span>
          <span class="pl-lk">{W.kind[kindOf(p)]}</span>
          <span class="pl-lb">{madeBy(p)}</span>
          <span class="pl-lv">{W.v(p.version)}</span>
          <span class="pl-lw">{whenOf(p, opts)}</span>
          {@render waitWords(p)}
          <Icon name="chevron-right" size="s" />
        </a>
      {:else}
        <div class="pl-empty">{W.noneMatch} <button type="button" class="pl-lnk" onclick={() => ((kind = 'all'), (project = null))}>{W.showEvery}</button></div>
      {/each}
    </section>
  {/if}
</div>

<style>
  .pl-mmore {
    margin: var(--sp-1) var(--sp-3) var(--sp-2);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink-2);
    font: inherit;
    font-size: var(--fs-meta);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .pl {
    container: pl / inline-size;
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    padding: var(--page-head-gap) var(--gutter) var(--page-bottom);
  }

  /* ── the line under the title ── */
  .pl-auto {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin: 0 0 16px;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--ink-2);
  }
  .pl-auto > :global(svg) {
    color: var(--ink-3);
    margin-block-start: 2px;
    flex: none;
  }
  .pl-auto b {
    font-weight: 600;
    color: var(--ink);
  }

  /* ── new for you ── */
  .pl-new {
    margin-block-end: 18px;
    padding: 18px 20px 6px;
  }
  .pl-th {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block-end: 4px;
    color: var(--ink-2);
  }
  .pl-th h2 {
    margin: 0;
    font-size: calc(var(--fs-body) + 0.5px);
    font-weight: 600;
    color: var(--ink);
  }
  .pl-n {
    font-size: var(--fs-meta);
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }
  .pl-nrows {
    display: flex;
    flex-direction: column;
  }
  .pl-nrow {
    display: flex;
    gap: 14px;
    align-items: flex-start;
    padding: 14px 10px;
    margin: 0 -10px;
    border-block-start: 1px solid var(--sep, var(--rule));
    color: inherit;
    text-decoration: none;
  }
  .pl-nrow:first-child {
    border-block-start-color: transparent;
  }
  .pl-nrow:hover {
    background: var(--row-wash, var(--hover));
    border-radius: var(--r-ctl);
    border-block-start-color: transparent;
  }
  .pl-nrow:hover + .pl-nrow {
    border-block-start-color: transparent;
  }
  .pl-nwell {
    flex: none;
    padding-block-start: 2px;
  }
  .pl-nmain {
    flex: 1;
    min-inline-size: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .pl-nk {
    font-size: calc(var(--fs-cap) + 0.5px);
    color: var(--ink-3);
    font-weight: 500;
  }
  .pl-nt {
    font-size: var(--fs-head);
    line-height: 24px;
    font-weight: 600;
    letter-spacing: -0.012em;
    color: var(--ink);
  }
  .pl-ng {
    font-size: var(--fs-ctl);
    line-height: 1.5;
    color: var(--ink-2);
  }
  .pl-nmeta {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 6px;
    margin-block-start: 4px;
    font-size: calc(var(--fs-cap) + 0.5px);
    color: var(--ink-3);
  }
  .pl-nend {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    color: var(--ink-3);
    padding-block-start: 20px;
  }
  .pl-w {
    font-size: calc(var(--fs-cap) + 0.5px);
    font-weight: 500;
    white-space: nowrap;
    color: var(--ink-3);
  }
  .pl-w[data-tone='bad'] {
    font-weight: 600;
    color: var(--red);
  }

  /* ── the filter ── */
  .pl-filter {
    display: flex;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    margin: 0 0 12px;
  }
  .pl-sel {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    block-size: 34px;
    padding: 0 0 0 12px;
    border-radius: var(--r-pill, var(--r-round));
    background: var(--soft-fill, var(--tile-2));
    color: var(--ink-2);
  }
  .pl-sel select {
    appearance: none;
    border: 0;
    /* ON THE TRACK'S OWN GROUND, with the house's chevron, which `controls.css` keeps on every select. */
    background-color: transparent;
    font: inherit;
    font-size: var(--fs-meta);
    font-weight: 500;
    color: var(--ink);
    padding-inline-start: 2px;
    /* focus-ok: `.pl-sel:focus-within` below rings the whole track, the icon with the select. */
    outline: none;
    cursor: pointer;
    max-inline-size: 190px;
    min-block-size: 0;
    block-size: 34px;
  }
  .pl-sel:focus-within {
    outline: 2px solid color-mix(in srgb, var(--red-fill) 60%, transparent);
    outline-offset: 0;
  }

  /* ── the table ── */
  .pl-lib {
    padding: 8px 10px;
  }
  .pl-lhead,
  .pl-lrow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 60px 172px 52px 136px 116px 16px;
    gap: 12px;
    align-items: center;
  }
  .pl-lhead {
    padding: 8px 10px 6px;
    font-size: var(--fs-cap);
    font-weight: 500;
    color: var(--ink-3);
  }
  .pl-lrow {
    padding: 9px 10px;
    min-block-size: 54px;
    border-radius: var(--r-ctl);
    color: inherit;
    text-decoration: none;
  }
  .pl-lrow:hover {
    background: var(--row-wash, var(--hover));
  }
  .pl-lrow > :global(svg) {
    color: var(--ink-3);
  }
  .pl-lt {
    display: flex;
    gap: 11px;
    align-items: center;
    min-inline-size: 0;
  }
  .pl-lwell {
    flex: none;
  }
  .pl-lmain {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }
  .pl-rt {
    font-size: var(--fs-ctl);
    font-weight: 600;
    color: var(--ink);
  }
  .pl-rs {
    font-size: var(--fs-cap);
    color: var(--ink-3);
  }
  .pl-rt,
  .pl-rs {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pl-po {
    display: none;
  }
  .pl-lk,
  .pl-lb,
  .pl-lv,
  .pl-lw {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pl-lv {
    font-variant-numeric: tabular-nums;
  }
  .pl-un {
    display: inline-block;
    inline-size: 7px;
    block-size: 7px;
    border-radius: var(--r-round);
    background: var(--red-fill);
    margin-inline-end: 7px;
    vertical-align: 2px;
  }
  .pl-sr {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .pl-none {
    display: grid;
    place-items: center;
    color: var(--ink-3);
  }
  .pl-empty {
    padding: 22px 10px;
    font-size: var(--fs-ctl);
    color: var(--ink-3);
  }
  .pl-lnk {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: var(--ink-2);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  /* ── on a phone ── */
  @container pl (inline-size < 640px) {
    .pl-new {
      padding: 16px 16px 4px;
    }
    .pl-nrow {
      flex-wrap: wrap;
      gap: 8px 12px;
      padding: 14px 8px;
      margin: 0 -8px;
    }
    .pl-nt {
      font-size: calc(var(--fs-body) + 1px);
      line-height: 22px;
    }
    .pl-nend {
      inline-size: 100%;
      padding: 0 0 0 40px;
      justify-content: space-between;
    }
    /* A PAGE THAT WAITS ON NOBODY HAS NOTHING FOR THAT LINE, and a line holding only a chevron read as a row of its own;
       the whole row is the link, so the chevron goes with it. */
    .pl-nend:not(:has(.pl-w[data-tone])) {
      display: none;
    }
    /* THE KINDS ON ONE LINE AND THE PROJECT UNDER THEM, at the start: a row that scrolls hid the project. */
    .pl-filter {
      justify-content: flex-start;
      gap: 8px;
    }
    .pl-sel,
    .pl-sel select {
      block-size: 40px;
    }
    .pl-lhead,
    .pl-lk,
    .pl-lb,
    .pl-lv,
    .pl-lw,
    .pl-wo {
      display: none;
    }
    .pl-po {
      display: inline;
    }
    .pl-lrow {
      grid-template-columns: minmax(0, 1fr) auto 16px;
      gap: 10px;
      min-block-size: 58px;
    }
    /* TWO LINES A ROW, as the mockup: the title on one, what it is, whose and when on the other, beside a small mark. */
    .pl-rs {
      white-space: normal;
    }
    .pl-lt {
      gap: 10px;
    }
    .pl-lt .pl-lwell :global(.well[data-size]) {
      inline-size: 28px;
      block-size: 28px;
      font-size: var(--fs-meta);
    }
    .pl-lt .pl-lwell :global(.well[data-size] .icon[data-size]) {
      inline-size: var(--icon-m);
      block-size: var(--icon-m);
    }
    .pl-lib {
      padding: 6px;
    }
  }
</style>

<!--
  THE PROJECTS PAGE (`projects-board.ts` works it out, `projects-board-read.ts` reads it): drawn in the slot of the page's
  block over every project (`key: board`, the Projects template).

  ONE TILE OF ROWS, BY LANE (the rewrite of 2 Dec): Earning, then Building, and the ones nothing happened to this week
  folded under them. Each row its mark, its name over its lane, how it is doing in one word with the status that ages
  under it ("numbers 65 days old"), what it needs (its number and how it moved, then its next step) over the last work
  on it, its small chart, the pin and the way in (`projects-rows.ts`). In play, Parked and Finished as one switch over it.

  NO HEADLINE ON THE PAGE: a screen reader still has it as its first line.

  PIN TO SIDEBAR IS ON EVERY PROJECT, never a hover: this page is the way into the sidebar (3 Nov), and pinned reads
  filled. EACH PROJECT WEARS ITS MARK, and for a reader who may change the projects the mark is the picture changer's
  button (4 Nov).

  While the reads are out the page holds its place, so what stands under it does not jump (`BlockSlot.svelte`).
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { page } from '$app/state';
  import type { PictureTarget } from '$lib/picture/picture.ts';
  import { may } from '$lib/record/may.ts';
  import type { Shell } from '$lib/record/boot-live.ts';
  import { arrive, depart, springy } from '$lib/motion/index.ts';
  import { apiBase, at } from '$lib/at.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import { workingNow } from './waits.svelte.ts';
  import AgentFace from '$lib/ui/AgentFace.svelte';
  import ItemMenu from '$lib/ui/ItemMenu.svelte';
  import { ownMenu } from '$lib/ui/context-menu.ts';
  import Icon from '$lib/ui/Icon.svelte';
  import { navPrefs } from '$lib/nav-prefs.svelte.ts';
  import { isPinnedAt, pinWords, togglePin } from '$lib/shell/pin-project.ts';
  import ProjectWell from '$lib/ui/ProjectWell.svelte';
  import Segmented from '$lib/ui/Segmented.svelte';
  import Waiting from '$lib/ui/Waiting.svelte';
  import { inIosApp } from '$lib/shell.ts';
  import { slotStyle } from './project-cards.ts';
  import { trailOf, type Board, type BoardRow, type Parked } from './projects-board.ts';
  import { ageOf, healthOf, whyOf, workLine } from './projects-rows.ts';
  import { readBoard } from './projects-board-read.ts';
  import { renames } from '$lib/things/rename.ts';

  let { list, entries }: { list: string; entries: readonly { seq?: unknown; id?: unknown; fields?: Record<string, unknown> }[] } = $props();

  const words = {
    inPlay: 'In play',
    views: 'Which projects',
    noNext: 'No next step',
    foot: 'Health is worked out from each project’s numbers, tasks and sessions, then checked against its written status.',
  } as const;

  let board = $state.raw<Board | null>(null);
  let failed = $state(false);
  const said = $derived(`${list}:${entries.map((e) => String(e.seq)).join(',')}`);
  $effect(() => {
    const key = said;
    void live.version;
    untrack(() => {
      void readBoard(apiBase(), list, entries)
        .then((got) => {
          if (key !== said) return;
          board = got;
          failed = got === null;
        })
        .catch(() => (failed = true));
    });
  });

  const W = 88;
  const H = 28;
  const trail = (r: BoardRow) => (r.number.kind === 'kpi' ? trailOf(r.number.points, W, H) : null);
  const inPlay = $derived(board ? board.groups.reduce((n, g) => n + g.rows.length, 0) : 0);

  /* WHICH PROJECTS: in play, and the parked and finished a press away. A record with none in play opens on what it has. */
  type View = 'play' | 'parked' | 'finished';
  let picked = $state<View | null>(null);
  const views = $derived.by((): { id: View; label: string; n: number }[] => {
    const b = board;
    if (!b) return [];
    return [
      { id: 'play' as const, label: words.inPlay, n: inPlay },
      { id: 'parked' as const, label: b.said.parked, n: b.parked.length },
      { id: 'finished' as const, label: b.said.finished, n: b.closed.length },
    ].filter((v) => v.n > 0);
  });
  const view = $derived(picked !== null && views.some((v) => v.id === picked) ? picked : (views[0]?.id ?? 'play'));

  /* THE WAY INTO THE SIDEBAR, SAID WHILE NOTHING IS PINNED, beside the switch. */
  /* NOT IN THE APP: it has no sidebar to pin to. */
  const showHint = $derived(!inIosApp && navPrefs.pins.length === 0 && views.length > 0);

  /* THE MARK CHANGES THE PICTURE WHERE THE READER MAY WRITE THE PROJECTS (`PictureChange`): each card's own row, by its key. */
  const writes = $derived(may(page.data as unknown as Shell, 'write', list));
  const changeOf = (key: string, name: string, mark: string, hue: number | null, picture: string | null): PictureTarget | null => {
    const m = /^(.+)#(\d+)$/u.exec(key);
    return writes && m ? { register: m[1]!, seq: Number(m[2]), name, round: false, picture, mark, hue } : null;
  };

  /* WHO IS AT WORK ON IT NOW, by the project's name, as the sidebar's dot says it. */
  const busy = $derived(new Set(workingNow().map((w) => w.project).filter((p): p is string => typeof p === 'string')));

  /* A PROJECT'S VERBS AT THE POINTER: a right-click or a held thumb on it, or `⇧F10` (`ownMenu`). */
  let menuRow = $state<BoardRow | null>(null);
  let point = $state<{ x: number; y: number; height: number } | null>(null);
</script>

{#snippet pinButton(href: string, name: string, key?: string)}
  {@const on = isPinnedAt(href, key)}
  <button type="button" class="pin tap" aria-pressed={on} aria-label={on ? pinWords.unpinName(name) : pinWords.pinName(name)} title={on ? pinWords.unpin : pinWords.pin} onclick={() => void togglePin(href, name, key)}>
    <Icon name="pin" size="s" />
  </button>
{/snippet}

<!--
  ONE PROJECT, ONE ROW (the rewrite of 2 Dec): its mark, its name over its lane, how it is doing in a word with the status
  that ages under it, what it needs (its number and how it moved, then its next step) over the last work on it, its small
  chart, the pin and the way in. The name is the link and its press covers the row; the mark and the pin stand over it.
-->
{#snippet prow(r: BoardRow)}
  {@const h = healthOf(r)}
  {@const age = ageOf(r)}
  {@const s = trail(r)}
  {@const work = workLine(r)}
  <ProjectWell mark={r.mark} name={r.name} hue={r.hue} picture={r.picture} row={r.key} change={changeOf(r.key, r.name, r.mark, r.hue, r.picture)} />
  <span class="p-id">
    <a class="p-name own-dir" href={at(r.href)} {@attach renames(r.href)}>{r.name}</a>
    {#if r.laneWord}<span class="rs">{r.laneWord}</span>{/if}
  </span>
  <span class="p-health">
    <span class="hw" data-tone={h.tone}><i aria-hidden="true"></i>{h.word}</span>
    {#if age}<span class="age" data-tone={age.tone}>{age.said}</span>{/if}
  </span>
  <span class="p-why">
    <span class="why own-dir">{whyOf(r) || words.noNext}</span>
    {#if work}<span class="rs p-work">{#if r.work.agent}<AgentFace agent={r.work.agent} run="" live={busy.has(r.name) ? 'working' : 'stopped'} size="xs" />{/if}{work}</span>{/if}
  </span>
  <span class="p-mini">
    {#if s}<svg class="trail" data-stale={r.number.kind === 'kpi' && r.number.stale ? '' : undefined} viewBox="0 0 {W} {H}" preserveAspectRatio="none" aria-hidden="true"><path d={s.area} class="sp-area" /><path d={s.line} class="sp-line" /></svg>{:else if r.number.kind === 'kpi'}<span class="rs num">{r.number.figure}</span>{/if}
  </span>
  <span class="p-end">{@render pinButton(r.href, r.name, r.key)}<span class="chev" aria-hidden="true"><Icon name="chevron" size="s" /></span></span>
{/snippet}

{#snippet shelfRow(p: Parked)}
  <ProjectWell mark={p.mark} name={p.name} hue={p.hue} picture={p.picture} row={p.key} change={changeOf(p.key, p.name, p.mark, p.hue, p.picture)} />
  <span class="p-id">
    <a class="p-name own-dir" href={at(p.href)} {@attach renames(p.href)}>{p.name}</a>
    {#if p.due}<span class="rs" data-warn="">{p.due}</span>{/if}
  </span>
  <span class="p-end">{@render pinButton(p.href, p.name)}<span class="chev" aria-hidden="true"><Icon name="chevron" size="s" /></span></span>
{/snippet}

{#if board}
  {@const b = board}
  <div class="projects-board">
    <h2 class="sr-only own-dir">{b.headline}</h2>

    {#if views.length > 1 || showHint}
      <div class="b-bar">
        {#if views.length > 1}
          <Segmented role="group" aria-label={words.views}>
            {#each views as v (v.id)}
              <button type="button" class="segment" data-on={view === v.id ? '' : undefined} aria-pressed={view === v.id} onclick={() => (picked = v.id)}>{v.label} <span class="num seg-n">{v.n}</span></button>
            {/each}
          </Segmented>
        {/if}
        {#if showHint}<p class="b-pinhint rs"><Icon name="pin" size="s" />{pinWords.hint}</p>{/if}
      </div>
    {/if}

    <section class="tile b-main" aria-label={words.views}>
      {#if view === 'play'}
        {#each b.groups as g (g.id)}
          {#if g.id === 'quiet'}
            <!-- THE QUIET ONES FOLDED, a press away: nothing happened to them this week, so they say least. -->
            <details class="b-quiet">
              <summary class="b-sec-head grp"><Icon name="chevron" size="s" />Others still marked {g.name.replace(/, quiet$/u, '')}, {g.rows.length}</summary>
              <ul class="prows">
                {#each g.rows as r (r.key)}
                  <li class="prow" style={slotStyle(r.hue)} {@attach ownMenu((p) => ((menuRow = r), (point = p)), r.href)}>{@render prow(r)}</li>
                {/each}
              </ul>
            </details>
          {:else}
            <h3 class="b-sec-head grp"><Icon name={g.id === 'earning' ? 'money' : 'activity'} size="s" />{g.name}</h3>
            <ul class="prows">
              {#each g.rows as r (r.key)}
                <li class="prow" style={slotStyle(r.hue)} {@attach ownMenu((p) => ((menuRow = r), (point = p)), r.href)} in:arrive out:depart animate:flip={springy()}>{@render prow(r)}</li>
              {/each}
            </ul>
          {/if}
        {/each}
      {:else}
        <!-- WITH NOTHING ELSE TO SWITCH TO THE SWITCH IS NOT DRAWN, so the list says what it is itself. -->
        {#if views.length === 1}<h3 class="b-sec-head grp">{views[0]!.label}</h3>{/if}
        <ul class="prows">
          {#each view === 'parked' ? b.parked : b.closed as p (p.href)}
            <li class="prow shelf" style={slotStyle(p.hue)} in:arrive out:depart animate:flip={springy()}>{@render shelfRow(p)}</li>
          {/each}
        </ul>
      {/if}
    </section>
    {#if view === 'play'}<p class="b-foot rs"><Icon name="activity" size="s" />{words.foot}</p>{/if}
  </div>
{:else if !failed}
  <!-- `data-board-reading`: what stands under the board on the page waits unseen until it lands (`BlockSlot.svelte`). -->
  <div class="b-reading" data-board-reading><Waiting rows={4} /></div>
{/if}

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

  .sr-only {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* ── the line of controls ── */
  .b-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    min-inline-size: 0;
  }

  .seg-n {
    margin-inline-start: 2px;
    color: var(--ink-3);
    font-weight: var(--fw-regular);
  }

  .b-pinhint {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    margin: 0;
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

  /* A ROW: 28 for the mark, the name over its lane, the word, what it needs, its chart, and the way in. On a phone the
     chart and the way in go, and what it needs takes the row's width under the name. */
  .prow {
    position: relative;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 4px 12px;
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

  /* THE NAME'S PRESS COVERS THE ROW. */
  .p-name::after {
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

  .rs[data-warn] {
    color: var(--warn);
  }

  .p-health {
    display: grid;
    justify-items: end;
    gap: 2px;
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

  .age {
    color: var(--ink-3);
    font-size: var(--fs-cap);
    line-height: 1.35;
    white-space: nowrap;
  }

  .age[data-tone='late'] {
    color: var(--red);
  }

  .age[data-tone='warn'] {
    color: var(--warn);
  }

  .p-why {
    display: grid;
    grid-column: 2 / -1;
    gap: 2px;
    min-inline-size: 0;
  }

  /* TWO LINES AT MOST: the row says what it needs, the page says the rest. */
  .why {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: 1.45;
  }

  .p-work {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .p-mini,
  .p-end {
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

  .trail[data-stale] .sp-line {
    stroke: var(--ink-3);
  }

  .trail[data-stale] .sp-area {
    fill: color-mix(in srgb, var(--ink-3) 12%, transparent);
  }

  .chev {
    display: inline-flex;
    color: var(--ink-3);
  }

  .b-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
  }

  /* ── the pin ── */
  .pin {
    position: relative;
    z-index: var(--z-raise);
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 28px;
    block-size: 28px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--ink-3);
    cursor: pointer;
  }

  .pin[aria-pressed='true'] {
    color: var(--ink);
  }

  .pin[aria-pressed='true'] :global(svg) {
    fill: currentColor;
  }

  @media (hover: hover) and (pointer: fine) {
    .prow:hover {
      background: var(--row-wash);
    }

    .pin:hover {
      background: var(--soft-fill);
      color: var(--ink);
    }
  }

  @container projects (min-width: 640px) {
    .prow {
      grid-template-columns: 36px minmax(0, 190px) 120px minmax(0, 1fr) 120px auto;
      gap: 12px;
    }

    .prow.shelf {
      grid-template-columns: 36px minmax(0, 1fr) auto;
    }

    .p-health {
      justify-items: start;
    }

    .p-why {
      grid-column: auto;
    }

    .p-mini,
    .p-end {
      display: flex;
      align-items: center;
    }

    .p-mini {
      justify-content: flex-end;
    }

    .p-end {
      gap: 2px;
    }
  }
</style>

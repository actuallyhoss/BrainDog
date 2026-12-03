<!--
  THE TOP OF TODAY (the rewrite of 2 Dec), over the board he laid out: his numbers as tiles, what needs him, the sessions
  open now, the pages new to read, and his day: Work's Today rows, ticked where they stand. Loaded beside Today's first read, never in front of it (`Home.svelte`).

  A NUMBER NEVER STANDS ALONE: each tile says the figure, how it moved over the stretch its small chart draws, where it
  came from and the day of its last reading (`today-top.ts`). A feed gone quiet dims the figure, dashes its chart to
  today, says "No reading since 11 Nov" and offers the fix: its agent is asked by the owner, anyone else opens the
  number where a reading is added.

  NEEDS YOU IS WORK'S, the same items in the same order (`work/needs.ts`), the first three answered where they stand
  (`AskRow`), and the rest a press away in Work. What an agent asked back stays in the foot Home hands in
  (`NeedsFoot`), with the late bills and what was handled, so nothing is said twice; with nothing asked the foot is
  the whole tile.

  AGENTS NOW is every session still open, each with its state word, opening its conversation, and the day's count of
  what was sent and what it took. NEW TO READ is the recaps and plans not yet read, newest first.
-->
<script module lang="ts">
  /* NEEDS YOU'S FOOT RIDES WITH THE TOP, out of the first load: Home draws it here and, on a page kept by hand, on its board. */
  import NeedsFootPart from './NeedsFoot.svelte';
  import { todayNeeds } from './today-tiles.ts';
  export const NeedsFoot = NeedsFootPart;

  /* NEEDS YOU'S CODE, ONCE A TAB: a fetch that failed is not kept, so the next top asks again. */
  let needsCode: ReturnType<typeof todayNeeds> | null = null;
  const needsCodeOf = (): ReturnType<typeof todayNeeds> =>
    (needsCode ??= todayNeeds().catch((e: unknown) => {
      needsCode = null;
      throw e;
    }));
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { createClient } from '@braindog/client';
  import { apiBase, at as inApp } from '$lib/at.ts';
  import { copy } from '$lib/copy.ts';
  import { listen } from '$lib/page/listen.svelte.ts';
  import { ownerRead } from './owner-read.svelte.ts';
  import { isNew } from '$lib/page/doc-seen.ts';
  import { storeOf } from '$lib/page/byline.ts';
  import { kpiHref } from '$lib/page/kpis-in.ts';
  import { readBoard } from '$lib/record/conversation-live.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import { writtenWords } from '$lib/page/doc.ts';
  import Button from '$lib/ui/Button.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import SkeletonCard from '$lib/ui/SkeletonCard.svelte';
  import { toasts } from '$lib/ui/toast.svelte.ts';
  import { WORK } from '$lib/nav.ts';
  import { agentsPlace } from '$lib/nav/rail.ts';
  import { page } from '$app/state';
  import { staleFixOf } from '$lib/kpis/stale-fix.ts';
  import SessionMark from '$lib/agents/SessionMark.svelte';
  import StateWord from '$lib/agents/StateWord.svelte';
  import type { Board } from '$lib/agents/convo-shape.ts';
  import type { DayView, NeedsView } from './today-tiles.ts';
  import { agentRows, dayLine, readRows, tilesOf, todayKpiOf, type NumberTile, type TodayKpi } from './today-top.ts';

  let {
    kpis,
    owner,
    drewOwner = false,
    now,
    home,
    signs = null,
    foot,
    beside,
  }: {
    /** The board's Today numbers, as the record answered them. */
    kpis: readonly unknown[];
    /** The record's owner: who tells agents, and who alone reads the sessions. */
    owner: boolean;
    /** The shell was drawn from the kept copy for the owner, and the live `boot` has not said it again yet. */
    drewOwner?: boolean | undefined;
    now: number;
    /** The record's home currency, money is written in it. */
    home: string | null;
    /** A vital sign reading red, said under what needs him and opening Health. */
    signs?: string | null | undefined;
    /** Home's foot of Needs you; `true` draws it as the whole tile, with nothing asked over it. */
    foot?: Snippet<[boolean]> | undefined;
    /** What Home asks in the same request as the top's own reads (the page's suggestion). */
    beside?: (() => void) | undefined;
  } = $props();

  const NEEDS = 3;
  const AGENTS = 4;
  const PAGES = 3;

  /* ── the numbers ── */

  const tiles = $derived(tilesOf(kpis.map(todayKpiOf).filter((k): k is TodayKpi => k !== null), now, home));
  const hrefOf = (t: NumberTile): string | null => kpiHref(t.kpi);
  let asking = $state(false);

  async function fixFeed(t: NumberTile): Promise<void> {
    const fix = staleFixOf(t.kpi, { tell: owner, add: false }, { now });
    if (fix === null || fix.kind !== 'ask') return;
    if (asking) return;
    asking = true;
    try {
      const io = (await import('$lib/record/instruct.ts')).control(apiBase());
      const out = await io.send(fix.args);
      if (!out.ok) return void toasts.push(out.fix, { intent: 'bad' });
      const id = out.value.id;
      toasts.push(copy.kpiAsked(fix.agent, fix.name), {
        undo: () => void io.takeBack(id).then((b) => toasts.push(b.ok ? copy.kpiAskTakenBack : b.fix, b.ok ? {} : { intent: 'bad' })),
      });
    } finally {
      asking = false;
    }
  }

  /* ── needs you: Work's own read (`TodayNeeds`), loaded with the top ── */

  let needsKit = $state.raw<Awaited<ReturnType<typeof todayNeeds>> | null>(null);
  /* ONE REQUEST WITH NEEDS YOU'S READ: the sessions, the pages and what Home asks beside them are asked as its code
     lands, in the turn Needs you mounts and asks its own, where asked at once they went a request ahead of it. A code
     that fails to land holds nothing back. */
  let landed = $state(false);
  void needsCodeOf()
    .then((m) => (needsKit = m), () => null)
    .then(() => {
      landed = true;
      void loadPages();
      beside?.();
    });
  const TodayNeeds = $derived(needsKit?.default ?? null);

  /* ── agents now: the owner's alone ── */

  /* ASKED ONCE THE OWNER IS KNOWN (`owner-read.svelte.ts`): on a cold open the shell is the kept copy's, which says no
     owner, and the live one says it a moment later. Asked once and only then, it was bars for good. */
  const agents = ownerRead<Board>({ ready: () => landed, owner: () => owner, read: () => readBoard(apiBase(), Date.now()) });
  const board = $derived(agents.value);
  const sessions = $derived(board ? agentRows(board, (run) => `/agents/${run}`) : []);
  /* THE AGENTS PLACE, where the record holds its page, else where agents are set up (`agentsPlace`): the bare address is
     no page. */
  const agentsAt = $derived(agentsPlace((page.data as { pages?: readonly string[] } | undefined)?.pages));
  const sent = $derived(board ? dayLine(board.today) : null);

  /* ── new to read ── */

  type Doc = { slug: string; title: string; kind: string; project: string | null; written: string | null; waits: number; version: number };
  let docs = $state.raw<Doc[] | null>(null);
  async function loadPages(): Promise<void> {
    const out = await createClient({ base: apiBase() })
      .docPages()
      .catch(() => null);
    docs = out?.ok ? (out.value.pages as Doc[]) : (docs ?? []);
  }
  const store = storeOf();
  const opts = $derived({ now, zone: recordZone() });
  const fresh = (p: Doc): boolean => isNew(p, store, now);
  const reads = $derived(docs ? readRows(docs, fresh, (p) => (p.written ? writtenWords(p.written, opts) : ''), PAGES) : []);
  const unread = $derived(docs ? docs.filter(fresh).length : 0);

  /* THE RECORD MOVED: who is working is read again (what waits, by `TodayNeeds`); a page written lands at the next open. */
  let busy = 0;
  listen(
    async () => {
      busy += 1;
      try {
        await agents.again();
      } finally {
        busy -= 1;
      }
    },
    () => busy > 0,
  );

  const pageIcon = (kind: string): 'history' | 'flag' | 'doc' => (kind === 'recap' ? 'history' : kind === 'plan' ? 'flag' : 'doc');
</script>

{#snippet head(icon: string, title: string, n: number | null, link: { said: string | Snippet; href: string } | null)}
  <header class="hd">
    <Icon name={icon as never} />
    <h2>{title}</h2>
    {#if n !== null}<span class="n">{n}</span>{/if}
    {#if link}<a class="lk tap" href={inApp(link.href)}>{#if typeof link.said === 'string'}{link.said}{:else}{@render link.said()}{/if}<Icon name="chevron" size="s" /></a>{/if}
  </header>
{/snippet}

<!-- THE SCREEN'S NAME AS WORDS ON THE PAGE, as the sidebar says it. -->
{#snippet workSaid()}Work{/snippet}

{#snippet needsTile(v: NeedsView)}
  {#if v.reading}
    <!-- HELD WHILE WORK IS READ, at about the height it lands at, so the board under it does not jump. -->
    <section class="tile" aria-busy="true" aria-label="Needs you">{@render head('inbox', 'Needs you', null, null)}<SkeletonCard fill kind="lines" rows={3} /></section>
  {:else if v.drawn > 0 || v.failed !== null}
    <section class="tile needs" aria-label="Needs you">
      {@render head('inbox', 'Needs you', v.drawn > 0 ? v.total : null, { said: workSaid, href: WORK })}
      {@render v.rows()}
      <!-- NOT READ IS NOT NOTHING: never "Nothing needs you" over a read that failed. -->
      {#if v.failed !== null}<p class="quiet">{v.failed === 'all' ? 'What needs you could not be read just now.' : 'Your tasks could not be read just now.'}</p>{/if}
      {#if v.more > 0}<a class="morel tap" href={inApp(WORK)}>{v.more} more in Work<Icon name="chevron" size="s" /></a>{/if}
      {#if signs}<a class="signs tap" href={inApp('/p/health')}><Icon name="alert" size="s" />{signs}</a>{/if}
      {#if foot}<div class="needs-foot-in">{@render foot(false)}</div>{/if}
    </section>
  {:else}
    {#if signs}<a class="signs alone tap" href={inApp('/p/health')}><Icon name="alert" size="s" />{signs}</a>{/if}
    {#if foot}{@render foot(true)}{/if}
  {/if}
{/snippet}

{#snippet sparkline(t: NumberTile)}
  {#if t.sparkline}
    <div class="sparkline" data-quiet={t.stale ? '' : undefined}>
      <svg viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden="true">
        <line class="sp-base" x1="0" y1="44" x2="200" y2="44" />
        <path class="sp-area" d={t.sparkline.area} />
        <path class="sp-line" d={t.sparkline.line} />
        {#if t.sparkline.gap}<path class="sp-gap" d={t.sparkline.gap} />{/if}
      </svg>
      <span class="sp-dot" style:left="{t.sparkline.end.x.toFixed(2)}%" style:top="{t.sparkline.end.y.toFixed(2)}%"></span>
    </div>
  {/if}
{/snippet}

<!-- `data-home-top`: the page's row cursor walks the rows here before the board's (`PageBody`). -->
<div class="top" data-home-top>
  {#if tiles.length > 0}
    <div class="nums" aria-label="Your numbers">
      {#each tiles as t (t.key)}
        {@const href = hrefOf(t)}
        <div class="tile nt" data-stale={t.stale ? '' : undefined}>
          <svelte:element this={href ? 'a' : 'div'} class="nt-go" href={href ? inApp(href) : undefined}>
            <span class="lab"><Icon name={t.icon as never} size="s" /><span>{t.label}</span></span>
            <span class="fig num">{t.figure}</span>
            {#if t.moved}<span class="dl" data-tone={t.moved.tone ?? undefined}>{t.moved.said}</span>{/if}
            {@render sparkline(t)}
            <span class="src">{t.from}</span>
          </svelte:element>
          {#if t.stale}
            {#if owner && staleFixOf(t.kpi, { tell: true, add: false }, { now })?.kind === 'ask'}
              <span class="fix"><Button size="sm" disabled={asking} onclick={() => void fixFeed(t)}><Icon name="refresh" size="s" />Fix the feed</Button></span>
            {:else if href}
              <span class="fix"><Button size="sm" href={href}><Icon name="refresh" size="s" />Fix the feed</Button></span>
            {/if}
          {/if}
        </div>
      {/each}
    </div>
  {/if}

  <div class="cols">
    <div class="stack">
      {#if TodayNeeds}
        <TodayNeeds {now} most={NEEDS}>
          {#snippet children(v: NeedsView)}{@render needsTile(v)}{/snippet}
          {#snippet day(d: DayView)}
            {#if d.drawn > 0}
              <section class="tile" aria-label="Your day">
                {@render head('today', 'Your day', d.n - d.late > 0 ? d.n - d.late : null, { said: workSaid, href: WORK })}
                {@render d.rows()}
                {#if d.n > d.drawn}<a class="morel tap" href={inApp(WORK)}>{d.n - d.drawn} more in Work{#if d.late > 0}, {d.late} past {d.late === 1 ? 'its' : 'their'} day in all{/if}<Icon name="chevron" size="s" /></a>{/if}
              </section>
            {/if}
          {/snippet}
        </TodayNeeds>
      {:else}
        {@render needsTile({ reading: true, failed: null, total: 0, drawn: 0, more: 0, rows: workSaid })}
      {/if}
    </div>

    <div class="stack">
      {#if (owner || drewOwner) && board === null && !agents.asked}
        <section class="tile" aria-busy="true" aria-label="Agents now">{@render head('session', 'Agents now', null, null)}<SkeletonCard fill kind="lines" rows={3} /></section>
      {:else if owner && sessions.length > 0}
        <section class="tile" aria-label="Agents now">
          {@render head('session', 'Agents now', sessions.length, { said: 'Agents', href: agentsAt })}
          <div class="rows">
            {#each sessions.slice(0, AGENTS) as s (s.run)}
              <a class="row" href={inApp(s.href)}>
                <SessionMark project={s.project} size={28} />
                <span class="rmain"><span class="rt">{s.name}</span>{#if s.now}<span class="rs" dir="auto">{s.now}</span>{/if}</span>
                <StateWord tone={s.tone} word={s.word} />
              </a>
            {/each}
          </div>
          {#if sessions.length > AGENTS}<a class="morel tap" href={inApp(agentsAt)}>{sessions.length - AGENTS} more in Agents<Icon name="chevron" size="s" /></a>{/if}
          {#if sent}<p class="quiet sent">{sent}</p>{/if}
        </section>
      {/if}

      {#if docs === null}
        <section class="tile" aria-busy="true" aria-label="New to read">{@render head('doc', 'New to read', null, null)}<SkeletonCard fill kind="lines" rows={2} /></section>
      {:else if reads.length > 0}
        <section class="tile" aria-label="New to read">
          {@render head('doc', 'New to read', unread, { said: 'Pages', href: '/pages' })}
          <div class="rows">
            {#each reads as p (p.slug)}
              <a class="row" href={inApp(`/p/${p.slug}`)}>
                <span class="av"><Icon name={pageIcon(p.kind)} /></span>
                <span class="rmain"><span class="rt" dir="auto">{p.title}</span><span class="rs">{p.sub}</span></span>
                {#if p.fresh}<span class="kw">New</span>{/if}
              </a>
            {/each}
          </div>
        </section>
      {/if}
    </div>
  </div>
</div>

<style>
  .top {
    container: top / inline-size;
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin-block-end: 16px;
  }

  .tile {
    min-inline-size: 0;
    padding: 20px;
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--card);
  }

  /* ── the numbers ── */

  .nums {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  /* ON A PHONE THE FIRST TAKES THE ROW, the rest two a row, and a last one that would stand alone takes the row too. */
  .nums > .nt:first-child,
  .nums > .nt:last-child:nth-child(even) {
    grid-column: 1 / -1;
  }

  .nt {
    display: flex;
    flex-direction: column;
    padding: 16px 16px 14px;
  }

  .nt-go {
    display: flex;
    flex-direction: column;
    flex: 1;
    color: inherit;
    text-decoration: none;
    border-radius: var(--r-xs);
  }

  .lab {
    display: flex;
    align-items: center;
    gap: 7px;
    min-inline-size: 0;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    color: var(--ink-2);
  }

  .lab span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fig {
    margin-block-start: 10px;
    font-size: var(--fs-page);
    font-weight: var(--fw-semi);
    line-height: 32px;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }

  .nt[data-stale] .fig {
    color: var(--ink-3);
  }

  .dl {
    margin-block-start: 3px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    color: var(--ink-2);
  }

  .dl[data-tone='good'] {
    color: var(--good);
  }

  .dl[data-tone='bad'] {
    color: var(--red);
  }

  .dl[data-tone='warn'] {
    color: var(--warn);
  }

  .src {
    margin-block-start: 8px;
    font-size: var(--fs-cap);
    line-height: 1.4;
    color: var(--ink-3);
  }

  .fix {
    margin-block-start: 10px;
    align-self: flex-start;
  }

  .sparkline {
    --sc: var(--info);

    position: relative;
    block-size: 44px;
    margin-block-start: 12px;
  }

  .sparkline[data-quiet] {
    --sc: var(--ink-3);
  }

  .nums > .nt:first-child .sparkline {
    block-size: 52px;
  }

  .sparkline svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
  }

  .sp-line {
    fill: none;
    stroke: var(--sc);
    stroke-width: 1.75;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }

  .sp-area {
    fill: color-mix(in srgb, var(--sc) 12%, transparent);
    stroke: none;
  }

  .sp-base {
    stroke: var(--sep);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  .sp-gap {
    fill: none;
    stroke: var(--ink-3);
    stroke-width: 1.5;
    stroke-dasharray: 3 4;
    vector-effect: non-scaling-stroke;
  }

  .sp-dot {
    position: absolute;
    inline-size: 7px;
    block-size: 7px;
    border-radius: 50%;
    background: var(--sc);
    box-shadow: 0 0 0 2px var(--tile);
    transform: translate(-50%, -50%);
  }

  /* ── the columns ── */

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-inline-size: 0;
  }

  .stack:empty {
    display: none;
  }

  .hd {
    display: flex;
    align-items: center;
    gap: 8px;
    min-inline-size: 0;
    margin-block-end: 12px;
  }

  .hd > :global(.icon:first-child) {
    color: var(--ink-2);
  }

  .hd h2 {
    margin: 0;
    font-size: var(--fs-body);
    font-weight: var(--fw-semi);
    line-height: 20px;
    white-space: nowrap;
  }

  .n {
    color: var(--ink-3);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    font-variant-numeric: tabular-nums;
  }

  .lk {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-inline: auto -6px;
    padding: 4px 6px;
    border-radius: 8px;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    text-decoration: none;
    white-space: nowrap;
  }

  .morel {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 8px 4px 0;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    text-decoration: none;
  }

  .quiet {
    margin: 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .sent {
    margin-block-start: 8px;
  }

  /* ── needs you ── */

  /* A VITAL SIGN READING RED, one line in the warning ink, opening Health. */
  .signs {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-block-start: 12px;
    color: var(--warn);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    text-decoration: none;
  }

  .signs.alone {
    margin-block-start: 0;
  }

  .needs-foot-in:not(:empty) {
    margin-block-start: 12px;
  }

  /* ── rows ── */

  .rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-inline: -10px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 44px;
    padding: 9px 10px;
    border-radius: 10px;
    color: inherit;
    text-decoration: none;
  }

  .rmain {
    flex: 1;
    min-inline-size: 0;
  }

  .rt,
  .rs {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rt {
    font-size: var(--fs-ctl);
    font-weight: var(--fw-medium);
    line-height: 1.35;
  }

  .rs {
    font-size: var(--fs-meta);
    line-height: 1.4;
    color: var(--ink-3);
  }

  .av {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    border-radius: 50%;
    background: var(--soft-fill);
    color: var(--ink-2);
  }

  .kw {
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
    color: var(--info);
    white-space: nowrap;
  }

  @media (hover: hover) and (pointer: fine) {
    .row:hover,
    .lk:hover {
      background: var(--row-wash);
    }
  }

  @container top (max-width: 639px) {
    .tile {
      padding: 16px;
    }

    .nt {
      padding: 16px 16px 14px;
    }

    /* ON A PHONE THE TWO COLUMNS ARE ONE, read in the board's order: what needs him, who is working, what to read. */
    .stack {
      display: contents;
    }
  }

  @container top (min-width: 640px) {
    .nums {
      grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
    }

    .nums > .nt:first-child,
    .nums > .nt:last-child:nth-child(even) {
      grid-column: auto;
    }

    .cols {
      grid-template-columns: minmax(0, 1.32fr) minmax(0, 1fr);
    }
  }
</style>

<!--
  THE TOP OF TODAY (the rewrite of 2 Dec), over the board he laid out: his numbers as tiles, what needs him, the sessions
  open now, and the pages new to read. Loaded beside Today's first read, never in front of it (`Home.svelte`).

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
  export const NeedsFoot = NeedsFootPart;
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { untrack } from 'svelte';
  import { createClient } from '@braindog/client';
  import { apiBase, at as inApp } from '$lib/at.ts';
  import { copy } from '$lib/copy.ts';
  import { keep, keptAnswer } from '$lib/data/kept.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import { listen } from '$lib/page/listen.svelte.ts';
  import { isNew } from '$lib/page/doc-seen.ts';
  import { storeOf } from '$lib/page/byline.ts';
  import { kpiHref } from '$lib/page/kpis-in.ts';
  import type { Identity } from '$lib/record/api.ts';
  import { readBoard } from '$lib/record/conversation-live.ts';
  import type { Entry } from '$lib/record/schema.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import { writtenWords } from '$lib/page/doc.ts';
  import Button from '$lib/ui/Button.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import SkeletonCard from '$lib/ui/SkeletonCard.svelte';
  import { toasts } from '$lib/ui/toast.svelte.ts';
  import { WORK } from '$lib/nav.ts';
  import { staleFixOf } from '$lib/kpis/stale-fix.ts';
  import SessionMark from '$lib/agents/SessionMark.svelte';
  import StateWord from '$lib/agents/StateWord.svelte';
  import type { Board } from '$lib/agents/convo-shape.ts';
  import AskRow from '$lib/work/AskRow.svelte';
  import { dayOf } from '$lib/work/board.ts';
  import { WORK_KEPT, needsOf } from '$lib/work/needs.ts';
  import { readWork, type WorkRead } from '$lib/work/read.ts';
  import { sortWork, type WhoseContext } from '$lib/work/whose.ts';
  import { agentRows, dayLine, readRows, tilesOf, todayKpiOf, type NumberTile, type TodayKpi } from './today-top.ts';

  let {
    kpis,
    owner,
    now,
    home,
    signs = null,
    foot,
  }: {
    /** The board's Today numbers, as the record answered them. */
    kpis: readonly unknown[];
    /** The record's owner: who tells agents, and who alone reads the sessions. */
    owner: boolean;
    now: number;
    /** The record's home currency, money is written in it. */
    home: string | null;
    /** A vital sign reading red, said under what needs him and opening Health. */
    signs?: string | null | undefined;
    /** Home's foot of Needs you; `true` draws it as the whole tile, with nothing asked over it. */
    foot?: Snippet<[boolean]> | undefined;
  } = $props();

  const NEEDS = 3;
  const AGENTS = 4;
  const PAGES = 3;
  const today = $derived(dayOf(now));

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

  /* ── needs you: Work's own read, kept for the tab under Work's name ── */

  let read = $state.raw<WorkRead | null>(null);
  /* ASKED AND ANSWERED OR NOT: a read that failed draws no skeleton for ever, only what the foot knows. */
  let workAsked = $state(false);
  let answered = $state<Record<string, true>>({});

  async function loadWork(): Promise<void> {
    const version = live.version;
    const got = await readWork(today).catch(() => null);
    workAsked = true;
    if (got === null) return;
    read = got;
    keep(WORK_KEPT, apiBase(), version, { ok: true, value: got });
  }

  const ctx = $derived<WhoseContext>({ today, me: read?.me ?? new Set(), sessions: read?.sessions ?? [] });
  const needs = $derived.by(() => {
    if (!read) return [];
    const sorted = sortWork(read.open, read.shape, ctx);
    return needsOf(read, read.open, sorted, ctx, (key) => answered[key] === true);
  });
  /* WHAT AN AGENT ASKED BACK IS THE FOOT'S, answered there; the rest are drawn here. */
  const asked = $derived(needs.filter((n) => !n.key.startsWith('m:')));
  const drawn = $derived(asked.slice(0, NEEDS));
  const more = $derived(asked.length - drawn.length);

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

  /* ── agents now: the owner's alone ── */

  let board = $state.raw<Board | null>(null);
  let boardAsked = $state(false);
  async function loadBoard(): Promise<void> {
    if (!owner) return;
    const out = await readBoard(apiBase(), Date.now()).catch(() => null);
    boardAsked = true;
    if (out?.ok) board = out.value;
  }
  const sessions = $derived(board ? agentRows(board, (run) => inApp(`/agents/${run}`)) : []);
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

  $effect(() => {
    untrack(() => {
      const was = keptAnswer<WorkRead>(WORK_KEPT, apiBase(), live.version);
      if (was !== null && was.got.ok) read = was.got.value;
      if (was === null || !was.fresh) void loadWork();
      void loadBoard();
      void loadPages();
    });
  });

  /* THE RECORD MOVED: what waits and who is working are read again; a page written lands at the next open. */
  let busy = 0;
  listen(
    async () => {
      busy += 1;
      try {
        await Promise.all([loadWork(), loadBoard()]);
      } finally {
        busy -= 1;
      }
    },
    () => busy > 0,
  );

  const pageIcon = (kind: string): 'history' | 'flag' | 'doc' => (kind === 'recap' ? 'history' : kind === 'plan' ? 'flag' : 'doc');
</script>

{#snippet head(icon: string, title: string, n: number | null, link: { said: string; href: string } | null)}
  <header class="hd">
    <Icon name={icon as never} />
    <h2>{title}</h2>
    {#if n !== null}<span class="n">{n}</span>{/if}
    {#if link}<a class="lk" href={inApp(link.href)}>{link.said}<Icon name="chevron" size="s" /></a>{/if}
  </header>
{/snippet}

{#snippet spark(t: NumberTile)}
  {#if t.spark}
    <div class="spark" data-quiet={t.stale ? '' : undefined}>
      <svg viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden="true">
        <line class="sp-base" x1="0" y1="44" x2="200" y2="44" />
        <path class="sp-area" d={t.spark.area} />
        <path class="sp-line" d={t.spark.line} />
        {#if t.spark.gap}<path class="sp-gap" d={t.spark.gap} />{/if}
      </svg>
      <span class="sp-dot" style:left="{t.spark.end.x.toFixed(2)}%" style:top="{t.spark.end.y.toFixed(2)}%"></span>
    </div>
  {/if}
{/snippet}

<div class="top">
  {#if tiles.length > 0}
    <div class="nums" aria-label="Your numbers">
      {#each tiles as t (t.key)}
        {@const href = hrefOf(t)}
        <div class="tile nt" data-stale={t.stale ? '' : undefined}>
          <svelte:element this={href ? 'a' : 'div'} class="nt-go" href={href ? inApp(href) : undefined}>
            <span class="lab"><Icon name={t.icon as never} size="s" /><span>{t.label}</span></span>
            <span class="fig num">{t.figure}</span>
            {#if t.moved}<span class="dl" data-tone={t.moved.tone ?? undefined}>{t.moved.said}</span>{/if}
            {@render spark(t)}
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
      {#if read === null && !workAsked}
        <!-- HELD WHILE WORK IS READ, at about the height it lands at, so the board under it does not jump. -->
        <section class="tile" aria-busy="true" aria-label="Needs you">{@render head('inbox', 'Needs you', null, null)}<SkeletonCard fill kind="lines" rows={3} /></section>
      {:else if drawn.length > 0}
        <section class="tile needs" aria-label="Needs you">
          {@render head('inbox', 'Needs you', needs.length, { said: 'Work', href: WORK })}
          <div class="needs-list">
            {#each drawn as n (n.key)}
              <div class="need">
                <AskRow
                  id={n.id}
                  item={n.item}
                  project={proj(n.project)}
                  onanswered={(key, entry) => {
                    if (entry) land(entry);
                    if (key !== null) answered[n.key] = true;
                    else delete answered[n.key];
                  }}
                />
              </div>
            {/each}
          </div>
          {#if more > 0}<a class="morel" href={inApp(WORK)}>{more} more in Work<Icon name="chevron" size="s" /></a>{/if}
          {#if signs}<a class="signs" href={inApp('/p/health')}><Icon name="alert" size="s" />{signs}</a>{/if}
          {#if foot}<div class="needs-foot-in">{@render foot(false)}</div>{/if}
        </section>
      {:else}
        {#if signs}<a class="signs alone" href={inApp('/p/health')}><Icon name="alert" size="s" />{signs}</a>{/if}
        {#if foot}{@render foot(true)}{/if}
      {/if}
    </div>

    <div class="stack">
      {#if owner && board === null && !boardAsked}
        <section class="tile" aria-busy="true" aria-label="Agents now">{@render head('session', 'Agents now', null, null)}<SkeletonCard fill kind="lines" rows={3} /></section>
      {:else if owner && sessions.length > 0}
        <section class="tile" aria-label="Agents now">
          {@render head('session', 'Agents now', sessions.length, { said: 'Agents', href: '/agents' })}
          <div class="rows">
            {#each sessions.slice(0, AGENTS) as s (s.run)}
              <a class="row" href={s.href}>
                <SessionMark project={s.project} size={28} />
                <span class="rmain"><span class="rt">{s.name}</span>{#if s.now}<span class="rs" dir="auto">{s.now}</span>{/if}</span>
                <StateWord tone={s.tone} word={s.word} />
              </a>
            {/each}
          </div>
          {#if sessions.length > AGENTS}<a class="morel" href={inApp('/agents')}>{sessions.length - AGENTS} more in Agents<Icon name="chevron" size="s" /></a>{/if}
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
    font-size: 28px;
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
    font-size: 11.5px;
    line-height: 1.4;
    color: var(--ink-3);
  }

  .fix {
    margin-block-start: 10px;
    align-self: flex-start;
  }

  .spark {
    --sc: var(--info);

    position: relative;
    block-size: 44px;
    margin-block-start: 12px;
  }

  .spark[data-quiet] {
    --sc: var(--ink-3);
  }

  .nums > .nt:first-child .spark {
    block-size: 52px;
  }

  .spark svg {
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
    font-size: 15px;
    font-weight: var(--fw-semi);
    line-height: 20px;
    white-space: nowrap;
  }

  .n {
    color: var(--ink-3);
    font-size: 13px;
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
    font-size: 13px;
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
    font-size: 13px;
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
    font-size: 14px;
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

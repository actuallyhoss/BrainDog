<!--
  A MONTH, AS THE RECORD WORKS IT OUT (`kinds/month.ts`): the counts by step, the band of the month's days with what
  shipped, the days it went out and what falls due, what needs the reader, the work in progress with its parts, what comes
  next by week, and what went live. One project's, or every project's.

  NOTHING HERE IS WRITTEN BY ANYONE. Every figure, day and title is the board the record answered; what needs the reader
  is Work's own read (`read.ts`), so the red here is Work's red. A part with no signal is not drawn.

  ONE SHAPE, TWO WIDTHS. Wide, the month is one band of days; narrow (a phone), it is a calendar of weeks with the ship
  days and dates listed under it. Both are in the page and the board's own width picks one.
-->
<script lang="ts">
  import type { BoardCard, MonthBoard, Stage } from '@braindog/kernel';
  import { apiBase, at } from '../at.ts';
  import { rowHref } from '../record/row-href.ts';
  import { recordTime } from '../record/zone.ts';
  import Icon from '../ui/Icon.svelte';
  import Tile from '../ui/Tile.svelte';
  import { KEY_ORDER, STAGE_WORD, TRACK, barOf, boardPath, columnSaid, cut, dateSaid, daySaid, daysOf, laneOf, leadBlanks, monthSaid, refPath, shipLabel } from './month.ts';
  import type { MonthNeeds } from './needs.ts';
  import { undatedSaid } from './words.ts';

  let { board, needs = null }: { board: MonthBoard; needs?: MonthNeeds | null } = $props();

  /** How many days a label along the band takes. */
  const SPAN = 4;
  /** The most dates listed under the phone's calendar, which marks every one. */
  const LINES_MOST = 10;

  const days = $derived(daysOf(board.month, board.today));
  const n = $derived(days.length);
  const every = $derived(board.about === null);
  const his = $derived(needs?.his ?? new Set<string>());
  const asks = $derived(board.current ? (needs?.cards ?? []) : []);
  const shippedOn = $derived(new Map(board.shipped_days.map((d) => [d.day, d.n])));
  const shipOn = $derived(new Map(board.ship_days.map((s) => [s.day, s])));
  const datesOn = $derived(board.dates.reduce((m, d) => m.set(d.day, (m.get(d.day) ?? 0) + 1), new Map<string, number>()));
  const shipLanes = $derived(laneOf(board.ship_days, board.month, 2, SPAN).placed);
  const dateLanes = $derived(laneOf(board.dates, board.month, 3, SPAN).placed);
  const bar = $derived(barOf(board.counts));
  const nextCols = $derived(board.next.filter((c) => c.rows.length > 0));
  const working = $derived(board.big.length + board.small.length);
  const quiet = $derived(bar.length === 0 && board.ship_days.length === 0 && board.dates.length === 0);
  const blanks = $derived(Array.from({ length: leadBlanks(board.month) }, (_, i) => i));

  const hrefOf = (ref: string): string => at(rowHref(ref) ?? refPath(ref));
  const pictureOf = (sha: string): string => `${apiBase()}/api/files/${encodeURIComponent(sha)}`;
  /** Where a label along the band sits: from its first day, `SPAN` days, or fewer where the month is shorter. */
  const spanOf = (p: { col: number; from: number; end: boolean }): number => (p.end ? p.col - p.from + 1 : Math.min(SPAN, n - p.from));
  const spanAt = (p: { col: number; from: number; end: boolean }): string => `${p.from + 2} / span ${spanOf(p)}`;
  /** Past its day and not live: said in red, as Work says a late task. */
  const late = (c: Pick<BoardCard, 'due' | 'stage'>): boolean => c.due !== null && c.stage !== 'live' && board.current && c.due < board.today;
  /** A day in a list: its weekday where it is in the month on show, else its date. */
  const dayIn = (day: string): string => (day.slice(0, 7) === board.month ? daySaid(day) : dateSaid(day));

  /** When a card goes out, or is due. */
  function whenOf(c: Pick<BoardCard, 'due' | 'ship'>): string | null {
    if (c.due === null) return null;
    return c.ship ? `${dayIn(c.due)} to prod` : `Due ${dayIn(c.due)}`;
  }

  /** The bold line of a small card: what it waits on, else when, else where it stands. */
  function lineOf(c: BoardCard): string {
    if (c.waits !== null) return `Waits on ${cut(c.waits, 40)}`;
    return whenOf(c) ?? (c.blocked ? 'Blocked' : STAGE_WORD[c.stage]);
  }

  const needHref = (ref: string | null): string => at(ref !== null ? (rowHref(ref) ?? refPath(ref)) : '/p/work');

  /* ── a picture, full size ── */
  let dialog = $state<HTMLDialogElement | null>(null);
  let shown = $state<{ src: string; title: string } | null>(null);
  function show(src: string, title: string): void {
    shown = { src, title };
    dialog?.showModal();
  }
</script>

{#snippet track(stage: Stage, blocked: boolean, words: boolean)}
  {@const at_ = TRACK.indexOf(stage)}
  <ol class="mb-track" data-words={words ? '' : undefined} aria-label={`${blocked ? 'Blocked at' : 'At'} ${STAGE_WORD[stage]}`}>
    {#each TRACK as step, i (step)}
      <li data-stage={i <= at_ ? stage : undefined} data-now={i === at_ ? '' : undefined} data-blocked={blocked && i === at_ ? '' : undefined}>
        <i class="mb-step"></i>{#if words}<span>{STAGE_WORD[step]}</span>{/if}
      </li>
    {/each}
  </ol>
{/snippet}

{#snippet picture(sha: string, title: string)}
  <button type="button" class="mb-pic tap" onclick={() => show(pictureOf(sha), title)} aria-label={`${title}, full size`}>
    <img src={pictureOf(sha)} alt="" loading="lazy" decoding="async" />
  </button>
{/snippet}

<div class="mb" data-every={every ? '' : undefined}>
  <!-- THE MONTH: its counts by step, then its days. -->
  <Tile icon="calendar" title={monthSaid(board.month, board.today)} meta={board.ship_days.some((s) => !s.ahead) ? `${board.ship_days.filter((s) => !s.ahead).length} ship days` : undefined}>
    {#if bar.length > 0}
      <div class="mb-sum">
        <div class="mb-bar" role="img" aria-label={bar.map((b) => `${b.n} ${STAGE_WORD[b.stage]}`).join(', ')}>
          {#each bar as b (b.stage)}<span data-stage={b.stage} style:flex-grow={b.n}></span>{/each}
        </div>
        <div class="mb-key">
          {#each KEY_ORDER as k (k)}
            {#if board.current || k === 'live'}
              <span class="mb-keyed" data-stage={k}><b class="num">{board.counts[k]}</b><span><i class="mb-dot"></i>{STAGE_WORD[k]}</span></span>
            {/if}
          {/each}
          {#if board.counts.blocked > 0}
            <span class="mb-keyed" data-blocked=""><b class="num">{board.counts.blocked}</b><span><i class="mb-dot"></i>Blocked</span></span>
          {/if}
        </div>
        {#if board.undated > 0}<p class="mb-undated">{undatedSaid(board.undated)}</p>{/if}
      </div>
    {:else if quiet}
      <p class="mb-quiet">Nothing shipped or fell due this month.</p>
      {#if board.undated > 0}<p class="mb-undated">{undatedSaid(board.undated)}</p>{/if}
    {/if}

    <!-- WIDE: ONE BAND OF DAYS. -->
    <div class="mb-band" style:--days={n}>
      {#each days as d, i (d.day)}
        <span class="mb-col" style:grid-column={i + 2} data-weekend={d.weekend ? '' : undefined} data-past={d.past ? '' : undefined} data-today={d.today ? '' : undefined}></span>
        <span class="mb-day" style:grid-column={i + 2} data-weekend={d.weekend ? '' : undefined} data-today={d.today ? '' : undefined}>
          <span class="mb-wd">{d.letter}</span><span class="num">{d.date}</span>
        </span>
      {/each}

      <span class="mb-lab" style:grid-row="2">Shipped</span>
      {#each days as d, i (d.day)}
        {@const k = shippedOn.get(d.day) ?? 0}
        {#if k > 0}
          <span class="mb-shipped" style:grid-column={i + 2} title={`${k} shipped ${daySaid(d.day)}`}>
            {#if k <= 6}{#each Array.from({ length: k }, (_, j) => j) as j (j)}<i class="mb-dot" data-stage="live"></i>{/each}{:else}<b class="num">{k}</b>{/if}
          </span>
        {/if}
      {/each}

      <span class="mb-lab mb-lab-ship">Ship days</span>
      {#each days as d, i (d.day)}
        {@const s = shipOn.get(d.day)}
        {#if s}<span class="mb-dia" style:grid-column={i + 2} data-ahead={s.ahead ? '' : undefined} title={`${s.what}, ${daySaid(d.day)}`}></span>{/if}
      {/each}
      {#each shipLanes as s (s.day)}
        {@const href = s.ref ? hrefOf(s.ref) : null}
        <svelte:element this={href ? 'a' : 'span'} {href} class="mb-tag" data-ahead={s.ahead ? '' : undefined} data-end={s.end ? '' : undefined} style:grid-column={spanAt(s)} style:grid-row={4 + s.lane} style:--span={spanOf(s)}>
          <b>{s.what}</b><span>{shipLabel(s)}</span>
        </svelte:element>
      {/each}

      {#if board.dates.length > 0}
        <span class="mb-lab mb-lab-dates">Dates</span>
        {#each dateLanes as d (d.ref + d.day)}
          <a class="mb-date" href={hrefOf(d.ref)} data-his={his.has(d.ref) ? '' : undefined} data-end={d.end ? '' : undefined} style:grid-column={spanAt(d)} style:grid-row={6 + d.lane} style:--span={spanOf(d)} title={`${d.title}, ${daySaid(d.day)}`}>{d.title}</a>
        {/each}
      {/if}
    </div>

    <!-- NARROW: A CALENDAR OF WEEKS, then the ship days and the dates as lines. -->
    <div class="mb-cal" role="presentation">
      {#each ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as w, i (i)}<span class="mb-cwd">{w}</span>{/each}
      {#each blanks as b (b)}<span></span>{/each}
      {#each days as d (d.day)}
        {@const k = shippedOn.get(d.day) ?? 0}
        {@const s = shipOn.get(d.day)}
        <span class="mb-cday" data-weekend={d.weekend ? '' : undefined} data-past={d.past ? '' : undefined} data-today={d.today ? '' : undefined}>
          <span class="num">{d.date}</span>
          <span class="mb-cmarks">
            {#if k > 0}<i class="mb-dot" data-stage="live"></i>{/if}
            {#if s}<i class="mb-cdia" data-ahead={s.ahead ? '' : undefined}></i>{/if}
            {#if datesOn.has(d.day)}<i class="mb-cdate"></i>{/if}
          </span>
        </span>
      {/each}
    </div>
    {#if board.ship_days.length > 0 || board.dates.length > 0}
      <div class="mb-lines">
        {#each board.ship_days as s (s.day)}
          <svelte:element this={s.ref ? 'a' : 'div'} href={s.ref ? hrefOf(s.ref) : undefined} class="mb-line">
            <i class="mb-cdia" data-ahead={s.ahead ? '' : undefined}></i><span class="mb-lt">{s.what}</span><span class="mb-ld">{s.ahead || s.n > 1 ? `${shipLabel(s)}, ${daySaid(s.day)}` : daySaid(s.day)}</span>
          </svelte:element>
        {/each}
        {#each board.dates.slice(0, LINES_MOST) as d (d.ref + d.day)}
          <a class="mb-line" href={hrefOf(d.ref)} data-his={his.has(d.ref) ? '' : undefined}>
            <i class="mb-cdate"></i><span class="mb-lt">{d.title}</span><span class="mb-ld">{daySaid(d.day)}</span>
          </a>
        {/each}
        {#if board.dates.length > LINES_MOST}<span class="mb-nmore">{board.dates.length - LINES_MOST} more dates</span>{/if}
      </div>
    {/if}
  </Tile>

  {#if every && board.projects.length > 0}
    <Tile icon="projects" title="Projects" count={board.projects.length}>
      <div class="mb-projects">
        {#each board.projects as p (p.ref)}
          {@const pb = barOf(p.counts)}
          <a class="mb-project" href={at(boardPath(p.ref, board.current ? null : board.month))}>
            <span class="mb-pname">{p.name}</span>
            <span class="mb-bar mb-bar-s" aria-hidden="true">{#each pb as b (b.stage)}<span data-stage={b.stage} style:flex-grow={b.n}></span>{/each}</span>
            <span class="mb-pfig num">{p.counts.live} shipped</span>
            <span class="mb-pfig num">{p.ships === 0 ? '' : p.ships === 1 ? '1 ship day' : `${p.ships} ship days`}</span>
            <Icon name="chevron" size="s" />
          </a>
        {/each}
      </div>
    </Tile>
  {/if}

  {#if asks.length > 0}
    <Tile icon="ask" title="Needs you" count={asks.length}>
      <div class="mb-needs">
        {#each asks.slice(0, 12) as a (a.key)}
          <a class="mb-need" href={needHref(a.ref)}>
            <b>{a.title}</b>
            <span>{a.line}</span>
          </a>
        {/each}
      </div>
    </Tile>
  {/if}

  {#if working > 0}
    <Tile icon="task" title="In progress" count={working}>
      {#if board.big.length > 0}
        <div class="mb-big">
          {#each board.big as c (c.ref)}
            <article class="mb-card" data-blocked={c.blocked ? '' : undefined}>
              {#if c.picture}{@render picture(c.picture, c.title)}{/if}
              <div class="mb-cbody">
                <div class="mb-chead">
                  <div class="mb-ctitle">
                    {#if every && c.project}<span class="mb-cproj">{c.project}</span>{/if}
                    <a href={hrefOf(c.ref)}>{c.title}</a>
                  </div>
                  {#if whenOf(c)}<span class="mb-when" data-ship={c.ship ? '' : undefined} data-late={late(c) ? '' : undefined}>{whenOf(c)}</span>{/if}
                </div>
                {@render track(c.stage, c.blocked, true)}
                {#if c.blocked || his.has(c.ref)}
                  <p class="mb-problem">{his.has(c.ref) ? 'Needs you' : 'Blocked'}{c.waits ? `, waits on ${cut(c.waits, 48)}` : ''}</p>
                {/if}
                <ul class="mb-parts">
                  {#each c.parts as p (p.ref)}
                    <li data-blocked={p.blocked ? '' : undefined}>
                      <i class="mb-dot" data-stage={p.stage} data-blocked={p.blocked || his.has(p.ref) ? '' : undefined}></i>
                      <a href={hrefOf(p.ref)}>{p.title}</a>
                      <span class="mb-pnote">{p.day ? dayIn(p.day) : STAGE_WORD[p.stage]}</span>
                      {#if p.blocked || his.has(p.ref)}<span class="mb-pproblem">{his.has(p.ref) ? 'Needs you' : 'Blocked'}{p.waits ? `, waits on ${cut(p.waits, 48)}` : ''}</span>{/if}
                    </li>
                  {/each}
                </ul>
                {#if c.more > 0}<a class="mb-more" href={hrefOf(c.ref)}>{c.more} more parts</a>{/if}
              </div>
            </article>
          {/each}
        </div>
      {/if}
      {#if board.small.length > 0}
        <div class="mb-small">
          {#each board.small as c (c.ref)}
            <a class="mb-scard" href={hrefOf(c.ref)} data-blocked={c.blocked || his.has(c.ref) ? '' : undefined}>
              {#if every && c.project}<span class="mb-cproj">{c.project}</span>{/if}
              <span class="mb-stitle">{c.title}</span>
              {@render track(c.stage, c.blocked, false)}
              <b class="mb-sline" data-late={late(c) ? '' : undefined}>{his.has(c.ref) ? 'Needs you' : lineOf(c)}</b>
            </a>
          {/each}
        </div>
      {/if}
    </Tile>
  {/if}

  {#if nextCols.length > 0}
    <Tile icon="clock" title="Next">
      <div class="mb-next" style:--cols={nextCols.length}>
        {#each nextCols as col (col.key)}
          <section class="mb-ncol" aria-label={columnSaid(col.key, col.from)}>
            <h3>{columnSaid(col.key, col.from)}</h3>
            {#each col.rows as r (r.ref)}
              <a class="mb-nrow" href={hrefOf(r.ref)}>
                <i class="mb-dot" data-stage={r.stage} data-ship={r.ship ? '' : undefined} data-blocked={r.blocked || his.has(r.ref) ? '' : undefined}></i>
                <span class="mb-lt">{#if every && r.project}<span class="mb-nproj">{r.project}</span>{/if}{r.title}</span>
                {#if r.day}<span class="mb-ld">{dayIn(r.day)}</span>{/if}
              </a>
            {/each}
            {#if col.more > 0}<span class="mb-nmore">{col.more} more</span>{/if}
          </section>
        {/each}
      </div>
    </Tile>
  {/if}

  {#if board.shipped.big.length > 0 || board.shipped.also.length > 0}
    <Tile icon="check" title="Shipped" count={board.counts.live}>
      {#if board.shipped.big.length > 0}
        <div class="mb-shots">
          {#each board.shipped.big as s (s.ref)}
            <article class="mb-shot">
              {#if s.picture}{@render picture(s.picture, s.title)}{/if}
              <div class="mb-shead">
                <a href={hrefOf(s.ref)}>{#if every && s.project}<span class="mb-cproj">{s.project}</span>{/if}{s.title}</a>
                <span class="mb-ld">Live {dateSaid(s.day)}</span>
              </div>
            </article>
          {/each}
        </div>
      {/if}
      {#if board.shipped.also.length > 0}
        <section class="mb-also" aria-labelledby="mb-also-h">
          <h3 id="mb-also-h">{board.shipped.big.length > 0 ? 'Also live this month' : 'Live this month'}</h3>
          {#each board.shipped.also as s (s.ref)}
            <a class="mb-nrow" href={hrefOf(s.ref)}>
              <i class="mb-dot" data-stage="live"></i>
              <span class="mb-lt">{#if every && s.project}<span class="mb-nproj">{s.project}</span>{/if}{s.title}</span>
              <span class="mb-ld">{daySaid(s.day)}</span>
            </a>
          {/each}
          {#if board.shipped.more > 0}<span class="mb-nmore">{board.shipped.more} more</span>{/if}
        </section>
      {/if}
    </Tile>
  {/if}

  <p class="mb-foot">Read from {board.read.from.join(', ')} at {recordTime(Date.parse(board.read.at))}.</p>

  <dialog class="mb-full" bind:this={dialog} onclose={() => (shown = null)} aria-label={shown?.title ?? 'Picture'}>
    {#if shown}
      <form method="dialog" class="mb-fhead">
        <span>{shown.title}</span>
        <button type="submit" class="mb-close tap" aria-label="Close"><Icon name="close" size="m" /></button>
      </form>
      <img src={shown.src} alt={shown.title} />
    {/if}
  </dialog>
</div>

<style>
  .mb {
    container: mb / inline-size;
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    min-inline-size: 0;
  }

  /* ── the colour of a step, and of what is red or goes out ── */
  .mb [data-stage='live'] {
    --st: var(--live);
  }
  .mb [data-stage='check'] {
    --st: var(--warn);
  }
  .mb [data-stage='building'] {
    --st: var(--cat-violet);
  }
  .mb [data-stage='planned'] {
    --st: var(--ink-3);
  }
  .mb [data-ship] {
    --st: var(--info);
  }
  .mb [data-blocked],
  .mb [data-his] {
    --st: var(--red);
  }
  .mb-dot {
    flex: none;
    inline-size: 8px;
    block-size: 8px;
    border-radius: 50%;
    background: var(--st, var(--ink-3));
  }

  /* ── the counts ── */
  .mb-sum {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .mb-bar {
    display: flex;
    gap: 2px;
    block-size: 12px;
    border-radius: var(--r-xs);
    overflow: hidden;
  }
  .mb-bar > span {
    flex-basis: 0;
    min-inline-size: 4px;
    background: var(--st);
  }
  .mb-undated {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }
  .mb-key {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-3) var(--sp-6);
  }
  .mb-keyed {
    display: flex;
    flex-direction: column;
    gap: var(--sp-0);
  }
  .mb-keyed b {
    font-size: var(--fs-figure);
    font-weight: 600;
    line-height: 1.1;
    color: var(--ink);
  }
  .mb-keyed > span {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .mb-keyed[data-blocked] b {
    color: var(--red);
  }
  .mb-quiet {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }

  /* ── the band ── */
  .mb-band {
    display: grid;
    grid-template-columns: 76px repeat(var(--days), minmax(0, 1fr));
    grid-template-rows: auto 22px 18px 30px 30px 22px 22px 22px;
    row-gap: var(--sp-1);
    min-inline-size: 0;
  }
  .mb-col {
    grid-row: 1 / -1;
    border-radius: var(--r-xs);
  }
  .mb-col[data-past] {
    background: var(--tile-2);
  }
  .mb-col[data-today] {
    background: var(--info-tint);
  }
  .mb-day {
    grid-row: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-block: var(--sp-1);
    font-size: var(--fs-caps);
    color: var(--ink-2);
  }
  .mb-day .num {
    font-size: var(--fs-cap);
    font-weight: 600;
    color: var(--ink);
  }
  .mb-day[data-weekend],
  .mb-day[data-weekend] .num {
    color: var(--ink-3);
  }
  .mb-day[data-today] .num {
    color: var(--info);
  }
  .mb-wd {
    line-height: 1.2;
  }
  .mb-lab {
    grid-column: 1;
    align-self: center;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
  }
  .mb-lab-ship {
    grid-row: 3 / 6;
    align-self: start;
  }
  .mb-lab-dates {
    grid-row: 6 / 9;
    align-self: start;
    padding-block-start: var(--sp-1);
  }
  .mb-shipped {
    grid-row: 2;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-content: center;
    gap: 2px;
  }
  .mb-shipped .mb-dot {
    inline-size: 6px;
    block-size: 6px;
  }
  .mb-shipped b {
    font-size: var(--fs-caps);
    color: var(--live);
  }
  .mb-dia {
    grid-row: 3;
    justify-self: center;
    align-self: center;
    inline-size: 9px;
    block-size: 9px;
    rotate: 45deg;
    background: var(--info);
  }
  .mb-dia[data-ahead] {
    background: var(--tile);
    box-shadow: inset 0 0 0 1.5px var(--info);
  }
  .mb-tag {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-inline-size: 0;
    padding-inline: var(--sp-2) 0;
    border-inline-start: 2px solid var(--info);
    /* FROM THE MIDDLE OF ITS DAY, under its diamond: half a day of the days it spans. */
    margin-inline-start: calc(50% / var(--span));
    font-size: var(--fs-caps);
    line-height: 1.25;
    color: var(--ink-2);
    text-decoration: none;
  }
  .mb-tag b,
  .mb-tag span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .mb-tag b {
    font-weight: 600;
    color: var(--ink);
  }
  .mb-tag[data-ahead] {
    border-inline-start-style: dashed;
  }
  /* A LABEL NEAR THE MONTH'S END ENDS ON ITS DAY: its mark on the far side, under the diamond. */
  .mb-tag[data-end],
  .mb-date[data-end] {
    margin-inline: 0 calc(50% / var(--span));
    padding-inline: 0 var(--sp-2);
    border-inline-start: 0;
    border-inline-end: 2px solid var(--info);
    text-align: end;
  }
  .mb-date[data-end] {
    border-inline-end-color: var(--ink-3);
  }
  .mb-date[data-end][data-his] {
    border-inline-end-color: var(--red);
  }
  .mb-tag[data-end][data-ahead] {
    border-inline-end-style: dashed;
  }
  .mb-date {
    align-self: center;
    min-inline-size: 0;
    margin-inline-start: calc(50% / var(--span));
    padding-inline-start: var(--sp-2);
    border-inline-start: 2px solid var(--ink-3);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: var(--fs-caps);
    color: var(--ink-2);
    text-decoration: none;
  }
  .mb-date[data-his] {
    border-inline-start-color: var(--red);
    color: var(--red);
    font-weight: 600;
  }

  /* ── the calendar, on a phone ── */
  .mb-cal,
  .mb-lines {
    display: none;
  }
  .mb-cal {
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: var(--sp-1);
  }
  .mb-cwd {
    text-align: center;
    font-size: var(--fs-caps);
    color: var(--ink-3);
  }
  .mb-cday {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-1);
    padding-block: var(--sp-2);
    border-radius: var(--r-xs);
    font-size: var(--fs-cap);
    font-weight: 600;
    color: var(--ink);
  }
  .mb-cday[data-weekend] {
    color: var(--ink-3);
  }
  .mb-cday[data-past] {
    background: var(--tile-2);
  }
  .mb-cday[data-today] {
    background: var(--info-tint);
    color: var(--info);
  }
  .mb-cmarks {
    display: flex;
    gap: 3px;
    block-size: 8px;
    align-items: center;
  }
  .mb-cmarks .mb-dot {
    inline-size: 6px;
    block-size: 6px;
  }
  .mb-cdia {
    flex: none;
    inline-size: 7px;
    block-size: 7px;
    rotate: 45deg;
    background: var(--info);
  }
  .mb-cdia[data-ahead] {
    background: none;
    box-shadow: inset 0 0 0 1.5px var(--info);
  }
  .mb-cdate {
    flex: none;
    inline-size: 6px;
    block-size: 2px;
    background: var(--ink-3);
  }
  .mb-lines {
    flex-direction: column;
  }
  .mb-lines .mb-nmore {
    padding-block: var(--sp-2);
    border-block-start: 1px solid var(--rule);
  }
  .mb-line {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-block-size: 36px;
    border-block-start: 1px solid var(--rule);
    color: var(--ink);
    text-decoration: none;
    font-size: var(--fs-body);
  }
  @media (pointer: coarse) {
    .mb-line {
      min-block-size: 44px;
    }
  }
  .mb-line[data-his] {
    color: var(--red);
  }
  .mb-line[data-his] .mb-cdate {
    background: var(--red);
  }

  @container mb (width < 720px) {
    .mb-band {
      display: none;
    }
    .mb-cal {
      display: grid;
    }
    .mb-lines {
      display: flex;
    }
  }

  /* ── lines of a list: a dot, words, a day ── */
  .mb-lt {
    flex: 1;
    min-inline-size: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .mb-ld {
    flex: none;
    font-size: var(--fs-meta);
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  /* ── every project ── */
  .mb-projects {
    display: flex;
    flex-direction: column;
  }
  .mb-project {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(60px, 2fr) auto auto auto;
    align-items: center;
    gap: var(--sp-4);
    min-block-size: 44px;
    border-block-start: 1px solid var(--rule);
    color: var(--ink);
    text-decoration: none;
  }
  .mb-project:first-child {
    border-block-start: 0;
  }
  .mb-pname {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-weight: 600;
  }
  .mb-bar-s {
    block-size: 8px;
  }
  .mb-pfig {
    font-size: var(--fs-meta);
    color: var(--ink-2);
    white-space: nowrap;
  }
  @container mb (width < 720px) {
    .mb-project {
      grid-template-columns: minmax(0, 1fr) auto auto;
      row-gap: var(--sp-1);
      padding-block: var(--sp-2);
    }
    .mb-bar-s {
      grid-column: 1 / -1;
      grid-row: 2;
    }
    .mb-pfig:last-of-type {
      display: none;
    }
  }

  /* ── needs you ── */
  .mb-needs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
    gap: var(--sp-3);
  }
  .mb-need {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-field);
    background: var(--red-tint);
    color: var(--ink);
    text-decoration: none;
  }
  .mb-need b {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font-size: var(--fs-body);
    font-weight: 600;
  }
  .mb-need span {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: var(--fs-meta);
    color: var(--red);
  }

  /* ── in progress ── */
  .mb-big {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-4);
  }
  .mb-card,
  .mb-shot {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    border-radius: var(--r-field);
    background: var(--tile-2);
    overflow: hidden;
  }
  .mb-pic {
    display: block;
    padding: 0;
    border: 0;
    background: var(--rule);
    cursor: zoom-in;
    aspect-ratio: 2 / 1;
  }
  .mb-pic img {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
    object-position: top;
  }
  .mb-cbody {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
  }
  .mb-chead {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  .mb-ctitle {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }
  .mb-ctitle a,
  .mb-shead a {
    font-size: var(--fs-row);
    font-weight: 600;
    color: var(--ink);
    text-decoration: none;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .mb-cproj,
  .mb-nproj {
    font-size: var(--fs-meta);
    font-weight: 500;
    color: var(--ink-3);
  }
  .mb-shead .mb-cproj {
    display: block;
  }
  .mb-nproj::after {
    content: ' ';
  }
  .mb-when {
    flex: none;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
  }
  .mb-when[data-ship] {
    color: var(--info);
  }
  .mb-problem {
    margin: 0;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--red);
  }

  .mb-track {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .mb-track li {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    font-size: var(--fs-caps);
    color: var(--ink-3);
  }
  .mb-track li::before {
    content: '';
    position: absolute;
    inset-block-start: 4px;
    inset-inline: 12px -2px;
    block-size: 2px;
    background: var(--rule);
  }
  .mb-track li:last-child::before {
    display: none;
  }
  .mb-track li[data-stage]::before {
    background: var(--st);
  }
  .mb-track li[data-now]::before {
    background: var(--rule);
  }
  .mb-step {
    position: relative;
    inline-size: 10px;
    block-size: 10px;
    border-radius: 50%;
    background: var(--rule-strong);
  }
  .mb-track li[data-stage] .mb-step {
    background: var(--st);
  }
  .mb-track li[data-now] .mb-step {
    box-shadow:
      0 0 0 2px var(--tile-2),
      0 0 0 4px var(--st);
  }
  .mb-track li[data-now] span {
    font-weight: 600;
    color: var(--ink);
  }
  .mb-track li[data-blocked] span {
    color: var(--red);
  }

  .mb-parts {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .mb-parts li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--sp-3);
    padding-block: var(--sp-2);
    border-block-start: 1px solid var(--rule);
    font-size: var(--fs-body);
  }
  .mb-parts a {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--ink);
    text-decoration: none;
  }
  .mb-pnote {
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }
  .mb-pproblem {
    grid-column: 2 / -1;
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--red);
  }
  .mb-more,
  .mb-nmore {
    font-size: var(--fs-meta);
    color: var(--ink-3);
    text-decoration: none;
  }

  .mb-small {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
    gap: var(--sp-3);
  }
  .mb-scard {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border-radius: var(--r-field);
    background: var(--tile-2);
    color: var(--ink);
    text-decoration: none;
  }
  .mb-stitle {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font-weight: 600;
  }
  .mb-sline {
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
  }
  .mb-scard[data-blocked] .mb-sline,
  .mb-sline[data-late],
  .mb-when[data-late] {
    color: var(--red);
  }

  /* ── next ── */
  .mb-next {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: var(--sp-5);
  }
  .mb-ncol,
  .mb-also {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }
  .mb-ncol h3,
  .mb-also h3 {
    margin: 0 0 var(--sp-2);
    font-size: var(--fs-meta);
    font-weight: 600;
    color: var(--ink-2);
  }
  .mb-nrow {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-block-size: 36px;
    border-block-start: 1px solid var(--rule);
    color: var(--ink);
    text-decoration: none;
    font-size: var(--fs-body);
  }
  @container mb (width < 720px) {
    .mb-big {
      grid-template-columns: minmax(0, 1fr);
    }
    .mb-next {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* ── shipped ── */
  .mb-shots {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: var(--sp-4);
  }
  .mb-shead {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
  }

  .mb-foot {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  /* ── a picture, full size ── */
  .mb-full {
    max-inline-size: min(96vw, 1600px);
    max-block-size: 94vh;
    padding: 0;
    border: 0;
    border-radius: var(--r-tile);
    background: var(--tile);
    color: var(--ink);
  }
  .mb-full::backdrop {
    background: var(--scrim);
  }
  .mb-full img {
    display: block;
    max-inline-size: 100%;
    max-block-size: calc(94vh - 52px);
    margin-inline: auto;
  }
  .mb-fhead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4);
    font-weight: 600;
  }
  .mb-close {
    display: grid;
    place-items: center;
    inline-size: 36px;
    block-size: 36px;
    padding: 0;
    border: 0;
    border-radius: var(--r-ctl);
    background: none;
    color: var(--ink-2);
    cursor: pointer;
  }
</style>

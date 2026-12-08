<!--
  A MONTH BOARD: `/p/<project>/month` for one project, `/p/projects/month` for every project, `?m=2026-11` for a month
  gone. The record works it out on the read (`kinds/month.ts`, `packages/record/src/methods/month-board.ts`) and this
  screen draws it (`$lib/month/MonthBoard.svelte`); nobody writes it and it is never kept as a page.

  ONE READ FOR THE BOARD, sent with the screen's first reads, and what needs the reader read as Work reads it.
-->
<script lang="ts">
  import { page } from '$app/state';
  import { titleOf } from '$lib/title.ts';
  import { spokenOf } from '$lib/record/row-href.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import { drew } from '$lib/ui/screen.svelte.ts';
  import Empty from '$lib/ui/Empty.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import PageHead from '$lib/ui/PageHead.svelte';
  import Waiting from '$lib/ui/Waiting.svelte';
  import MonthBoard from '$lib/month/MonthBoard.svelte';
  import { EVERY_PROJECT, boardPath } from '$lib/month/path.ts';
  import { ledeOf, monthMoved, monthSaid, projectPath } from '$lib/month/month.ts';
  import { readMonth, type MonthRead } from '$lib/month/read.ts';
  import { readNeeds, type MonthNeeds } from '$lib/month/needs.ts';
  import { at } from '$lib/at.ts';

  const W = {
    every: 'Every project',
    projects: 'Projects',
    failed: 'This month could not be read',
    held: 'This month is not shared with you',
    before: (m: string) => `Back to ${m}`,
    after: (m: string) => `On to ${m}`,
  } as const;

  const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;

  const slug = $derived(decodeURIComponent(page.params.slug ?? ''));
  const row = $derived(slug === EVERY_PROJECT ? null : spokenOf(slug));
  const about = $derived(row === null ? null : `${row.register}#${row.seq}`);
  const asked = $derived(((m) => (m !== null && MONTH.test(m) ? m : null))(page.url.searchParams.get('m')));

  let read = $state.raw<MonthRead | null>(null);
  let needs = $state.raw<MonthNeeds | null>(null);

  /* READ AGAIN WHEN THE RECORD MOVES, as every screen is: the board is the record's now, never a copy. */
  $effect(() => {
    const a = about;
    const m = asked;
    void live.version;
    let gone = false;
    void readMonth(a, m).then((r) => {
      if (!gone) read = r;
    });
    return () => {
      gone = true;
    };
  });

  const board = $derived(read !== null && 'board' in read ? read.board : null);

  /* WHAT NEEDS THE READER, ONLY ON THIS MONTH'S BOARD: a month gone has nothing left to answer. Read against the board's
     own day, so late and due today are said as the board says every other day. */
  $effect(() => {
    const b = board;
    const r = row;
    if (b === null || !b.current) {
      needs = null;
      return;
    }
    let gone = false;
    void readNeeds(r === null ? null : { register: r.register, seq: r.seq, spoken: `${r.register}#${r.seq}` }, b.today).then((got) => {
      if (!gone) needs = got;
    });
    return () => {
      gone = true;
    };
  });

  $effect(() => {
    if (board !== null) drew('ready');
  });

  const name = $derived(board?.about?.name ?? (row === null ? W.every : ''));
  const title = $derived(board ? `${name}, ${monthSaid(board.month, board.today)}` : name);
  const before = $derived(board ? monthMoved(board.month, -1) : null);
  const after = $derived(board && !board.current ? monthMoved(board.month, 1) : null);
  const afterPath = $derived(board && after !== null ? boardPath(about, after === board.today.slice(0, 7) ? null : after) : null);
</script>

<svelte:head><title>{titleOf(title || W.every)}</title></svelte:head>

{#snippet moves()}
  {#if board && before}
    <a class="mo-move tap" href={at(boardPath(about, before))} aria-label={W.before(monthSaid(before, board.today))} title={W.before(monthSaid(before, board.today))}><Icon name="back" size="m" /></a>
    {#if afterPath && after}
      <a class="mo-move tap" href={at(afterPath)} aria-label={W.after(monthSaid(after, board.today))} title={W.after(monthSaid(after, board.today))}><Icon name="chevron" size="m" /></a>
    {/if}
  {/if}
{/snippet}

<PageHead
  {title}
  kicker={row === null ? W.projects : (board?.about?.name ?? undefined)}
  back={row === null ? `/p/${EVERY_PROJECT}` : about ? projectPath(about) : undefined}
  sentence={board ? ledeOf(board) : ''}
  actions={board ? moves : undefined}
  beside
/>

<div class="mo">
  {#if read !== null && 'failed' in read}
    <Empty kind="error" heading title={W.failed} body={read.failed} />
  {:else if read !== null && 'held' in read}
    <Empty kind="error" heading title={W.held} />
  {:else if board === null}
    <Waiting />
  {:else}
    <MonthBoard {board} {needs} />
  {/if}
</div>

<style>
  .mo {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    padding: var(--page-head-gap) var(--gutter) var(--page-bottom);
  }
  .mo-move {
    display: grid;
    place-items: center;
    inline-size: var(--ctl-h);
    block-size: var(--ctl-h);
    border-radius: var(--r-ctl);
    color: var(--ink-2);
  }
</style>

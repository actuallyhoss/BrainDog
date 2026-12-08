<!--
  THIS MONTH, ON A PROJECT'S PAGE: its steps counted as one bar with their numbers, the next day it goes out and how many
  things wait on the reader, opening the whole board (`MonthBoard.svelte`, at the project's `/month`).

  READ WITH THE PAGE. The counts and the ship day come in the project's own read (`glance.ts`), and the number that needs
  the reader is the page's own Needs you and its Today, as the board's Needs you is, so this tile asks nothing of its own.
-->
<script lang="ts">
  import Tile from '../ui/Tile.svelte';
  import type { MonthGlance } from './glance.ts';
  import { STEPS } from './glance.ts';
  import { undatedSaid } from './words.ts';

  let { glance, href, needs = 0 }: { glance: MonthGlance; href: string; needs?: number } = $props();

  const WORD = { live: 'Live', check: 'To check', building: 'Building', planned: 'Planned' } as const;
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const daySaid = (day: string): string => {
    const wd = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
    return `${DAYS[wd]} ${Number(day.slice(8, 10))}`;
  };

  const shown = $derived(STEPS.filter((k) => glance.counts[k] > 0));
  const total = $derived(STEPS.reduce((s, k) => s + glance.counts[k], 0));
</script>

<Tile icon="calendar" title="This month" {href} hrefLabel="Board" class="mt">
  {#if total > 0}
    <div class="mt-bar" role="img" aria-label={shown.map((k) => `${glance.counts[k]} ${WORD[k]}`).join(', ')}>
      {#each shown as k (k)}<span data-stage={k} style:flex-grow={glance.counts[k]}></span>{/each}
    </div>
  {/if}
  <div class="mt-figs">
    {#each STEPS as k (k)}
      <span class="mt-fig" data-stage={k}><b class="num">{glance.counts[k]}</b><span><i></i><span class="mt-word">{WORD[k]}</span></span></span>
    {/each}
  </div>
  {#if glance.undated > 0}<p class="mt-undated">{undatedSaid(glance.undated)}</p>{/if}
  {#if glance.next !== null || needs > 0}
    <p class="mt-line">
      {#if glance.next !== null}<span>Next ship day <b>{daySaid(glance.next)}</b></span>{/if}
      {#if needs > 0}<span class="mt-needs">{needs === 1 ? '1 needs you' : `${needs} need you`}</span>{/if}
    </p>
  {/if}
</Tile>

<style>
  .mt-bar {
    display: flex;
    gap: 2px;
    block-size: 10px;
    border-radius: var(--r-xs);
    overflow: hidden;
  }
  .mt-bar > span {
    flex-basis: 0;
    min-inline-size: 4px;
    background: var(--st);
  }
  [data-stage='live'] {
    --st: var(--live);
  }
  [data-stage='check'] {
    --st: var(--warn);
  }
  [data-stage='building'] {
    --st: var(--cat-violet);
  }
  [data-stage='planned'] {
    --st: var(--ink-3);
  }
  .mt-figs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--sp-3);
  }
  .mt-fig {
    display: flex;
    flex-direction: column;
    gap: var(--sp-0);
    min-inline-size: 0;
  }
  .mt-fig b {
    font-size: var(--fs-figure);
    font-weight: 600;
    line-height: 1.1;
    color: var(--ink);
  }
  .mt-fig > span {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-inline-size: 0;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .mt-word {
    min-inline-size: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .mt-fig i {
    flex: none;
    inline-size: 8px;
    block-size: 8px;
    border-radius: 50%;
    background: var(--st);
  }
  .mt-undated {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }
  .mt-line {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-5);
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }
  .mt-line b {
    font-weight: 600;
    color: var(--info);
  }
  .mt-needs {
    font-weight: 600;
    color: var(--red);
  }
</style>

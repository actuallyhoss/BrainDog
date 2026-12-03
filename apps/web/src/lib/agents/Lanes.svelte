<!--
  TODAY'S LANES (the Agents board of 2 Dec): one line a session across the day, its working spans as bars, each message
  from him a tick, each time its context was summarised a ring, a handover an arrow; the hours under them and a key.
  A lane opens its conversation. Positions are `lanesOf` and `axisOf` in `board.ts`.
-->
<script lang="ts">
  import { at } from '$lib/at.ts';
  import type { LaneRow } from './board.ts';

  let { rows, axis }: { rows: LaneRow[]; axis: { at: number; label: string }[] } = $props();

  const words = {
    open: (name: string) => `Open the ${name} session`,
    working: 'working',
    message: 'a message from you',
    summarised: 'summarised',
    handover: 'handover',
  } as const;

  const pc = (x: number): string => `${(x * 100).toFixed(2)}%`;
</script>

<div class="lanes">
  <div class="lns">
    {#each rows as l (l.run)}
      <a class="ln" href={at(`/agents/${l.run}`)} aria-label={words.open(l.name)}>
        <span class="lnn" title={l.name}>{l.name}</span>
        <span class="lnt" aria-hidden="true">
          {#each l.bars as b, i (i)}<i class="bar" style="inset-inline-start:{pc(b.from)};inline-size:max(2px,{pc(b.width)})"></i>{/each}
          {#each l.sums as x, i (i)}<i class="sum" style="inset-inline-start:{pc(x)}"></i>{/each}
          {#each l.ticks as x, i (i)}<i class="tick" style="inset-inline-start:{pc(x)}"></i>{/each}
          {#each l.handovers as x, i (i)}<i class="rel" style="inset-inline-start:{pc(x)}"></i>{/each}
        </span>
      </a>
    {/each}
    <div class="ax" aria-hidden="true">
      <span class="lnn"></span>
      <span class="axt">{#each axis as a (a.label)}<span style="inset-inline-start:{pc(a.at)}">{a.label}</span>{/each}</span>
    </div>
  </div>
  <div class="key" aria-hidden="true">
    <span><i class="bar"></i>{words.working}</span>
    <span><i class="tick"></i>{words.message}</span>
    <span><i class="sum"></i>{words.summarised}</span>
    <span><i class="relk"></i>{words.handover}</span>
  </div>
</div>

<style>
  /* THE NAMES' COLUMN IS AS WIDE AS THE LONGEST NAME, up to two fifths of the chart, so two sessions of one project
     read whole ("Kiln (kiln-type)", "Kiln (kiln-site)") instead of both cut to "Kiln (kiln-…"; every lane and the hours
     share it. */
  .lns {
    display: grid;
    grid-template-columns: fit-content(40%) minmax(0, 1fr);
  }

  .ln {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    align-items: center;
    block-size: 24px;
    border-radius: var(--r-xs);
    color: inherit;
    text-decoration: none;
  }

  .ln:hover .lnn {
    color: var(--ink);
  }

  .lnn {
    font-size: var(--fs-cap);
    font-weight: var(--fw-medium);
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    padding-inline-end: 6px;
  }

  .lnt {
    position: relative;
    display: block;
    block-size: 24px;
  }

  .lnt::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    inset-block-start: 11.5px;
    block-size: 1px;
    background: var(--sep);
  }

  .bar {
    position: absolute;
    inset-block-start: 9px;
    block-size: 6px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--ink) 26%, transparent);
  }

  .tick {
    position: absolute;
    inset-block-start: 4px;
    inline-size: 1.5px;
    block-size: 16px;
    margin-inline-start: -0.75px;
    background: var(--ink);
    border-radius: 1px;
  }

  .sum {
    position: absolute;
    inset-block-start: 8px;
    inline-size: 8px;
    block-size: 8px;
    margin-inline-start: -4px;
    border-radius: var(--r-pill);
    background: var(--tile);
    border: 1.5px solid var(--warn);
  }

  .rel {
    position: absolute;
    inset-block-start: 2px;
    inline-size: 1.5px;
    block-size: 18px;
    margin-inline-start: -0.75px;
    background: var(--info);
  }

  .rel::after {
    content: '';
    position: absolute;
    inset-inline-start: -3.25px;
    inset-block-end: -3px;
    border: 4px solid transparent;
    border-block-start-color: var(--info);
    border-block-end: 0;
  }

  .ax {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
    margin-block-start: 2px;
  }

  .axt {
    position: relative;
    display: block;
    block-size: 16px;
  }

  .axt span {
    position: absolute;
    transform: translateX(-50%);
    font-size: var(--fs-caps);
    line-height: 16px;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin-block-start: 10px;
    font-size: var(--fs-cap);
    line-height: 16px;
    color: var(--ink-3);
  }

  .key span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .key i {
    position: static;
    margin: 0;
    flex: none;
  }

  .key .bar {
    inline-size: 14px;
  }

  .key .tick {
    block-size: 11px;
  }

  .relk {
    inline-size: 1.5px;
    block-size: 11px;
    background: var(--info);
  }

  /* A LANE IS A THUMB'S 44 TALL (13 §7), the hours and the marks on it drawn at the middle as before. */
  @media (width < 900px) {
    .ln {
      block-size: var(--tap);
    }
  }
</style>

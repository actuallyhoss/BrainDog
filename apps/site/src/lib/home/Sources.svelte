<!--
  Where the record's work comes from, over the desk in the hero (12 December): five kinds of writer, each a small
  labelled chip with its icon, and thin lines that run from each into one point on the desk's top edge, where the mark
  sits. No maker is named (the owner's rule: "the home page names no product"); the desk's bylines read the same
  `SOURCES`, so a chip and the card it wrote always agree.

  A DRAWING, NOT A CONTROL: nothing here is pressed. On a phone the chips wrap in centred rows and one line runs down
  to the mark. With scripting off it is all here.
-->
<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import Mark from '$lib/Mark.svelte';
  import { home } from '$lib/copy/home.ts';
  import { SOURCES } from '$lib/demo/maya.ts';

  /* Each chip's foot, as a share of the row's width, to the middle of the desk's edge. */
  const LINES = SOURCES.map((_, i) => {
    const x = ((i + 0.5) / SOURCES.length) * 1000;
    return `M${x} 0C${x} 30 500 24 500 56`;
  }).join('');
</script>

<div class="flow">
  <ul class="srcs" aria-label={home.hero.sources}>
    {#each SOURCES as s (s.id)}
      <li class="src">
        <span class="si"><Icon name={s.icon} /></span>
        <span class="st"><b>{s.name}</b>{#if s.say}<span>{s.say}</span>{/if}</span>
      </li>
    {/each}
  </ul>
  <svg class="lines desk-lines" viewBox="0 0 1000 56" preserveAspectRatio="none" aria-hidden="true"
    ><path d={LINES} vector-effect="non-scaling-stroke" /></svg
  >
  <svg class="lines phone-line" viewBox="0 0 10 40" preserveAspectRatio="none" aria-hidden="true"
    ><path d="M5 0V40" vector-effect="non-scaling-stroke" /></svg
  >
  <span class="node" aria-hidden="true"><Mark height={15} tone="inherit" /></span>
</div>

<style>
  /* THE FLOW SITS ON THE NIGHT, between the hero's buttons and the desk, and its point overlaps the desk's top edge. */
  .flow {
    position: relative;
    z-index: var(--z-site-lift);
    display: grid;
    justify-items: center;
    margin-block-end: -17px;
  }

  .srcs {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 12px;
    inline-size: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .src {
    display: flex;
    align-items: center;
    gap: 10px;
    min-inline-size: 0;
    min-block-size: 52px;
    padding: 8px 14px 8px 8px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--on-night) 6%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--on-night) 12%, transparent);
    color: var(--on-night);
  }

  .si {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--on-night) 10%, transparent);
    color: var(--on-night);
  }

  .si :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }

  .st {
    display: grid;
    min-inline-size: 0;
    line-height: 1.25;
  }

  .st b {
    overflow: hidden;
    font: 600 var(--t-site-14) / 1.25 var(--ui);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .st span {
    overflow: hidden;
    color: var(--on-night-2);
    font-size: var(--t-site-13);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lines {
    display: block;
    inline-size: 100%;
    block-size: 44px;
    overflow: visible;
  }

  .lines path {
    fill: none;
    stroke: color-mix(in srgb, var(--on-night) 28%, transparent);
    stroke-width: 1.25;
    stroke-dasharray: 3 4;
  }

  .phone-line {
    display: none;
  }

  /* THE POINT THEY MEET: the mark in red on a disc of the night, astride the desk's edge. */
  .node {
    display: grid;
    place-items: center;
    inline-size: 34px;
    block-size: 34px;
    border-radius: 50%;
    background: var(--night-2);
    box-shadow:
      0 0 0 1px color-mix(in srgb, var(--on-night) 16%, transparent),
      0 6px 16px -6px rgb(0 0 0 / 0.5);
    color: var(--red-fill);
  }

  /* BETWEEN A PHONE AND A DESK the second lines go, and each chip says its name alone. */
  @media (max-width: 1060px) {
    .st span {
      display: none;
    }

    .src {
      padding-inline-end: 10px;
    }
  }

  @media (max-width: 760px) {
    .srcs {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
    }

    .src {
      gap: 8px;
      min-block-size: 40px;
      padding: 4px 12px 4px 4px;
      border-radius: 999px;
    }

    .si {
      inline-size: 30px;
      block-size: 30px;
    }

    .desk-lines {
      display: none;
    }

    .phone-line {
      display: block;
      inline-size: 10px;
      block-size: 28px;
    }
  }
</style>

<!--
  "What lands where" on `/duet`: Claude Duet on the left and the agents and people you already work with on the right,
  each reading from and writing to BrainDog in the middle, and BrainDog asking you underneath. Drawn in HTML with two
  small arrow drawings, so every word is text a screen reader and a crawler read, in the order the diagram says it.

  ON A PHONE Duet and the others sit side by side over BrainDog, their arrows turn to run down and up, and you are at
  the foot. Words are `copy/duet.ts`'s `lands`.
-->
<script lang="ts">
  import AgentMark from '../AgentMark.svelte';
  import Icon from '../Icon.svelte';
  import Mark from '../Mark.svelte';
  import { duetPage } from '../copy/duet.ts';
  import { DUET } from '../demo/maya.ts';
  import type { IconName } from '../icons.ts';
  import DuetMark from './DuetMark.svelte';

  const w = duetPage.lands;
  const DUET_ICONS: IconName[] = ['clock', 'sun', 'repeat', 'mail'];
  const YOU_ICONS: IconName[] = ['inbox', 'undo', 'phone'];
</script>

{#snippet arrows(to: string, from: string, side: 'left' | 'right' | 'down')}
  <div class="arr" data-side={side}>
    <span class="t">{to}</span>
    <svg class="gh" viewBox="0 0 112 24" aria-hidden="true"><path d="M2 6H108M102.5 1.5 108 6l-5.5 4.5" /><path d="M110 18H4M9.5 13.5 4 18l5.5 4.5" /></svg>
    <svg class="gv" viewBox="0 0 24 56" aria-hidden="true"><path d="M6 2V52M1.5 46.5 6 52l4.5-5.5" /><path d="M18 54V4M13.5 9.5 18 4l4.5 5.5" /></svg>
    <span class="b">{from}</span>
  </div>
{/snippet}

<div class="lands" role="group" aria-label={w.label}>
  <div class="box duet">
    <p class="bh"><DuetMark size={22} /><b>{w.duet.name}</b></p>
    <ul>
      {#each w.duet.lines as line, i (line)}
        <li><Icon name={DUET_ICONS[i] ?? 'check'} />{line}</li>
      {/each}
    </ul>
  </div>

  <div class="a1">{@render arrows(w.arrows.duetIn, w.arrows.duetOut, 'left')}</div>

  <div class="box bd">
    <p class="bh"><span class="bdm"><Mark height={18} tone="inherit" /></span><b>BrainDog</b></p>
    <p class="parts">
      {#each w.braindog.parts as part, i (part)}
        {@const needs = i === w.braindog.parts.length - 1}
        <span class:needs>{part}{#if needs}<em class="num">{DUET.waiting}</em>{/if}</span>
      {/each}
    </p>
  </div>

  <div class="a2">{@render arrows(w.arrows.othersIn, w.arrows.othersOut, 'right')}</div>

  <div class="box others">
    <p class="bh stack" aria-hidden="true">
      <span><AgentMark id="claude" size={15} /></span><span><AgentMark id="chatgpt" size={15} /></span><span
        ><AgentMark id="cursor" size={15} /></span
      ><span><Icon name="users" /></span>
    </p>
    <p class="on"><b>{w.others.name}</b></p>
    <p class="sub">{w.others.say}</p>
  </div>

  <div class="a3">{@render arrows(w.arrows.ask, w.arrows.yes, 'down')}</div>

  <div class="box you">
    <p class="bh"><span class="youf"><Icon name="person" /></span><b>{w.you.name}</b></p>
    <ul class="row">
      {#each w.you.lines as line, i (line)}
        <li><Icon name={YOU_ICONS[i] ?? 'check'} />{line}</li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .lands {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 132px minmax(0, 1.15fr) 132px minmax(0, 1fr);
    grid-template-areas:
      'duet a1 bd a2 others'
      '. . a3 . .'
      '. you you you .';
    align-items: center;
    margin-block-start: var(--head-gap);
  }

  .duet {
    grid-area: duet;
  }

  .a1 {
    grid-area: a1;
  }

  .bd {
    grid-area: bd;
  }

  .a2 {
    grid-area: a2;
  }

  .others {
    grid-area: others;
  }

  .a3 {
    grid-area: a3;
  }

  .you {
    grid-area: you;
  }

  /* A BOX IS A TILE ON THE BAND: the band's white card, BrainDog's the night, so the middle is where the eye lands. */
  .box {
    align-self: stretch;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-inline-size: 0;
    padding: 20px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-tile);
    background: var(--band-yours-tile);
    box-shadow: var(--shadow-card);
    color: var(--ink);
    --duet-ground: var(--band-yours-tile);
  }

  .box p,
  .box ul {
    margin: 0;
  }

  .bh {
    display: flex;
    align-items: center;
    gap: 10px;
    font: 600 var(--t-site-17) / 1.2 var(--ui);
    letter-spacing: -0.01em;
  }

  ul {
    display: grid;
    gap: 8px;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--ink2);
    font-size: var(--t-site-14);
    line-height: 1.35;
  }

  li :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
    color: var(--muted);
  }

  .bd {
    justify-content: center;
    background: var(--night);
    border-color: var(--night-rule);
    box-shadow: 0 18px 40px -18px rgb(0 0 0 / 0.45);
    color: var(--on-night);
  }

  .bdm {
    color: var(--red-fill);
  }

  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .parts span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-block-size: 30px;
    padding: 0 12px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--on-night) 9%, transparent);
    color: var(--on-night);
    font: 500 var(--t-site-14) / 1 var(--ui);
  }

  .parts .needs {
    background: color-mix(in srgb, var(--red-fill) 22%, transparent);
  }

  .parts em {
    display: inline-grid;
    place-items: center;
    min-inline-size: 18px;
    block-size: 18px;
    padding-inline: 5px;
    border-radius: 999px;
    background: var(--red-fill);
    color: var(--on-red);
    font: 600 12px/1 var(--ui);
    font-style: normal;
  }

  .stack {
    display: flex;
    gap: 0;
  }

  .stack span {
    display: grid;
    place-items: center;
    inline-size: 30px;
    block-size: 30px;
    margin-inline-end: -6px;
    border-radius: 50%;
    background: var(--paper);
    box-shadow: 0 0 0 2px var(--band-yours-tile);
    color: var(--ink);
  }

  .stack span :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }

  .on b {
    font: 600 var(--t-site-17) / 1.3 var(--ui);
    letter-spacing: -0.01em;
  }

  .sub {
    color: var(--ink2);
    font-size: var(--t-site-14);
  }

  .youf {
    display: grid;
    place-items: center;
    inline-size: 28px;
    block-size: 28px;
    border-radius: 50%;
    background: var(--cat-violet-tint);
    color: var(--cat-violet);
  }

  .youf :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }

  .you ul.row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
  }

  /* THE ARROWS: two lines, one each way, with what travels on each said beside it. */
  .arr {
    display: grid;
    justify-items: center;
    gap: 6px;
    padding-inline: 6px;
    color: var(--muted);
  }

  .arr span {
    color: var(--ink2);
    font-size: var(--t-site-14);
    line-height: 1.25;
    text-align: center;
    text-wrap: balance;
  }

  .arr svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .gh {
    inline-size: 112px;
    block-size: 24px;
  }

  /* On the right the line that comes in points left, so the drawing turns about. */
  .arr[data-side='right'] .gh {
    scale: -1 1;
  }

  .gv {
    display: none;
    inline-size: 24px;
    block-size: 56px;
  }

  .arr[data-side='down'] {
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    column-gap: 12px;
    padding-block: 8px;
  }

  .arr[data-side='down'] .gh {
    display: none;
  }

  .arr[data-side='down'] .gv {
    display: block;
  }

  .arr[data-side='down'] .t {
    justify-self: end;
    text-align: end;
  }

  .arr[data-side='down'] .b {
    justify-self: start;
    text-align: start;
  }

  /* BETWEEN A TABLET AND A PHONE, AND ON A PHONE: Duet and the others side by side over BrainDog, every arrow running
     down and up. */
  @media (max-width: 1059px) {
    .lands {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-areas:
        'duet others'
        'a1 a2'
        'bd bd'
        'a3 a3'
        'you you';
      column-gap: 12px;
    }

    .arr {
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      column-gap: 10px;
      padding-block: 8px;
    }

    .arr .gh {
      display: none;
    }

    .arr .gv {
      display: block;
    }

    .arr .t {
      justify-self: end;
      text-align: end;
    }

    .arr .b {
      justify-self: start;
      text-align: start;
    }
  }

  @media (max-width: 760px) {
    .box {
      padding: 16px;
    }

    .bh,
    .on b {
      font-size: var(--t-site-16);
    }

    .arr {
      column-gap: 6px;
      padding-inline: 0;
    }

    .you ul.row {
      display: grid;
    }
  }
</style>

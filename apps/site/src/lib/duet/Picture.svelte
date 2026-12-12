<!--
  The picture beside `/duet`'s head, on Maya's made-up record: her Claude Duet's morning check, the question it wrote
  to BrainDog (it read her email, so it asks), and the coding session that read it before it started. Drawn in the app's
  light cards on the night, as the home page's desk is, and only a picture: nothing in it is pressed.
-->
<script lang="ts">
  import Icon from '../Icon.svelte';
  import Mark from '../Mark.svelte';
  import { duetPage } from '../copy/duet.ts';
  import { DUET, NEEDS } from '../demo/maya.ts';
  import DuetMark from './DuetMark.svelte';

  const w = duetPage.picture;
  const ask = NEEDS[0]!;
</script>

<figure class="pic" data-desk role="img" aria-label={w.label}>
  <div class="pc">
    <p class="ph"><DuetMark size={18} /><b>{duetPage.lands.duet.name}</b><span>{w.check(DUET.check.at)}</span></p>
    <p class="ps">{DUET.check.read}</p>
  </div>
  <p class="link"><i></i><span>{w.writes}</span></p>
  <div class="pc main">
    <p class="ph"><span class="bdm"><Mark height={16} tone="inherit" /></span><b>BrainDog</b><span class="need">{w.needs}</span></p>
    <p class="pq">{ask.ask}</p>
    <p class="pm">{w.asked}</p>
    <p class="pb"><span class="ink">{ask.yes}</span><span>{ask.no}</span></p>
  </div>
  <p class="link"><i></i><span>{w.reads}</span></p>
  <div class="pc row">
    <span class="pi"><Icon name="terminal" /></span>
    <p><b>{DUET.read.who}</b> <span>{w.read(DUET.read.at, DUET.read.what)}</span></p>
  </div>
</figure>

<style>
  .pic {
    display: grid;
    gap: 0;
    margin: 0;
    min-inline-size: 0;
  }

  .pc {
    padding: 16px 18px;
    border-radius: 16px;
    background: var(--desk-tile);
    box-shadow: var(--win-shadow);
    color: var(--ink);
    --duet-ground: var(--desk-tile);
  }

  .pc p {
    margin: 0;
  }

  .ph {
    display: flex;
    align-items: center;
    gap: 8px;
    font: 600 var(--t-site-15) / 1.2 var(--ui);
  }

  .ph span:last-child:not(.bdm) {
    margin-inline-start: auto;
    color: var(--desk-ink-3);
    font: 500 var(--t-site-13) / 1 var(--ui);
  }

  .ps {
    margin-block-start: 8px !important;
    color: var(--ink2);
    font-size: var(--t-site-14);
    line-height: 1.45;
  }

  .main {
    padding: 18px 20px 20px;
  }

  .bdm {
    color: var(--red-fill);
  }

  .ph .need {
    padding: 5px 10px;
    border-radius: 999px;
    background: var(--red-tint);
    color: var(--red) !important;
    font-weight: 600 !important;
  }

  .pq {
    margin-block-start: 12px !important;
    font: 600 var(--t-site-17) / 1.35 var(--ui);
    letter-spacing: -0.01em;
    text-wrap: pretty;
  }

  .pm {
    margin-block-start: 6px !important;
    color: var(--desk-ink-3);
    font-size: var(--t-site-13);
  }

  .pb {
    display: flex;
    gap: 8px;
    margin-block-start: 14px !important;
  }

  .pb span {
    display: inline-flex;
    align-items: center;
    block-size: 32px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--soft-fill);
    color: var(--ink);
    font: 500 13.5px/1 var(--ui);
  }

  .pb .ink {
    background: var(--ink);
    color: var(--page);
  }

  /* THE THREAD BETWEEN TWO CARDS: a short dashed line in the night's ink, and what travels down it. */
  .link {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    padding: 4px 0 4px 26px;
    color: var(--on-night-2);
    font-size: var(--t-site-13);
  }

  .link i {
    inline-size: 0;
    block-size: 26px;
    border-inline-start: 1.5px dashed color-mix(in srgb, var(--on-night) 35%, transparent);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .row p {
    font-size: var(--t-site-14);
    line-height: 1.4;
  }

  .row p span {
    color: var(--ink2);
  }

  /* Nothing under 14 at a phone's width. */
  @media (max-width: 760px) {
    .ph span:last-child:not(.bdm),
    .pm,
    .link {
      font-size: var(--t-site-14);
    }
  }

  .pi {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 30px;
    block-size: 30px;
    border-radius: 50%;
    background: var(--desk-tile-2);
    color: var(--ink);
  }

  .pi :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }
</style>

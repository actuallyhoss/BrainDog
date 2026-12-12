<!--
  The desk's Today, as the app's Today draws it: the greeting alone (DIRECTION §51), then a board of widgets on one
  twelve-column grid. Since 12 December it shows what came in from the five kinds of writer the hero's chips name, and
  never a maker's name: Needs you with one question in full (who asked, what it would do, and the two answers), the
  decision the chat assistant wrote down this week, and the Work widget with the coding agent's task just moved from
  Doing to To check. "Edit Today" and "Add widget" sit at the board's foot, as in the app.

  Answering the question moves it out with an Undo, the next one takes its place, and the count in the sidebar
  follows, because both read one store.

  With scripting off every word is still here; the answer buttons are drawn for a page whose script runs.
-->
<script lang="ts">
  import Icon from '../Icon.svelte';
  import { onMount } from 'svelte';
  import { BOARD, DECIDED, FOUNDER, NEEDS, PROJECTS, SOURCES, slotVars, sourceName, type BoardCard } from '../demo/maya.ts';
  import { needs } from './needs.svelte.ts';
  import { DESK } from './words.ts';

  const T = DESK.today;
  const byId = new Map(NEEDS.map((n) => [n.id, n]));
  const open = $derived(needs.open.map((id) => byId.get(id)!).filter(Boolean));
  const done = $derived(needs.done.map((id) => byId.get(id)!).filter(Boolean));
  const first = $derived(open[0]);
  const dp = PROJECTS[DECIDED.project];
  const iconOf = (id: BoardCard['by']) => SOURCES.find((s) => s.id === id)?.icon ?? 'agent';

  /* THE GREETING ALONE (§51), by the visitor's own clock once the page runs, as the app's `greetingOf` says it. */
  let greeting = $state(DESK.greet(9, FOUNDER.short));
  onMount(() => void (greeting = DESK.greet(new Date().getHours(), FOUNDER.short)));
</script>

{#snippet card(c: BoardCard, tag?: string)}
  {@const p = PROJECTS[c.project]}
  <div class="card" class:moved={tag !== undefined}>
    {#if tag}<p class="tag"><Icon name="arrow-right" />{tag}</p>{/if}
    <p class="ct">{c.title}</p>
    <p class="cp" style={slotVars(p.slot)}><span class="pm">{p.name.charAt(0)}</span>{p.name}</p>
    {#if c.proof}<p class="ok"><Icon name="check" />{c.proof}</p>{/if}
    <p class="meta">
      {#if c.live}<i class="dot" aria-hidden="true"></i>{:else}<Icon name={iconOf(c.by)} />{/if}{sourceName(c.by)} · {c.when}
    </p>
  </div>
{/snippet}

<h2 class="greet">{greeting}</h2>

<div class="board">
  <section class="t w7 needs-tile" aria-label={DESK.tabs.needs}>
    <p class="thd">
      <span class="well"><Icon name="inbox" /></span>{DESK.tabs.needs}
      {#if open.length}<span class="count num">{open.length}</span>{/if}
    </p>
    {#if first}
      {@const p = PROJECTS[first.project]}
      <div class="q">
        <p class="from"><b>{p.name}</b> · {first.by}</p>
        <p class="ask">{first.ask}</p>
        <p class="why">{first.why}</p>
        <div class="acts desk-js">
          <button type="button" class="dbtn ink" onclick={() => needs.answer(first.id, true)}>{first.yes}</button>
          <button type="button" class="dbtn" onclick={() => needs.answer(first.id, false)}>{first.no}</button>
        </div>
      </div>
      {#if open.length > 1}<p class="sub after">{T.after(open.length - 1)}</p>{/if}
    {/if}
    {#each done as n (n.id)}
      <div class="done">
        <Icon name="check" />
        <p>{n.done}</p>
        <button type="button" class="undo desk-js" onclick={() => needs.undo(n.id)}>{DESK.needs.undo}</button>
      </div>
    {/each}
    {#if open.length === 0 && done.length === 0}<p class="sub">{DESK.needs.empty}</p>{/if}
  </section>

  <section class="t w5 decided" aria-label={T.decided}>
    <p class="thd"><span class="well"><Icon name="flag" /></span>{T.decided}<span class="r">{T.week}</span></p>
    <div class="dec">
      <span class="pm l" style={slotVars(dp.slot)}>{dp.name.charAt(0)}</span>
      <div class="grow"><b>{DECIDED.title}</b><span>{DECIDED.sub}</span></div>
    </div>
    <p class="by"><Icon name={iconOf(DECIDED.by)} />{T.writtenBy(sourceName(DECIDED.by), DECIDED.when)}</p>
  </section>

  <section class="t w12 work" aria-label={T.work}>
    <p class="thd"><span class="well"><Icon name="work" /></span>{T.work}<span class="r">{T.toCheck(1)}</span></p>
    <div class="cols3">
      <div class="col hide-phone">
        <p class="ch">{T.cols.doing}<span class="num">1</span></p>
        {@render card(BOARD.doing)}
        <p class="ghost"><Icon name="arrow-right" />{T.movedOn(BOARD.left)}</p>
      </div>
      <div class="col check">
        <p class="ch">{T.cols.check}<span class="num">1</span></p>
        {@render card(BOARD.check, T.movedFrom)}
      </div>
      <div class="col hide-phone">
        <p class="ch">{T.cols.done}<span class="num">{BOARD.doneMore + 1}</span></p>
        {@render card(BOARD.done)}
        <p class="more">{T.doneMore(BOARD.doneMore)}</p>
      </div>
    </div>
  </section>
</div>

<!-- THE BOARD'S FOOT, as the app draws it: add a widget, and the press that turns the board into its editor. Drawn,
     not pressed: the editor is the app's. -->
<p class="bfoot" aria-hidden="true">
  <span class="bbtn"><Icon name="plus" />{DESK.board.add}</span>
  <span class="bbtn"><Icon name="board" />{DESK.board.edit}</span>
</p>

<style>
  /* THE GREETING sits under the page's title, 20/600 as the app draws it now (3 Nov). */
  .greet {
    margin: 6px 2px 16px;
    font: 600 20px/1.2 var(--head);
    letter-spacing: -0.015em;
  }

  /* THE BOARD: one twelve-column grid, each widget at its own width as the app's packer lays them (`lib/board/pack.ts`). */
  .board {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 14px;
    align-items: stretch;
  }

  .w5 {
    grid-column: span 5;
  }

  .w7 {
    grid-column: span 7;
  }

  .w12 {
    grid-column: span 12;
  }

  .count {
    /* THE COUNT IN A CARD'S HEAD is the red figure beside the name, as the app's heads draw it. */
    color: var(--red);
    font: 500 14px/20px var(--ui);
  }

  /* ONE QUESTION AS NEEDS YOU ASKS IT: where it is and who asked, the question, what would happen, and the answers. */
  .q {
    display: grid;
    gap: 4px;
  }

  .q p {
    margin: 0;
  }

  .from {
    color: var(--muted);
    font-size: var(--t-site-13);
  }

  .from b {
    color: var(--ink2);
    font-weight: 600;
  }

  .ask {
    color: var(--ink);
    font: 600 16px/1.35 var(--ui);
    letter-spacing: -0.01em;
    text-wrap: pretty;
  }

  .why {
    color: var(--ink2);
    font-size: var(--t-site-13);
    line-height: 1.45;
    text-wrap: pretty;
  }

  .acts {
    display: flex;
    gap: 8px;
    margin-block-start: 10px;
  }

  .after {
    margin: 12px 0 0;
  }

  .done {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 0 0;
    color: var(--ink2);
    font-size: var(--t-site-13);
    animation: land 200ms ease-out both;
  }

  .done :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
    color: var(--good);
  }

  .done p {
    flex: 1;
    margin: 0;
  }

  @keyframes land {
    from {
      translate: 0 -6px;
    }
    to {
      translate: 0 0;
    }
  }

  /* THE DECISION: the project's letter, what was decided and with whom, and who wrote it down, at the tile's foot. */
  .decided {
    display: flex;
    flex-direction: column;
  }

  .dec {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .dec b {
    font-size: var(--t-site-15);
    line-height: 1.35;
  }

  .dec .grow span {
    margin-block-start: 2px;
  }

  .by {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: auto 0 0;
    padding-block-start: 14px;
    color: var(--muted);
    font-size: var(--t-site-13);
  }

  .by :global(.icon),
  .meta :global(.icon),
  .ok :global(.icon),
  .tag :global(.icon),
  .ghost :global(.icon) {
    inline-size: 14px;
    block-size: 14px;
  }

  /* A PROJECT'S LETTER IN ITS SLOT, as the sidebar draws it: 18 in a card, 28 beside a decision. */
  .pm {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    border-radius: 6px;
    background: var(--ph-tint);
    color: var(--ph);
    font: 600 11px/1 var(--ui);
  }

  .pm.l {
    inline-size: 28px;
    block-size: 28px;
    border-radius: 9px;
    font-size: 13px;
  }

  /* THE WORK WIDGET: three of the board's columns on the tile's second fill, To check lit where the card has moved. */
  .cols3 {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }

  .col {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-inline-size: 0;
    padding: 10px;
    border-radius: 12px;
    background: var(--soft);
  }

  .col.check {
    background: var(--red-tint);
    box-shadow: inset 0 0 0 1px var(--red-rule, var(--red-tint-2));
  }

  .ch {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 2px 4px 2px;
    color: var(--ink);
    font: 600 13px/1.2 var(--ui);
  }

  .ch .num {
    color: var(--muted);
    font-weight: 500;
  }

  .card {
    display: grid;
    gap: 6px;
    padding: 12px;
    border-radius: 10px;
    background: var(--tile);
    box-shadow: var(--shadow-card);
  }

  .card p {
    margin: 0;
  }

  .card.moved {
    box-shadow:
      0 0 0 1.5px var(--red-fill),
      var(--shadow-card);
  }

  .tag {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--red);
    font: 600 12px/1.2 var(--ui);
  }

  .ct {
    color: var(--ink);
    font: 600 14px/1.35 var(--ui);
  }

  .cp {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: var(--t-site-13);
  }

  .ok {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--good);
    font: 500 12.5px/1.2 var(--ui);
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 6px;
    padding-block-start: 6px;
    border-block-start: 1px solid var(--sep);
    color: var(--muted);
    font-size: var(--t-site-13);
  }

  .dot {
    flex: none;
    inline-size: 7px;
    block-size: 7px;
    border-radius: 50%;
    background: var(--live);
  }

  .ghost {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    padding: 9px 10px;
    border: 1px dashed var(--rule-strong, var(--rule));
    border-radius: 10px;
    color: var(--muted);
    font-size: var(--t-site-13);
  }

  .more {
    margin: 0 4px;
    color: var(--muted);
    font-size: var(--t-site-13);
  }

  /* THE BOARD'S FOOT: "Add widget" and "Edit Today", quiet buttons at its end. */
  .bfoot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin: 12px 0 0;
  }

  .bbtn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    block-size: 32px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--g-fill);
    box-shadow: inset 0 0 0 0.5px var(--g-line);
    color: var(--ink);
    font: 500 13.5px/1 var(--ui);
  }

  .bbtn :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }

  @media (max-width: 1060px) {
    .w5,
    .w7 {
      grid-column: span 6;
    }
  }

  /* THE PHONE: the question, then the moved card alone, then the decision; the frame clips what is under them. */
  @media (max-width: 760px) {
    .greet {
      font-size: var(--t-site-22);
    }

    .board > * {
      grid-column: 1 / -1;
    }

    .work {
      order: 1;
    }

    .decided {
      order: 2;
    }

    .cols3 {
      grid-template-columns: minmax(0, 1fr);
    }

    .ask {
      font-size: 15px;
    }

    .bfoot {
      justify-content: center;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .done {
      animation: none;
    }
  }
</style>

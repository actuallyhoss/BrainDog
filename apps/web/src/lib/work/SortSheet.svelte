<!--
  The morning sort: every task past its day in one sheet, each with the new day offered for it, and one press to accept
  them all.

  EACH ROW SAYS THE TASK, ITS PROJECT, THE DAY IT WAS DUE AND WHY THIS DAY IS OFFERED ("8 days late", "An agent has it").
  Its fate is a button at the end that steps through Today, This week, Later and Drop; a fate the reader changed says so.
  Nothing is written until Accept: then Work writes one change a task and offers one Undo for all of them (`whose.ts`
  `movesOf`). Nothing is ever dropped unless the reader picks Drop.
-->
<script lang="ts">
  import type { Identity } from '$lib/record/api.ts';
  import Button from '$lib/ui/Button.svelte';
  import Panel from '$lib/ui/Panel.svelte';
  import type { Shape } from './board.ts';
  import Proj from './Proj.svelte';
  import { fatesOf, type Fate, type Proposal } from './whose.ts';
  import { dateSaid, shortOf } from './view.ts';

  let {
    open,
    proposals,
    shape,
    today,
    projectOf,
    onaccept,
    onclose,
  }: {
    open: boolean;
    proposals: readonly Proposal[];
    shape: Shape;
    today: string;
    projectOf: (p: Proposal) => { name: string; identity: Identity | null } | null;
    onaccept: (chosen: { task: Proposal['task']; fate: Fate }[]) => void;
    onclose: () => void;
  } = $props();

  const WORD: Record<Fate, string> = { today: 'Today', week: 'This week', later: 'Later', drop: 'Drop' };

  /* THE READER'S OWN CHOICES, by task. Kept while the sheet is open; a sheet opened again starts from the offers. */
  let chosen = $state<Record<number, Fate>>({});
  $effect(() => {
    if (!open) chosen = {};
  });

  const fateOf = (p: Proposal): Fate => chosen[p.task.seq] ?? p.fate;
  /* DROP ONLY WHERE THE LIST HAS A STATE FOR IT: on a list closed only as Done, a drop counted as work done. */
  const fates = $derived(fatesOf(shape));
  const step = (p: Proposal) => {
    const at = fates.indexOf(fateOf(p));
    chosen[p.task.seq] = fates[(at + 1) % fates.length]!;
  };

  function accept() {
    onaccept(proposals.map((p) => ({ task: p.task, fate: fateOf(p) })));
  }
</script>

<Panel open={open && proposals.length > 0} title={`Past their date, ${proposals.length}`} {onclose}>
  <div class="sheet">
    <p class="quiet">Each one has a new day offered for it. Change any, then accept. Nothing changes until you do.</p>
    <ul class="rows">
      {#each proposals as p (p.task.seq)}
        {@const project = projectOf(p)}
        {@const fate = fateOf(p)}
        <li class="row">
          <span class="main">
            <span class="rt">{shortOf(String(p.task.fields[shape.title] ?? '')).short}</span>
            <span class="rs">
              {#if project}<Proj name={project.name} identity={project.identity} /><span class="sep" aria-hidden="true">{' · '}</span>{/if}
              <span>was due {dateSaid(p.was, today)}</span>
            </span>
            <span class="why">{chosen[p.task.seq] ? 'Changed by you' : p.why}</span>
          </span>
          <button type="button" class="fate" data-fate={fate} aria-label={`${WORD[fate]}. Press to change.`} onclick={() => step(p)}>{WORD[fate]}</button>
        </li>
      {/each}
    </ul>
    <div class="foot">
      <Button weight="primary" onclick={accept}>Accept all {proposals.length}</Button>
      <span class="quiet">Undo stays available.</span>
    </div>
  </div>
</Panel>

<style>
  .sheet {
    display: flex;
    flex-direction: column;
    min-block-size: 100%;
  }

  .quiet {
    margin: 0 0 6px;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .rows {
    flex: 1;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding-block: 10px;
    border-block-start: 1px solid var(--sep);
  }

  .main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-inline-size: 0;
  }

  .rt {
    font-size: var(--fs-ctl);
    font-weight: 500;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .rs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 6px;
    margin-block-start: 2px;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .why {
    margin-block-start: 3px;
    font-size: var(--fs-meta);
    color: var(--ink-2);
  }

  .fate {
    flex: none;
    block-size: 26px;
    margin-block-start: 1px;
    padding: 0 10px;
    border: 1px solid var(--sep);
    border-radius: var(--r-pill);
    background: var(--tile);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-meta);
    font-weight: 500;
    cursor: pointer;
  }

  .fate[data-fate='today'] {
    color: var(--info);
  }

  .fate[data-fate='drop'] {
    color: var(--ink-3);
  }

  .fate:hover {
    background: var(--row-wash);
  }


  .sep {
    color: var(--ink-3);
  }

  /* ACCEPT STAYS AT THE SHEET'S FOOT while the rows scroll under it. It sticks to the scrolling box's edge and not
     inside its padding (`inset-block-end` the padding's negative), so no row shows below it. */
  .foot {
    position: sticky;
    inset-block-end: calc(-1 * var(--tile-pad));
    z-index: var(--z-raise);
    display: flex;
    align-items: center;
    gap: 12px;
    margin-block-start: auto;
    padding-block: 14px var(--tile-pad);
    border-block-start: 1px solid var(--sep);
    background: var(--tile);
  }

  .foot .quiet {
    margin: 0;
  }
</style>

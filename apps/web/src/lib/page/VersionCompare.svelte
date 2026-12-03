<!--
  TWO VERSIONS OF A PLAN SIDE BY SIDE, block by block: pick any two of the versions the record keeps, and each block
  is drawn as the page draws it, the older on the left and the newer on the right, paired by what each block is called
  (`@braindog/kernel/page-pairs`). A block one version does not have says so on its side. Blocks the two say the same
  fold away behind "Only what changed", which is on by default.

  AN OLDER VERSION IS DRAWN WITH WHAT THE RECORD ANSWERS TODAY for the questions and figures it names (`asOfToday`), so
  the two sides differ only where the plan's words did. On a phone the two sides stack, the older first.
-->
<script lang="ts">
  import { Block } from 'braindog-render/svelte';
  import { RECAP_DRAWERS } from './kinds/recap.ts';
  import Icon from '$lib/ui/Icon.svelte';
  import { COMPARE_WORDS as W, asOfToday, compareRows, stillHost, type PlanVersion } from './plan.ts';
  import type { RenderOptions } from 'braindog-render';

  type Raw = Readonly<Record<string, unknown>>;

  let {
    versions,
    live,
    opts,
    when,
    from: first,
    onclose,
  }: { versions: readonly PlanVersion[]; live: readonly Raw[]; opts: RenderOptions; when: (iso: string) => string; from?: number | null; onclose: () => void } = $props();

  const newest = $derived(versions.find((v) => v.live) ?? versions[0] ?? null);
  let picked = $state<{ a: number | null; b: number | null }>({ a: null, b: null });
  const b = $derived(picked.b ?? newest?.version ?? null);
  const a = $derived(picked.a ?? first ?? versions.find((v) => v.version !== b)?.version ?? null);
  const left = $derived(versions.find((v) => v.version === a) ?? null);
  const right = $derived(versions.find((v) => v.version === b) ?? null);
  let changedOnly = $state(true);
  /* NOTHING IS ANSWERED FROM HERE: the two sides are what each version said, so no button acts. What the host draws
     stays (`stillHost`): the pictures, and the links to a task and to Work. */
  const still: RenderOptions = $derived(stillHost(opts));

  const rows = $derived(left && right ? compareRows(left.blocks, right.blocks) : []);
  const shown = $derived(changedOnly ? rows.filter((r) => !r.same) : rows);

  /** One side's block, as the page draws it, or nothing where the drawer has none (a section, a drawn frame). */
  function segmentsOf(block: Raw): ReturnType<(typeof RECAP_DRAWERS)[string]['draw']>['segments'] {
    const drawer = RECAP_DRAWERS[String(block.kind)];
    if (!drawer) return [];
    return drawer.draw(asOfToday(block, live) as never, { nothing: () => null } as never).segments;
  }
</script>

{#snippet side(block: Raw | null, tag: string)}<div class="pg-vcol">
    <p class="pg-vtag">{tag}</p>
    {#if block === null}<div class="pg-vnone">{W.none}</div>
    {:else if block.kind === 'section'}<div class="pg-h"><div class="pg-hr"><h2>{String(block.heading ?? '')}</h2></div>{#if typeof block.body === 'string'}<p>{block.body}</p>{/if}</div>
    {:else}{@const segs = segmentsOf(block)}{#if segs.length}{#each segs as s, j (j)}{#if s.type === 'block'}<Block block={s} opts={still} />{/if}{/each}{:else}<div class="pg-vnone">{String(block.kind)}</div>{/if}{/if}
  </div>{/snippet}

<section class="pg-vc" aria-labelledby="pg-vc-h">
  <div class="pg-h"><div class="pg-hr"><h2 id="pg-vc-h">{W.title}</h2></div></div>
  <div class="pg-vch">
    <label
      >{W.from}<select value={a} onchange={(e) => (picked = { ...picked, a: Number(e.currentTarget.value) })}
        >{#each versions as v (v.version)}<option value={v.version}>{W.version(v, when(v.at))}</option>{/each}</select
      ></label
    >
    <label
      >{W.to}<select value={b} onchange={(e) => (picked = { ...picked, b: Number(e.currentTarget.value) })}
        >{#each versions as v (v.version)}<option value={v.version}>{W.version(v, when(v.at))}</option>{/each}</select
      ></label
    >
    <div class="pg-seg" role="group" aria-label={W.which}
      ><button type="button" aria-pressed={changedOnly} onclick={() => (changedOnly = true)}>{W.onlyChanged}</button><button
        type="button"
        aria-pressed={!changedOnly}
        onclick={() => (changedOnly = false)}>{W.every}</button
      ></div
    >
    <button type="button" class="pg-cap pg-vx" onclick={onclose}><Icon name="close" size="s" />{W.close}</button>
  </div>
  {#if left && right}
    {#if shown.length === 0}<p class="pg-none">{W.identical}</p>{/if}
    {#each shown as r (r.id)}
      <div class="pg-vrow" data-same={r.same ? '' : undefined}>
        {@render side(r.before, W.tag(left))}
        {@render side(r.after, W.tag(right))}
      </div>
    {/each}
  {/if}
</section>

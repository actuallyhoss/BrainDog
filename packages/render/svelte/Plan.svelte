<!--
  `decisions`, `stages`, `costs`, `risks`, `leftout`, `unknowns`, `carried`: the kinds only a plan is written in, drawn
  from the one plan in `src/plan.ts` to the tree `planHTML` writes, in the recap's frame and words (`Recap.svelte`
  hands them here). The agent sent data; every bar, fold and control here is BrainDog's
  (`packages/skin/kinds/plan.css`).
-->
<script lang="ts">
  import { inline } from '../src/inline.ts';
  import type { Block } from '../src/parse.ts';
  import type { RenderOptions } from '../src/html.ts';
  import { anchorOf, recapOf } from '../src/recap.ts';
  import { PLAN_GLYPHS, PLAN_WORDS, costsPlan, leftoutPlan, risksPlan, unknownsPlan, type CostRow, type Line, type Risk, type Unknown } from '../src/plan.ts';
  import Text from './Text.svelte';
  import Glyph from './recap/Glyph.svelte';
  import Head from './recap/Head.svelte';
  import Fold from './recap/Fold.svelte';
  import Decisions from './plan/Decisions.svelte';
  import Stages from './plan/Stages.svelte';
  import Carried from './plan/Carried.svelte';

  let { block, opts = {} }: { block: Block; opts?: RenderOptions } = $props();

  const r = $derived(recapOf(block));
  const id = $derived(r ? (anchorOf(r) ?? undefined) : undefined);
</script>

{#snippet cost(c: CostRow)}<div class="pg-cr" data-was={c.was ? '' : undefined}
    ><div class="pg-crk"><b>{c.label}</b>{#if c.sub}<span>{c.sub}</span>{/if}</div><span class="pg-rng" aria-hidden="true"
      ><i style="width:{c.low}"></i><i data-hi="" style="left:{c.low};width:{c.width}"></i></span
    ><div class="pg-crv">{c.value}</div>{#if c.line}<p><Text nodes={inline(c.line, opts)} {opts} /></p>{/if}</div
  >{/snippet}

{#snippet risk(x: Risk)}<div class="pg-rr"
    ><span class="k">{x.text}</span><span><em>{PLAN_WORDS.firstSign}</em><Text nodes={inline(x.sign, opts)} {opts} /></span><span
      ><em>{PLAN_WORDS.then}</em><Text nodes={inline(x.then, opts)} {opts} /></span
    ></div
  >{/snippet}

{#snippet lines(cls: string, glyph: string, rows: readonly (Line & Partial<Pick<Unknown, 'meta' | 'tone'>>)[])}<section class="pg-tile {cls}"
    ><ul>
      {#each rows as l}<li
          ><Glyph name={glyph} {opts} /><span class="t"><b>{l.text}</b>{#if l.why}<span><Text nodes={inline(l.why, opts)} {opts} /></span>{/if}</span>{#if l.meta}<span
              class="pg-lom"
              data-tone={l.tone ?? undefined}>{l.meta}</span
            >{/if}</li
        >{/each}
    </ul></section
  >{/snippet}

{#if r}
  {#if block.kind === 'decisions'}<Decisions {r} {id} {opts} />{:else if block.kind === 'stages'}<Stages {r} {id} {opts} />{:else if block.kind === 'carried'}<Carried
      {r}
      {id}
      {opts}
    />{:else if block.kind === 'costs'}{@const p = costsPlan(r, opts)}<div class="pg-b" {id}
      >{#if p.head}<Head head={p.head} {opts} />{/if}<section class="pg-tile pg-cost"
        ><p class="pg-cth"><Glyph name={PLAN_GLYPHS.cost} {opts} /><span>{p.scale}</span></p>{#each p.rows as c}{@render cost(c)}{/each}{#if p.whole}<div class="pg-tot"
            ><p class="pg-toth"><b>{p.whole.title}</b><span class="n">{p.whole.scale}</span></p>{#each p.whole.rows as c}{@render cost(c)}{/each}</div
          >{/if}<p class="pg-leg2"><span><i></i>{PLAN_WORDS.atLeast}</span><span><i data-hi=""></i>{PLAN_WORDS.upTo}</span></p></section
      ></div
    >{:else if block.kind === 'risks'}{@const p = risksPlan(r)}<div class="pg-b" {id}
      >{#if p.head}<Head head={p.head} {opts} />{/if}<section class="pg-tile pg-risk"
        ><div class="pg-rr" data-hd="">{#each PLAN_WORDS.riskCols as c}<span>{c}</span>{/each}</div
        >{#each p.shown as x}{@render risk(x)}{/each}{#if p.rest.length}<Fold label={p.more} {opts}>{#each p.rest as x}{@render risk(x)}{/each}</Fold>{/if}</section
      ></div
    >{:else if block.kind === 'leftout'}{@const p = leftoutPlan(r)}<div class="pg-b" {id}
      >{#if p.head}<Head head={p.head} {opts} />{/if}{@render lines('pg-lo', PLAN_GLYPHS.left, p.rows)}</div
    >{:else if block.kind === 'unknowns'}{@const p = unknownsPlan(r, opts)}<div class="pg-b" {id}
      >{#if p.head}<Head head={p.head} {opts} />{/if}{@render lines('pg-lo pg-unk', PLAN_GLYPHS.open, p.rows)}</div
    >{/if}
{/if}

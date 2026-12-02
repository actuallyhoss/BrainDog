<!--
  What carried over from the plan before, as `carriedHTML` in `src/plan.ts` writes it: one switch for what happened
  (changed, moved, dropped, new, kept) with how many, then before and now side by side for the one chosen, and what
  stayed the same under it. Every group is drawn and the others hidden, so the page prints whole.
-->
<script lang="ts">
  import { inline } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import type { Raw } from '../../src/recap.ts';
  import { PLAN_GLYPHS, PLAN_WORDS, carriedPlan } from '../../src/plan.ts';
  import Text from '../Text.svelte';
  import Glyph from '../recap/Glyph.svelte';
  import Head from '../recap/Head.svelte';

  let { r, id, opts = {} }: { r: Raw; id?: string | undefined; opts?: RenderOptions } = $props();

  const p = $derived(carriedPlan(r));
  let chosen = $state<string | null>(null);
  const how = $derived(chosen ?? p.groups[0]?.how ?? null);
</script>

{#if p.groups.length}<div class="pg-b" {id}
    >{#if p.head}<Head head={p.head} {opts} />{/if}<section class="pg-tile pg-carry"
      ><div class="pg-seg pg-who" role="group" aria-label={PLAN_WORDS.carriedWhich}
        >{#each p.groups as g}<button type="button" aria-pressed={g.how === how} onclick={() => (chosen = g.how)}>{g.word}<span class="n">{g.rows.length}</span></button>{/each}</div
      ><div class="pg-cv" data-hd=""><span>{PLAN_WORDS.carriedCols[0]}</span><span>{PLAN_WORDS.carriedCols[1]}</span></div
      >{#each p.groups as g}<div class="pg-cvg" data-how={g.how} hidden={g.how !== how}
          >{#each g.rows as c}<div class="pg-cv"
              ><span class="was">{#if c.was}<Text nodes={inline(c.was, opts)} {opts} />{/if}</span><span class="now"
                ><span class="pg-kw" data-tone={g.tone ?? undefined}>{g.word}</span>{#if c.now}<Text nodes={inline(c.now, opts)} {opts} />{/if}</span
              >{#if c.href}<a class="pg-go" href={c.href} aria-label={PLAN_WORDS.seeIt}><Glyph name={PLAN_GLYPHS.jump} {opts} bare /></a>{/if}</div
            >{/each}</div
        >{/each}{#if p.also.length}<div class="pg-also">
          <p>{PLAN_WORDS.also}</p>
          <ul>
            {#each p.also as a}<li><Text nodes={inline(a, opts)} {opts} /></li>{/each}
          </ul>
        </div>{/if}</section
    ></div
  >{/if}

<!--
  One area that shipped, as `shippedHTML` in `src/recap.ts` writes it: its number, name, state and since when; where
  it is live and the changes behind it; what it is and what changed, the rest folded; its chart; its proof, beside the
  words where the agent asked and there is a pair to compare, else under them; what was checked and what was not, said
  plainly; and the asks it leaves the reader.
-->
<script lang="ts">
  import { inline } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import { RECAP_GLYPHS, RECAP_WORDS, type ShippedPlan } from '../../src/recap.ts';
  import Text from '../Text.svelte';
  import Glyph from './Glyph.svelte';
  import Fold from './Fold.svelte';
  import Shots from './Shots.svelte';
  import Compare from './Compare.svelte';
  import Ask from './Ask.svelte';

  let { plan, opts = {} }: { plan: ShippedPlan; opts?: RenderOptions } = $props();
</script>

{#snippet lines(items: readonly string[])}<ul class="pg-lines">{#each items as l}<li><Text nodes={inline(l, opts)} {opts} /></li>{/each}</ul>{/snippet}

{#snippet words()}<div class="pg-atext"
    >{#if plan.what}<p class="pg-what"><Text nodes={inline(plan.what, opts)} {opts} /></p>{/if}{#if plan.shown.length}{@render lines(plan.shown)}{/if}{#if plan.rest.length}<Fold
        label={plan.more}
        {opts}>{@render lines(plan.rest)}</Fold
      >{/if}{#if plan.chart}{@const c = plan.chart}<div class="pg-chart"
        >{#if c.bars.length}{#if c.heading}<p class="pg-cht">{c.heading}</p>{/if}{#each c.bars as b}<div class="pg-hb"
              ><span class="k">{b.label}</span><span class="pg-bar" data-big=""><i style="--w:{b.width}" data-tone={b.tone}></i></span><span class="v"><b>{b.value}</b>{b.note ? ` ${b.note}` : ''}</span></div
            >{/each}{/if}{#if c.split}{#if c.split.heading}<p class="pg-cht" data-sub="">{c.split.heading}</p>{/if}<div class="pg-stack" aria-hidden="true"
            >{#each c.split.parts as p}<i style="--g:{p.grow}" data-slot={p.slot}></i>{/each}</div
          ><p class="pg-leg">{#each c.split.parts as p}<span><i data-slot={p.slot}></i>{p.label} <b>{p.value}</b></span>{/each}</p>{/if}{#if c.source}<p class="pg-chn">{c.source}</p>{/if}</div
      >{/if}</div
  >{/snippet}

{#snippet below()}{#if plan.shots}<Shots plan={plan.shots} {opts} />{/if}{/snippet}

<article class="pg-tile pg-area" id={plan.anchor ?? undefined}
  ><header class="pg-ah"
    >{#if plan.n !== null}<span class="pg-n">{plan.n}</span>{/if}<div class="pg-aht"
      ><h3>{plan.title}</h3>{#if plan.status || plan.since}<p class="pg-am"
          >{#if plan.status}<span class="pg-hw" data-tone={plan.status.tone}><i></i>{plan.status.word}</span>{/if}{#if plan.since}<span>{plan.since}</span>{/if}</p
        >{/if}</div
    ></header
  >{#if plan.at || plan.refs.length}<p class="pg-refs"
      >{#if plan.at}<span
          ><Glyph name={RECAP_GLYPHS.live} {opts} />{#if plan.at.href}<a href={plan.at.href} rel="noreferrer">{plan.at.text}</a>{:else}{plan.at.text}{/if}</span
        >{/if}{#if plan.refs.length}<span
          ><Glyph name={RECAP_GLYPHS.refs} {opts} />{#each plan.refs as x, i}{#if i > 0},{' '}{/if}{#if x.href}<a href={x.href} rel="noreferrer">{x.label}</a>{:else}{x.label}{/if}{/each}</span
        >{/if}</p
    >{/if}{#if plan.side}<div class="pg-acols">{@render words()}<div class="pg-aside">{#if plan.compare}<Compare plan={plan.compare} {opts} />{/if}</div></div
    >{#if plan.shots}<div class="pg-proof">{@render below()}</div>{/if}{:else}{@render words()}{#if plan.compare || plan.shots}<div class="pg-proof"
        >{#if plan.compare}<Compare plan={plan.compare} {opts} />{/if}{@render below()}</div
      >{/if}{/if}{#if plan.checks.length}<ul class="pg-checks"
      >{#each plan.checks as c}<li class="pg-ck" data-no={c.ok ? undefined : ''}
          ><Glyph name={c.ok ? RECAP_GLYPHS.ok : RECAP_GLYPHS.wait} {opts} /><span
            >{#if !c.ok}<b>{RECAP_WORDS.uncheckedLead}</b>{' '}{/if}<Text nodes={inline(c.text, opts)} {opts} />{#if c.href}{' '}<a href={c.href}>{RECAP_WORDS.openInWork}</a>{/if}</span
          ></li
        >{/each}</ul
    >{/if}{#if plan.asks.length}<div class="pg-aasks"
      ><p class="pg-aasksh"><Glyph name={RECAP_GLYPHS.hand} {opts} />{RECAP_WORDS.yours}</p>{#each plan.asks as a}<Ask ask={a} {opts} />{/each}</div
    >{/if}</article
>

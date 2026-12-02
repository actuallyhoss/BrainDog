<!--
  WHAT CHANGED SINCE YOU LAST READ, at the top of a plan, worked out by BrainDog from the version this reader read and
  the live one (`plan.ts` `sinceOf`): how many changed, were new, moved, dropped or were answered, then a row for each,
  what happened in its word and colour and what it is, each a jump to where it is on the page. Past the first few, the
  rest fold under how many there are in all. On a first read, and once the live version is the one read, it is not
  drawn at all.
-->
<script lang="ts">
  import Icon from '$lib/ui/Icon.svelte';
  import { SINCE_WORDS, type Since, type SinceRow } from './plan.ts';

  let { since, jump, compare }: { since: Since; jump: (place: string | null) => void; compare?: (() => void) | undefined } = $props();
</script>

{#snippet row(r: SinceRow)}{#if r.place}<a
      class="pg-sr"
      href="#{r.place}"
      onclick={(e) => {
        e.preventDefault();
        jump(r.place);
      }}><span class="pg-kw" data-tone={r.tone ?? undefined}>{r.word}</span><span class="t">{r.text}</span><Icon name="arrow-right" size="s" /></a
    >{:else}<div class="pg-sr"><span class="pg-kw" data-tone={r.tone ?? undefined}>{r.word}</span><span class="t">{r.text}</span><span></span></div>{/if}{/snippet}

<section class="pg-tile pg-since" aria-labelledby="pg-since-h">
  <div class="pg-since-h">
    <Icon name="history" size="s" />
    <h2 id="pg-since-h">{since.title}</h2>
    {#if compare}<button type="button" class="pg-since-v" onclick={compare}>{since.read}</button>{:else}<span class="n">{since.read}</span>{/if}
  </div>
  <p class="pg-sc">{#each since.counts as c (c.word)}<span><b>{c.n}</b> {c.word}</span>{/each}</p>
  <div class="pg-srows">{#each since.shown as r, i (i)}{@render row(r)}{/each}</div>
  {#if since.rest.length}
    <details class="pg-fold pg-sfold">
      <summary class="pg-more"><span class="pg-ml">{since.more}</span><span class="pg-fl">{SINCE_WORDS.fewer}</span><Icon name="chevron-right" size="s" /></summary>
      <div class="pg-srows">{#each since.rest as r, i (i)}{@render row(r)}{/each}</div>
    </details>
  {/if}
</section>

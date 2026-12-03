<!--
  A glyph in a recap, as `gl()` in `src/recap.ts` writes it: the named span with the host's drawing in it, or the
  drawing alone (`bare`) where the part around it is the slot. Hidden from a screen reader: the words beside it say
  what it is. A name the set holds but the host has not got yet is asked again once the set lands.
-->
<script lang="ts">
  import { glyphPaint, glyphPath, glyphWaits } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';

  let { name, opts = {}, cls = 'pg-gl', bare = false }: { name: string; opts?: RenderOptions; cls?: string; bare?: boolean } = $props();

  let landed = $state(0);
  $effect(() => {
    if (glyphWaits(name, opts)) void opts.iconSet?.().then(() => landed++, () => {});
  });
  const d = $derived.by(() => {
    void landed;
    return glyphPath(name, opts);
  });
</script>

{#snippet art(path: string)}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"
    ><path d={path} {...glyphPaint(name)}></path></svg
  >{/snippet}

{#if bare}{#if d}{@render art(d)}{/if}{:else}<span class={cls} aria-hidden="true">{#if d}{@render art(d)}{/if}</span>{/if}

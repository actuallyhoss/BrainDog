<!--
  The rest of a list, folded under one line that says how many, as `foldHTML` in `src/recap.ts` writes it. `details`
  holds the state, so the fold opens with no script and prints open where the page is printed.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { RECAP_GLYPHS, RECAP_WORDS } from '../../src/recap.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import Glyph from './Glyph.svelte';

  let { label, opts = {}, children }: { label: string; opts?: RenderOptions; children: Snippet } = $props();
</script>

<details class="pg-fold"
  ><summary class="pg-more"
    ><Glyph name={RECAP_GLYPHS.fold} {opts} /><span class="pg-ml">{label}</span><span class="pg-fl">{RECAP_WORDS.fewer}</span></summary
  >{@render children()}</details
>

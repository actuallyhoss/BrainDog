<!--
  A part's heading over its tile, as `headHTML` in `src/recap.ts` writes it: the words, a count beside them, Open Work
  at the end where the part is the next steps, and a line under them.
-->
<script lang="ts">
  import { inline } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import { RECAP_GLYPHS, RECAP_WORDS, type RecapHead } from '../../src/recap.ts';
  import Text from '../Text.svelte';
  import Glyph from './Glyph.svelte';

  let { head, opts = {} }: { head: NonNullable<RecapHead>; opts?: RenderOptions } = $props();
</script>

<div class="pg-h"
  ><div class="pg-hr"
    ><h2><Text nodes={inline(head.heading, opts)} {opts} /></h2>{#if head.count}<span class="n">{head.count}</span>{/if}{#if head.work}<a class="pg-hl" href={head.work}
        >{RECAP_WORDS.openWork}<Glyph name={RECAP_GLYPHS.open} {opts} /></a
      >{/if}</div
  >{#if head.body}<p><Text nodes={inline(head.body, opts)} {opts} /></p>{/if}</div
>

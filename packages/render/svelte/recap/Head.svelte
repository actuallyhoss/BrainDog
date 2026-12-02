<!--
  A part's heading over its tile, as `headHTML` in `src/recap.ts` writes it: the words, a count beside them, Open Work
  at the end where the part is the next steps, and a line under them. A part may put one control of its own at the end
  (`act`), where the host can act on it: a plan's "Agree to all".
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { inline } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import { RECAP_GLYPHS, RECAP_WORDS, type RecapHead } from '../../src/recap.ts';
  import Text from '../Text.svelte';
  import Glyph from './Glyph.svelte';

  let { head, opts = {}, act }: { head: NonNullable<RecapHead>; opts?: RenderOptions; act?: Snippet } = $props();
</script>

<div class="pg-h"
  ><div class="pg-hr"
    ><h2><Text nodes={inline(head.heading, opts)} {opts} /></h2>{#if head.count}<span class="n">{head.count}</span>{/if}{#if head.work}<a class="pg-hl" href={head.work}
        >{RECAP_WORDS.openWork}<Glyph name={RECAP_GLYPHS.open} {opts} /></a
      >{/if}{#if act}{@render act()}{/if}</div
  >{#if head.body}<p><Text nodes={inline(head.body, opts)} {opts} /></p>{/if}</div
>

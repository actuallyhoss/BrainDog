<!--
  One ask named on a page, as `askHTML` in `src/recap.ts` prints it: the question, whose call it is and since when,
  what answering does, and its ways, the recommended one red. It is the same question Work shows, so an answer here
  settles it there.

  THE WAYS ARE BUTTONS ONLY WHERE THE HOST CAN ANSWER (`opts.recap.answer`), and words otherwise, as the mirror draws
  them. An answer the record took turns the ask into its answered line at once; one it refused leaves the ask as it was.
  Lane W's `AskRow` is the richer row Work draws; the app may hand it in place of this one when it lands.
-->
<script lang="ts">
  import { RECAP_GLYPHS, RECAP_WORDS, type Ask } from '../../src/recap.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import Glyph from './Glyph.svelte';

  let { ask, opts = {} }: { ask: Ask; opts?: RenderOptions } = $props();

  const answer = $derived(opts.recap?.answer);
  let settled = $state(false);
  let busy = $state(false);
  const open = $derived(ask.open && !settled);

  async function choose(key: string): Promise<void> {
    if (!answer || busy) return;
    busy = true;
    try {
      settled = await answer(ask.ref, key);
    } finally {
      busy = false;
    }
  }
</script>

{#if !open}<div class="pg-ask" id={ask.anchor} data-done=""
    ><p class="pg-askq">{ask.title}</p><p class="pg-askd"><Glyph name={RECAP_GLYPHS.ok} {opts} /><span>{RECAP_WORDS.answered}</span></p></div
  >{:else}<div class="pg-ask" id={ask.anchor}
    ><p class="pg-askq">{ask.title}</p><p class="pg-askm"
      ><span class="pg-you">{ask.whose}</span>{#if ask.when}<span class="sep" aria-hidden="true">·</span><span>{ask.when}</span>{/if}</p
    >{#if ask.effect}<p class="pg-eff">{ask.effect}</p>{/if}{#if ask.options.length}<p class="pg-ca"
        >{#each ask.options as w}{#if answer}<button type="button" class="pg-cap" data-pri={w.pri ? '' : undefined} disabled={busy} onclick={() => choose(w.key)}>{w.label}</button
            >{:else}<span class="pg-cap" data-pri={w.pri ? '' : undefined}>{w.label}</span>{/if}{/each}</p
      >{/if}</div
  >{/if}

<!--
  A captioned group of pictures, as `shotsHTML` in `src/recap.ts` writes it: a line where there are none to show, the
  first few in a strip, the rest folded. Each picture is a link to itself, so a page with no script still opens it;
  here a press opens it large over the page instead, with the others of the group a swipe or an arrow away.
-->
<script lang="ts">
  import { RECAP_GLYPHS, type Shot, type ShotsPlan } from '../../src/recap.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import Glyph from './Glyph.svelte';
  import Fold from './Fold.svelte';
  import Light from './Light.svelte';

  let { plan, opts = {} }: { plan: ShotsPlan; opts?: RenderOptions } = $props();

  const all = $derived([...plan.shown, ...plan.rest]);
  let open = $state<number | null>(null);

  function show(e: MouseEvent, shot: Shot): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    open = all.indexOf(shot);
  }
</script>

{#snippet strip(shots: readonly Shot[])}{#if shots.length}<div class="pg-strip" data-shape={plan.shape}
    >{#each shots as s}<figure class="pg-shot"
        >{#if s.src}<a class="pg-th" data-shape={plan.shape} href={s.src} onclick={(e) => show(e, s)}
            ><img src={s.src} alt={s.alt} loading="lazy" decoding="async" />{#if s.label}<span class="pg-tag">{s.label}</span>{/if}</a
          >{:else}<span class="pg-th" data-shape={plan.shape}>{#if s.label}<span class="pg-tag">{s.label}</span>{/if}</span>{/if}{#if s.caption}<figcaption>{s.caption}</figcaption>{/if}</figure
      >{/each}</div
  >{/if}{/snippet}

{#if plan.note}<p class="pg-none"><Glyph name={RECAP_GLYPHS.none} {opts} /><span>{plan.note}</span></p>{/if}{@render strip(plan.shown)}{#if plan.rest.length}<Fold
    label={plan.more}
    {opts}>{@render strip(plan.rest)}</Fold
  >{/if}
{#if open !== null}<Light shots={all} at={open} {opts} onclose={() => (open = null)} />{/if}

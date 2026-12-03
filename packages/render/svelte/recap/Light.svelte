<!--
  A picture opened large, over the page: its label and caption, how many there are, the picture at the size the window
  allows, and the one before and after it. Escape closes it, the arrow keys move along, Tab goes round its own buttons
  and never behind it, and the press that opened it gets the focus back. Drawn only once a reader opens a picture, so neither renderer prints it with the page.
-->
<script lang="ts">
  import { RECAP_GLYPHS, RECAP_WORDS, type Shot } from '../../src/recap.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import Glyph from './Glyph.svelte';

  let { shots, at = 0, opts = {}, onclose }: { shots: readonly Shot[]; at?: number; opts?: RenderOptions; onclose: () => void } = $props();

  let i = $state(0);
  $effect.pre(() => {
    i = Math.max(0, Math.min(at, shots.length - 1));
  });
  const shot = $derived(shots[i]);
  const many = $derived(shots.length > 1);

  let closer = $state<HTMLButtonElement | undefined>(undefined);
  let box = $state<HTMLElement | undefined>(undefined);
  $effect(() => {
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closer?.focus();
    return () => back?.focus();
  });

  const go = (by: number): void => {
    i = (i + by + shots.length) % shots.length;
  };

  /* THE PICTURE OPENS OVER THE WHOLE WINDOW, so it is moved to the end of the body: the page it was pressed on is a
     size container (`@container pg`), which would hold a fixed layer inside its own box. */
  function above(node: HTMLElement): { destroy: () => void } {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }

  function onkey(e: KeyboardEvent): void {
    /* THE FOCUS STAYS IN THE PICTURE while it is open: Tab past its last button comes round to its first, and a focus
       that strayed behind it comes back. */
    if (e.key === 'Tab' && box) {
      const own = [...box.querySelectorAll<HTMLElement>('button:not([disabled])')];
      const first = own[0];
      const last = own.at(-1);
      const on = document.activeElement;
      if (first && last && (!box.contains(on) || on === (e.shiftKey ? first : last))) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onclose();
    } else if (many && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      go(e.key === 'ArrowLeft' ? -1 : 1);
    }
  }
</script>

<svelte:window onkeydown={onkey} />

{#if shot}
  <div class="pg-lb" role="dialog" aria-modal="true" aria-label={shot.caption ?? shot.alt} bind:this={box} use:above>
    <div class="pg-lbh">
      {#if shot.label}<span class="pg-lbl">{shot.label}</span>{/if}
      <span class="pg-lbc">{shot.caption ?? ''}</span>
      {#if many}<span class="pg-lbi">{i + 1} of {shots.length}</span>{/if}
      <button type="button" class="pg-lx" bind:this={closer} aria-label={RECAP_WORDS.close} onclick={onclose}><Glyph name="x" {opts} bare /></button>
    </div>
    <div class="pg-lbs">
      {#if shot.src}<img src={shot.src} alt={shot.alt} decoding="async" />{/if}
    </div>
    {#if many}
      <button type="button" class="pg-lnav" data-side="prev" aria-label={RECAP_WORDS.previous} onclick={() => go(-1)}><Glyph name={RECAP_GLYPHS.left} {opts} bare /></button>
      <button type="button" class="pg-lnav" data-side="next" aria-label={RECAP_WORDS.next} onclick={() => go(1)}><Glyph name={RECAP_GLYPHS.right} {opts} bare /></button>
    {/if}
  </div>
{/if}

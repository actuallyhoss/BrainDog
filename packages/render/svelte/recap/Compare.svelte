<!--
  A picture before and after, as `compareHTML` in `src/recap.ts` starts it: the pair's switch where there are several,
  the mode's switch and Whole screen, then the pair in the mode the plan chose (the slider where the two are one
  screen, side by side where they are not).

  ON THE WEB a reader drags the slider (or moves it with the arrow keys), sets the two side by side, or flips. ON A
  PHONE it is always the flip, so nothing fights the scroll: hold the picture to see before, let go for after, swipe
  sideways for the next pair. The phone is the reader's window, asked once the page is in it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { RECAP_GLYPHS, RECAP_WORDS, type CompareMode, type ComparePlan, type Shot } from '../../src/recap.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import Glyph from './Glyph.svelte';
  import Light from './Light.svelte';

  let { plan, opts = {} }: { plan: ComparePlan; opts?: RenderOptions } = $props();

  /** The width under which a page is a phone's, as the skin's own `@container` rules say it. */
  const PHONE = '(max-width: 639px)';
  /** How far a swipe goes before it is one, and how much more sideways than down. */
  const SWIPE = 36;

  let phone = $state(false);
  onMount(() => {
    const q = window.matchMedia(PHONE);
    phone = q.matches;
    const on = (): void => {
      phone = q.matches;
    };
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  });

  let chosen = $state<CompareMode | null>(null);
  const mode = $derived<CompareMode>(phone ? 'flip' : (chosen ?? plan.mode));
  let at = $state(0);
  const pair = $derived(plan.pairs[Math.min(at, plan.pairs.length - 1)]);
  let pos = $state(50);
  let side = $state<'before' | 'after'>('after');
  let held = $state(false);
  let large = $state(false);
  let dragging: HTMLElement | null = null;
  let down: { x: number; y: number } | null = null;

  const MODES = ['slider', 'side', 'flip'] as const;

  function place(el: HTMLElement, x: number): void {
    const r = el.getBoundingClientRect();
    pos = Math.round(Math.max(0, Math.min(100, ((x - r.left) / r.width) * 100)));
  }

  function slideDown(e: PointerEvent): void {
    dragging = e.currentTarget as HTMLElement;
    dragging.setPointerCapture(e.pointerId);
    place(dragging, e.clientX);
  }
  const slideMove = (e: PointerEvent): void => {
    if (dragging) place(dragging, e.clientX);
  };
  const slideUp = (): void => {
    dragging = null;
  };
  function slideKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    pos = Math.max(0, Math.min(100, pos + (e.key === 'ArrowLeft' ? -5 : 5)));
  }

  function holdDown(e: PointerEvent): void {
    down = { x: e.clientX, y: e.clientY };
    held = true;
  }
  function holdUp(e: PointerEvent): void {
    held = false;
    if (!down) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    down = null;
    if (plan.pairs.length > 1 && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.4) at = (at + (dx < 0 ? 1 : -1) + plan.pairs.length) % plan.pairs.length;
  }
  const holdCancel = (): void => {
    held = false;
    down = null;
  };

  const shown = $derived(held ? (side === 'after' ? 'before' : 'after') : side);
  const both = $derived<Shot[]>(pair ? [pair.before, pair.after] : []);
</script>

{#snippet img(s: Shot)}{#if s.src}<img class="pg-ba-i" src={s.src} alt={s.alt} decoding="async" draggable="false" />{/if}{/snippet}

{#if pair}
  <div class="pg-cmp" data-shape={plan.shape}>
    {#if plan.pairs.length > 1}<div class="pg-pairsw"
        ><div class="pg-seg" role="group" aria-label={RECAP_WORDS.pairs}
          >{#each plan.pairs as p, i}<button type="button" aria-pressed={i === at} onclick={() => (at = i)}>{p.label}</button>{/each}</div
        ></div
      >{/if}{#if !phone}<div class="pg-bac"
        ><div class="pg-seg" role="group" aria-label={RECAP_WORDS.modes}
          >{#each MODES as m}<button type="button" aria-pressed={m === mode} onclick={() => (chosen = m)}>{RECAP_WORDS[m]}</button>{/each}</div
        >{#if pair.after.src}<a
            class="pg-q"
            href={pair.after.src}
            onclick={(e) => {
              e.preventDefault();
              large = true;
            }}><Glyph name={RECAP_GLYPHS.zoom} {opts} />{RECAP_WORDS.whole}</a
          >{/if}</div
      >{/if}{#if mode === 'slider'}<div
        class="pg-ba pg-ba-s"
        data-shape={plan.shape}
        style="aspect-ratio:{pair.after.ratio};--p:{pos}%"
        onpointerdown={slideDown}
        onpointermove={slideMove}
        onpointerup={slideUp}
        onpointercancel={slideUp}
        role="presentation"
      >
        {@render img(pair.before)}<span class="pg-ba-top">{@render img(pair.after)}</span><span class="pg-tag" data-side="l">{RECAP_WORDS.before}</span><span class="pg-tag" data-side="r"
          >{RECAP_WORDS.after}</span
        ><span class="pg-ba-line"
          ><span
            class="pg-ba-h"
            role="slider"
            tabindex="0"
            aria-label={RECAP_WORDS.drag}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={pos}
            onkeydown={slideKey}><Glyph name={RECAP_GLYPHS.left} {opts} /><Glyph name={RECAP_GLYPHS.right} {opts} /></span
          ></span
        >
      </div><p class="pg-bacap"><span><b>{RECAP_WORDS.before}</b>{pair.before.caption ?? ''}</span><span><b>{RECAP_WORDS.after}</b>{pair.after.caption ?? ''}</span></p
      >{:else if mode === 'side'}<div class="pg-ba2" data-shape={plan.shape}
        >{#each both as s, i}<figure
            >{#if s.src}<a class="pg-ba" href={s.src} style="aspect-ratio:{s.ratio}">{@render img(s)}</a>{:else}<span class="pg-ba" style="aspect-ratio:{s.ratio}"></span>{/if}<figcaption
              ><b>{i === 0 ? RECAP_WORDS.before : RECAP_WORDS.after}</b>{s.caption ?? ''}</figcaption
            ></figure
          >{/each}</div
      >{:else}<div
        class="pg-ba pg-ba-f"
        data-shape={plan.shape}
        data-show={shown}
        style="aspect-ratio:{pair.after.ratio}"
        onpointerdown={holdDown}
        onpointerup={holdUp}
        onpointercancel={holdCancel}
        onpointerleave={holdCancel}
        oncontextmenu={(e) => e.preventDefault()}
        role="presentation"
      >
        {@render img(pair.before)}<span class="pg-ba-top">{@render img(pair.after)}</span><span class="pg-tag" data-side="l"
          >{shown === 'before' ? RECAP_WORDS.before : RECAP_WORDS.after}</span
        >
      </div><div class="pg-flipc"
        ><div class="pg-seg" role="group" aria-label={RECAP_WORDS.which}
          ><button type="button" aria-pressed={side === 'before'} onclick={() => (side = 'before')}>{RECAP_WORDS.before}</button><button
            type="button"
            aria-pressed={side === 'after'}
            onclick={() => (side = 'after')}>{RECAP_WORDS.after}</button
          ></div
        ><span class="pg-hint"><Glyph name={RECAP_GLYPHS.hand} {opts} />{phone ? RECAP_WORDS.hold : RECAP_WORDS.holdWide}</span>{#if phone && pair.after.src}<button
            type="button"
            class="pg-ib"
            aria-label={RECAP_WORDS.whole}
            onclick={() => (large = true)}><Glyph name={RECAP_GLYPHS.zoom} {opts} bare /></button
          >{/if}</div
      ><p class="pg-bacap" data-col=""><span><b>{RECAP_WORDS.before}</b>{pair.before.caption ?? ''}</span><span><b>{RECAP_WORDS.after}</b>{pair.after.caption ?? ''}</span></p>{/if}
  </div>
  {#if large}<Light shots={both} at={side === 'before' ? 0 : 1} {opts} onclose={() => (large = false)} />{/if}
{/if}

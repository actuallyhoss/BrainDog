<!--
  A Copy button for a block of words on `/duet` (the rules, a routine, the address): the words onto the clipboard and
  "Copied" for a moment. IT SAYS COPIED ONLY WHEN THE BROWSER SAID SO: when it refuses, the words are selected instead
  so the reader can copy them by hand, and the button says Selected. With scripting off a `<noscript>` rule takes the
  button away; the words are on the page either way.
-->
<script lang="ts">
  import Icon from '../Icon.svelte';
  import { CONNECT_WORDS as W, COPIED_MS } from '../connect/apps.ts';

  let { text, target, label, tone = 'line' }: { text: string; target?: HTMLElement; label?: string; tone?: 'line' | 'icon' } = $props();

  let said = $state<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const flash = (words: string): void => {
    clearTimeout(timer);
    said = words;
    timer = setTimeout(() => (said = null), COPIED_MS);
  };

  const select = (): void => {
    if (!target) return;
    try {
      const range = document.createRange();
      range.selectNodeContents(target);
      const sel = getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      flash(W.selected);
    } catch {}
  };

  const copy = (): void => {
    try {
      navigator.clipboard.writeText(text).then(
        () => flash(W.copied),
        () => select(),
      );
    } catch {
      select();
    }
  };
</script>

<noscript>
  <style>
    button[data-duet-copy] { display: none !important; }
  </style>
</noscript>

{#if tone === 'icon'}
  <button type="button" class="ic" data-duet-copy aria-label={label ?? W.copy} title={label ?? W.copy} onclick={copy}
    ><Icon name={said === W.copied ? 'check' : 'copy'} /><span class="sr" aria-live="polite">{said ?? ''}</span></button
  >
{:else}
  <button type="button" class="btn line sm" data-duet-copy aria-label={label} onclick={copy}
    ><Icon name={said === W.copied ? 'check' : 'copy'} size="s" /><span aria-live="polite">{said ?? W.copy}</span></button
  >
{/if}

<style>
  .ic {
    all: unset;
    box-sizing: border-box;
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 36px;
    block-size: 36px;
    border-radius: 999px;
    color: var(--ink2);
    cursor: pointer;
  }

  .ic :global(.icon) {
    inline-size: 18px;
    block-size: 18px;
  }

  @media (hover: hover) {
    .ic:hover {
      background: var(--soft-fill);
      color: var(--ink);
    }
  }

  .ic:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  @media (pointer: coarse) {
    .ic {
      inline-size: 44px;
      block-size: 44px;
    }
  }

  .btn {
    gap: 6px;
  }
</style>

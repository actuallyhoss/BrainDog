<!--
  A SESSION'S STATE IN ONE WORD, with its dot in the same colour (the Agents board of 2 Dec): "Working" in the info
  blue, "Needs you" in the red, "Ready" in the green, a quiet or stopped one in the third ink. The word is always there,
  so the colour is never the only way to tell.
-->
<script lang="ts">
  import type { Tone } from './board.ts';

  let { tone, word }: { tone: Tone; word: string } = $props();
</script>

<span class="hw" data-tone={tone}><i aria-hidden="true"></i>{word}</span>

<style>
  .hw {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    line-height: var(--lead-meta);
    white-space: nowrap;
    color: var(--ink-3);
  }

  .hw i {
    inline-size: 7px;
    block-size: 7px;
    border-radius: var(--r-pill);
    background: currentColor;
    flex: none;
  }

  .hw[data-tone='good'] {
    color: var(--good);
  }

  .hw[data-tone='bad'] {
    color: var(--red);
  }

  .hw[data-tone='info'] {
    color: var(--info);
  }

  .hw[data-tone='warn'] {
    color: var(--warn);
  }
</style>

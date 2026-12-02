<!--
  `inline` — a run of pills. Kind: `chips`.

  A chips row needs a number AND a word, or it is dropped: an icon alone is a rebus, and a colour
  alone is unreadable to a tenth of readers. The columns do not move and an empty field is left
  empty, because shifting left is how a tone lands in the value slot (05 §7.4).

  The glyph is a `data-glyph` NAME. The renderer ships no glyph art: where the host answers
  `opts.icon` for a name the set holds, its path is drawn inside the slot, 16px in `currentColor` by
  the host's stylesheet, as `inlinePrimitive` in src/html.ts draws it; otherwise the slot stays empty
  and the stylesheet draws what it always drew there. An unknown glyph never shifts the columns.
-->
<script lang="ts">
  import { TONES, valueWord, type Block, type RenderOptions } from '../../src/index.ts';
  import { glyphPaint, glyphPath, inline } from '../../src/inline.ts';
  import { drawnRows, emptied } from '../../src/html.ts';
  import Text from '../Text.svelte';

  // `opts` is read for the glyph's drawing and the figure: a chip is a glyph, a figure and a word, and the figure is
  // read through the inline reader as a bar's is, so `{{tasks.open}}` prints the count and never its braces.
  // `Text` draws it, so a figure in `{{bad:…}}` is the same `<span class="bad">` here as in a sentence and in `toHTML`.
  let { block, opts = {} }: { block: Block; opts?: RenderOptions | undefined } = $props();

  // A chip whose figure is the dash a reader prints for null is dropped as well (`drawnRows`), as `toHTML` drops it.
  const rows = $derived(drawnRows(block, opts).map(({ row }) => row));
  /** The block's `empty:` line where nothing is left to draw and the host names one (`emptied`). */
  const left = $derived(emptied(block, opts));
</script>

{#if typeof left === 'string'}
  <p class="block-empty">{left}</p>
{:else if left === undefined}
<div class="inline">
  {#each rows as row}
    {@const d = glyphPath(row.cells[0] ?? '', opts)}
    <span class="pill" data-intent={row.tone}>
      <span class="pill-glyph" data-glyph={row.cells[0] ?? ''} aria-hidden="true"
        >{#if d}<svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"><path {d} {...glyphPaint(row.cells[0] ?? '')} /></svg
          >{/if}</span
      >
      <span class="pill-figure num"><Text nodes={inline(row.cells[1] ?? '', opts)} {opts} /></span>
      <span class="pill-word">{valueWord(row.cells[2] ?? '')}</span>
      {#if row.tone}
        <span class="glyph" role="img" aria-label={TONES[row.tone].label}>{TONES[row.tone].glyph}</span>
      {/if}
    </span>
  {/each}
</div>
{/if}

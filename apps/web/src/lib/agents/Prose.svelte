<!--
  AN AGENT'S ANSWER AS TEXT (the conversation of 2 Dec): its paragraphs, lists, heading lines and fenced blocks
  (`blocksOf`), with `code` and **strong** inside a line (`spansOf`). Never markup from the record drawn as markup:
  every word is text. Its first lines only until Show all; Show less folds it back.
-->
<script lang="ts">
  import { blocksOf, headOf, spansOf, type Block } from './talk.ts';

  let { text, all = $bindable(false), quiet = false }: { text: string; all?: boolean; quiet?: boolean } = $props();

  const words = { all: 'Show all', less: 'Show less' } as const;

  const blocks = $derived(blocksOf(text));
  const head = $derived(headOf(blocks));
  const shown = $derived<readonly Block[]>(all ? blocks : head.head);
</script>

{#snippet line(text: string)}{#each spansOf(text) as s, i (i)}{#if s.kind === 'code'}<code>{s.text}</code>{:else if s.kind === 'strong'}<b>{s.text}</b>{:else}{s.text}{/if}{/each}{/snippet}

<div class="prose" data-quiet={quiet ? '' : undefined} dir="auto">
  {#each shown as b, i (i)}
    {#if b.kind === 'p'}<p>{@render line(b.text)}</p>
    {:else if b.kind === 'h'}<p class="h">{@render line(b.text)}</p>
    {:else if b.kind === 'code'}<pre><code>{b.text}</code></pre>
    {:else if b.kind === 'ul'}<ul>{#each b.items as it, j (j)}<li>{@render line(it)}</li>{/each}</ul>
    {:else}<ol>{#each b.items as it, j (j)}<li>{@render line(it)}</li>{/each}</ol>{/if}
  {/each}
</div>
{#if head.more}<button type="button" class="more" aria-expanded={all} onclick={() => (all = !all)}>{all ? words.less : words.all}</button>{/if}

<style>
  .prose {
    font-size: calc(var(--fs-body) + 0.5px);
    line-height: 1.62;
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .prose[data-quiet] {
    font-size: var(--fs-body);
    color: var(--ink-2);
  }

  .prose p {
    margin: 0 0 8px;
  }

  .prose ul,
  .prose ol {
    margin: 0 0 8px;
    padding-inline-start: 20px;
  }

  .prose li {
    margin: 2px 0;
  }

  .prose ol {
    list-style: none;
    counter-reset: n;
  }

  .prose ol > li {
    position: relative;
    counter-increment: n;
  }

  .prose ol > li::before {
    content: counter(n) '.';
    position: absolute;
    inset-inline-start: -20px;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .prose b {
    font-weight: var(--fw-semi);
  }

  .prose .h {
    margin-block-start: 10px;
    font-weight: var(--fw-semi);
  }

  .prose code {
    padding: 1px 5px;
    border-radius: var(--r-xs);
    background: var(--soft-fill);
    font: var(--fw-medium) var(--fs-meta) / 1.3 var(--font-mono);
  }

  .prose pre {
    margin: 0 0 8px;
    padding: 10px 12px;
    border-radius: var(--r-field);
    background: var(--tile-2);
    box-shadow: inset 0 0 0 1px var(--sep);
    overflow-x: auto;
    white-space: pre;
  }

  .prose pre code {
    padding: 0;
    background: none;
    line-height: 1.5;
  }

  .more {
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-ctl) / 20px var(--font-ui);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  .more:hover {
    text-decoration-color: var(--ink-3);
  }

  @media (width < 900px) {
    .more {
      min-block-size: 40px;
    }
  }
</style>

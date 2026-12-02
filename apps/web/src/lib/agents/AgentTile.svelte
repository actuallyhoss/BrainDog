<!--
  ONE TILE OF THE AGENTS BOARD (the rewrite of 2 Dec): the solid card on the ambient ground, its heading an icon and a
  name at 15/600 with an optional count, and the tile's own content under it. The board's tiles are the mockup's: a
  plain icon before the name and 20 of padding (16 on a phone), where the app's `Tile` draws a well.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  import Icon from '../ui/Icon.svelte';
  import type { IconName } from '../ui/icons.ts';

  let {
    icon,
    title,
    count,
    aside,
    flush = false,
    label,
    children,
  }: {
    icon?: IconName | undefined;
    title?: string | undefined;
    count?: number | undefined;
    aside?: Snippet | undefined;
    /** The rows reach the tile's edge, 6 in, as a group of session rows does. */
    flush?: boolean | undefined;
    /** The tile's name for a screen reader, where it draws no heading. */
    label?: string | undefined;
    children: Snippet;
  } = $props();
</script>

<section class="atile" data-flush={flush ? '' : undefined} aria-label={title ? undefined : label}>
  {#if title}
    <div class="atile-head">
      {#if icon}<Icon name={icon} />{/if}
      <h3>{title}</h3>
      {#if count !== undefined}<span class="n">{count.toLocaleString('en-US')}</span>{/if}
      {#if aside}<span class="atile-aside">{@render aside()}</span>{/if}
    </div>
  {/if}
  {@render children()}
</section>

<style>
  .atile {
    background: var(--tile);
    border: 1px solid var(--card-edge);
    border-radius: var(--r-tile);
    box-shadow: var(--shadow-card);
    padding: 20px;
    min-inline-size: 0;
  }

  .atile[data-flush] {
    padding: 6px;
  }

  .atile-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 12px;
    min-inline-size: 0;
    color: var(--ink-2);
  }

  .atile-head h3 {
    margin: 0;
    font: var(--fw-semi) var(--fs-row) / var(--lead-row) var(--font-ui);
    color: var(--ink);
    white-space: nowrap;
  }

  .n {
    color: var(--ink-3);
    font-size: var(--fs-ctl);
    font-weight: var(--fw-medium);
  }

  .atile-aside {
    margin-inline-start: auto;
    display: inline-flex;
    align-items: center;
  }

  @media (width < 900px) {
    .atile {
      padding: 16px;
    }
  }
</style>

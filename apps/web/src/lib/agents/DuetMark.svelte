<!--
  CLAUDE DUET'S MARK (the Duet build of 12 Dec): Claude's own mark with a small cloud at its corner, so it never reads
  as a Claude Code session. Never Anthropic's Duet logo.

  THE ONE COMPONENT every Duet mark on the Agents screens and Today goes through. `size` is `AgentMark`'s ('s', 'm',
  'l': the icon sizes), so the mark itself can become `<AgentMark kind="duet" {size} />` where that kind is drawn, and
  nothing that uses this changes. `tile` stands it in a tinted square the size of a project's (28 for 'm', 36 for 'l'),
  so it lines up in a row of sessions beside their project squares. `ground` is the colour it stands on (a pressed chip
  is ink), which rings the cloud so it reads as a badge.

  DECORATION: "Claude Duet" is always written beside it, or in the label of what holds it.
-->
<script lang="ts">
  import AgentMark from '../ui/AgentMark.svelte';
  import Icon from '../ui/Icon.svelte';

  let { size = 's', tile = false, ground }: { size?: 's' | 'm' | 'l'; tile?: boolean; ground?: string | undefined } = $props();
</script>

<span class="duet" class:tile data-size={size} style:--ground={ground} aria-hidden="true">
  <span class="av">
    <AgentMark kind="claude" {size} />
    <span class="cl"><Icon name="cloud" /></span>
  </span>
</span>

<style>
  .duet {
    --ground: var(--tile);
    --mark: var(--icon-s);
    --badge: 9px;
    --side: 24px;
    display: inline-grid;
    flex: none;
    place-items: center;
  }

  .duet[data-size='m'] {
    --mark: var(--icon-m);
    --badge: 11px;
    --side: 28px;
  }

  .duet[data-size='l'] {
    --mark: var(--icon-l);
    --badge: 13px;
    --side: 36px;
  }

  .duet.tile {
    --ground: color-mix(in srgb, var(--agent-claude) 14%, var(--tile));
    inline-size: var(--side);
    block-size: var(--side);
    border-radius: calc(var(--side) * 0.28);
    background: color-mix(in srgb, var(--agent-claude) 14%, var(--tile));
  }

  .av {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: var(--mark);
    block-size: var(--mark);
  }

  /* THE CLOUD SITS ON THE MARK'S CORNER, ringed in what it stands on so it reads as a badge and not a smudge. */
  .cl {
    position: absolute;
    inset-inline-end: calc(var(--badge) * -0.4);
    inset-block-end: calc(var(--badge) * -0.32);
    display: grid;
    place-items: center;
    inline-size: var(--badge);
    block-size: var(--badge);
    border-radius: var(--r-pill);
    background: var(--ground);
    box-shadow: 0 0 0 1.5px var(--ground);
    color: var(--cat-sky);
  }

  /* OVER THE ICON'S OWN SIZES (`.icon[data-size]`), which are a step more particular than one class. */
  .duet .cl :global(svg.icon[data-size]) {
    inline-size: calc(var(--badge) - 1px);
    block-size: calc(var(--badge) - 1px);
    stroke-width: 2.6;
  }
</style>

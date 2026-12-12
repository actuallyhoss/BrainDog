<!--
  CLAUDE DUET'S MARK (the Duet build of 12 Dec): Claude's own mark with a small cloud at its corner, so it never reads
  as a Claude Code session. Never Anthropic's Duet logo.

  THE ONE COMPONENT every Duet mark on the Agents screens and Today goes through. `size` is `AgentMark`'s ('s', 'm',
  'l': the icon sizes), so the mark itself can become `<AgentMark kind="duet" {size} />` where that kind is drawn, and
  nothing that uses this changes. `tile` stands it in a tinted square the size of a project's (28 for 'm', 36 for 'l'),
  so it lines up in a row of sessions beside their project squares. `ground` is the colour it stands on (a pressed chip
  is ink); the mark cuts its own badge (`AgentMark`), so `ground` is kept only so callers need not change.

  DECORATION: "Claude Duet" is always written beside it, or in the label of what holds it.
-->
<script lang="ts">
  import AgentMark from '../ui/AgentMark.svelte';

  let { size = 's', tile = false }: { size?: 's' | 'm' | 'l'; tile?: boolean; ground?: string | undefined } = $props();
</script>

<span class="duet" class:tile data-size={size} aria-hidden="true">
  <span class="av"><AgentMark kind="duet" {size} /></span>
</span>

<style>
  .duet {
    --mark: var(--icon-s);
    --side: 24px;
    display: inline-grid;
    flex: none;
    place-items: center;
  }

  .duet[data-size='m'] {
    --mark: var(--icon-m);
    --side: 28px;
  }

  .duet[data-size='l'] {
    --mark: var(--icon-l);
    --side: 36px;
  }

  .duet.tile {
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

</style>

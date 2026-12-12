<!--
  Claude Duet's mark on the site: Claude's own mark with a small cloud badge at its corner (the mockup's `duetAv`), so it
  reads as Claude working in the cloud. Never Anthropic's Duet logo. Decoration: the name is in words beside it.
-->
<script lang="ts">
  import AgentMark from '../AgentMark.svelte';

  let { size = 18 }: { size?: number } = $props();

  const badge = $derived(Math.max(12, Math.round(size * 0.62)));
</script>

<span class="duet" style:--s="{size}px" style:--b="{badge}px" aria-hidden="true">
  <AgentMark id="claude" {size} />
  <span class="cl"
    ><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
      ><path d="M7.5 18.5a4 4 0 0 1-.6-7.95 5.5 5.5 0 0 1 10.6 1.3A3.4 3.4 0 0 1 17 18.5z" /></svg
    ></span
  >
</span>

<style>
  .duet {
    position: relative;
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: var(--s);
    block-size: var(--s);
  }

  /* THE BADGE: a disc of the surface under it, the cloud in the sky slot, at the mark's lower corner. */
  .cl {
    position: absolute;
    inset-inline-end: calc(var(--b) * -0.38);
    inset-block-end: calc(var(--b) * -0.3);
    display: grid;
    place-items: center;
    inline-size: var(--b);
    block-size: var(--b);
    border-radius: 50%;
    background: var(--duet-ground, var(--tile));
    box-shadow: 0 0 0 1.5px var(--duet-ground, var(--tile));
    color: var(--cat-sky);
  }

  .cl svg {
    inline-size: 74%;
    block-size: 74%;
  }
</style>

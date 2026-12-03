<!--
  A project in a line of Work: its mark at 14, then its name. The mark is every screen's (`ProjectPic`): its icon where
  its mark names one, else its letter, in the project's category colour. Decoration: the name is always written beside
  it, so the mark is hidden from a screen reader.
-->
<script lang="ts">
  import type { Identity } from '$lib/record/api.ts';
  import ProjectPic from '$lib/ui/ProjectPic.svelte';

  let { name, identity = null, size = 14, bare = false }: { name: string; identity?: Identity | null | undefined; size?: 14 | 18; bare?: boolean } = $props();
</script>

<span class="proj" data-size={size}
  ><ProjectPic project={{ name, mark: identity?.mark, hue: identity?.hue }} {size} />{#if !bare}<span class="name">{name}</span>{/if}</span
>

<style>
  .proj {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-inline-size: 0;
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

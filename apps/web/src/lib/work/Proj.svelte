<!--
  A project in a line of Work: its mark at 14, then its name. The mark is its picture where the row holds one, else the
  letter `markOf` gives in the project's category colour (`slotOf`), as the sidebar draws it a size up. Decoration: the
  name is always written beside it, so the mark is hidden from a screen reader.
-->
<script lang="ts">
  import { markOf, slotOf } from 'braindog-render';
  import { pictureSrc } from '$lib/picture/picture.ts';
  import type { Identity } from '$lib/record/api.ts';

  let { name, identity = null, size = 14, bare = false }: { name: string; identity?: Identity | null | undefined; size?: 14 | 18; bare?: boolean } = $props();

  const letter = $derived.by(() => {
    const m = markOf(identity?.mark ?? '', name);
    return m && m.length === 1 ? m : (name.trim().charAt(0).toUpperCase() || '·');
  });
  let failed = $state<string | null>(null);
  const picture = $derived(identity?.picture && identity.picture !== failed ? identity.picture : null);
</script>

<span class="proj" data-size={size}
  ><span class="mark" data-slot={slotOf(identity?.hue ?? null)} aria-hidden="true"
    >{#if picture}<img src={pictureSrc(picture)} alt="" width={size} height={size} loading="lazy" decoding="async" onerror={() => (failed = picture)} />{:else}{letter}{/if}</span
  >{#if !bare}<span class="name">{name}</span>{/if}</span
>

<style>
  .proj {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-inline-size: 0;
  }

  .mark {
    --ph: var(--ink-2);
    --ph-tint: var(--soft-fill);
    display: inline-grid;
    place-items: center;
    flex: none;
    inline-size: 14px;
    block-size: 14px;
    border-radius: 4px;
    background: var(--ph-tint);
    color: var(--ph);
    font-size: calc(var(--fs-caps) * 0.78);
    font-weight: 600;
    line-height: 1;
    overflow: hidden;
  }

  .proj[data-size='18'] .mark {
    inline-size: 18px;
    block-size: 18px;
    border-radius: 5px;
    font-size: calc(var(--fs-caps) * 0.9);
  }

  .mark img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .mark[data-slot='blue'] {
    --ph: var(--cat-blue);
    --ph-tint: var(--cat-blue-tint);
  }
  .mark[data-slot='violet'] {
    --ph: var(--cat-violet);
    --ph-tint: var(--cat-violet-tint);
  }
  .mark[data-slot='pink'] {
    --ph: var(--cat-pink);
    --ph-tint: var(--cat-pink-tint);
  }
  .mark[data-slot='teal'] {
    --ph: var(--cat-teal);
    --ph-tint: var(--cat-teal-tint);
  }
  .mark[data-slot='sky'] {
    --ph: var(--cat-sky);
    --ph-tint: var(--cat-sky-tint);
  }
  .mark[data-slot='yellow'] {
    --ph: var(--cat-yellow);
    --ph-tint: var(--cat-yellow-tint);
  }
  .mark[data-slot='lime'] {
    --ph: var(--cat-lime);
    --ph-tint: var(--cat-lime-tint);
  }
  .mark[data-slot='slate'] {
    --ph: var(--cat-slate);
    --ph-tint: var(--cat-slate-tint);
  }

  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

<!--
  THE PROJECT A SESSION WORKS ON, AS A SMALL SQUARE (the Agents board of 2 Dec): its mark, a glyph where the project
  names one and else its first letter, in its colour slot over the slot's tint, at the four sizes the board and a
  conversation draw it (36 on a row, 28 in a conversation's head, 20 on a phone's bar and Up next, 16 in a chip). A
  session with no project draws a neutral square with the session glyph.

  DECORATION: the name is always written beside it.
-->
<script lang="ts">
  import Icon from '../ui/Icon.svelte';
  import { slotOf } from '../ui/face.ts';
  import { isGlyph, type IconName } from '../ui/icons.ts';
  import type { ProjectRef } from './convo-shape.ts';

  let { project, size = 36 }: { project: ProjectRef | null; size?: 16 | 20 | 28 | 36 } = $props();

  const slot = $derived(project ? slotOf(project.hue) : null);
  const glyph = $derived.by((): IconName | null => {
    if (!project) return 'session';
    const m = project.mark?.trim() ?? '';
    return m.length > 1 && isGlyph(m) ? (m as IconName) : null;
  });
  const letter = $derived(project ? (project.mark?.trim().length === 1 ? project.mark.trim() : project.name.trim().charAt(0)).toUpperCase() : '');
</script>

<span class="pic" data-size={String(size)} data-slot={slot ?? undefined} aria-hidden="true"
  >{#if glyph}<Icon name={glyph} size={size >= 28 ? 'm' : 's'} />{:else}{letter}{/if}</span
>

<style>
  .pic {
    --ph: var(--ink-2);
    --ph-tint: var(--soft-fill);
    display: inline-grid;
    place-items: center;
    flex: none;
    inline-size: 36px;
    block-size: 36px;
    border-radius: var(--r-ctl);
    background: var(--ph-tint);
    color: var(--ph);
    font-family: var(--font-ui);
    font-weight: var(--fw-semi);
    font-size: var(--fs-row);
    line-height: 1;
  }

  .pic[data-size='28'] {
    inline-size: 28px;
    block-size: 28px;
    border-radius: var(--r-xs);
    font-size: var(--fs-ctl);
  }

  .pic[data-size='20'] {
    inline-size: 20px;
    block-size: 20px;
    border-radius: 5px;
    font-size: var(--fs-caps);
  }

  .pic[data-size='16'] {
    inline-size: 16px;
    block-size: 16px;
    border-radius: 4px;
    font-size: 0.66em;
  }

  .pic[data-slot='blue'] {
    --ph: var(--cat-blue, var(--info));
    --ph-tint: var(--cat-blue-tint, var(--tile-2));
  }

  .pic[data-slot='violet'] {
    --ph: var(--cat-violet, var(--info));
    --ph-tint: var(--cat-violet-tint, var(--tile-2));
  }

  .pic[data-slot='pink'] {
    --ph: var(--cat-pink, var(--ink-2));
    --ph-tint: var(--cat-pink-tint, var(--tile-2));
  }

  .pic[data-slot='teal'] {
    --ph: var(--cat-teal, var(--good));
    --ph-tint: var(--cat-teal-tint, var(--tile-2));
  }

  .pic[data-slot='sky'] {
    --ph: var(--cat-sky, var(--info));
    --ph-tint: var(--cat-sky-tint, var(--tile-2));
  }

  .pic[data-slot='yellow'] {
    --ph: var(--cat-yellow, var(--warn));
    --ph-tint: var(--cat-yellow-tint, var(--tile-2));
  }

  .pic[data-slot='lime'] {
    --ph: var(--cat-lime, var(--good));
    --ph-tint: var(--cat-lime-tint, var(--tile-2));
  }

  .pic[data-slot='slate'] {
    --ph: var(--cat-slate, var(--ink-3));
    --ph-tint: var(--cat-slate-tint, var(--tile-2));
  }
</style>

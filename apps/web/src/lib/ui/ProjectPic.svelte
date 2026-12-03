<!--
  A PROJECT'S MARK, THE ONE EVERY SCREEN DRAWS (his word of 2 December, "instead of using uploaded logos, to instead use
  appropriate icons"): Projects, a project's page, Today, Agents, Work, People and the sidebar's pins all draw this.

  ITS ICON WHERE ITS MARK NAMES ONE (`markNow`: the glyph set, then the library), ELSE ITS LETTER, in its colour slot
  (`slotOf`) over the slot's tint, as a rounded square of any size: the corner a little over a quarter of the side, never
  under 5, the letter a little over half of it. A picture the row still holds is never drawn and never fetched.

  NO PROJECT is a neutral square with the session glyph, which an agent's run on no project wears.

  `inline` sets it in a line of words, before the name: 14, a step before it, on the line's middle.

  `change`, handed only where the reader may write the project, makes the mark the changer's button (`PictureChange`).
  Decoration: the name is always written beside it, so the mark is hidden from a screen reader.
-->
<script lang="ts">
  import { changer } from '$lib/picture/changer.svelte.ts';
  import type { PictureTarget } from '$lib/picture/picture.ts';
  import { slotOf } from './face.ts';
  import Icon from './Icon.svelte';
  import { isGlyph, markNow, type IconName } from './icons.ts';

  let {
    project,
    inline = false,
    size = inline ? 14 : 16,
    change,
  }: {
    project: { name: string; mark?: string | null | undefined; hue?: number | null | undefined } | null | undefined;
    /** In a line of words, before the name. */
    inline?: boolean;
    /** Its side, in pixels. */
    size?: number;
    /** The project, handed where the reader may write it: the mark changes its icon. */
    change?: PictureTarget | null | undefined;
  } = $props();

  const said = $derived(project ? markNow(project.mark ?? '', project.name) : null);
  const glyph = $derived<IconName | null>(!project ? 'session' : said !== null && said.length > 1 && isGlyph(said) ? (said as IconName) : null);
  const letter = $derived(glyph === null ? (said && said.length === 1 ? said : (project?.name.trim().charAt(0) ?? '')).toUpperCase() || '·' : '');
  const slot = $derived(project ? slotOf(project.hue ?? null) : null);

  $effect(() => {
    if (change) changer.want();
  });
</script>

{#snippet mark()}<span class="pic" data-inline={inline ? '' : undefined} data-slot={slot ?? undefined} style:--pic="{size}px" aria-hidden="true"
    >{#if glyph}<Icon name={glyph} size={size >= 28 ? 'l' : 's'} />{:else}{letter}{/if}</span
  >{/snippet}

{#if change && changer.component}{@const Changer = changer.component}<Changer target={change} big={size >= 48}>{@render mark()}</Changer>{:else}{@render mark()}{/if}

<style>
  .pic {
    --ph: var(--ink-2);
    --ph-tint: var(--soft-fill);
    display: inline-grid;
    place-items: center;
    flex: none;
    inline-size: var(--pic);
    block-size: var(--pic);
    border-radius: max(5px, calc(var(--pic) * 0.28));
    background: var(--ph-tint);
    color: var(--ph);
    font-family: var(--font-ui);
    font-weight: var(--fw-semi);
    font-size: calc(var(--pic) * 0.55);
    line-height: 1;
    overflow: hidden;
  }

  .pic[data-inline] {
    margin-inline-end: 4px;
    vertical-align: -2px;
  }

  /* THE ICON AT SEVEN TENTHS OF THE SIDE, as the mockup draws it. The attribute is in the selector so this outranks `Icon`'s own size rule. */
  .pic :global(.icon[data-size]) {
    inline-size: calc(var(--pic) * 0.7);
    block-size: calc(var(--pic) * 0.7);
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

  @media (forced-colors: active) {
    .pic {
      border: 1px solid CanvasText;
    }
  }
</style>

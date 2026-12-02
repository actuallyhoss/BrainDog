<!--
  A project's icon, small and inline before its name, where a line of words names the project: the Agents page's
  conversations ("Claude · Portage") and recent runs, and an agent's question in Needs you. What the sidebar draws the
  project by: its glyph in its colour, else its picture (`pictureNow`: what this tab just wrote first, else the row's).
  Nothing where it has neither or the picture will not load, since its name is written beside it: a letter there would
  only say the name's first letter again.

  Decoration: hidden from a screen reader, which reads the name.
-->
<script lang="ts">
  import { glyphOf, pictureSrc } from '$lib/picture/picture.ts';
  import { pictureNow } from '$lib/picture/pictures.svelte.ts';
  import { slotOf } from './face.ts';
  import Icon from './Icon.svelte';

  let {
    project,
  }: { project: { key: string; mark?: string | null | undefined; hue?: number | null | undefined; picture?: string | null | undefined } | null | undefined } = $props();

  /* THE PICTURE THAT WOULD NOT LOAD, so the name stands alone rather than beside a broken image. */
  let failed = $state<string | null>(null);
  const shown = $derived.by(() => {
    const sha = project ? pictureNow(project.key, project.picture ?? null, project.mark ?? null) : null;
    return sha !== null && sha !== failed ? sha : null;
  });
  const glyph = $derived(glyphOf(project?.mark));
</script>

{#if shown}<img class="project-pic" src={pictureSrc(shown)} alt="" aria-hidden="true" width="14" height="14" loading="lazy" decoding="async" onerror={() => (failed = shown)} />{:else if glyph}<span
    class="project-glyph"
    data-slot={slotOf(project?.hue ?? null)}
    aria-hidden="true"><Icon name={glyph} size="s" /></span
  >{/if}

<style>
  /* 14 SQUARE ON THE LINE'S MIDDLE, rounded as the sidebar's mark is, a step before the name. */
  .project-pic,
  .project-glyph {
    display: inline-block;
    inline-size: 14px;
    block-size: 14px;
    margin-inline-end: 4px;
    border-radius: 4px;
    object-fit: cover;
    vertical-align: -2px;
  }

  /* THE GLYPH IN THE PROJECT'S OWN COLOUR, as the sidebar draws it, at the picture's size. */
  .project-glyph {
    color: var(--cat-blue, var(--ink-2));
  }

  .project-glyph :global(.icon[data-size]) {
    display: block;
    inline-size: 14px;
    block-size: 14px;
  }

  .project-glyph[data-slot='violet'] {
    color: var(--cat-violet, var(--ink-2));
  }

  .project-glyph[data-slot='pink'] {
    color: var(--cat-pink, var(--ink-2));
  }

  .project-glyph[data-slot='teal'] {
    color: var(--cat-teal, var(--ink-2));
  }

  .project-glyph[data-slot='sky'] {
    color: var(--cat-sky, var(--ink-2));
  }

  .project-glyph[data-slot='yellow'] {
    color: var(--cat-yellow, var(--ink-2));
  }

  .project-glyph[data-slot='lime'] {
    color: var(--cat-lime, var(--ink-2));
  }

  .project-glyph[data-slot='slate'] {
    color: var(--cat-slate, var(--ink-3));
  }
</style>

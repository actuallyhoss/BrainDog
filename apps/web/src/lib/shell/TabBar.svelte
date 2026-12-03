<!--
  Below 900px the rail becomes a tab bar. Not a shrunken desktop.

  FOUR PLACES AND MORE (the rewrite of 2 Dec): Today, Work, Agents and Pages (`tabsOf`, or the four picked in Settings ›
  Navigation), then More, the page that holds every other place, the pinned projects, every list and Settings. MORE IS
  LIT FOR EVERY PAGE THE FOUR ARE NOT, so one tab is lit on every page there is. Work wears what needs you in the red, Agents who
  is at work in the green. Beside the bar, a round button of its own opens search and ask, the palette.

  A FLOATING GLASS CAPSULE AND A GLASS CIRCLE, 14 off each side over the home indicator, 62 tall: equal tabs, 22px
  glyphs over 10.5/500 captions, every target 44 or more. The tab you are on is the red on a soft wash; the rest are the
  second ink.

  IT HOLDS STILL WHILE A PAGE CHANGES (motion F3): named `tabbar` for the view transition, which `app.css` does not
  animate, so the page's two pictures pass under it and its labels never blink.

  Safe-area insets are paid exactly once, on the fixed element only. Paying twice is a real, easy bug.
-->
<script lang="ts">
  import { litSlide } from '../motion/lit.ts';
  import { arrive } from '$lib/motion/index.ts';
  import { at, here as inside } from '../at.ts';
  import { page } from '$app/state';
  import Icon from '../ui/Icon.svelte';
  import { isHere, placeOf, WORK, type FlatItem } from '../nav.ts';
  import { openPalette } from '../palette/open.svelte.ts';
  import { placeGlyph } from './place-glyph.ts';

  let {
    tabs,
    menu,
    needs = 0,
    working = 0,
    nowhere = false,
  }: {
    /** The four tabs, as `tabsOf` reads them from the rail's places. */
    tabs: readonly FlatItem[];
    /** Where More opens: the More page. */
    menu: string;
    /** What needs the person: Work wears it in the red. */
    needs?: number;
    /** How many agents are at work now: Agents wears it in the green. */
    working?: number;
    /** The address names no page here (`AppFrame`'s `stray`): no tab is lit, More neither. */
    nowhere?: boolean;
  } = $props();

  const words = {
    more: 'More',
    search: 'Search or ask',
    needs: (n: number) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'needs' : 'need'} you`,
    working: (n: number) => `${n.toLocaleString('en-GB')} at work`,
  } as const;

  /* COMPARED INSIDE THE RECORD, the address with the base and the slug taken off (`lib/at.ts`). */
  const path = $derived(placeOf(inside(page.url.pathname), page.url.searchParams));
  const lit = $derived(nowhere ? null : (tabs.find((t) => isHere(t, path))?.key ?? null));
  const nameOf = (t: FlatItem): string => t.key.replace(/^section:/u, '').trim().toLowerCase();
  /* WHAT NEEDS YOU IS WORK'S OWN READ, so it is worn by the tab that opens the Work screen, as the sidebar wears it. */
  const dotOf = (t: FlatItem): { n: number; tone: 'needs' | 'live'; said: string } | null => {
    if (t.href === WORK && needs > 0) return { n: needs, tone: 'needs', said: words.needs(needs) };
    if (nameOf(t) === 'agents' && working > 0) return { n: working, tone: 'live', said: words.working(working) };
    return null;
  };
</script>

<div class="tabbar">
  <nav class="tabs" aria-label="Record" {@attach litSlide('.tab[aria-current="page"]', { fill: 'var(--tab-on)' })}>
    {#each tabs as tab (tab.key)}
      {@const dot = dotOf(tab)}
      <a class="tab tap" href={at(tab.href)} aria-current={lit === tab.key ? 'page' : undefined} in:arrive>
        <Icon name={placeGlyph(tab)} size="m" />
        <span class="tab-name">{tab.label}</span>
        {#if dot}<span class="tdot num" data-tone={dot.tone}><span aria-hidden="true">{dot.n > 99 ? '99+' : dot.n}</span><span class="sr-only">{dot.said}</span></span>{/if}
      </a>
    {/each}
    <a class="tab tap" href={at(menu)} aria-current={lit === null && !nowhere ? 'page' : undefined}>
      <Icon name="more" size="m" />
      <span class="tab-name">{words.more}</span>
    </a>
  </nav>
  <button type="button" class="tabsearch tap" aria-label={words.search} aria-keyshortcuts="Meta+K Control+K" onclick={openPalette}>
    <Icon name="search" size="m" />
  </button>
</div>

<style>
  /**
   * THE BAR: the capsule and the round search beside it, 8 apart, 14 off each side and floating over the home indicator.
   * `--tabbar` (style.css) is its height and its gap from the bottom edge, so what clears the bar still clears it.
   */
  .tabbar {
    --tab-on: color-mix(in oklab, var(--ink) 7%, transparent);
    position: fixed;
    inset-block-end: var(--tab-gap, 12px);
    inset-inline: calc(env(safe-area-inset-left) + 14px) calc(env(safe-area-inset-right) + 14px);
    z-index: var(--z-sheet);
    display: flex;
    gap: 8px;
    /* A HELD THUMB ON A TAB IS NOT A LINK TO PREVIEW OR WORDS TO SELECT, as an app's own tab bar is not. */
    -webkit-touch-callout: none;
    user-select: none;
  }

  /* THE KEYBOARD TAKES THE BOTTOM OF THE SCREEN: `a11y/keyboard.ts` sets `data-kb` for exactly the readers that go. */
  :global(html[data-kb]) .tabbar {
    display: none;
  }

  /* GLASS OVER THE WORK: the tile at two thirds, the chrome's film behind it, its edge and its tier. HELD STILL IN A PAGE
     CHANGE, each by its own name (`transitions.css` plays them nothing), and NAMED HERE AND NOT ON THE BAR AROUND THEM: a
     named element is a backdrop root, so named on `.tabbar` the glass blurred only the empty bar and the page's words
     showed through the labels sharp. */
  .tabs,
  .tabsearch {
    background: color-mix(in oklab, var(--tile) 66%, transparent);
    -webkit-backdrop-filter: var(--glass-filter);
    backdrop-filter: var(--glass-filter);
    box-shadow: var(--glass-edge), var(--elev-chrome);
  }

  .tabs {
    view-transition-name: tabbar;
    display: flex;
    flex: 1;
    align-items: center;
    box-sizing: border-box;
    min-inline-size: 0;
    block-size: var(--tab-h);
    padding: 4px;
    border-radius: var(--r-pill);
  }

  /* A 22px GLYPH OVER ITS CAPTION, 54 tall, the pill the tab is lit on. */
  .tab {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-inline-size: 0;
    block-size: calc(var(--tab-h) - 8px);
    padding: 0 2px;
    border-radius: var(--r-pill);
    color: var(--ink-2);
    font-size: calc(10.5px * var(--type, 1));
    font-weight: var(--fw-medium);
    line-height: calc(13 / 10.5);
    text-decoration: none;
  }

  .tab :global(.icon) {
    inline-size: 22px;
    block-size: 22px;
  }

  /* THE TAB YOU ARE ON: the red, on a soft wash that glides from the tab you left (`litSlide`). */
  .tab[aria-current='page'],
  .tab:active {
    background: var(--tab-on);
    color: var(--red);
  }

  .tab-name {
    max-inline-size: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* WHAT A TAB CARRIES, ON ITS GLYPH'S CORNER: Work's in the red, Agents' in the green. */
  .tdot {
    position: absolute;
    inset-block-start: 4px;
    inset-inline-start: calc(50% + 6px);
    display: grid;
    place-items: center;
    box-sizing: border-box;
    min-inline-size: 16px;
    block-size: 16px;
    padding-inline: 4px;
    background: var(--red-fill);
    border-radius: var(--r-pill);
    color: var(--on-red);
    font-size: calc(10px * var(--type, 1));
    font-weight: var(--fw-semi);
    line-height: 1;
  }

  .tdot[data-tone='live'] {
    background: var(--good);
    color: var(--tile);
  }

  /* SEARCH AND ASK: a circle as tall as the capsule, its glyph in the second ink. */
  .tabsearch {
    view-transition-name: tabsearch;
    display: grid;
    flex: none;
    place-items: center;
    inline-size: var(--tab-h);
    block-size: var(--tab-h);
    padding: 0;
    border: 0;
    border-radius: 50%;
    color: var(--ink-2);
    cursor: pointer;
  }

  .tabsearch :global(.icon) {
    inline-size: 22px;
    block-size: 22px;
  }

  /* THE NARROWEST PHONES: the captions take the tab's whole width. */
  @media (width < 360px) {
    .tab {
      padding-inline: 0;
    }

    :global(html[data-text='md']) .tab {
      font-size: calc(9.5px * var(--type, 1));
    }
  }

  /* A VERY SHORT WINDOW (a phone on its side, a laptop at 400% zoom): the bar goes down to its glyphs, each still a 44
     tall target with its name for a screen reader. */
  @media (height < 360px) {
    :global(:root) {
      --tab-h: 52px;
    }

    .tab-name {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }

  .sr-only {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* FORCED COLOURS KEEP THE BAR'S EDGE, and the tab you are on an outline of its own. */
  @media (forced-colors: active) {
    .tabs,
    .tabsearch {
      border: 1px solid CanvasText;
    }

    .tab[aria-current='page'] {
      outline: 1px solid CanvasText;
      outline-offset: -4px;
    }
  }
</style>

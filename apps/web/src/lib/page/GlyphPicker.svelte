<!--
  Pick an icon: a block's, or a row's mark. Every icon of the set and of the library, nine thousand, in one grid.

  WHAT IT SHOWS FIRST. Given what the row is (`about`: its name and what it says of itself), the icons that fit it
  (`suggestIcons`), then the ones picked last on this device, then every category in the catalog's order, each under
  its heading. A word typed finds by name, alias and tag (`glyph-pick.ts`), best first. The row of categories above
  the grid jumps to one, and says which is in view.

  ONLY WHAT IS IN VIEW IS DRAWN. The grid is laid out in rows (`pickerRows`) and only the rows on screen and a few past
  them are in the page, so nine thousand icons scroll as smoothly as forty. The picker tells the library every name it
  holds and which shard draws each, so an icon in view fetches its shard of a few kilobytes and nothing else.

  ONE CHOICE, ONE TAB STOP. The arrow keys walk the grid, a row down keeps the column, Home and End go to the ends and
  Page Up and Down a screen; Enter or Space picks. Down from the search field enters the grid, and Enter there picks the
  first found. Only the icon under focus is in the tab order, so Tab leaves the grid in one press.

  THE PICKED ONE CARRIES A MARK AND A WORD, never a colour alone: a check on its tile and the line above the grid saying
  "Chosen" and its name. Each icon is labelled by its name. For a mark (`marks`) no control is offered.

  Reached only by a dynamic import (`BlockEditor.svelte`, `PictureSheet.svelte`), so nothing here is in what every
  screen loads.
-->
<script lang="ts" module>
  import { GLYPH_NAMES } from 'braindog-render/glyphs/names';
  import { learnWholeLibrary } from 'braindog-render/glyphs/library';
  import { indexCatalog } from 'braindog-render/glyphs/library-load';
  import { SHARD_COUNTS } from 'braindog-render/glyphs/catalog';
  import { pickerNames } from './glyph-pick.ts';

  /* THE PICKER HOLDS THE CATALOG, so the library learns every name and its shard once, the first time it opens. */
  let taught = false;
  function teach(): void {
    if (taught) return;
    taught = true;
    const names = pickerNames();
    learnWholeLibrary(names.filter((n) => !GLYPH_NAMES.has(n)));
    indexCatalog(names, SHARD_COUNTS);
  }
</script>

<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { suggestIcons } from 'braindog-render/glyphs/suggest';
  import Icon from '$lib/ui/Icon.svelte';
  import type { IconName } from '$lib/ui/icons.ts';
  import {
    GLYPH_WORDS,
    RECENT_KEY,
    ROW_HEIGHTS,
    pickerCategories,
    pickerFind,
    pickerIcon,
    pickerRows,
    placeOf,
    recentRead,
    recentWith,
    rowAt,
    stepRow,
    type PickSection,
  } from './glyph-pick.ts';

  let {
    value = null,
    onpick,
    about = null,
    marks = false,
  }: {
    /** The icon worn now, or `null` for none. */
    value?: string | null;
    /** Called with the icon picked. */
    onpick: (name: string) => void;
    /** What the row is, for the icons suggested first: its name, and what it says of itself. */
    about?: { name: string; notes?: string | undefined } | null | undefined;
    /** Picking a row's mark, which is never a control. */
    marks?: boolean;
  } = $props();

  teach();

  const uid = $props.id();

  /** A cell of the grid: a 44 square and the gap beside it. */
  const CELL = 48;
  /** How far past the view rows are drawn, so a quick scroll never shows a blank. */
  const AHEAD = 240;

  let query = $state('');
  let recent = $state<string[]>([]);
  onMount(() => {
    try {
      recent = recentRead(localStorage.getItem(RECENT_KEY));
    } catch {
      recent = [];
    }
  });

  const categories = $derived(pickerCategories(marks));
  const suggested = $derived(about && about.name.trim() !== '' ? suggestIcons(about.name, 12, { about: about.notes ?? '' }) : []);
  const found = $derived(query.trim() === '' ? null : pickerFind(query, marks));

  const sections = $derived.by((): PickSection[] => {
    if (found !== null) return [{ id: 'found', label: GLYPH_WORDS.found, icon: 'search', names: found }];
    const offered = recent.filter((n) => !marks || pickerIcon(n)?.control === false);
    return [
      ...(suggested.length > 0 ? [{ id: 'suggested', label: GLYPH_WORDS.suggested, icon: 'lightbulb', names: suggested }] : []),
      ...(offered.length > 0 ? [{ id: 'recent', label: GLYPH_WORDS.recent, icon: 'history', names: offered }] : []),
      ...categories,
    ];
  });

  let width = $state(0);
  let viewH = $state(352);
  let scrollTop = $state(0);
  let scroller = $state<HTMLElement | null>(null);
  let finder = $state<HTMLInputElement | null>(null);

  const cols = $derived(Math.max(4, Math.floor((width + CELL - 44) / CELL)));
  const laid = $derived(pickerRows(sections, cols));
  const first = $derived(rowAt(laid.rows, Math.max(0, scrollTop - AHEAD)));
  const last = $derived(rowAt(laid.rows, scrollTop + viewH + AHEAD));
  const drawn = $derived(laid.rows.slice(first, last + 1));
  /* THE CATEGORY IN VIEW, which its button on the row says. */
  const inView = $derived(laid.rows[rowAt(laid.rows, scrollTop + 1)]?.section ?? null);

  /* THE ICON UNDER FOCUS, which is the one tab stop: the one moved to while it is drawn, else the picked one, else the
     first drawn. */
  let at = $state<number | null>(null);
  const drawnFrom = $derived(drawn.find((r) => r.kind === 'icons')?.first ?? 0);
  const drawnTo = $derived.by(() => {
    const r = drawn.findLast((x) => x.kind === 'icons');
    return r && r.kind === 'icons' ? r.first + r.names.length - 1 : -1;
  });
  const isDrawn = (i: number): boolean => i >= drawnFrom && i <= drawnTo;
  const stop = $derived.by(() => {
    if (at !== null && at < laid.order.length && isDrawn(at)) return at;
    const v = value === null ? -1 : laid.order.indexOf(value);
    return v >= 0 && isDrawn(v) ? v : drawnFrom;
  });

  /* A NEW WORD STARTS AT THE TOP. */
  $effect(() => {
    void found;
    at = null;
    if (scroller) scroller.scrollTop = 0;
    scrollTop = 0;
  });

  /** Brings the row holding the `i`th icon into view, then focuses it. */
  async function moveTo(i: number) {
    const n = Math.max(0, Math.min(laid.order.length - 1, i));
    const place = placeOf(laid.rows, n);
    if (!place || !scroller) return;
    const row = laid.rows[place.row]!;
    const above = laid.rows[place.row - 1];
    const top = above?.kind === 'head' ? above.top : row.top;
    if (top < scroller.scrollTop) scroller.scrollTop = top;
    else if (row.top + ROW_HEIGHTS.icons > scroller.scrollTop + viewH) scroller.scrollTop = row.top + ROW_HEIGHTS.icons - viewH;
    scrollTop = scroller.scrollTop;
    at = n;
    await tick();
    scroller.querySelector<HTMLButtonElement>(`[data-at="${n}"]`)?.focus();
  }

  function pick(name: string) {
    onpick(name);
    recent = recentWith(recent, name);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    } catch {
      /* A device that keeps nothing still picks. */
    }
  }

  function onkey(event: KeyboardEvent, i: number) {
    const page = Math.max(1, Math.floor(viewH / ROW_HEIGHTS.icons) - 1);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = i + 1;
    else if (event.key === 'ArrowLeft') next = i - 1;
    else if (event.key === 'ArrowDown') next = stepRow(laid.rows, i, 1);
    else if (event.key === 'ArrowUp') {
      next = stepRow(laid.rows, i, -1);
      if (next === i) {
        event.preventDefault();
        finder?.focus();
        return;
      }
    } else if (event.key === 'PageDown' || event.key === 'PageUp') {
      next = i;
      for (let k = 0; k < page; k++) next = stepRow(laid.rows, next, event.key === 'PageDown' ? 1 : -1);
    } else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = laid.order.length - 1;
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      pick(laid.order[i]!);
      return;
    }
    if (next === null) return;
    event.preventDefault();
    void moveTo(next);
  }

  function onfind(event: KeyboardEvent) {
    if (event.key === 'ArrowDown' && laid.order.length > 0) {
      event.preventDefault();
      void moveTo(0);
    } else if (event.key === 'Enter' && found !== null && found.length > 0) {
      event.preventDefault();
      pick(found[0]!);
    }
  }

  /** Jumps to a category's heading, with any word typed taken away first. */
  async function jump(id: string) {
    if (query !== '') {
      query = '';
      await tick();
    }
    const head = laid.rows.find((r) => r.kind === 'head' && r.section === id);
    if (!head || !scroller) return;
    scroller.scrollTop = head.top;
    scrollTop = scroller.scrollTop;
  }

  /* THE ROW OF CATEGORIES IS ONE TAB STOP TOO, walked by the arrow keys, as a toolbar is. */
  let catAt = $state(0);
  let cats = $state<HTMLElement | null>(null);
  function oncat(event: KeyboardEvent, i: number) {
    const n = categories.length;
    const next = event.key === 'ArrowRight' ? (i + 1) % n : event.key === 'ArrowLeft' ? (i - 1 + n) % n : event.key === 'Home' ? 0 : event.key === 'End' ? n - 1 : null;
    if (next === null) return;
    event.preventDefault();
    catAt = next;
    cats?.querySelectorAll<HTMLButtonElement>('.cat')[next]?.focus();
  }

  const titleOf = (name: string): string => {
    const aka = pickerIcon(name)?.aka ?? [];
    return aka.length > 0 ? `${name} (${aka.join(', ')})` : name;
  };
</script>

<div class="picker">
  <label class="label" for="{uid}-find">{GLYPH_WORDS.find}</label>
  <div class="field">
    <input
      id="{uid}-find"
      class="field-input"
      type="search"
      bind:value={query}
      bind:this={finder}
      placeholder={GLYPH_WORDS.findHint}
      autocomplete="off"
      spellcheck="false"
      aria-controls="{uid}-grid"
      onkeydown={onfind}
    />
  </div>

  <div class="cats" role="toolbar" aria-label={GLYPH_WORDS.categories} bind:this={cats}>
    {#each categories as c, i (c.id)}
      <button
        type="button"
        class="cat"
        aria-label={c.label}
        title={c.label}
        tabindex={i === catAt ? 0 : -1}
        aria-current={found === null && inView === c.id ? 'true' : undefined}
        onclick={() => {
          catAt = i;
          void jump(c.id);
        }}
        onkeydown={(e) => oncat(e, i)}
      >
        <Icon name={c.icon as IconName} size="s" />
      </button>
    {/each}
  </div>

  <p class="picked-line">
    {#if value}<Icon name="check" size="s" />{GLYPH_WORDS.picked}: <strong>{value}</strong>{/if}
    {#if found !== null}<span class="count" role="status">{found.length === 0 ? GLYPH_WORDS.nothing(query.trim()) : GLYPH_WORDS.count(found.length)}</span>{/if}
  </p>

  <div
    id="{uid}-grid"
    class="pk-grid"
    role="listbox"
    aria-label={GLYPH_WORDS.all}
    bind:this={scroller}
    bind:clientWidth={width}
    bind:clientHeight={viewH}
    onscroll={(e) => (scrollTop = e.currentTarget.scrollTop)}
  >
    <div class="pk-space" style:block-size="{laid.height}px">
      {#each drawn as row (row.kind === 'head' ? `h:${row.section}` : `r:${row.section}:${row.first}`)}
        {#if row.kind === 'head'}
          <div class="pk-head" style:transform="translateY({row.top}px)" aria-hidden="true"><Icon name={row.icon as IconName} size="s" /><span>{row.label}</span></div>
        {:else}
          <div class="pk-row" role="none" style:transform="translateY({row.top}px)" style:grid-template-columns="repeat({cols}, 44px)">
            {#each row.names as name, k (name)}
              {@const i = row.first + k}
              {@const picked = name === value}
              <button
                type="button"
                class="glyph"
                role="option"
                aria-selected={picked ? 'true' : 'false'}
                aria-label={name}
                aria-setsize={laid.order.length}
                aria-posinset={i + 1}
                title={titleOf(name)}
                tabindex={i === stop ? 0 : -1}
                data-at={i}
                data-on={picked ? '' : undefined}
                onclick={() => pick(name)}
                onfocus={() => (at = i)}
                onkeydown={(e) => onkey(e, i)}
              >
                <Icon name={name as IconName} size="m" />
                {#if picked}<span class="mark"><Icon name="check" size="s" /></span>{/if}
              </button>
            {/each}
          </div>
        {/if}
      {/each}
    </div>
  </div>
</div>

<style>
  .picker {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-inline-size: 0;
  }

  .label {
    margin: 0;
    color: var(--ink-2);
    font-family: var(--font-ui);
    font-size: var(--fs-meta);
    font-weight: 500;
  }

  /* THE CATEGORIES, ONE ROW OF SQUARES that scrolls sideways where the sheet is narrow; the one in view takes the
     selection wash. */
  .cats {
    display: flex;
    gap: 2px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: thin;
    padding-block-end: 2px;
  }

  .cat {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 2.25rem;
    block-size: 2.25rem;
    padding: 0;
    background: none;
    border: 0;
    border-radius: var(--r-ctl);
    color: var(--ink-3);
    cursor: pointer;
  }

  .cat:hover {
    background: var(--hover);
    color: var(--ink);
  }

  .cat[aria-current='true'] {
    background: var(--chosen);
    color: var(--ink);
  }

  .cat:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .picked-line {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    min-block-size: 1.25rem;
    margin: 0;
    color: var(--ink);
    font-size: var(--fs-body);
  }

  .count {
    margin-inline-start: auto;
    color: var(--ink-2);
    font-size: var(--fs-meta);
  }

  /* THE GRID SCROLLS IN PLACE, so the sheet's own buttons stay where they were; on a phone it takes under half the
     screen, so the keyboard and the field both fit above it. ITS CLASSES ARE `pk-`, because the skin's own `.grid` and
     `.row` (`packages/skin/blocks.css`) pad a row and rule a line under it on every screen. */
  .pk-grid {
    position: relative;
    block-size: min(22rem, 46dvh);
    overflow-y: auto;
    overscroll-behavior: contain;
    contain: strict;
  }

  .pk-space {
    position: relative;
  }

  .pk-head,
  .pk-row {
    position: absolute;
    inset-block-start: 0;
    inset-inline: 0;
  }

  .pk-head {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    block-size: 34px;
    padding-block-start: var(--sp-2);
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: 500;
  }

  .pk-row {
    display: grid;
    gap: 4px;
    justify-content: space-between;
  }

  /* AN ICON IS A FLAT SQUARE, radius 8 as every button is; the picked one takes the selection wash and a check. ITS
     COLUMN'S WIDTH, said here, because the skin's own `.glyph` (a tone's dot, `packages/skin/blocks.css`) is a 6px dot,
     and on a page that draws one every cell of the picker was cut to it. */
  .glyph {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: 44px;
    block-size: 44px;
    padding: 0;
    background: none;
    border: 0;
    border-radius: var(--r-ctl);
    color: var(--ink-2);
    cursor: pointer;
  }

  .glyph:hover {
    background: var(--hover);
    color: var(--ink);
  }

  .glyph[data-on] {
    background: var(--chosen);
    color: var(--link);
  }

  .glyph:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .mark {
    position: absolute;
    inset-block-start: 2px;
    inset-inline-end: 2px;
    display: grid;
    place-items: center;
    color: var(--link);
  }

  .mark :global(.icon[data-size]) {
    inline-size: 12px;
    block-size: 12px;
  }
</style>

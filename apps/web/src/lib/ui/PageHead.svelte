<!--
  The page header: the page's name with its icon, its count, the actions at the right of the
  name, and under them the one sentence that says what is true today.

  A HEADER, NOT A HERO. The sentence is said once, at 17 in body text, under a 28px name: figures in it a step heavier and
  only the phrase that needs the reader in the red. No card round any of it.

  The title is `page.title` else `register.name`, NEVER an id. NOR DOES AN ID FOLLOW IT: a person reads a name here, and
  an id lives in a row's Details and in "Copy link" (19 §9). The count says `n of N`, and the `+` when it is a floor.

  THE ACTIONS ARE THE PAGE'S OWN: one primary, and the rest behind its "⋯", which the page hands over as `actions`. The
  "⋯" is always drawn and always named ("More"), 32 square from 900px and 44 on a phone, and a phone's primary is its
  glyph alone in a 44px red square. They stay on the name's row and never wrap under it.

  ONE SHAPE, THE PAGE'S OWN (the rewrite of 2 Dec). There is no bar over the work beside the sidebar and none on a
  phone: the head is the page's name at 28/32 and one quiet line, the sentence at 13 in the third ink, figures a step
  heavier and the phrase that needs the reader in the red. From 900px the line stands on the name's baseline and the
  actions at the row's end; on a phone the line goes under the name, and at the row's end come who else is here, the
  bell and the face. The head scrolls away with the page. A page under another has its way back over the name, a chevron
  and the parent's name on a phone.

  THE SENTENCE HOLDS ITS ROOM WHILE IT IS ON ITS WAY (motion F2.2): until the screen settles a page that has not said one
  yet keeps an empty line, so the tiles under the head never jump down when it lands.

  THE NAME TAKES FOCUS AFTER A MOVE (motion F5.1): the `h1` is focusable by script (`tabindex="-1"`), so the layout puts a
  keyboard there after every link, and a pointer never sees a ring on it.

  A NAME BREAKS BETWEEN ITS WORDS, never inside one: "Invoice 2026-041" broke after the hyphen, as "2026-" and "041".

  `well` DRAWS AN ICON WELL BEFORE THE NAME (a project's page), and `headless` DRAWS NO NAME ROW at all, only the back
  link and the actions, for a page whose own hero holds the `h1`.

  `tiled` HANDS THE NAME ROW TO THE PAGE'S LEAD TILE (`PageBody`'s `leadHead`): the name, its count and the page's own
  buttons are drawn inside the tile its sentence opens. What `actions` still holds (the arranging controls, which only
  show while a page is arranged) stays in the page, in no box of its own, so nothing it holds is mounted twice.

  WHERE A BAR SAYS THE NAME (`barTitled`: the one-button shape's top bar on a desk, the iPhone app's native bar) THE PAGE
  DOES NOT SAY IT AGAIN (29 October: "the title showing twice"). The `h1` stays here unseen for a screen reader and for
  the focus a move puts on it, and the sentence takes the name's row, the page's actions at its end. `named` is the
  exception: a page whose name is its content (a question, a row, a run) keeps its name as its heading.

  `below` IS WHAT GOES UNDER THE SENTENCE: the line a task is typed into on a phone, or a page-level switch, full width.
  `led` AND `over` ARE KEPT FOR THE PAGES THAT PASS THEM, and change nothing: the header is the same on every page.
-->
<script lang="ts">
  import Icon from './Icon.svelte';
  import Define from './Define.svelte';
  import { at } from '../at.ts';
  import { page as pageState } from '$app/state';
  import { PAGE_MENU } from './context-menu.ts';
  /* A DOUBLE CLICK ON THE NAME RENAMES WHAT THE PAGE IS ABOUT, where the page says it can (`page-verbs.ts`). */
  import { renamesPage } from '../things/page-verbs.ts';
  import { inIosApp } from '../shell.ts';
  import { handOver } from '../shell/head-actions.ts';
  import HereFaces from '$lib/shell/HereFaces.svelte';
  import { barTitled, frame, narrow } from '../shell/frame.svelte.ts';
  import YouMenu from '../shell/YouMenu.svelte';
  import { partsOf, unstopped } from '../shell/headline.ts';
  import { settled } from './screen.svelte.ts';
  import type { Noun } from '$lib/define.svelte.ts';
  import type { IconName } from './icons.ts';
  import { untrack, type Snippet } from 'svelte';

  /* THE TITLE STANDS FOR THE PAGE: a right-click on it opens the page's own "…" (the first of the head's, the list's or the
     page's menu), and where the page has none, the link's verbs for its address. */
  const pageAddress = $derived(pageState.url.pathname + pageState.url.search);

  let {
    title,
    count,
    countOf,
    total,
    atLeast,
    kicker,
    back,
    sentence,
    needs,
    actions,
    below,
    define,
    well,
    headless = false,
    tiled = false,
    named = false,
    beside = false,
    heldLines = 2,
    silent = false,
    heldText,
  }: {
    title: string;
    /** Kept for the pages that pass it: the name is drawn without a glyph since the rewrite of 2 Dec. */
    icon?: IconName | undefined;
    /** Kept for the pages that pass it, with `icon`. */
    hue?: number | undefined;
    count?: number | undefined;
    /** What the count counts, said after it ("8 changes"), where a bare number beside the name would say nothing. */
    countOf?: ((n: number) => string) | undefined;
    total?: number | undefined;
    /**
     * Whether `count` is a floor rather than the answer: `Matches n of N` is exact when the grid holds the whole answer,
     * else `200+ of N` (50 §5.2). The `+` is the whole of the difference.
     */
    atLeast?: boolean | undefined;
    /** The parent's name on a detail page, or the section a page sits in. */
    kicker?: string | undefined;
    /** Where the kicker's parent is, as an app path. Given, the kicker is a link there and the phone bar's back link. */
    back?: string | undefined;
    /**
     * The screen's one sentence under the name: words, or a snippet whose urgent phrase is marked `data-needs`. "Four
     * things need you, and the backup vendor is 2 days late."
     */
    sentence?: string | Snippet | undefined;
    /** The phrase inside a `sentence` given as words that needs him, drawn in the red. */
    needs?: string | undefined;
    /**
     * A load-bearing noun this heading is the first sight of, explained once and never again, UNDER the `h1` and never
     * inside it (19 §6).
     */
    define?: Noun | undefined;
    /** The actions at the right of the name: one primary, the rest in the page's overflow. */
    actions?: Snippet | undefined;
    /** What sits under the sentence, the gutter's width: one line a thing, such as the line a task is typed into on a phone. */
    below?: Snippet | undefined;
    /** An icon well drawn before the name in place of the glyph (a project's own page). */
    well?: Snippet | undefined;
    /** No name row: the back link and the actions only, for a page whose own hero holds the `h1`. */
    headless?: boolean | undefined;
    /** The name row is the lead tile's: only `actions` is drawn here, without a box. */
    tiled?: boolean | undefined;
    /** The name is the page's content (a question, a row, a run): it stays here as the heading, even under a bar. */
    named?: boolean | undefined;
    /** On a phone the actions stay beside the face, not under the name: one small button, as Today's Reshape. */
    beside?: boolean | undefined;
    /** How many lines a sentence on its way holds on a phone: Today's says three things, so it holds three. */
    heldLines?: number | undefined;
    /**
     * NO SENTENCE IS ON ITS WAY (3 Nov): a list's head says none since its count sentence went, so it holds no room
     * while the screen reads, and nothing under the name moves up when the rows land.
     */
    silent?: boolean | undefined;
    /**
     * The words the sentence on its way is most like, where a page knows them before its read: set in the held line,
     * unseen, so it holds the room those words take at this width, and never less than `heldLines`.
     */
    heldText?: string | undefined;
    /** Kept for the pages that pass it: the header is drawn the same way with or without it. */
    led?: boolean | undefined;
    /** Kept for the pages that pass it: the header is drawn the same way with or without it. */
    over?: boolean | undefined;
  } = $props();

  /* THE KICKER OVER THE TITLE IS DROPPED WHEN IT SAYS THE TITLE AGAIN: "Work" over "Work" names where you already are.
     The phone's back link keeps it, since that is a way out. */
  const crumb = $derived(kicker && kicker.trim().toLowerCase() !== title.trim().toLowerCase() ? kicker : undefined);

  /* THE NAME, A WORD AT A TIME: each is drawn as one piece, so a line never ends inside one (a hyphen is a place a
     browser may break at), and one longer than the row still breaks inside itself rather than running off the screen. */
  const nameWords = $derived(title.split(/\s+/u).filter((w) => w !== ''));

  const counted = $derived(Boolean(count || total));

  /* THE PAGE'S NAME AND ITS COUNT, FOR THE BAR'S CRUMB: said while this head is drawn, and taken back when it goes. A
     named page says neither, so the crumb ends at the place it sits in. */
  const figure = $derived(
    counted ? `${(count ?? 0).toLocaleString('en')}${atLeast ? '+' : ''}${total !== undefined && (atLeast || total !== count) ? ` of ${total.toLocaleString('en')}` : ''}` : '',
  );
  $effect(() => {
    if (named) return;
    const said = title;
    const fig = figure;
    frame.title = said;
    frame.figure = fig;
    return () => {
      if (frame.title === said) frame.title = '';
      if (frame.figure === fig) frame.figure = '';
    };
  });
  /* A NAMED PAGE'S WAY BACK IS THE CRUMB'S TRAIL where no sidebar row is lit (`crumbOf`'s `up`). */
  $effect(() => {
    if (!named || !kicker || !back) return;
    const up = { label: kicker, href: back };
    frame.up = up;
    return () => {
      if (frame.up === up) frame.up = null;
    };
  });

  /* WHETHER THE BAR SAYS THIS PAGE'S NAME, so the name row here is the sentence and the actions, and the `h1` unseen. */
  const titled = $derived(!named && !headless && !tiled && barTitled());
  /* WHO ELSE IS HERE, AND ON A PHONE THE BELL AND THE FACE, at the end of the name's row: the desk's are the sidebar's.
     Not where a bar says the name, which holds them, nor on a lead tile's row, which is the page's. */
  const yours = $derived(!titled && !tiled && !inIosApp && !frame.crumbed);

  /* ON A DESK WITH THE CRUMB IN THE ONE-BUTTON SHAPE'S BAR, the head draws no way back of its own. */
  const crumbed = $derived(frame.crumbed && !narrow.current);
  /* A HEAD IS DRAWN, so on a phone the banners are this head's to draw under its bar and not the shell's (collab pass 2). */
  $effect(() => {
    untrack(() => (frame.heads += 1));
    return () => untrack(() => (frame.heads -= 1));
  });
  /* THE SENTENCE AS WORDS, cut into its figures and the phrase that needs him (`shell/headline.ts`). */
  const parts = $derived(typeof sentence === 'string' ? partsOf(unstopped(sentence), needs) : null);

  /* A SENTENCE ON ITS WAY HOLDS ITS ROOM, and only while the screen is reading for the first time: a page that settles
     with nothing to say gives the line back, and it never comes back. `settled()` goes the moment a press moves away and
     on any read of the same screen (a filter), and the line coming back on the press dropped the whole page about 60px. */
  let drewOnce = $state(false);
  $effect.pre(() => {
    if (settled() !== undefined) drewOnce = true;
  });
  const held = $derived(!silent && sentence === undefined && !drewOnce);

  /* ON A DESK, A TITLED HEAD WITH NO SENTENCE PUTS ITS BUTTONS IN THE TOP BAR, beside the name the bar already says
     (space pass, 4 Nov): with the sentence gone, Share and the "⋯" stood alone on a row of their own under the bar. */
  const inBar = $derived(titled && !narrow.current && !inIosApp && Boolean(actions) && !sentence);
  /* ON A PHONE THE NAME'S ROW HOLDS THE FACE ALONE (the mockup of 2 Dec): the page's buttons, its red + among them, stand
     at the end of its line under the name, still on the screen, and that line runs the screen's width. A page whose one
     button is a small glyph (`beside`, Today's Reshape) keeps it beside the face, as that mockup draws it. */
  const actsInLine = $derived(narrow.current && !inIosApp && !titled && !headless && !tiled && !beside);
  $effect(() => {
    if (!inBar) return;
    const s = barActions;
    frame.actions = s;
    return () => {
      if (frame.actions === s) frame.actions = null;
    };
  });

  /* IN THE IPHONE APP THE BUTTONS GO UP INTO NATIVE'S BAR beside the name it says (`shell/head-actions.ts`). The row stays
     here, unseen and out of the flow, so a press and the menu it opens still work; a head whose name is its own content
     keeps its row, and so does one whose row holds a field. */
  let actionsRow = $state<HTMLElement>();
  let handed = $state(false);
  $effect(() => {
    if (!inIosApp || !actionsRow || named || tiled || !(titled || headless)) return;
    return handOver(actionsRow, (on) => (handed = on));
  });

</script>

<!-- THE SHELL'S BANNERS, OVER THE HEAD ON A PHONE (collab pass 2, 2 Nov): on a desk the shell draws them over the work. In
     the iPhone app they head the page under native's bar. -->
{#if narrow.current && frame.banners}<div class="head-banners">{@render frame.banners()}</div>{/if}
{#if crumb && !headless && !tiled && !crumbed && !titled}
  <!-- THE WAY BACK, OVER THE NAME and scrolling with the page: on a phone a chevron and the parent's name. -->
  {#if back}
    <a class="kicker kicker-link tap" href={at(back)}><span class="back-mark kicker-mark" aria-hidden="true"><Icon name="chevron" size="m" /></span>{crumb}</a>
  {:else}
    <p class="kicker">{crumb}</p>
  {/if}
{/if}
{#if tiled && narrow.current && !inIosApp && !frame.crumbed}
  <!-- ON A PHONE A PAGE WHOSE NAME IS ITS LEAD TILE'S STILL HAS THE FACE, on a row of its own over it. -->
  <div class="tiled-you"><span class="head-you"><HereFaces /><YouMenu phone /></span></div>
{/if}
<header class="page-head" data-titled={titled ? '' : undefined} data-kicked={crumb && !headless && !titled ? '' : undefined} data-headless={headless ? '' : undefined} data-tiled={tiled ? '' : undefined} data-handed={handed ? '' : undefined}>
  <div class="head-main">
    {#if tiled}
      <!-- THE NAME IS THE LEAD TILE'S. -->
    {:else if headless}
      {#if back && kicker && !crumbed && !inIosApp}
        <a class="head-back tap" href={at(back)}><span class="back-mark"><Icon name="chevron" size="m" /></span>{kicker}</a>
      {/if}
    {:else if titled}
      <!-- THE NAME IS THE BAR'S: the `h1` is here for a screen reader and the focus a move lands, and the sentence stands
           in the name's row. -->
      <h1 class="name-unseen" tabindex="-1" {@attach renamesPage}>{title}</h1>
      {#if sentence}
        <p class="page-said head-said">{@render said()}</p>
      {:else if held && !inBar}
        <p class="page-said head-said" data-held aria-hidden="true" style:--held-lines={heldLines}>{#if heldText}<span class="held-words">{heldText}</span>{/if}</p>
      {/if}
    {:else}
      <!-- The `dir="auto"` is on a SPAN around the title, not on the `h1`: the title came from whoever typed it, the well
           beside it is ours, and the attribute on the `h1` would resolve the direction of our own well too. -->
      <div class="name-row" data-thing={pageAddress} data-menu-host={PAGE_MENU}>
        <h1 class="page-name" tabindex="-1" {@attach renamesPage}
          >{#if well}<span class="name-well">{@render well()}</span
            >{/if}<span class="name-words" dir="auto">{#each nameWords as word, n}{n > 0 ? ' ' : ''}<span class="word">{word}</span>{/each}</span>
        </h1>
        <!--
          A COUNT OF NOTHING OVER AN EMPTY STATE IS THE SAME FACT TWICE, so a bare zero goes and a zero with a total beside
          it stays: `0 of 38` is a filter that matched nothing over a list that holds thirty-eight rows (19 §6).
        -->
        {#if counted}
          <p class="count num">
            {(count ?? 0).toLocaleString('en')}{#if countOf}{' '}{countOf(count ?? 0)}{/if}{#if atLeast}<span class="more-sign">+</span>{/if}{#if total !== undefined && (atLeast || total !== count)}<span
                class="of">&nbsp;of {total.toLocaleString('en')}</span
              >{/if}
          </p>
        {/if}
        <!-- THE ONE QUIET LINE, on the name's baseline from 900px and under it on a phone. -->
        {#if sentence}
          <p class="page-said head-line">{@render said()}</p>
        {:else if held}
          <p class="page-said head-line" data-held aria-hidden="true" style:--held-lines={heldLines}>{#if heldText}<span class="held-words">{heldText}</span>{/if}</p>
        {/if}
        {#if actsInLine && actions}<div class="head-actions head-acts-line" bind:this={actionsRow}>{@render actions()}</div>{/if}
      </div>
    {/if}
    {#if (actions && !inBar && !actsInLine) || yours}
      <!-- THE END OF THE ROW: the page's buttons, then who else is here, and on a phone the face. -->
      <div class="head-end" data-you-only={actsInLine || !actions || inBar ? '' : undefined}>
        {#if actions && !inBar && !actsInLine}<div class="head-actions" bind:this={actionsRow}>{@render actions()}</div>{/if}
        {#if yours}
          <span class="head-you"><HereFaces />{#if narrow.current}<YouMenu phone />{/if}</span>
        {/if}
      </div>
    {/if}
  </div>
</header>
{#snippet barActions()}<span class="head-actions desk-bar-actions">{@render actions?.()}</span>{/snippet}
{#snippet said()}
  {#if parts}{#each parts as part}{#if part.needs}<span class="needs" data-needs>{part.text}</span>{:else if part.fig}<span class="fig">{part.text}</span>{:else}{part.text}{/if}{/each}{:else if typeof sentence !== 'string' && sentence}{@render sentence()}{/if}
{/snippet}
<!-- A HEADLESS HEAD'S SENTENCE, UNDER ITS ROW: the page's hero holds the name. -->
{#if headless && sentence}
  <p class="page-said">{@render said()}</p>
{:else if headless && held}
  <p class="page-said" data-held aria-hidden="true" style:--held-lines={heldLines}>{#if heldText}<span class="held-words">{heldText}</span>{/if}</p>
{/if}
<!--
  THE DEFINITION IS READ ONCE, SO IT DOES NOT RIDE IN THE STICKY HEAD: read where it is met, it scrolls away with the
  list, and it still shows once and never again.
-->
{#if define}<p class="head-define"><Define noun={define} /></p>{/if}
{#if below}<div class="head-below">{@render below()}</div>{/if}

<style>
  /* Same size as the figure, dimmed: it modifies the number rather than being part of it. */
  .more-sign {
    color: var(--ink-3);
  }

  /* No margin of its own: it is either there or it is not. */
  .head-define {
    margin: 0;
    padding: var(--sp-2) var(--gutter) 0;
    max-inline-size: calc(var(--measure) + var(--gutter) * 2);
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  /* THE WAY BACK OVER THE NAME, in meta: 13 in the quiet ink, sentence case. The Mac app's title bar sits above it. */
  .kicker {
    display: flex;
    align-items: center;
    gap: 2px;
    inline-size: fit-content;
    margin: 0;
    padding: calc(var(--sp-4) + var(--shell-inset, 0px)) var(--gutter) 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    font-weight: var(--fw-regular);
    line-height: calc(18 / 13);
    text-decoration: none;
  }

  /* THE CHEVRON IS A PHONE'S: on a desk the parent's name alone says where it goes. */
  .kicker-mark {
    display: none;
  }

  /* A LINK IN THE KICKER'S OWN VOICE: quiet until it is pointed at, when it says it goes somewhere. */
  @media (hover: hover) and (pointer: fine) {
    .kicker-link:hover {
      color: var(--red);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }

  /**
   * THE HEAD SCROLLS AWAY WITH THE PAGE (the rewrite of 2 Dec): no band stays over the work. The Mac app's title bar sits
   * above it (`--shell-inset`, 0 in a browser), and a head drawn with no frame round it starts after the traffic lights
   * (`--shell-lead`).
   */
  .page-head {
    position: relative;
    box-sizing: border-box;
    padding: calc(var(--page-top) + var(--shell-inset, 0px)) var(--gutter) 0;
    padding-inline-start: max(var(--gutter), var(--shell-lead, 0px));
  }

  /* THE NAME ROW IS THE LEAD TILE'S: no box here, and what `actions` keeps is drawn in the page's flow, which while it
     is not being arranged is nothing but closed sheets. */
  .page-head[data-tiled],
  .page-head[data-tiled] .head-main,
  .page-head[data-tiled] .head-end,
  .page-head[data-tiled] .head-actions {
    display: contents;
  }

  /* ONLY UNDER A KICKER THAT IS DRAWN (rhythm, 3 Nov): the name sits 4 under its way back. */
  .kicker + .page-head[data-kicked] {
    padding-block-start: var(--sp-1);
  }

  /* THE NAME AND ITS LINE AT THE START, THE ACTIONS AT THE END, 16 apart (the mockup's `.phead`). */
  .head-main {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    min-block-size: 44px;
  }

  /* THE NAME, ITS COUNT AND ITS ONE LINE ON ONE BASELINE, 10 apart, the line wrapping under the name when the row is
     short of room. */
  .name-row {
    position: relative;
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 10px;
    row-gap: 2px;
    min-inline-size: 0;
  }

  /* 28/32 at 600 in the display face. A BLOCK AND NOT A FLEX ROW, so a name that wraps is text that wraps, with a well
     inline before the first word. */
  .page-name {
    display: block;
    min-inline-size: 0;
    margin: 0;
    color: var(--ink);
    font-family: var(--font-display);
    font-size: var(--fs-page);
    font-weight: var(--fw-semi);
    line-height: var(--lead-page);
    letter-spacing: var(--track-page);
    text-wrap: balance;
  }

  /* FOCUSED BY THE LAYOUT AFTER A MOVE, for a keyboard and a screen reader; a pointer never sees a ring here. */
  .page-name:focus:not(:focus-visible) {
    /* focus-ok: the heading takes focus by script after a page change; the ring stays for a keyboard. */
    outline: none;
  }

  /* ONE WORD, ONE PIECE (`nameWords`): a box of its own breaks only when it is wider than the row, and then inside itself. */
  .word {
    display: inline-block;
    max-inline-size: 100%;
    overflow-wrap: anywhere;
  }

  /* A PAGE ABOUT ONE THING WEARS ITS WELL BEFORE THE NAME, 12 from it. */
  .name-well {
    display: inline-grid;
    place-items: center;
    margin-inline-end: var(--sp-3);
    vertical-align: middle;
    color: var(--ink-2);
  }

  /* THE COUNT AND THE LINE: 13 at 500 in the quiet ink, on the name's baseline. */
  .count,
  .head-line {
    flex: none;
    margin: 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    line-height: calc(18 / 13);
  }

  .count {
    font-variant-numeric: tabular-nums;
  }

  /* THE SPACE IS A CHARACTER, AND IT HAS TO BE: a margin reads `10of 38` to a screen reader and a copy-paste. */
  .of {
    color: var(--ink-3);
  }

  /* A NAME SOMEBODY TYPED TAKES ITS DIRECTION FROM ITS FIRST LETTER, from the sheet (not `dir="auto"`, rewritten on
     every redraw). */
  .name-unseen {
    unicode-bidi: plaintext;
  }

  /* THE ACTIONS AND WHO IS HERE, 6 apart at the end of the name's row. A FLEX CHILD DOES NOT SHRINK BELOW ITS CONTENT
     UNLESS IT IS TOLD TO, and without the floor the row pushed the header off a 320px window. */
  .head-end,
  .head-actions,
  .head-you {
    display: flex;
    flex: none;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
    min-inline-size: 0;
  }

  .head-end {
    margin-inline-start: auto;
  }

  /* NOTHING HERE TO SHOW (no one else is here, and on a desk the bell and the face are the sidebar's): no room. */
  .head-you:not(:has(*)) {
    display: none;
  }

  /* HANDED TO NATIVE'S BAR: drawn nowhere and holding no room, but still there to be pressed and to anchor its menus. */
  .page-head[data-handed] .head-actions {
    position: fixed;
    inset-block-start: env(safe-area-inset-top);
    inset-inline-end: var(--gutter);
    margin: 0;
    opacity: 0;
    pointer-events: none;
  }

  /* IN THE DESK'S TOP BAR, beside the name: the bar's own 16 is the space before it. */
  .desk-bar-actions {
    margin-inline-start: 0;
  }

  /* A QUIET CONTROL BESIDE THE NAME IS A TILE-COLOURED RECTANGLE ON THE BOARD: no glass, no edge, no shadow. */
  .head-actions :global(.btn:is([data-weight='quiet'], [data-weight='glass'])),
  .head-actions :global(.segmented) {
    background: var(--tile);
    border-color: transparent;
    box-shadow: none;
  }

  @media (hover: hover) and (pointer: fine) {
    .head-actions :global(.btn:is([data-weight='quiet'], [data-weight='glass']):hover:not(:disabled)) {
      background: var(--hover);
    }
  }

  /* THE PAGE'S "⋯", ALWAYS DRAWN: a glass circle, its glyph in the second ink (ops 4.1, 3 Nov). */
  .head-actions :global(.head-more) {
    display: inline-grid;
    place-items: center;
    inline-size: var(--ctl-h);
    block-size: var(--ctl-h);
    background: var(--g-fill);
    -webkit-backdrop-filter: var(--g-bf);
    backdrop-filter: var(--g-bf);
    box-shadow: inset 0 0 0 0.5px var(--g-line);
    border-radius: var(--r-pill);
    color: var(--ink-2);
    opacity: 1;
    visibility: visible;
    transition: background var(--d-state) var(--ease-out);
  }

  @media (hover: hover) and (pointer: fine) {
    .head-actions :global(.menu-trigger:hover .head-more) {
      background: var(--hover);
    }
  }

  .head-actions :global(:is(.btn, .capture-open, .head-more, .menu-trigger)) {
    flex: none;
  }

  /* A PAGE WHOSE HERO HOLDS THE NAME: the back link and the actions only, on one 32px row. */
  .page-head[data-headless] .head-main {
    min-block-size: var(--ctl-h);
  }

  /* ITS BUTTONS ARE NATIVE'S, and in the app it draws no way back either, so no row is left. */
  .page-head[data-headless][data-handed] .head-main {
    min-block-size: 0;
  }

  .head-back {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-inline-size: 0;
    color: var(--ink-2);
    font-size: var(--fs-ctl);
    font-weight: var(--fw-medium);
    text-decoration: none;
  }

  .back-mark {
    display: inline-grid;
    flex: none;
    scale: -1 1;
  }

  /**
   * A HEADLESS HEAD'S SENTENCE, under its row: once, 17/24 at 400 in body text, lined up with the work. The figures in
   * it at 500 and the phrase that needs him in the red at 500, as in the quiet line. A reading measure.
   */
  .page-said {
    box-sizing: border-box;
    margin: var(--sp-2) 0 0;
    padding: 0 var(--gutter);
    max-inline-size: calc(75ch + var(--gutter) * 2);
    color: var(--ink);
    font-size: var(--fs-head);
    font-weight: var(--fw-regular);
    line-height: var(--lead-head);
    text-wrap: pretty;
  }

  /* THE QUIET LINE IN THE NAME'S ROW takes the row's own room, never a measure of its own, and wraps whole. */
  .page-said.head-line {
    flex: 0 1 auto;
    min-inline-size: 0;
    max-inline-size: 75ch;
    margin: 0;
    padding: 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    line-height: calc(18 / 13);
  }

  /* ITS ROOM HELD WHILE IT IS ON ITS WAY: one line. */
  .page-said[data-held] {
    min-block-size: 1lh;
  }

  .page-said.head-line[data-held] {
    flex: 1 1 8ch;
  }

  /* THE WORDS IT IS LIKELY TO SAY, set and unseen, so the room held is theirs. */
  .held-words {
    visibility: hidden;
  }

  .page-said :global(.fig) {
    font-weight: var(--fw-medium);
    font-variant-numeric: tabular-nums;
  }

  .page-said :global([data-needs]) {
    color: var(--red);
    font-weight: var(--fw-medium);
  }

  /* THE NAME THE BAR SAYS, kept for a screen reader and the focus a move lands, and drawn nowhere. */
  .name-unseen {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* THE NAME'S ROW WITHOUT THE NAME: the sentence, and the actions at its end. */
  .page-head[data-titled] .head-main {
    min-block-size: 0;
  }

  /* A SENTENCE WITH NO BUTTONS BESIDE IT STANDS WHERE ONE WITH BUTTONS DOES (AH34). */
  .page-head[data-titled]:not([data-handed]):has(.head-actions > :not(dialog), .head-said) .head-main {
    min-block-size: var(--ctl-h);
  }

  /* A HEAD WITH NOTHING TO SAY BUT ITS NAME draws no room of its own. A closed sheet the actions hold (the arranging
     controls' "Which list to show") is not something to say. */
  .page-head[data-titled]:is([data-handed], :not(:has(.head-actions > :not(dialog)))):not(:has(.head-said)) {
    padding-block-start: 0;
    /* AND THE WORK UNDER IT STARTS ON THE PAGE'S TOP STEP, not the head's gap. */
    margin-block-end: calc(var(--page-top) - var(--page-head-gap));
  }

  /* A SENTENCE ALONE ENDS WITH ITS LINE (cleanup, 3 Nov): it keeps the 36 row's place at the top. */
  .page-head[data-titled]:has(.head-said):is([data-handed], :not(:has(.head-actions > :not(dialog)))) .head-main {
    min-block-size: 0;
    padding-block-start: calc((var(--ctl-h) - var(--lead-head)) / 2);
  }

  .page-said.head-said {
    flex: 1 1 auto;
    min-inline-size: 0;
    margin: 0;
    padding: 0;
    max-inline-size: 75ch;
  }

  /* UNDER THE SENTENCE, in the gutter, a step below it. */
  .head-below {
    padding: var(--sp-3) var(--gutter) 0;
  }

  /* NOTHING UNDER THE SENTENCE, NO STEP FOR IT (cleanup, 3 Nov). */
  .head-below:not(:has(*)) {
    display: none;
  }

  @media (width < 900px) {
    /* THE PHONE'S HEAD (the mockup's `.phh`): the name and its line at the start, the actions, the bell and the face at
       the end, on the line's foot. The notch is the shell's, paid over the scroller (`AppFrame.svelte`). */
    .page-head {
      padding: var(--page-top) var(--gutter) 0;
    }

    p.kicker + .page-head[data-kicked],
    a.kicker + .page-head[data-kicked] {
      padding-block-start: 0;
    }

    /* WHERE THE ROW IS SHORT OF ROOM THE END GOES UNDER THE NAME, at the end, and the bell and the face under the
       buttons if they still do not fit: nothing runs off a narrow phone or a page zoomed to 400%. */
    .head-main {
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--sp-2) var(--sp-3);
    }

    /* THE 44 TARGETS CENTRED ON THE NAME'S 32 LINE, at the row's foot. */
    .head-end {
      flex: 0 1 auto;
      flex-wrap: wrap;
      row-gap: var(--sp-1);
      max-inline-size: 100%;
      margin-block-end: -6px;
    }

    /* THE NAME ON A LINE OF ITS OWN, its count and its line under it. */
    .page-name {
      flex: 1 0 100%;
    }

    .name-row {
      flex: 1 1 0;
      min-inline-size: 30%;
    }

    .page-said.head-line {
      flex-basis: auto;
    }

    /* THE FACE ALONE AT THE NAME'S END, centred on its line, and the name and its line under it the screen's width. */
    .head-main:has(> .head-end[data-you-only]) {
      position: relative;
    }

    .head-main:has(> .head-end[data-you-only]) .name-row {
      flex-basis: 100%;
    }

    .head-main:has(> .head-end[data-you-only]) .page-name {
      padding-inline-end: calc(var(--tap) + var(--sp-2));
    }

    .head-end[data-you-only] {
      position: absolute;
      inset-block-start: calc((var(--lead-page) - var(--tap)) / 2);
      inset-inline-end: 0;
      margin: 0;
    }

    /* THE PAGE'S BUTTONS AT THE END OF THE LINE UNDER THE NAME, the line taking the rest of the row. */
    .page-said.head-line:has(+ .head-acts-line) {
      flex: 1 1 0;
      min-inline-size: 0;
    }

    .head-acts-line {
      margin-inline-start: auto;
      margin-block: -8px;
      align-self: center;
    }

    /* A + THERE IS SMALL AND TINTED, the line's height, so it reads as the line's own and not a second face under the
       first; its press still the 44 square round it. */
    .head-acts-line :global(a.gcirc) {
      position: relative;
      inline-size: 28px;
      block-size: 28px;
      background: var(--red-tint);
      color: var(--red);
    }

    .head-acts-line :global(a.gcirc::before) {
      position: absolute;
      inset: -8px;
      content: '';
    }

    /* THE WAY BACK: a chevron and the parent's name, 15 at 500 in the second ink (the mockup's `.backb`). */
    .kicker {
      padding: max(0px, calc(var(--page-top) - 10px)) var(--gutter) 0;
      color: var(--ink-2);
      font-size: calc(15px * var(--type, 1));
      font-weight: var(--fw-medium);
    }

    .kicker-link {
      min-block-size: var(--tap);
      margin-inline-start: -4px;
    }

    .kicker-mark {
      display: inline-grid;
    }

    /* WHO ELSE IS HERE, THE BELL AND THE FACE, each on its 44 target, touching. */
    .head-you {
      gap: 0;
      margin-inline-end: calc(-1 * var(--sp-1));
    }

    .tiled-you {
      display: flex;
      justify-content: flex-end;
      padding: var(--page-top) var(--gutter) 0;
    }

    /* A BUTTON WITH A GLYPH IS THE GLYPH ALONE, in a 44px square, its words still its name to a screen reader. NEVER
       INSIDE A SHEET THE HEAD HOLDS (AH29). */
    .head-actions :global(.btn:has(.icon):not(dialog *)) {
      inline-size: var(--tap);
      min-inline-size: var(--tap);
      min-block-size: var(--tap);
      padding: 0;
      gap: 0;
      font-size: 0em;
    }

    .head-actions :global(.btn) {
      min-block-size: var(--ctl-h);
    }

    /* THE PAGE'S "+" IS A 36 RED CIRCLE with its 16px glyph, its hit box still the 44 of `.tap`. */
    .head-actions :global(.btn:is([data-weight='primary'], [data-weight='add']):has(.icon):not(dialog *)) {
      inline-size: 36px;
      min-inline-size: 36px;
      min-block-size: 36px;
      padding: 0;
      border-radius: var(--r-pill);
    }

    .head-actions :global(.btn[data-weight='primary']:has(.icon):not(dialog *) .icon[data-size]) {
      inline-size: var(--icon-m);
      block-size: var(--icon-m);
    }

    .head-actions :global(:is(.capture-open, .head-more)) {
      inline-size: var(--tap);
      block-size: var(--tap);
    }

    /* A QUIET GLYPH AND THE PAGE'S "⋯" ARE GLASS CIRCLES on the ground, 36 drawn in a 44 target (ops, 3 Nov). */
    .head-actions :global(.btn:has(.icon):is([data-weight='quiet'], [data-weight='glass']):not(dialog *)),
    .head-actions :global(.head-more) {
      inline-size: 36px;
      min-inline-size: 36px;
      block-size: 36px;
      min-block-size: 36px;
      padding: 0;
      border-radius: var(--r-pill);
      background: var(--g-fill);
      box-shadow: inset 0 0 0 0.5px var(--g-line);
      color: var(--ink);
    }

    .head-actions :global(.change-more) {
      inline-size: 36px;
      min-block-size: 36px;
      border-radius: var(--r-pill);
      color: var(--ink);
    }

    .head-actions :global(:is(.btn[data-weight='quiet'], .btn[data-weight='glass'], .change-more, .head-more) .icon[data-size]) {
      inline-size: 18px;
      block-size: 18px;
    }

    /* AND THE SHORTCUT HINT GOES, because below 900px there is no keyboard to press it with. */
    .head-actions :global(kbd) {
      display: none;
    }
  }

  /**
   * ON A PHONE THE PAGE'S ⋯ HAS A PLACE AT THE END OF THE HEAD'S LAST ROW (look fault N). Home's body brings its own
   * menu (`PageView`'s `.home-tools`), and where the head ends on `below` (the line a task is typed into, the default
   * Today), that row keeps a tap's room at its end, and the ⋯ is raised into it.
   *
   * ONLY WHERE A MENU IS THERE TO TAKE IT, and not while the page is being arranged, when the mode's controls are a
   * row of their own. From 601px a touch screen keeps the row it had: the head has the width for it.
   */
  @media (hover: none) and (width <= 600px) {
    :global(.head-below:has(+ .page > .body:first-child > .home-page:not([data-arranging]) > .home-tools :is(button, a))) {
      padding-inline-end: calc(var(--gutter) + var(--tap) + var(--sp-2));
    }

    :global(.head-below + .page > .body:first-child > .home-page:not([data-arranging]) > .home-tools) {
      position: absolute;
      margin: 0;
      inset-block-end: calc(100% + var(--sp-4));
    }

    /* AND WHERE THE PAGE'S BODY IS THE PAGE ITSELF (Scripts under its tabs, L49): the same raise, into the tabs' row. */
    :global(.head-below:has(+ .page > .home-page:first-child:not([data-arranging]) > .home-tools :is(button, a))) {
      padding-inline-end: calc(var(--gutter) + var(--tap) + var(--sp-2));
    }

    :global(.head-below + .page > .home-page:first-child:not([data-arranging]) > .home-tools) {
      position: absolute;
      margin: 0;
      inset-block-end: calc(100% + var(--sp-4));
    }
  }
</style>

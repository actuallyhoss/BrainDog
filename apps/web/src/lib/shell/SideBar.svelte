<!--
  The sidebar, the rail and the More page: every place, as the rewrite of 2 Dec draws them. One sidebar, on the left.

  THE SIDEBAR (`full`), a floating glass card the window's full height. At its head BrainDog's mark and name, and no
  bell: what happened is Activity's, found by search, and what asks is Needs you's. Then "Search or ask", which opens the
  palette. Then the places in the rail's order (`railOf`): Today, Work with
  what needs you in the red, Agents with who is at work and the live dot, Pages with what is new for you, Projects with
  what is in play, People, Money, then the pages he made places of his own. Under a rule the projects he pinned
  (`nav.pins`), each with its mark and the live dot while an agent works on it. At its foot Settings and the person,
  whose row opens the You menu: no More row (the mockup of 2 Dec).

  NOTHING UNFOLDS UNDER A PLACE ANY MORE. Every list, view, add-on page and tool that is no place is found by search, which
  reaches each by its name; suggested changes are reviewed in Settings › Navigation. THE MORE PAGE (`more`, at `MENU`,
  the phone's More tab) is the places the tab bar does not carry and the pinned projects, as the mockup draws it.

  EXACTLY ONE PLACE IS LIT ON EVERY PAGE (`litOf`): the place the page is in, its own address or a row of its. On a
  project's page Projects is lit and the project's row is washed. THE RAIL (`rail`), 56 wide, is the same rows as their
  glyphs when the window is narrower than 1,280 or the sidebar is hidden: never nothing.

  GENERIC: whatever projects and lists the record holds (`side-read.ts`), found by what each declares; nothing here
  names one. ITS OWN CHUNK, loaded when the shell draws it (`AppFrame.svelte`), so the shell's entry carries none of it.
-->
<script lang="ts">
  import { litSlide } from '../motion/lit.ts';
  import { tick, untrack } from 'svelte';
  import { page } from '$app/state';
  import { at, here as inside } from '../at.ts';
  import Icon from '../ui/Icon.svelte';
  import type { IconName } from '../ui/icons.ts';
  import PageHead from '../ui/PageHead.svelte';
  import ProjectPic from '../ui/ProjectPic.svelte';
  import Kbd from '../ui/Kbd.svelte';
  import { titleOf } from '../title.ts';
  import { drew, rested } from '../ui/screen.svelte.ts';
  import { knowProjects } from '../page/known-project.ts';
  import { keepOrder } from './project-order.ts';
  import { navPrefs } from '../nav-prefs.svelte.ts';
  import { knowPinProjects, tidyPinsOnce } from './pin-project.ts';
  import { countNow, folkKey, liveNow } from './live-count.svelte.ts';
  import { pinnedKeys, pinTargets, type PinProject } from './pin-match.ts';
  import { frame } from './frame.svelte.ts';
  import { REGISTERS } from '../record/held.ts';
  import Brand from './Brand.svelte';
  import YouMenu from './YouMenu.svelte';
  import { pagesNew } from './pages-new.ts';
  import { placeGlyph } from './place-glyph.ts';
  import { openPalette } from '../palette/open.svelte.ts';
  import { glide, placeIn } from '$lib/motion/index.ts';
  import { SIDE_MAX, SIDE_MIN, byWeek, nestOf, shownName, splitOf, widthOf, type SideModel, type SidePlace, type SideProject } from './side.ts';
  import { keptRead, readSide, type SideRead, type SideRow } from './side-read.ts';
  import { settle } from '../ui/same.ts';
  import { ownMenu } from '../ui/context-menu.ts';
  import Menu from '../ui/Menu.svelte';
  import { VERB_ICONS, thingWords } from '../things/verbs.ts';
  import { renames } from '../things/rename.ts';

  let {
    base,
    lists,
    model,
    lit = null,
    working = [],
    version = null,
    width = 244,
    mode = 'full',
    shown = true,
    onwidth,
    tabbed = [],
    ontoggle,
    panel = false,
  }: {
    /** Where the record answers. */
    base: string;
    /** The record's lists, as `boot` names them, for finding the projects list by what it declares. */
    lists: readonly { id: string }[];
    /** Every row there is (`side.ts` `sideModel`). */
    model: SideModel;
    /** The one row lit, by its address (`litOf`). */
    lit?: string | null;
    /** The projects an agent is at work on now, by name. */
    working?: readonly (string | null)[];
    /** The record's version, so the sidebar reads again when something changed. */
    version?: number | null;
    /** The width it is drawn at on a desk. */
    width?: number;
    mode?: 'full' | 'rail' | 'more';
    /** Whether the full column is shown (the hide button's state); the rail is the hidden column. */
    shown?: boolean;
    /** Told of a width dragged, and whether the drag is over (then it is kept). */
    onwidth?: ((n: number, done: boolean) => void) | undefined;
    /** Hide or show the full column (`[` does the same). */
    ontoggle?: (() => void) | undefined;
    /** Drawn as the "One button" navigation's panel: its head closes it, and it has no edge to drag. */
    panel?: boolean;
    /** On the More page: the places the tab bar already carries, by address. */
    tabbed?: readonly string[];
  } = $props();

  let sideMenu = $state.raw<{ x: number; y: number; height: number } | null>(null);
  const more = $derived(mode === 'more');

  const words = {
    nav: 'Places',
    morePlaces: 'More places',
    side: 'Sidebar',
    more: 'More',
    search: 'Search or ask',
    pinned: 'Pinned',
    lists: 'More lists',
    tools: 'Tools',
    close: 'Close',
    working: 'An agent is at work',
    resize: 'Sidebar width',
    hide: 'Hide the sidebar',
    show: 'Show the sidebar',
    needs: (n: number) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'needs' : 'need'} you`,
    atWork: (n: number) => `${n.toLocaleString('en-GB')} at work`,
    fresh: (n: number) => `${n.toLocaleString('en-GB')} new`,
    live: (n: number) => `${n.toLocaleString('en-GB')} live`,
    pinnedOf: (n: number) => `${n.toLocaleString('en-GB')} pinned`,
    moreOf: (name: string) => `More for ${name}`,
  } as const;

  /* THE READ: the projects, asked again when the record's version moves, a moment after. DRAWN AT ONCE FROM THE LAST
     LIST THIS DEVICE DREW (`side-copy.ts`), so no screen shows the rule alone while it is read, and kept when a read is
     not answered. */
  let read = $state.raw<SideRead | null>(untrack(() => keptRead(base)));
  /** The record the drawn list is of. */
  let readFor = untrack(() => base);
  /* THE MORE PAGE IS A SCREEN, so it says it drew once its first read has answered, as a route does (`data-screen`). */
  let answered = $state(false);
  /* AND WHETHER WHAT IS DRAWN IS THE RECORD'S OWN ANSWER, not this device's copy: what tidies the pins waits for it. */
  let heardRows = $state(false);
  $effect(() => {
    if (more && answered) drew('ready');
  });

  let asked = 0;
  $effect(() => {
    void version;
    const b = base;
    const l = lists;
    const n = ++asked;
    /* ANOTHER RECORD DRAWS ITS OWN KEPT LIST, never the last one's. */
    if (b !== readFor) {
      readFor = b;
      read = keptRead(b);
      answered = false;
      heardRows = false;
    }
    const go = (): void => {
      void readSide(b, l)
        .then(async (got) => {
          if (n !== asked) return;
          /* AN ANSWER THAT SAYS WHAT THE DRAWN ONE SAYS LEAVES IT DRAWN (`same.ts`), so a poll redraws no project row. */
          read = settle(read, got);
          answered = true;
          if (got === null) return;
          heardRows = true;
          /* EACH PROJECT'S PAGE CAN NOW OPEN IN ITS OWN SHAPE (`known-project.ts`), its way back the Projects place. */
          await rested();
          if (n === asked) knowProjects(b, got.rows, model.projects?.href ?? null, got.list);
          /* AND THE LIVE COUNT READ AGAIN QUIETLY once it is old, as the record moves (`live-read.ts`). */
          if (n === asked) void import('./live-read.ts').then((m) => m.refreshLive(b, l)).catch(() => undefined);
        })
        /* NOT ANSWERED AFTER ITS TRIES (`readSide`): what is drawn stays, and the next move of the record asks again. */
        .catch(() => {
          if (n === asked) answered = true;
        });
    };
    /* THE FIRST READ AT ONCE, over the kept list too; a re-read waits for the page that moved the version to have its own
       reads out first. */
    const t = setTimeout(go, untrack(() => answered) ? 1200 : 0);
    return () => clearTimeout(t);
  });

  /* THE PINS ARE THE PERSON'S (`nav.pins`, kept by the record and on every device), and ONLY A PINNED PROJECT IS LISTED
     (the owner, 3 Nov: "only the starred/pinned ones, everything else is under projects page"). */
  const pins = $derived(navPrefs.pins);
  /* A PIN IN ANY FORM ITS PROJECT HAS HAD (`pin-match.ts`): its row, the page it opens on, the page made of its name, or
     of a name its row had before (`pin-was.ts`). */
  let wasNames = $state.raw<Map<string, string[]>>(new Map());
  const pinFor = $derived<PinProject[]>(read ? read.rows.map((r) => ({ key: r.key, href: r.href, name: r.name, was: wasNames.get(r.key) })) : []);
  const pinnedNow = $derived(pinnedKeys(pins, pinFor));
  $effect(() => knowPinProjects(pinFor));
  /* THE KEPT PINS TIDIED ONCE, when the record's pins and its projects are both heard: each project once, at its row's
     address, and a pin no project is known by left as it is. One write, and none when they are tidy already. WHILE A PIN
     POINTS AT NOTHING, the names the projects' rows had are read first (`pin-was.ts`), once, after the screen's own reads,
     so a pin kept under a project's former address is tidied to the project. */
  let wasLook = $state<'no' | 'reading' | 'done'>('no');
  $effect(() => {
    if (!heardRows || wasLook === 'reading') return;
    if (wasLook === 'no') {
      /* LOOKED FOR IN THE PINS THIS DEVICE KEEPS until the record's are heard: a read, so it need not wait for them. */
      if (!navPrefs.heard && pins.length === 0) return;
      const b = base;
      const got = untrack(() => read);
      const kept = untrack(() => pins);
      const projects = untrack(() => pinFor);
      const loose = pinTargets(kept, projects).some((k, i) => k === null && kept[i]!.startsWith('/p/'));
      if (!loose || got === null) {
        wasLook = 'done';
        return;
      }
      wasLook = 'reading';
      void (async () => {
        const m = await import('./pin-was.ts');
        const pages = ((page.data as { pages?: readonly { slug: string }[] } | undefined)?.pages ?? []).map((p) => p.slug);
        const orphans = m.orphansOf(kept, projects, pages);
        if (orphans.length === 0 || m.lookedFor(b, orphans)) return;
        await rested();
        const was = await m.readWas(b, got.list, REGISTERS[got.list]?.title ?? 'name', got.rows, orphans).catch(() => null);
        if (was === null || b !== untrack(() => base)) return;
        m.lookFor(b, orphans);
        wasNames = was;
      })()
        .catch(() => undefined)
        .finally(() => (wasLook = 'done'));
      return;
    }
    if (navPrefs.heard) untrack(() => tidyPinsOnce(base, pinFor));
  });
  const busy = $derived(new Set(working.filter((w): w is string => typeof w === 'string' && w !== '')));
  const full = (r: SideRow): SideProject => ({ ...r, late: 0, moved: false, working: busy.has(r.name), pinned: pinnedNow.has(r.key) });
  const split = $derived(read ? splitOf(read.rows.map(full), read.lanes) : null);
  const play = $derived(split ? byWeek(split.play) : []);
  const pinned = $derived(split ? byWeek([...split.play, ...split.parked, ...split.finished].filter((p) => p.pinned)) : []);
  /* ONE ORDER EVERYWHERE: the order drawn here is the one Today's projects are drawn in (`project-order.ts`). */
  $effect(() => {
    if (answered) keepOrder(base, play.map((p) => p.key));
  });

  /* THE OPEN PROJECT: the one whose page the address is on. */
  const path = $derived(inside(page.url.pathname));
  const openOf = (p: { href: string }): boolean => path === p.href || path.startsWith(`${p.href}/`);
  /* A PROJECT'S PAGE LIGHTS PROJECTS where the shell could not name the page's row. */
  const projectLit = $derived(lit === null || lit === model.projects?.href ? (split ? [...split.play, ...split.parked, ...split.finished].find(openOf)?.href : undefined) : undefined);
  const isLit = (href: string): boolean => projectLit === undefined && href === lit;

  /** A row of the places: a place, a place of his own drawn under one (`parent`), or the projects' own. */
  type Row = SidePlace & { projects?: true; parent?: string };
  /* THE PROJECTS' ROW STANDS BEFORE THE FIRST PLACE THE RAIL PUT AFTER IT (`projectsAfter`), else after them all. A PLACE
     OF HIS OWN WHOSE PAGE SITS UNDER ANOTHER PLACE IS DRAWN UNDER IT (`nestOf`): Investments under Money. */
  const rows = $derived.by((): Row[] => {
    const p = model.projects;
    const proj: Row | null = p?.href ? { key: '#projects', href: p.href, label: p.label, icon: 'projects', near: [], kids: p.kids, projects: true } : null;
    const places = nestOf(model.places);
    const after = places.find((x) => x.parent === undefined && model.projectsAfter?.includes(x.key) === true)?.key ?? null;
    const out: Row[] = [];
    for (const x of places) {
      if (proj && x.key === after) out.push(proj);
      out.push(x);
    }
    if (proj && after === null) out.push(proj);
    return out;
  });

  /* THE PLACE'S OWN GLYPH (`place-glyph.ts`), as the tab bar draws it. */
  const glyphOf = (r: Row): IconName => placeGlyph(r.projects ? { key: 'projects', icon: 'projects' } : r);

  /* WHETHER A ROW IS THE PLACE THE PAGE IS IN: its own address, one of its rows, or for Projects any project's page. */
  const projectsLit = $derived(
    model.projects?.href != null &&
      (isLit(model.projects.href) || projectLit !== undefined || model.projects.things.some((t) => isLit(t.href)) || model.projects.kids.some((k) => isLit(k.href))),
  );
  const ownLit = (r: Row): boolean => isLit(r.href) || r.kids.some((k) => isLit(k.href));
  /* A PLACE IS LIT ON A PLACE DRAWN UNDER IT TOO, as Projects is on a project's page; the one under it is washed. */
  const onRow = (r: Row): boolean => (r.projects ? projectsLit : r.parent === undefined && (ownLit(r) || rows.some((c) => c.parent === r.key && ownLit(c))));
  /* THE ROWS DRAWN UNDER A PLACE, which the rail does not draw: it lights their place. */
  const topRows = $derived(rows.filter((r) => r.parent === undefined));
  /* THE MORE PAGE IS LIT ON ITSELF, and Settings on any of its own pages. */
  const onSettings = $derived(path === '/settings' || path.startsWith('/settings/'));

  /* WHAT A ROW CARRIES AT ITS END: Work what needs you in the red, Agents who is at work and the live dot, Pages what is
     new for you, Projects what is in play. Every other place carries nothing. */
  /* PROJECTS SAYS HOW MANY ARE LIVE, THE PROJECTS PAGE'S OWN NUMBER (`live-count.svelte.ts`), and nothing before the page has
     counted it: the projects in play said one number here and the page another. */
  const live = $derived(liveNow(base));
  type End = { needs?: number; count?: string; live?: boolean };
  const endOf = (r: Row): End => {
    if (r.projects) return live !== null && live > 0 ? { count: live.toLocaleString('en-GB') } : {};
    if (r.needs !== undefined) return r.needs > 0 ? { needs: r.needs } : {};
    if (r.key === 'pages') {
      const n = pagesNew();
      return n > 0 ? { count: words.fresh(n) } : {};
    }
    if (r.live !== undefined) return { ...(r.count ? { count: r.count.toLocaleString('en-GB') } : {}), live: r.live };
    return {};
  };

  /* THE WIDTH, DRAGGED FROM THE EDGE BETWEEN 220 AND 320 (pick 5), or moved by the arrows a step at a time. */
  function drag(e: PointerEvent): void {
    if (e.button !== 0) return;
    const grip = e.currentTarget as HTMLElement;
    const rtl = getComputedStyle(grip).direction === 'rtl';
    const from = e.clientX;
    const start = width;
    let now = start;
    grip.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent): void => {
      now = widthOf(start + (rtl ? from - m.clientX : m.clientX - from));
      onwidth?.(now, false);
    };
    const up = (): void => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      onwidth?.(now, true);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  }
  function nudge(e: KeyboardEvent): void {
    const step = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : e.key === 'Home' ? -999 : e.key === 'End' ? 999 : 0;
    if (step === 0) return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget as HTMLElement).direction === 'rtl';
    onwidth?.(widthOf(width + (rtl && Math.abs(step) === 16 ? -step : step)), true);
  }

  /* A PLACE ARRIVING MAKES ROOM ON TRANSFORM ALONE (audit 11-01, AP14): the rows are measured before the sidebar draws
     what changed and the ones that moved glide from where they stood (`glide`), while the new one slides in (`placeIn`).
     Never in its first `SETTLING_MS`, nor before its first read has answered: what lands from its own reads is no arrival. */
  let rowsEl = $state<HTMLElement | null>(null);
  const SETTLING_MS = 2500;
  const born = typeof performance === 'undefined' ? 0 : performance.now();
  const settling = (): boolean => !untrack(() => answered) || performance.now() - born < SETTLING_MS;
  $effect.pre(() => {
    void rows;
    void pinned;
    if (settling()) return;
    const go = glide(untrack(() => rowsEl), 'li');
    void tick().then(go);
  });

  /* A PINNED ROW'S "…" OPENS THE ROW'S OWN MENU (`ThingMenu`, as a right-click on it does), hung from the button. */
  const uid = $props.id();
  function rowMenu(e: MouseEvent): void {
    const button = e.currentTarget as HTMLElement;
    const link = button.parentElement?.querySelector('a[href]');
    if (!link) return;
    const r = button.getBoundingClientRect();
    link.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left, clientY: r.bottom }));
  }

  /* THE MORE PAGE: the places the tab bar does not carry, each with what it holds, then the pinned projects. */
  const morePlaces = $derived(rows.filter((r) => r.key !== 'today' && !tabbed.includes(r.href)));
  /* A ROW UNDER A PLACE IS DRAWN UNDER IT ON THE MORE PAGE TOO, where its place is drawn there. */
  const keptUnder = (r: Row): boolean => r.parent !== undefined && morePlaces.some((x) => x.key === r.parent);
  const settings = $derived(model.foot.find((l) => l.href === '/settings') ?? { href: '/settings', label: 'Settings', icon: 'settings' });
  /* A LIST OF PEOPLE IS COUNTED AS ITS PAGE COUNTS IT (`live-count.svelte.ts`): never the reader's own row, which the
     shell's count holds. Until it is counted, and for Projects until the page's number is known, the line's room is held
     and nothing drawn in it, so the row never grows under a thumb. */
  const folkSub = (r: Row): string | null | undefined => {
    if (r.list === undefined) return undefined;
    const n = countNow(base, folkKey(r.list));
    if (n !== null) return n > 0 ? `${n.toLocaleString('en-GB')} ${r.label.toLowerCase()}` : null;
    /* Only a list that says which row is the reader's is counted so; the facts say it keeps people before its roles are learnt. */
    return frame.facts[r.list]?.folk === true && (REGISTERS[r.list] === undefined || REGISTERS[r.list]!.meets?.self !== undefined) ? '' : undefined;
  };
  const subOf = (r: Row): string | null => {
    if (r.projects) return live === null ? '' : live > 0 ? words.live(live) : null;
    const folk = folkSub(r);
    if (folk !== undefined) return folk;
    if (r.needs) return words.needs(r.needs);
    if (r.live !== undefined) return r.count ? words.atWork(r.count) : null;
    return r.count ? `${r.count.toLocaleString('en-GB')} ${r.label.toLowerCase()}` : null;
  };
</script>

<!-- THE SIDEBAR'S EMPTY SPACE: its own arrangement, a right-click away. Its rows are links, each with its thing's menu. -->
<Menu label={words.side} open={sideMenu !== null} at={sideMenu} onclose={() => (sideMenu = null)}>
  <a role="menuitem" href={at('/settings/navigation')}><Icon name={VERB_ICONS.settings} size="s" /><span class="mi-name">{thingWords.customise}</span></a>
  {#if !panel}<button role="menuitem" type="button" onclick={() => ontoggle?.()}><Icon name={VERB_ICONS.hide} size="s" /><span class="mi-name">{shown ? words.hide : words.show}</span></button>{/if}
</Menu>

{#snippet mark(p: SideProject)}
  <!-- ITS MARK IN ITS SQUARE (`ProjectPic`): the glyph its mark names, else its first letter. -->
  <span class="s-pm" aria-hidden="true"><ProjectPic project={{ name: shownName(p.name), mark: p.mark, hue: p.hue }} size={18} /></span>
{/snippet}

{#snippet end(r: Row)}
  {@const e = endOf(r)}
  {#if e.needs}<span class="s-badge num"><span aria-hidden="true">{e.needs > 99 ? '99+' : e.needs}</span><span class="sr-only">{words.needs(e.needs)}</span></span>{/if}
  {#if e.count}<span class="s-count num">{e.count}</span>{/if}
  {#if e.live}<span class="s-dot" title={words.working}><span class="sr-only">{words.working}</span></span>{/if}
{/snippet}

{#snippet place(r: Row)}
  <li in:placeIn={{ hold: settling() }}>
    {#if r.parent !== undefined}
      <!-- UNDER ITS PLACE: no glyph, its name on its place's name's line, washed while its page is open. -->
      <a class="s-row s-kid tap" href={at(r.href)} data-open={ownLit(r) ? '' : undefined} aria-current={ownLit(r) ? 'location' : undefined} {@attach renames(r.href)}>
        <span class="s-name">{r.label}</span>{@render end(r)}
      </a>
    {:else}
      <a class="s-row tap" href={at(r.href)} aria-current={onRow(r) ? 'page' : undefined} {@attach renames(r.href)}>
        <Icon name={glyphOf(r)} size="m" /><span class="s-name">{r.label}</span>{@render end(r)}
      </a>
    {/if}
  </li>
{/snippet}

{#snippet project(p: SideProject, menu = false)}
  <li class="s-pli" in:placeIn={{ hold: settling() }}>
    <a class="s-row s-proj tap" href={at(p.href)} data-open={openOf(p) ? '' : undefined} aria-current={openOf(p) ? 'location' : undefined} {@attach renames(p.href)}>
      {@render mark(p)}<span class="s-name">{shownName(p.name)}</span>
      {#if p.working}<span class="s-dot" title={words.working}><span class="sr-only">{words.working}</span></span>{/if}
    </a>
    <!-- ITS "…" ON HOVER: the menu its right-click opens, Unpin among it. The keys open it from the row (⇧F10). -->
    {#if menu}<button type="button" class="s-more tap" tabindex="-1" aria-haspopup="menu" aria-label={words.moreOf(shownName(p.name))} title={words.moreOf(shownName(p.name))} onclick={rowMenu}><Icon name="more" size="s" /></button>{/if}
  </li>
{/snippet}

{#snippet moreRow(href: string, icon: IconName, label: string, sub: string | null, n: number | null = null, kid = false)}
  <li>
    <a class="m-row tap" href={at(href)} data-kid={kid ? '' : undefined} {@attach renames(href)}>
      {#if !kid}<Icon name={icon} size="m" />{/if}
      <span class="m-main"><span class="m-t">{label}</span>{#if sub}<span class="m-s">{sub}</span>{:else if sub === ''}<span class="m-s" aria-hidden="true">&nbsp;</span>{/if}</span>
      {#if n}<span class="s-count num">{n.toLocaleString('en-GB')}</span>{/if}
      <span class="m-go" aria-hidden="true"><Icon name="chevron" size="s" /></span>
    </a>
  </li>
{/snippet}

{#snippet tileHead(icon: IconName, title: string, id: string)}
  <div class="m-th"><Icon name={icon} size="m" /><h2 class="m-h" {id}>{title}</h2></div>
{/snippet}

<!-- THE MORE PAGE IS A SCREEN, so it names the tab as every screen does. -->
<svelte:head>{#if more}<title>{titleOf(words.more)}</title>{/if}</svelte:head>

{#if mode === 'more'}
  <PageHead title={words.more} silent />
  <div class="m-page" bind:this={rowsEl}>
    {#if morePlaces.length > 0}
      <nav class="m-tile" aria-label={words.morePlaces}>
        <ul class="m-rows">
          {#each morePlaces as r (r.key)}{@render moreRow(r.href, glyphOf(r), r.label, subOf(r), null, keptUnder(r))}{/each}
        </ul>
      </nav>
    {/if}
    {#if pinned.length > 0}
      <section class="m-tile" aria-labelledby="m-pinned">
        {@render tileHead('projects' as IconName, words.pinned, 'm-pinned')}
        <ul class="m-rows">
          {#each pinned as p (p.key)}
            <li>
              <a class="m-row tap" href={at(p.href)} {@attach renames(p.href)}>
                <span class="s-pm m-pm" aria-hidden="true"><ProjectPic project={{ name: shownName(p.name), mark: p.mark, hue: p.hue }} size={22} /></span>
                <span class="m-main"><span class="m-t">{shownName(p.name)}</span></span>
                {#if p.working}<span class="s-dot" title={words.working}><span class="sr-only">{words.working}</span></span>{/if}
                <span class="m-go" aria-hidden="true"><Icon name="chevron" size="s" /></span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>
{:else if mode === 'rail'}
  <!-- THE NARROW RAIL: the same rows as their glyphs, each named on hover and to a screen reader, never nothing. -->
  <nav class="s-rail" aria-label={words.nav} {@attach litSlide('.s-ricon[aria-current="page"]', { fill: 'var(--chosen)' })} {@attach ownMenu((a) => (sideMenu = a))}>
    <div class="s-rhead"><Brand bare size={26} /></div>
    <button type="button" class="s-ricon tap" aria-label={words.search} title={words.search} aria-keyshortcuts="Meta+K Control+K" onclick={openPalette}><Icon name="search" size="m" /></button>
    <ul class="s-rlist">
      {#each topRows as r (r.key)}
        {@const e = endOf(r)}
        <li>
          <a class="s-ricon tap" href={at(r.href)} aria-current={onRow(r) ? 'page' : undefined} title={r.label}>
            <Icon name={glyphOf(r)} size="m" />
            <span class="sr-only">{r.label}{#if e.needs}, {words.needs(e.needs)}{:else if e.live}, {words.working}{/if}</span>
            {#if e.needs}<span class="s-rbadge num" aria-hidden="true">{e.needs > 9 ? '9+' : e.needs}</span>{:else if e.live}<span class="s-rdot" aria-hidden="true"></span>{/if}
          </a>
        </li>
      {/each}
    </ul>
    {#if pinned.length > 0}
      <div class="s-sep" aria-hidden="true"></div>
      <ul class="s-rlist">
        {#each pinned as p (p.key)}
          <li>
            <a class="s-ricon tap" href={at(p.href)} data-open={openOf(p) ? '' : undefined} aria-label={shownName(p.name)} title={shownName(p.name)}>
              {@render mark(p)}{#if p.working}<span class="s-rdot" aria-hidden="true"></span>{/if}
            </a>
          </li>
        {/each}
      </ul>
    {/if}
    <ul class="s-rlist s-rfoot">
      <li>
        <button type="button" class="s-ricon tap" aria-pressed={shown} aria-keyshortcuts="[" aria-label={words.show} title={`${words.show} ([)`} onclick={() => ontoggle?.()}>
          <Icon name="panel-left" size="m" />
        </button>
      </li>
      <li><a class="s-ricon tap" href={at(settings.href)} aria-current={onSettings ? 'page' : undefined} aria-label={settings.label} title={settings.label}><Icon name="settings" size="m" /></a></li>
      <li><YouMenu rail /></li>
    </ul>
  </nav>
{:else}
  <aside class="s-side" data-panel={panel ? '' : undefined} aria-label={panel ? words.more : words.side} {@attach ownMenu((a) => (sideMenu = a))}>
    <!-- THE HEAD: the product's mark and name; the one-button shape's panel closes here. -->
    <div class="s-logo">
      <Brand size={26} />
      {#if panel}
        <button type="button" class="s-close tap" aria-keyshortcuts="[ Escape" aria-label={words.close} title={words.close} onclick={() => ontoggle?.()}><Icon name="close" size="m" /></button>
      {/if}
    </div>
    <!-- SEARCH OR ASK: the palette, as ⌘K opens it. -->
    <button type="button" class="s-search tap" aria-keyshortcuts="Meta+K Control+K" onclick={openPalette}>
      <Icon name="search" size="s" /><span class="s-name">{words.search}</span><span class="s-kbd" aria-hidden="true"><Kbd keys="⌘K" /></span>
    </button>
    <nav class="s-scroll" aria-label={words.nav} bind:this={rowsEl} {@attach litSlide('.s-row[aria-current="page"]', { fill: 'var(--chosen)' })}>
      <ul class="s-list">
        {#each rows as r (r.key)}{@render place(r)}{/each}
      </ul>
      {#if pinned.length > 0}
        <div class="s-sep" aria-hidden="true"></div>
        <!-- WHAT THE ROWS UNDER THE RULE ARE, said quietly (the owner, 3 Dec: he could not tell). -->
        <h2 class="s-head" id="{uid}-pinned">{words.pinned}</h2>
        <ul class="s-list" aria-labelledby="{uid}-pinned">
          {#each pinned as p (p.key)}{@render project(p, true)}{/each}
        </ul>
      {/if}
    </nav>
    <div class="s-foot">
      <div class="s-sep" aria-hidden="true"></div>
      <ul class="s-list">
        <li><a class="s-row tap" href={at(settings.href)} aria-current={onSettings ? 'page' : undefined}><Icon name="settings" size="m" /><span class="s-name">{settings.label}</span></a></li>
        <li><YouMenu side /></li>
      </ul>
    </div>
    {#if !panel}
      <!-- THE EDGE, DRAGGED. A separator with its value is a widget, so it takes focus and the arrows move it too. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <div
        class="s-grip"
        role="separator"
        aria-orientation="vertical"
        aria-label={words.resize}
        aria-valuemin={SIDE_MIN}
        aria-valuemax={SIDE_MAX}
        aria-valuenow={width}
        tabindex="0"
        onpointerdown={drag}
        onkeydown={nudge}
      ></div>
    {/if}
  </aside>
{/if}

<style>
  /* A FLOATING GLASS CARD the window's full height, 8 inside, its rows 2 apart (the rewrite of 2 Dec). */
  .s-side {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    min-inline-size: 0;
    padding: 8px;
    background: var(--glass-chrome);
    -webkit-backdrop-filter: var(--glass-filter);
    backdrop-filter: var(--glass-filter);
    box-shadow: var(--glass-edge), var(--elev-chrome);
    border-radius: var(--r-chrome);
  }

  /* AS THE ONE BUTTON'S PANEL IT FLOATS OVER THE WORK, so it is solid, with a sheet's shadow: nothing behind it reads
     through its rows, not even as a blur. */
  .s-side[data-panel] {
    background: var(--tile);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    box-shadow: var(--glass-edge), var(--shadow-panel);
  }

  /* THE HEAD: 44 tall, the mark at 26 and the name at 15/600, the bell at its end. */
  .s-logo {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    block-size: 44px;
    /* IN THE MAC APP THE TRAFFIC LIGHTS STAND AT THE START OF THIS ROW (`--shell-lead`, 0 in a browser). */
    padding-inline: max(4px, calc(var(--shell-lead, 0px) - var(--window-inset) - 8px)) 2px;
  }

  /* AND ON ITS LINE: the lights are centred 40 from the window's top (`MacBar.centre`). */
  :global(:root[data-shell='mac']) .s-logo {
    margin-block-start: -4px;
  }

  .s-logo :global(.brand) {
    gap: 10px;
    padding-inline: 6px;
  }

  .s-logo :global(.brand-word) {
    font-size: calc(15px * var(--type, 1));
    letter-spacing: -0.01em;
  }

  .s-close {
    display: grid;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    padding: 0;
    border: 0;
    background: none;
    border-radius: var(--r-ctl);
    color: var(--ink-2);
    cursor: pointer;
  }

  /* SEARCH OR ASK: a quiet well, 36 tall, the key at its end. */
  .s-search {
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 36px;
    margin-block: 2px 8px;
    padding-inline: 10px;
    border: 0;
    background: color-mix(in oklab, var(--ink) 4%, transparent);
    box-shadow: inset 0 0 0 0.5px var(--g-line);
    border-radius: var(--r-ctl);
    color: var(--ink-3);
    font: inherit;
    font-size: calc(13.5px * var(--type, 1));
    text-align: start;
    cursor: pointer;
  }

  @media (hover: hover) and (pointer: fine) {
    .s-search:hover {
      background: color-mix(in oklab, var(--ink) 6.5%, transparent);
    }
  }

  .s-search :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }

  .s-kbd {
    flex: none;
    color: var(--ink-3);
    font-size: calc(11.5px * var(--type, 1));
    font-weight: var(--fw-medium);
  }

  .s-kbd :global(kbd) {
    padding: 0;
    background: none;
    border: 0;
    box-shadow: none;
    color: inherit;
    font: inherit;
  }

  /* THE PLACES SCROLL BY THEMSELVES when the window is short; the foot stays. */
  .s-scroll {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 2px;
    min-block-size: 0;
    margin-inline: -8px;
    padding-inline: 8px;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
  }

  .s-scroll::-webkit-scrollbar {
    display: none;
  }

  .s-list,
  .s-rlist {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* A ROW: 36 tall, radius 10, 10 in, its glyph at 18 and 10 from the name, 14 in the second ink. */
  .s-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 36px;
    padding-inline: 10px;
    border-radius: var(--r-ctl);
    color: var(--ink-2);
    font-size: calc(14px * var(--type, 1));
    font-weight: var(--fw-regular);
    line-height: var(--lead-ui);
    text-decoration: none;
  }

  .s-row :global(.icon) {
    flex: none;
    inline-size: 18px;
    block-size: 18px;
    color: inherit;
  }

  @media (hover: hover) and (pointer: fine) {
    .s-row:hover {
      background: var(--row-wash);
    }
  }

  /* THE PLACE YOU ARE IN: the chosen fill, the words in ink at 500, the glyph in the red. */
  .s-row[aria-current='page'],
  .s-row:global([data-going]) {
    background: var(--chosen);
    color: var(--ink);
    font-weight: var(--fw-medium);
  }

  .s-row[aria-current='page'] :global(.icon),
  .s-row:global([data-going]) :global(.icon) {
    color: var(--red);
  }

  .s-scroll:global(:has([data-going])) .s-row[aria-current='page']:global(:not([data-going])) {
    background: none;
    color: var(--ink-2);
    font-weight: var(--fw-regular);
  }

  .s-scroll:global(:has([data-going])) .s-row[aria-current='page']:global(:not([data-going])) :global(.icon) {
    color: inherit;
  }

  /* THE PROJECT WHOSE PAGE IS OPEN: washed, the words in ink. Projects above it is the place that is lit. */
  .s-proj[data-open] {
    background: var(--row-wash);
    color: var(--ink);
  }

  /* A PLACE UNDER A PLACE: shorter and a step smaller, its name on its place's name's line (10 in, the 18 glyph, 10). */
  .s-kid {
    block-size: 32px;
    padding-inline-start: 38px;
    font-size: calc(13.5px * var(--type, 1));
  }

  .s-kid[data-open] {
    background: var(--row-wash);
    color: var(--ink);
    font-weight: var(--fw-medium);
  }

  /* A NAME SOMEBODY TYPED takes its direction from its own first letter, from the sheet. */
  .s-name {
    flex: 1;
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    unicode-bidi: plaintext;
  }

  /* WHAT A ROW CARRIES: a quiet count, the red count of what needs you, the live dot. */
  .s-count {
    flex: none;
    color: var(--ink-3);
    font-size: calc(12.5px * var(--type, 1));
    font-weight: var(--fw-regular);
    font-variant-numeric: tabular-nums;
  }

  .s-badge {
    display: grid;
    flex: none;
    place-items: center;
    box-sizing: border-box;
    min-inline-size: 18px;
    block-size: 18px;
    padding-inline: 5px;
    background: var(--red-fill);
    border-radius: var(--r-pill);
    color: var(--on-red);
    font-size: calc(11px * var(--type, 1));
    font-weight: var(--fw-semi);
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .s-dot {
    flex: none;
    inline-size: 6px;
    block-size: 6px;
    background: var(--good);
    border-radius: 50%;
  }

  /* THE COUNT AND THE DOT TOGETHER ARE 6 APART, at the row's end. */
  .s-row > :is(.s-badge, .s-count, .s-dot):not(.s-name ~ :is(.s-badge, .s-count, .s-dot) ~ *) {
    margin-inline-start: auto;
  }

  .s-count + .s-dot {
    margin-inline-start: -4px;
  }

  /* A PROJECT'S MARK, 18 square, radius 5. */
  .s-pm {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
  }

  .s-pm :global(.well) {
    inline-size: 18px;
    block-size: 18px;
    border-radius: 5px;
    font-size: calc(10px * var(--type, 1));
  }

  .s-pm :global(.well .icon[data-size]) {
    inline-size: 13px;
    block-size: 13px;
  }

  .s-sep {
    flex: none;
    block-size: 1px;
    margin: 8px 10px;
    background: var(--sep);
  }

  /* "PINNED", QUIET: the meta line in the third ink, on the rows' own inset. */
  .s-head {
    margin: 4px 0 2px;
    padding-inline: 10px;
    font: var(--t-meta);
    color: var(--ink-3);
  }

  .s-pli {
    position: relative;
  }

  /* THE ROW'S "…", at its end and only while the row is under the pointer. */
  .s-more {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-end: 4px;
    display: grid;
    place-items: center;
    inline-size: 28px;
    block-size: 28px;
    margin-block-start: -14px;
    padding: 0;
    border: 0;
    border-radius: var(--r-ctl);
    background: none;
    color: var(--ink-3);
    opacity: 0;
    cursor: pointer;
  }

  .s-pli:hover .s-more,
  .s-more:focus-visible {
    opacity: 1;
  }

  .s-more:hover {
    background: var(--hover);
    color: var(--ink);
  }

  /* AND IT STANDS WHERE THE ROW'S WORKING DOT IS, so the dot steps aside while it shows. */
  @media (hover: hover) {
    .s-pli:hover .s-dot {
      opacity: 0;
    }
  }

  @media (hover: none) {
    .s-more {
      display: none;
    }
  }

  .s-foot {
    flex: none;
    margin-block-start: auto;
  }

  .s-grip {
    position: absolute;
    inset-block: 0;
    inset-inline-end: -6px;
    inline-size: 6px;
    cursor: col-resize;
    touch-action: none;
  }

  .s-grip::after {
    content: '';
    position: absolute;
    inset-block: 16px;
    inset-inline-start: 2px;
    inline-size: 2px;
    background: transparent;
    border-radius: 1px;
    transition: background var(--d-state) var(--ease-out);
  }

  .s-grip:focus-visible::after,
  .s-grip:active::after {
    background: var(--rule-strong);
  }

  @media (hover: hover) and (pointer: fine) {
    .s-grip:hover::after {
      background: var(--rule-strong);
    }
  }

  /* ── the rail ── */

  .s-rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    inline-size: 100%;
    block-size: 100%;
    padding: 8px 0;
    overflow-y: auto;
    scrollbar-width: none;
    background: var(--glass-chrome);
    -webkit-backdrop-filter: var(--glass-filter);
    backdrop-filter: var(--glass-filter);
    box-shadow: var(--glass-edge), var(--elev-chrome);
    border-radius: var(--r-chrome);
  }

  .s-rail::-webkit-scrollbar {
    display: none;
  }

  .s-rhead {
    display: grid;
    flex: none;
    place-items: center;
    block-size: 44px;
  }

  :global(:root[data-shell='mac']) .s-rhead {
    display: none;
  }

  .s-rlist {
    align-items: center;
  }

  .s-rfoot {
    margin-block-start: auto;
    padding-block-start: 8px;
  }

  .s-rail .s-sep {
    inline-size: 24px;
    margin: 6px auto;
  }

  .s-ricon {
    position: relative;
    display: grid;
    place-items: center;
    inline-size: 40px;
    block-size: 40px;
    padding: 0;
    border: 0;
    background: none;
    border-radius: var(--r-ctl);
    color: var(--ink-2);
    cursor: pointer;
  }

  .s-ricon :global(.icon) {
    inline-size: 18px;
    block-size: 18px;
  }

  @media (hover: hover) and (pointer: fine) {
    .s-ricon:hover {
      background: var(--row-wash);
    }
  }

  .s-ricon[aria-current='page'],
  .s-ricon:global([data-going]) {
    background: var(--chosen);
    color: var(--red);
  }

  .s-ricon[data-open] {
    background: var(--row-wash);
  }

  .s-rail:global(:has([data-going])) .s-ricon[aria-current='page']:global(:not([data-going])) {
    background: none;
    color: var(--ink-2);
  }

  .s-rbadge {
    position: absolute;
    inset-block-start: 3px;
    inset-inline-end: 2px;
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

  .s-rdot {
    position: absolute;
    inset-block-start: 8px;
    inset-inline-end: 8px;
    inline-size: 6px;
    block-size: 6px;
    background: var(--good);
    border-radius: 50%;
  }

  /* ── the More page ── */

  /* THE TILES 16 UNDER THE NAME, ONE COLUMN ON A PHONE AND TWO ON A DESK, each tile whole in its column. */
  .m-page {
    display: flex;
    flex-direction: column;
    gap: var(--tile-gap);
    padding: var(--sp-4) var(--gutter) var(--page-bottom);
  }

  @media (width >= 900px) {
    .m-page {
      display: block;
      columns: 2 360px;
      column-gap: var(--tile-gap);
    }

    .m-tile {
      break-inside: avoid;
      margin-block-end: var(--tile-gap);
    }
  }

  .m-tile {
    min-inline-size: 0;
    padding: var(--tile-pad);
    background: var(--tile);
    box-shadow: var(--card);
    border-radius: var(--r-tile);
  }

  .m-th {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block-end: 12px;
    color: var(--ink-2);
  }

  .m-th :global(.icon) {
    inline-size: 18px;
    block-size: 18px;
  }

  .m-h {
    margin: 0;
    color: var(--ink);
    font-size: calc(15px * var(--type, 1));
    font-weight: var(--fw-semi);
    line-height: calc(20px * var(--type, 1));
  }

  .m-rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0 -10px;
    padding: 0;
    list-style: none;
  }

  .m-row {
    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    min-block-size: 44px;
    padding: 9px 10px;
    border-radius: var(--r-ctl);
    color: var(--ink);
    text-decoration: none;
  }

  /* UNDER ITS PLACE, its name on its place's name's line (10 in, the 20 glyph, 12). */
  .m-row[data-kid] {
    padding-inline-start: 42px;
  }

  .m-row > :global(.icon) {
    flex: none;
    inline-size: 20px;
    block-size: 20px;
    color: var(--ink-2);
  }

  @media (hover: hover) and (pointer: fine) {
    .m-row:hover {
      background: var(--row-wash);
    }
  }

  .m-main {
    flex: 1;
    min-inline-size: 0;
  }

  .m-t {
    display: block;
    overflow: hidden;
    font-size: calc(14px * var(--type, 1));
    font-weight: var(--fw-medium);
    line-height: 1.35;
    text-overflow: ellipsis;
    white-space: nowrap;
    unicode-bidi: plaintext;
  }

  .m-s {
    display: block;
    color: var(--ink-3);
    font-size: calc(12.5px * var(--type, 1));
    line-height: 1.4;
  }

  .m-go {
    display: grid;
    flex: none;
    color: var(--ink-3);
  }

  .m-go :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }

  .m-pm,
  .m-pm :global(.well) {
    inline-size: 22px;
    block-size: 22px;
    border-radius: 6px;
  }

  .m-pm :global(.well .icon[data-size]) {
    inline-size: 15px;
    block-size: 15px;
  }

  .sr-only {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (forced-colors: active) {
    .s-row[aria-current='page'],
    .s-ricon[aria-current='page'] {
      outline: 1px solid CanvasText;
    }
  }
</style>

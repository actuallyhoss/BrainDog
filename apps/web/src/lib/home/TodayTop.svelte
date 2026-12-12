<!--
  THE TOP OF TODAY (the rewrite of 2 Dec), over the board he laid out: his numbers as tiles, what needs him, the sessions
  open now, the pages new to read, and his day: Work's Today rows, ticked where they stand. Loaded beside Today's first read, never in front of it (`Home.svelte`).

  A NUMBER NEVER STANDS ALONE: each tile says the figure, how it moved over the stretch its small chart draws, where it
  came from and the day of its last reading (`today-top.ts`). A feed gone quiet dims the figure, dashes its chart to
  today, says "No reading since 11 Nov" and offers the fix: its agent is asked by the owner, anyone else opens the
  number where a reading is added.

  NEEDS YOU IS WORK'S, the same items in the same order (`work/needs.ts`), the first three answered where they stand
  (`AskRow`), and the rest a press away in Work. What an agent asked back stays in the foot Home hands in
  (`NeedsFoot`), with the late bills and what was handled, so nothing is said twice; with nothing asked the foot is
  the whole tile.

  AGENTS NOW is every session still open, each with its state word, opening its conversation, and the day's count of
  what was sent and what it took. NEW TO READ is the recaps and plans not yet read, newest first. COMING UP is what
  Today's own Coming up read, the next 30 days; MONEY is cash and the months as Money's page works them out.

  TWO STACKS AT A DESK, ONE COLUMN ON A PHONE (the mockup's Today, 3 Dec): Needs you, Your day and Coming up on the left,
  Agents now, New to read and Money on the right, and on a phone in the order of what matters first. Where New to read
  has nothing, Coming up stands at the foot of the right instead, so the left is not three tiles over a hole. A tile still
  reading stands at the height it last drew at, and one that drew nothing last time takes no room, so nothing moves as
  the reads land. What the set draws is not drawn again under it (`today-set.ts`, `setDraws`).

  CLAUDE DUET (the Duet build of 12 Dec, `agents/duet.ts`), only where the record holds a Duet session: "Since you last
  looked" leads the right stack with what changed while he was away, each line with who did it; Duet leads Agents now
  with when it checks next; a page it wrote says "by Claude Duet" in New to read; and the day's line counts its checks.
  A record without Duet draws exactly as before.
-->
<script module lang="ts">
  /* NEEDS YOU'S FOOT RIDES WITH THE TOP, out of the first load: Home draws it here and, on a page kept by hand, on its board. */
  import NeedsFootPart from './NeedsFoot.svelte';
  import { todayNeeds } from './today-tiles.ts';
  export const NeedsFoot = NeedsFootPart;
  /* WHAT THE SET DRAWS, so Home leaves it out of the board under it: rides with the top, out of the first load. */
  export { toppedOf } from './today-set-read.ts';

  /* NEEDS YOU'S CODE, ONCE A TAB: a fetch that failed is not kept, so the next top asks again. */
  let needsCode: ReturnType<typeof todayNeeds> | null = null;
  const needsCodeOf = (): ReturnType<typeof todayNeeds> =>
    (needsCode ??= todayNeeds().catch((e: unknown) => {
      needsCode = null;
      throw e;
    }));
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { createClient } from '@braindog/client';
  import { KPIS_KIND, moneyWhole, writeAmount } from 'braindog-render';
  import { apiBase, at as inApp } from '$lib/at.ts';
  import { copy } from '$lib/copy.ts';
  import { listen } from '$lib/page/listen.svelte.ts';
  import { ownerRead } from './owner-read.svelte.ts';
  import { heardWorking } from './waits.svelte.ts';
  import { learnBoard, offerSaid } from './today-set-read.ts';
  import { isNew } from '$lib/page/doc-seen.ts';
  import { storeOf } from '$lib/page/byline.ts';
  import { kpiHref } from '$lib/page/kpis-in.ts';
  import { readBoard } from '$lib/record/conversation-live.ts';
  import { recordToday, recordZone } from '$lib/record/zone.ts';
  import { writtenWords } from '$lib/page/doc.ts';
  import Button from '$lib/ui/Button.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import SkeletonCard from '$lib/ui/SkeletonCard.svelte';
  import { isGlyph } from '$lib/ui/icons.ts';
  import { cardShape, keepCard, shapeKey } from '$lib/ui/shape.ts';
  import { toasts } from '$lib/ui/toast.svelte.ts';
  import { WORK } from '$lib/nav.ts';
  import { agentsPlace, heldPage } from '$lib/nav/rail.ts';
  import { page } from '$app/state';
  import { staleFixOf } from '$lib/kpis/stale-fix.ts';
  import SessionMark from '$lib/agents/SessionMark.svelte';
  import DuetMark from '$lib/agents/DuetMark.svelte';
  import { DUET_NAME, aboutSaid, checkedIn, duetOf, isDuet, moreSaid, nowLine, sinceRows, type SinceRow } from '$lib/agents/duet.ts';
  import { actor } from '$lib/record/names.ts';
  import StateWord from '$lib/agents/StateWord.svelte';
  import type { Board } from '$lib/agents/convo-shape.ts';
  import type { DayView, NeedsView } from './today-tiles.ts';
  import type { TodayMoney } from './today-money.ts';
  import { keepTiles, seedTiles, tilesHeld, type KeptTiles } from './tiles-kept.ts';
  import { ageOf, agentRows, comingRows, dayLine, daySaid, footSaid, monthSaid, readRows, tilesOf, todayKpiOf, type LastChange, type NumberTile, type TodayKpi } from './today-top.ts';

  let {
    owner,
    drewOwner = false,
    now,
    home,
    signs = null,
    foot,
    beside,
    blocks,
    last,
    onlearnt,
  }: {
    /** The record's owner: who tells agents, and who alone reads the sessions. */
    owner: boolean;
    /** The shell was drawn from the kept copy for the owner, and the live `boot` has not said it again yet. */
    drewOwner?: boolean | undefined;
    now: number;
    /** The record's home currency, money is written in it. */
    home: string | null;
    /** A vital sign reading red, said under what needs him and opening Health. */
    signs?: string | null | undefined;
    /** Home's foot of Needs you; `true` draws it as the whole tile, with nothing asked over it. */
    foot?: Snippet<[boolean]> | undefined;
    /** What Home asks in the same request as the top's own reads (the page's suggestion). */
    beside?: (() => void) | undefined;
    /** Today's board as the record read it, `null` while that read is out: the numbers are its Today numbers, and
        Coming up the rows its own `deadlines` widget read. */
    blocks: readonly { kind: string; key?: string | undefined; source?: string | undefined }[] | null;
    /** The newest thing that landed since he last looked (`landed.ts`), for the foot. */
    last?: { at: string; who: string; to: string | null; rows?: readonly unknown[] } | undefined;
    /** The lists the board reads are learnt (`learnBoard`), so Home can say which of its widgets the set draws. */
    onlearnt: () => void;
  } = $props();

  const NEEDS = 3;
  const AGENTS = 4;
  const PAGES = 3;
  /** What the shell says of the record: its pages and its lists. */
  const shell = $derived(page.data as { pages?: readonly string[]; lists?: readonly { id: string; kernel?: true; pack?: string }[] } | undefined);
  /** Today's own read is out: the numbers and Coming up wait for it, the rest reads for itself. */
  const waiting = $derived(blocks === null);
  /* THE BOARD'S TODAY NUMBERS, and the lists its widgets read learnt once, for Home's board under the set. */
  const kpis = $derived((blocks?.find((b) => b.kind === KPIS_KIND && (b as { for?: unknown }).for === 'today') as { kpis?: unknown[] } | undefined)?.kpis ?? []);
  let learning = false;
  $effect(() => {
    if (learning || !blocks?.length) return;
    learning = true;
    void learnBoard(apiBase(), blocks).then(() => onlearnt());
  });

  /* ── each tile's last height (`ui/shape.ts`): a tile still reading stands at it, and one that drew nothing takes none ── */

  const SHAPES = shapeKey(`today-top|${apiBase()}`);
  const keptH = (id: string): number => cardShape(SHAPES, id)?.h ?? 0;
  /** Keeps a drawn tile's height as it settles, for the next open's wait. */
  const kept = (id: string, rows?: number) => (el: HTMLElement) => {
    const ro = new ResizeObserver(() => {
      const h = Math.round(el.getBoundingClientRect().height);
      keepCard(SHAPES, id, { h: h >= 40 ? h : 0, ...(rows === undefined ? {} : { rows }) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  };
  /** A tile that drew nothing this time: the next open waits for it in no space. */
  const gone = (id: string) => () => keepCard(SHAPES, id, { h: 0 });

  /* ── the numbers ── */

  const tiles = $derived(tilesOf(kpis.map(todayKpiOf).filter((k): k is TodayKpi => k !== null), now, home));
  const keptNums = cardShape(SHAPES, 'nums');
  const hrefOf = (t: NumberTile): string | null => kpiHref(t.kpi);
  let asking = $state(false);

  async function fixFeed(t: NumberTile): Promise<void> {
    const fix = staleFixOf(t.kpi, { tell: owner, add: false }, { now });
    if (fix === null || fix.kind !== 'ask') return;
    if (asking) return;
    asking = true;
    try {
      const io = (await import('$lib/record/instruct.ts')).control(apiBase());
      const out = await io.send(fix.args);
      if (!out.ok) return void toasts.push(out.fix, { intent: 'bad' });
      const id = out.value.id;
      toasts.push(copy.kpiAsked(fix.agent, fix.name), {
        undo: () => void io.takeBack(id).then((b) => toasts.push(b.ok ? copy.kpiAskTakenBack : b.fix, b.ok ? {} : { intent: 'bad' })),
      });
    } finally {
      asking = false;
    }
  }

  /* ── needs you: Work's own read (`TodayNeeds`), loaded with the top ── */

  let needsKit = $state.raw<Awaited<ReturnType<typeof todayNeeds>> | null>(null);
  /* ONE REQUEST WITH NEEDS YOU'S READ: the sessions and the pages are asked as its code lands, in the turn Needs you
     mounts and asks its own, where asked at once they went a request ahead of it. A code that fails to land holds
     nothing back. */
  let landed = $state(false);
  void needsCodeOf()
    .then((m) => (needsKit = m), () => null)
    .then(() => {
      landed = true;
      void loadPages();
    });
  const TodayNeeds = $derived(needsKit?.default ?? null);
  /* WHAT HOME ASKS BESIDE THEM (the page's suggestion) reads Today's page, so it goes once that is in too. */
  let besideAsked = false;
  $effect(() => {
    if (besideAsked || !landed || waiting) return;
    besideAsked = true;
    beside?.();
  });

  /* ── agents now: the owner's alone ── */

  /* ASKED ONCE THE OWNER IS KNOWN (`owner-read.svelte.ts`): on a cold open the shell is the kept copy's, which says no
     owner, and the live one says it a moment later. Asked once and only then, it was bars for good. */
  const agents = ownerRead<Board>({ ready: () => landed, owner: () => owner, read: () => readBoard(apiBase(), Date.now()) });
  const board = $derived(agents.value);
  /* CLAUDE DUET STANDS APART (`agents/duet.ts`): first in Agents now with its next check, never among the sessions. */
  const duet = $derived(board ? duetOf(board.sessions) : null);
  const duetLine = $derived(duet ? nowLine(aboutSaid(duet.nextCheckAt, now, recordZone()), duet.lastCheckAt ?? duet.lastAt, duet.now.trim(), recordZone()) : '');

  /* ── what each tile last drew (`tiles-kept.ts`), drawn as it was while its own read is out ── */

  let was = $state.raw<KeptTiles | null>(tilesHeld(apiBase()));
  if (was === null) void seedTiles(apiBase()).then((t) => (was = t));

  /* AGENTS NOW AS LAST DRAWN for the owner, or for the owner the copy drew, until the sessions are read. */
  const agentsKept = $derived(board === null && !agents.asked && (owner || drewOwner) && was?.agents ? was.agents : null);
  const sessions = $derived(board ? agentRows({ sessions: board.sessions.filter((s) => !isDuet(s)) }, (run) => `/agents/${run}`) : (agentsKept?.rows ?? []));
  /* THE AGENTS PLACE, where the record holds its page, else where agents are set up (`agentsPlace`): the bare address is
     no page. */
  const agentsAt = $derived(agentsPlace(shell?.pages));
  const sent = $derived(board ? [dayLine(board.today), duet ? checkedIn(board.today.checks ?? duet.checksToday) : null].filter((x): x is string => x !== null).join(' ') || null : (agentsKept?.sent ?? null));
  /** The sessions still to be read for the owner, or one the copy drew for the owner before `boot` said so again; only
      where the tile drew last time and nothing of it is kept, so no wait is drawn and then taken away. */
  const agentsWait = $derived((owner || drewOwner) && board === null && !agents.asked && agentsKept === null && was?.agents !== null && keptH('agents') > 0);
  $effect(() => {
    if (owner && board) keepTiles({ agents: sessions.length > 0 ? { rows: sessions, sent: board ? dayLine(board.today) : sent } : null }, apiBase());
  });
  /* THE RAIL'S COUNT AND THE PROJECTS' DOTS ARE THE BOARD'S WORKING GROUP (`board-working.ts`), told as it lands here. */
  $effect(() => {
    if (board) void import('$lib/agents/working.ts').then((m) => heardWorking(apiBase(), m.boardWorking(board.sessions)));
  });

  /* ── new to read ── */

  type Doc = { slug: string; title: string; kind: string; project: string | null; written: string | null; waits: number; version: number; by?: string | null; who?: string | null };
  let docs = $state.raw<Doc[] | null>(null);
  async function loadPages(): Promise<void> {
    const out = await createClient({ base: apiBase() })
      .docPages()
      .catch(() => null);
    docs = out?.ok ? (out.value.pages as Doc[]) : (docs ?? []);
    if (out?.ok) keepTiles({ read: docs }, apiBase());
  }
  /* NEW TO READ AS LAST DRAWN until the pages are read. */
  const readKept = $derived(docs === null && was?.read !== undefined);
  const docsShown = $derived(docs ?? was?.read ?? null);
  const store = storeOf();
  const opts = $derived({ now, zone: recordZone() });
  const fresh = (p: Doc): boolean => isNew(p, store, now);
  const reads = $derived(docsShown ? readRows(docsShown, fresh, (p) => (p.written ? writtenWords(p.written, opts) : ''), PAGES) : []);
  const unread = $derived(docsShown ? docsShown.filter(fresh).length : 0);
  /* WHAT CLAUDE DUET WROTE says so: written by its session, or signed with its name. */
  const byDuet = $derived(
    new Set(
      ((docsShown ?? []) as readonly { slug: string; by?: string | null; who?: string | null }[])
        .filter((p) => (p.by && board?.sessions.some((s) => s.run === p.by && isDuet(s))) || /\bduet\b/iu.test(p.who ?? ''))
        .map((p) => p.slug),
    ),
  );
  /** COMING UP STANDS AT THE FOOT OF THE RIGHT where New to read has nothing (still reading, where it drew nothing last
      time): the left was three tiles over a hole. A plain rule, nothing measured; on a phone the order is the same. */
  const comingRight = $derived(docsShown === null ? keptH('read') === 0 : reads.length === 0);

  /* ── coming up: what Today's own Coming up read, the next 30 days ── */

  const today = $derived(recordToday(now));
  /* THE DAYS AHEAD WITH THEIR MONEY, as Today's own Coming up read them; the late ones are Needs you's foot. */
  const coming = $derived(blocks?.find((b) => b.source === 'deadlines' && b.kind !== 'spec'));
  const ahead = $derived(comingRows((coming as { entries?: readonly unknown[] } | undefined)?.entries ?? [], today));
  /** A list's own glyph, as the shell names it, for the row it is in. */
  const listIcon = (list: string | null): string => {
    const icon = (page.data as { index?: { registers?: readonly { id: string; icon?: string }[] } } | undefined)?.index?.registers?.find((r) => r.id === list)?.icon;
    return icon && isGlyph(icon) ? icon : 'calendar';
  };

  /* ── money: cash now and the first book's months, as Money works them out (`today-money.ts`) ── */

  /* ONLY WHERE THE RECORD HAS A MONEY PAGE, the lists its ledger is found among. */
  const money = $derived(heldPage(shell?.pages, 'money') ? (shell?.lists ?? []) : null);
  let cashRead = $state.raw<TodayMoney | null | undefined>(undefined);
  /* THE MONEY TILE AS LAST DRAWN until its read is in; a read that failed keeps nothing. */
  const cash = $derived(cashRead !== undefined ? cashRead : money ? was?.money : undefined);
  const moneyKept = $derived(cashRead === undefined && cash !== undefined);
  let moneyAsked = false;
  $effect(() => {
    if (moneyAsked || !landed || !money) return;
    moneyAsked = true;
    const lists = money;
    void import('./today-money.ts')
      .then((m) => m.readTodayMoney(apiBase(), lists))
      .then(
        (v) => {
          cashRead = v;
          keepTiles({ money: v }, apiBase());
        },
        () => (cashRead = null),
      );
  });
  const moneyWait = $derived(Boolean(money) && cash === undefined);
  const month = $derived(cash?.months ?? null);
  const monthMost = $derived(month ? Math.max(1, ...month.months.flatMap((m) => [m.in, m.out])) : 1);
  const cashAge = $derived(ageOf(cash?.cash?.asOf ?? null, today, cash?.cash?.accounts ?? null));
  /** An amount by the one writer every figure is (`braindog-render`): whole as a display figure, else to the cent. */
  const said = (minor: number, currency: string, at: string | null, exact = false): string =>
    (exact ? writeAmount({ minor, currency }, at, 'exact') : moneyWhole(minor, currency, at))?.text ?? '';

  /* SLASH OFFERS NOTHING THE SET DRAWS while it is on screen (`today-read.ts` `offerBeside`): its tiles are read to the
     record as a board's, and an offer of one is passed over. */
  $effect(() => {
    const said = offerSaid(shell?.lists ?? []);
    void import('./today-read.ts').then((t) => t.offerBeside(said));
    return () => void import('./today-read.ts').then((t) => t.offerBeside(null));
  });

  /* THE RECORD MOVED: who is working is read again (what waits, by `TodayNeeds`); a page written lands at the next open. */
  let busy = 0;
  listen(
    async () => {
      busy += 1;
      try {
        await agents.again();
      } finally {
        busy -= 1;
      }
    },
    () => busy > 0,
  );

  /* ── since you last looked: what changed while he was away, each with who did it (`agents/duet.ts` `sinceRows`) ── */

  type Since = { rows: SinceRow[]; more: number };
  let since = $state.raw<Since | null>(null);
  let sinceAsked = false;
  $effect(() => {
    if (sinceAsked || !owner || !duet) return;
    sinceAsked = true;
    const me = (page.data as { me?: { person?: string | null } } | undefined)?.me?.person ?? null;
    void createClient({ base: apiBase() })
      .whatsNew()
      .then((out) => {
        if (out.ok) since = sinceRows(out.value.events, { zone: recordZone(), you: (by) => actor(by, me).kind === 'you' });
      })
      .catch(() => undefined);
  });

  /** The foot, once Today's own read is in: the sessions read for the owner, and what landed last. */
  const lastChange = $derived<LastChange | null>(last?.to ? { at: last.at, who: last.who, n: last.rows?.length ?? 1, to: last.to } : null);
  const footLine = $derived(waiting ? null : footSaid(owner && agents.asked ? sessions.length : null, lastChange));

  const pageIcon = (kind: string): 'history' | 'flag' | 'doc' => (kind === 'recap' ? 'history' : kind === 'plan' ? 'flag' : 'doc');

</script>

{#snippet head(icon: string, title: string, n: number | null, link: { said: string | Snippet; href: string } | null)}
  <header class="hd">
    <Icon name={icon as never} />
    <h2>{title}</h2>
    {#if n !== null}<span class="n">{n}</span>{/if}
    {#if link}<a class="lk tap" href={inApp(link.href)}>{#if typeof link.said === 'string'}{link.said}{:else}{@render link.said()}{/if}<Icon name="chevron" size="s" /></a>{/if}
  </header>
{/snippet}

<!-- THE SCREEN'S NAME AS WORDS ON THE PAGE, as the sidebar says it. -->
{#snippet workSaid()}Work{/snippet}

<!-- A TILE STILL READING, at the height it last drew at, so nothing under it moves when it lands. -->
{#snippet waits(id: string, icon: string, title: string, rows: number, at: string, h: number)}
  <section class="tile {at}" aria-busy="true" aria-label={title} style:block-size={h > 0 ? `${h}px` : undefined}>{@render head(icon, title, null, null)}<SkeletonCard fill kind="lines" {rows} /></section>
{/snippet}

<!-- COMING UP, on the left, or at the foot of the right where New to read has nothing (`comingRight`). -->
{#snippet comingTile()}
  {#if waiting}
    {#if keptH('coming') > 0}{@render waits('coming', 'calendar', 'Coming up', 5, 'o5', keptH('coming'))}{/if}
  {:else if ahead.length > 0}
    <section class="tile o5" aria-label="Coming up" {@attach kept('coming')}>
      {@render head('calendar', 'Coming up', null, { said: 'Dates', href: `${WORK}&view=dates` })}
      <div class="rows">
        {#each ahead as c (c.key)}
          <svelte:element this={c.href ? 'a' : 'div'} class="row" href={c.href ? inApp(c.href) : undefined}>
            <span class="date">{c.day}</span>
            <span class="pic"><Icon name={listIcon(c.list) as never} size="s" /></span>
            <span class="rmain"><span class="rt" dir="auto">{c.title}</span></span>
            {#if c.amount}<span class="amt" class:in={!c.out}>{c.out ? '−' : '+'}{said(c.amount.minor, c.amount.currency, home, true)}</span>{/if}
          </svelte:element>
        {/each}
      </div>
    </section>
  {:else}
    <i hidden {@attach gone('coming')}></i>
  {/if}
{/snippet}

{#snippet needsTile(v: NeedsView)}
  {#if v.reading}
    <!-- HELD WHILE WORK IS READ, at the height it landed at, and Your day under it where it drew last time. A device that
         never drew it waits in the first frame's outline (`shell/first-frame.ts`), so no second shape stands over it. -->
    {#if keptH('needs') > 0}{@render waits('needs', 'inbox', 'Needs you', 3, 'o1', keptH('needs'))}{/if}
    {#if keptH('day') > 0}{@render waits('day', 'today', 'Your day', 4, 'o3', keptH('day'))}{/if}
  {:else if v.drawn > 0 || v.failed !== null}
    <section class="tile needs o1" aria-label="Needs you" data-kept={v.kept ? '' : undefined} {@attach kept('needs')}>
      {@render head('inbox', 'Needs you', v.drawn > 0 ? v.total : null, { said: workSaid, href: WORK })}
      {@render v.rows()}
      <!-- NOT READ IS NOT NOTHING: never "Nothing needs you" over a read that failed. -->
      {#if v.failed !== null}<p class="quiet">{v.failed === 'all' ? 'What needs you could not be read just now.' : 'Your tasks could not be read just now.'}</p>{/if}
      {#if v.more > 0}<a class="morel tap" href={inApp(WORK)}>{v.more} more in Work<Icon name="chevron" size="s" /></a>{/if}
      {#if signs}<a class="signs tap" href={inApp('/p/health')}><Icon name="alert" size="s" />{signs}</a>{/if}
      {#if foot}<div class="needs-foot-in">{@render foot(false)}</div>{/if}
    </section>
  {:else}
    <div class="alone o1" data-kept={v.kept ? '' : undefined} {@attach kept('needs')}>
      {#if signs}<a class="signs tap" href={inApp('/p/health')}><Icon name="alert" size="s" />{signs}</a>{/if}
      {#if foot}{@render foot(true)}{/if}
    </div>
  {/if}
{/snippet}

{#snippet sparkline(t: NumberTile)}
  {#if t.sparkline}
    <div class="sparkline" data-quiet={t.stale ? '' : undefined}>
      <svg viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden="true">
        <line class="sp-base" x1="0" y1="44" x2="200" y2="44" />
        <path class="sp-area" d={t.sparkline.area} />
        <path class="sp-line" d={t.sparkline.line} />
        {#if t.sparkline.gap}<path class="sp-gap" d={t.sparkline.gap} />{/if}
      </svg>
      <span class="sp-dot" style:left="{t.sparkline.end.x.toFixed(2)}%" style:top="{t.sparkline.end.y.toFixed(2)}%"></span>
    </div>
  {/if}
{/snippet}

<!-- `data-home-top`: the page's row cursor walks the rows here before the board's (`PageBody`). -->
<div class="top" data-home-top>
  {#if waiting}
    {#if keptNums && keptNums.h > 0 && (keptNums.rows ?? 0) > 0}
      <div class="nums" aria-busy="true" aria-label="Your numbers">
        {#each { length: Math.min(keptNums.rows ?? 0, 6) }, i (i)}<div class="tile nt" style:min-block-size="{keptNums.h}px"><SkeletonCard fill kind="figure" rows={1} seed={i} /></div>{/each}
      </div>
    {/if}
  {:else if tiles.length > 0}
    <div class="nums" aria-label="Your numbers" {@attach kept('nums', tiles.length)}>
      {#each tiles as t (t.key)}
        {@const href = hrefOf(t)}
        <div class="tile nt" data-stale={t.stale ? '' : undefined}>
          <svelte:element this={href ? 'a' : 'div'} class="nt-go" href={href ? inApp(href) : undefined}>
            <span class="lab"><Icon name={t.icon as never} size="s" /><span>{t.label}</span></span>
            <span class="fig num">{t.figure}</span>
            {#if t.moved}<span class="dl" data-tone={t.moved.tone ?? undefined}>{t.moved.said}</span>{/if}
            {@render sparkline(t)}
            <span class="src">{t.from}</span>
          </svelte:element>
          {#if t.stale}
            {#if owner && staleFixOf(t.kpi, { tell: true, add: false }, { now })?.kind === 'ask'}
              <span class="fix"><Button size="sm" disabled={asking} onclick={() => void fixFeed(t)}><Icon name="refresh" size="s" />Fix the feed</Button></span>
            {:else if href}
              <span class="fix"><Button size="sm" href={href}><Icon name="refresh" size="s" />Fix the feed</Button></span>
            {/if}
          {/if}
        </div>
      {/each}
    </div>
  {:else}
    <i hidden {@attach gone('nums')}></i>
  {/if}

  <!-- TWO STACKS AT A DESK, ONE COLUMN ON A PHONE in the order each tile says (`o1` to `o6`): what needs him, who is
       working, his day, what is new to read, what is coming, and the money. -->
  <div class="cols">
    <div class="stack">
      {#if TodayNeeds}
        <TodayNeeds {now} most={NEEDS}>
          {#snippet children(v: NeedsView)}{@render needsTile(v)}{/snippet}
          {#snippet day(d: DayView)}
            {#if d.drawn > 0}
              <!-- THE COUNT IS WHAT THE TILE IS ABOUT: today's and those past their day, not ticked, as the line under says. -->
              <section class="tile o3" aria-label="Your day" data-kept={d.kept ? '' : undefined} {@attach kept('day')}>
                {@render head('today', 'Your day', d.n, { said: workSaid, href: WORK })}
                {@render d.rows()}
                {#if d.n > d.drawn}<a class="morel tap" href={inApp(WORK)}>{d.n - d.drawn} more in Work{#if d.late > 0}, {d.late} past {d.late === 1 ? 'its' : 'their'} day in all{/if}<Icon name="chevron" size="s" /></a>{/if}
              </section>
            {:else}
              <i hidden {@attach gone('day')}></i>
            {/if}
          {/snippet}
        </TodayNeeds>
      {:else}
        {@render needsTile({ reading: true, failed: null, total: 0, drawn: 0, more: 0, rows: workSaid })}
      {/if}

      {#if !comingRight}{@render comingTile()}{/if}
    </div>

    <div class="stack">
      {#if duet && since && since.rows.length > 0}
        <section class="tile o2" aria-label="Since you last looked">
          {@render head('history', 'Since you last looked', null, null)}
          <div class="rows">
            {#each since.rows as r (r.key)}
              <svelte:element this={r.href ? 'a' : 'div'} class="row srow" href={r.href ? inApp(r.href) : undefined}>
                <span class="stime">{r.at}</span>
                {#if r.who.duet}<DuetMark size="m" tile />{:else if r.who.project}<SessionMark project={r.who.project} size={28} />{:else}<span class="av ini">{r.who.name.charAt(0).toUpperCase()}</span>{/if}
                <span class="rmain"><span class="rt" dir="auto">{r.title}</span><span class="rs" dir="auto">{[r.who.name, r.sub].filter(Boolean).join(' · ')}</span></span>
                {#if r.word && r.tone}<StateWord tone={r.tone} word={r.word} />{/if}
              </svelte:element>
            {/each}
          </div>
          {#if moreSaid(since.more)}<p class="quiet sent">{moreSaid(since.more)}</p>{/if}
        </section>
      {/if}
      {#if agentsWait}
        {@render waits('agents', 'session', 'Agents now', 3, 'o2', keptH('agents'))}
      {:else if (owner || agentsKept !== null) && (sessions.length > 0 || duet)}
        <section class="tile o2" aria-label="Agents now" data-kept={agentsKept !== null ? '' : undefined} {@attach kept('agents')}>
          {@render head('session', 'Agents now', sessions.length + (duet ? 1 : 0), { said: 'Agents', href: agentsAt })}
          <div class="rows">
            {#if duet}
              <a class="row" href={inApp(`/agents/${duet.run}`)}>
                <DuetMark size="m" tile />
                <span class="rmain"><span class="rt">{DUET_NAME}</span>{#if duetLine}<span class="rs" dir="auto">{duetLine}</span>{/if}</span>
                <StateWord tone="info" word="Checks in" />
              </a>
            {/if}
            {#each sessions.slice(0, duet ? AGENTS - 1 : AGENTS) as s (s.run)}
              <a class="row" href={inApp(s.href)}>
                <SessionMark project={s.project} size={28} />
                <span class="rmain"><span class="rt">{s.name}</span>{#if s.now}<span class="rs" dir="auto">{s.now}</span>{/if}</span>
                <StateWord tone={s.tone} word={s.word} />
              </a>
            {/each}
          </div>
          {#if sessions.length > (duet ? AGENTS - 1 : AGENTS)}<a class="morel tap" href={inApp(agentsAt)}>{sessions.length - (duet ? AGENTS - 1 : AGENTS)} more in Agents<Icon name="chevron" size="s" /></a>{/if}
          {#if sent}<p class="quiet sent">{sent}</p>{/if}
        </section>
      {:else if agents.asked}
        <i hidden {@attach gone('agents')}></i>
      {/if}

      {#if docsShown === null}
        <!-- NO BARS THAT THEN GO: only where it drew last time, at that height. -->
        {#if keptH('read') > 0}{@render waits('read', 'doc', 'New to read', 3, 'o4', keptH('read'))}{/if}
      {:else if reads.length > 0}
        <section class="tile o4" aria-label="New to read" data-kept={readKept ? '' : undefined} {@attach kept('read')}>
          {@render head('doc', 'New to read', unread, { said: 'Pages', href: '/pages' })}
          <div class="rows">
            {#each reads as p (p.slug)}
              <a class="row" href={inApp(`/p/${p.slug}`)}>
                <span class="av"><Icon name={pageIcon(p.kind)} /></span>
                <span class="rmain"
                  ><span class="rt" dir="auto">{p.title}</span>{#if byDuet.has(p.slug)}<span class="rs by">by <DuetMark size="s" /> {DUET_NAME} · {p.sub}</span>{:else}<span class="rs">{p.sub}</span>{/if}</span
                >
                {#if p.fresh}<span class="kw">New</span>{/if}
              </a>
            {/each}
          </div>
        </section>
      {:else}
        <i hidden {@attach gone('read')}></i>
      {/if}

      {#if moneyWait}
        {#if keptH('money') > 0}{@render waits('money', 'money', 'Money', 4, 'o6', keptH('money'))}{/if}
      {:else if cash}
        <section class="tile o6" aria-label="Money" data-kept={moneyKept ? '' : undefined} {@attach kept('money')}>
          {@render head('money', 'Money', null, { said: 'Money', href: '/p/money' })}
          <div class="mtop">
            {#if cash.cash}
              <div>
                <span class="rs">{cash.cash.label}</span>
                <span class="big">{said(cash.cash.now.minor, cash.cash.now.currency, cash.cash.now.currency)}</span>
                {#if cashAge}<span class="age" class:old={cashAge.old}><i></i>{cashAge.said}</span>{/if}
              </div>
            {/if}
            {#if month?.now}
              <div class="since">
                <span class="rs">{cash.book ? `${cash.book}, since` : 'Since'} 1 {monthSaid(month.now.key)}</span>
                <!-- NO SIGN ON NOTHING: "+0 in" reads as money that came. -->
                <span class="amt" class:in={month.now.in > 0}>{month.now.in > 0 ? '+' : ''}{said(month.now.in, month.unit, month.unit)} in</span>
                <span class="amt">{month.now.out > 0 ? '−' : ''}{said(month.now.out, month.unit, month.unit)} out</span>
              </div>
            {/if}
          </div>
          {#if month}
            <div class="bars" role="img" aria-label={month.months.map((x) => `${monthSaid(x.key)}: in ${said(x.in, month.unit, month.unit)}, out ${said(x.out, month.unit, month.unit)}`).join('; ')}>
              {#each month.months as x (x.key)}
                <div class="bm">
                  <div class="bp"><i style:block-size="{((x.in / monthMost) * 100).toFixed(1)}%"></i><i class="o" style:block-size="{((x.out / monthMost) * 100).toFixed(1)}%"></i></div>
                  <span class="bl">{monthSaid(x.key)}</span>
                </div>
              {/each}
            </div>
            <div class="lg"><span><i></i>In</span><span><i class="o"></i>Out</span>{#if month.now}<span>{monthSaid(month.now.key)} runs to {daySaid(today, today)}</span>{/if}</div>
          {/if}
        </section>
      {:else if money}
        <i hidden {@attach gone('money')}></i>
      {/if}

      {#if comingRight}{@render comingTile()}{/if}
    </div>
  </div>

  {#if footLine}<p class="foot"><Icon name="refresh" size="s" />{footLine}</p>{/if}
</div>

<style>
  .top {
    container: top / inline-size;
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin-block-end: 16px;
  }

  .tile {
    min-inline-size: 0;
    padding: 20px;
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--card);
  }

  /* A TILE STILL READING STANDS AT ITS LAST HEIGHT, its lines cut there. */
  .tile[aria-busy='true'] {
    overflow: clip;
  }

  /* ── the numbers ── */

  .nums {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }

  /* ON A PHONE THE FIRST TAKES THE ROW, the rest two a row, and a last one that would stand alone takes the row too. */
  .nums > .nt:first-child,
  .nums > .nt:last-child:nth-child(even) {
    grid-column: 1 / -1;
  }

  .nt {
    display: flex;
    flex-direction: column;
    padding: 16px 16px 14px;
  }

  .nt-go {
    display: flex;
    flex-direction: column;
    flex: 1;
    color: inherit;
    text-decoration: none;
    border-radius: var(--r-xs);
  }

  .lab {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    min-inline-size: 0;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    color: var(--ink-2);
  }

  .lab :global(.icon) {
    flex: none;
    margin-block-start: 0.15em;
  }

  /* A NAME IS NEVER CUT IN A HALF-WIDTH TILE ON A PHONE ("Shop daily active u…"): it takes a second line where it needs one. */
  .lab span {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow-wrap: anywhere;
  }

  .fig {
    margin-block-start: 10px;
    font-size: var(--fs-page);
    font-weight: var(--fw-semi);
    line-height: 32px;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }

  .nt[data-stale] .fig {
    color: var(--ink-3);
  }

  .dl {
    margin-block-start: 3px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    color: var(--ink-2);
  }

  .dl[data-tone='good'] {
    color: var(--good);
  }

  .dl[data-tone='bad'] {
    color: var(--red);
  }

  .dl[data-tone='warn'] {
    color: var(--warn);
  }

  .src {
    margin-block-start: 8px;
    font-size: var(--fs-cap);
    line-height: 1.4;
    color: var(--ink-3);
  }

  .fix {
    margin-block-start: 10px;
    align-self: flex-start;
  }

  .sparkline {
    --sc: var(--info);

    position: relative;
    block-size: 44px;
    margin-block-start: 12px;
  }

  .sparkline[data-quiet] {
    --sc: var(--ink-3);
  }

  .nums > .nt:first-child .sparkline {
    block-size: 52px;
  }

  .sparkline svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
  }

  .sp-line {
    fill: none;
    stroke: var(--sc);
    stroke-width: 1.75;
    stroke-linejoin: round;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
  }

  .sp-area {
    fill: color-mix(in srgb, var(--sc) 12%, transparent);
    stroke: none;
  }

  .sp-base {
    stroke: var(--sep);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }

  .sp-gap {
    fill: none;
    stroke: var(--ink-3);
    stroke-width: 1.5;
    stroke-dasharray: 3 4;
    vector-effect: non-scaling-stroke;
  }

  .sp-dot {
    position: absolute;
    inline-size: 7px;
    block-size: 7px;
    border-radius: 50%;
    background: var(--sc);
    box-shadow: 0 0 0 2px var(--tile);
    transform: translate(-50%, -50%);
  }

  /* ── the columns ── */

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-inline-size: 0;
  }

  .stack:empty {
    display: none;
  }

  .hd {
    display: flex;
    align-items: center;
    gap: 8px;
    min-inline-size: 0;
    margin-block-end: 12px;
  }

  .hd > :global(.icon:first-child) {
    color: var(--ink-2);
  }

  .hd h2 {
    margin: 0;
    font-size: var(--fs-body);
    font-weight: var(--fw-semi);
    line-height: 20px;
    white-space: nowrap;
  }

  .n {
    color: var(--ink-3);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    font-variant-numeric: tabular-nums;
  }

  .lk {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-inline: auto -6px;
    padding: 4px 6px;
    border-radius: 8px;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    text-decoration: none;
    white-space: nowrap;
  }

  .morel {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 8px 4px 0;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    text-decoration: none;
  }

  .quiet {
    margin: 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .sent {
    margin-block-start: 8px;
  }

  /* ── needs you ── */

  /* A VITAL SIGN READING RED, one line in the warning ink, opening Health. */
  .signs {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-block-start: 12px;
    color: var(--warn);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    text-decoration: none;
  }

  .signs.alone {
    margin-block-start: 0;
  }

  .needs-foot-in:not(:empty) {
    margin-block-start: 12px;
  }

  /* ── rows ── */

  .rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-inline: -10px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 44px;
    padding: 9px 10px;
    border-radius: 10px;
    color: inherit;
    text-decoration: none;
  }

  .rmain {
    flex: 1;
    min-inline-size: 0;
  }

  .rt,
  .rs {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rt {
    font-size: var(--fs-ctl);
    font-weight: var(--fw-medium);
    line-height: 1.35;
  }

  .rs {
    font-size: var(--fs-meta);
    line-height: 1.4;
    color: var(--ink-3);
  }

  .av {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    border-radius: 50%;
    background: var(--soft-fill);
    color: var(--ink-2);
  }

  .kw {
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
    color: var(--info);
    white-space: nowrap;
  }

  /* ── since you last looked (Claude Duet) ── */

  .stime {
    flex: none;
    inline-size: 40px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
    color: var(--ink-2);
    font-variant-numeric: tabular-nums;
  }

  .ini {
    inline-size: 28px;
    block-size: 28px;
    border-radius: 8px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
  }

  /* "by Claude Duet": the mark between the words, on the line's middle. */
  .rs.by :global(.duet) {
    vertical-align: -1px;
    margin-inline: 2px 4px;
  }

  /* ── coming up ── */

  .date {
    flex: none;
    inline-size: 54px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
    color: var(--ink-2);
    white-space: nowrap;
  }

  .pic {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 22px;
    block-size: 22px;
    border-radius: 6px;
    background: var(--soft-fill);
    color: var(--ink-2);
  }

  .amt {
    flex: none;
    font-size: var(--fs-ctl);
    font-weight: var(--fw-medium);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .amt.in {
    color: var(--good);
  }

  /* ── money ── */

  .mtop {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 12px;
  }

  .mtop .rs {
    white-space: normal;
  }

  .big {
    display: block;
    font-size: var(--fs-page);
    font-weight: var(--fw-semi);
    line-height: 32px;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }

  .age {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: var(--fs-cap);
    color: var(--ink-3);
  }

  .age i {
    inline-size: 6px;
    block-size: 6px;
    border-radius: 50%;
    background: var(--good);
  }

  .age.old {
    color: var(--warn);
  }

  .age.old i {
    background: var(--warn);
  }

  /* AT THE RIGHT, ON A LINE OF ITS OWN TOO where a long figure takes the first. */
  .since {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    margin-inline-start: auto;
    text-align: end;
  }

  .bars {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    block-size: 92px;
    margin-block-start: 14px;
  }

  .bm {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-inline-size: 0;
  }

  .bp {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 3px;
    inline-size: 100%;
    block-size: 70px;
  }

  .bp i,
  .lg i {
    display: block;
    border-radius: 4px 4px 2px 2px;
    background: var(--cat-teal);
  }

  .bp i {
    inline-size: min(14px, 38%);
    min-block-size: 2px;
  }

  .bp i.o,
  .lg i.o {
    background: var(--rule-strong);
  }

  .bl {
    font-size: var(--fs-cap);
    color: var(--ink-3);
  }

  .lg {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin-block-start: 8px;
    font-size: var(--fs-cap);
    color: var(--ink-3);
  }

  .lg span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .lg i {
    inline-size: 8px;
    block-size: 8px;
    border-radius: 2px;
  }

  /* ── the foot ── */

  .foot {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  @media (hover: hover) and (pointer: fine) {
    .row:hover,
    .lk:hover {
      background: var(--row-wash);
    }
  }

  @container top (max-width: 639px) {
    .tile {
      padding: 16px;
    }

    .nt {
      padding: 16px 16px 14px;
    }

    /* ON A PHONE THE TWO COLUMNS ARE ONE, in the order each tile says: what needs him, who is working, his day, what is
       new to read, what is coming, and the money. */
    .stack {
      display: contents;
    }

    .o1 {
      order: 1;
    }

    .o2 {
      order: 2;
    }

    .o3 {
      order: 3;
    }

    .o4 {
      order: 4;
    }

    .o5 {
      order: 5;
    }

    .o6 {
      order: 6;
    }
  }

  @container top (min-width: 640px) {
    .nums {
      grid-template-columns: repeat(auto-fit, minmax(168px, 1fr));
    }

    .nums > .nt:first-child,
    .nums > .nt:last-child:nth-child(even) {
      grid-column: auto;
    }

    .cols {
      grid-template-columns: minmax(0, 1.32fr) minmax(0, 1fr);
    }
  }
</style>

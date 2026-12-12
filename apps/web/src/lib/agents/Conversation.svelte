<!--
  ONE SESSION'S CONVERSATION (the rewrite of 2 Dec, his words: "just poor transcripts or agent relay functionality").
  His asks are the spine, each with its time; under each, the work folded to one line, the answer's first lines, and
  what the turn left. Asks only, With work and Everything say how much is open. The previous and next ask and the list
  of every ask move through it; the footer tells the session something, with where it goes and when it is read, and
  each message shows Sent, Delivered and Replied, with Read where the record has it.

  ON A LAPTOP the conversation scrolls in its own column with the session's sheet beside it. ON A PHONE it is one
  scroll under a floating bar (back, the session, the list of asks and the sheet) with the composer floating at the foot,
  and no tab bar: the sheet and the list open as bottom sheets. In the iPhone app the way back is the native bar's, and
  the page's own is not drawn (`inIosApp`, as `PageHead` leaves its own).

  READ THROUGH ONE READER (`conversation-live.ts`): the record's `conversation`, or, on a record that does not keep
  conversations, what he sent the session from BrainDog, said plainly at the top.

  CLAUDE DUET'S SESSION IS ITS DAY, not a conversation (`DuetDay.svelte`): checks on a timeline, what it took and passed
  on, and its next check.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { page } from '$app/state';
  import { apiBase, at } from '$lib/at.ts';
  import { inIosApp } from '$lib/shell.ts';
  import { read } from '$lib/data/read.svelte.ts';
  import { recordNow } from '$lib/record/boot-live.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import { readBoard, readConversation } from '$lib/record/conversation-live.ts';
  import { control, told } from '$lib/record/instruct.ts';
  import Icon from '../ui/Icon.svelte';
  import ReadState from '../ui/ReadState.svelte';
  import Sheet from '../ui/Sheet.svelte';
  import Composer from './Composer.svelte';
  import DuetDay from './DuetDay.svelte';
  import SessionMark from './SessionMark.svelte';
  import SessionSheet from './SessionSheet.svelte';
  import StateWord from './StateWord.svelte';
  import TrackLine from './TrackLine.svelte';
  import TurnView from './TurnView.svelte';
  import { FOLLOW_FIRST_MS, clock, dur, followAfter, hm, hostSaid, minsBetween, modelSaid, pl, routeLine, routeShort, toneOf, trackOf, wordOf } from './board.ts';
  import { restartSaid, type Conversation } from './convo-shape.ts';
  import { isDuet } from './duet.ts';
  import { boardHeard, boardName, heardBoard, namedAs } from './board-names.ts';
  import { boardWorking } from './working.ts';
  import { heardWorking } from '$lib/home/waits.svelte.ts';
  import { sendNowInstead, tellNew, tellSession } from './send.ts';
  import { sentMessages, type SentMessage } from './sent.svelte.ts';
  import { LEVELS, beforeOf, introOf, outcomeOf, positionSaid, stepTo, type Level } from './talk.ts';

  let { run, home }: { run: string; home: string } = $props();

  /** How many earlier turns one press reads back: the record's own page of them. */
  const EARLIER = 40;

  const words = {
    back: 'Back to Agents',
    levels: 'How much to show',
    prev: 'Previous ask',
    next: 'Next ask',
    asks: 'All your asks',
    asksTitle: 'Your asks',
    asksSub: (n: number, of: number) => (n >= of ? `${pl(n, 'turn')}, oldest first` : `The latest ${n.toLocaleString('en-US')} of ${pl(of, 'turn')}, oldest first`),
    sheet: 'About this session',
    close: 'Close',
    more: (n: number) => `+${n.toLocaleString('en-US')} more`,
    tell: (name: string) => `Tell the ${name} session…`,
    sendNow: 'Send now',
    queue: 'Queue for its next stop',
    when: 'When to deliver',
    now: 'Now',
    needs: 'Needs you',
    answer: 'Answer',
    nowIn: (mins: number, steps: number | null) => `${dur(mins)} in${steps !== null ? ` · ${pl(steps, 'step')}` : ''}`,
    you: 'You',
    sentHere: 'just now',
    queued: 'queued',
    gone: 'This session is not in your record, or what was kept of it was forgotten.',
    toAgents: 'Back to Agents',
    picture: 'A screenshot',
    before: 'Already at work before your first ask here.',
    earlier: (n: number, of: number) => (n === of ? `Show the ${pl(n, 'earlier turn')}` : `Show ${pl(n, 'earlier turn')} of ${of.toLocaleString('en-US')}`),
    endedNew: (project: string) => `It has ended, so this starts a new session on ${project}: the next one that opens there reads it first.`,
    endedAgain: (host: string | null) => `It has ended. Your message starts it again${host ? ` on ${hostSaid(host)}` : ''}, or waits until that machine wakes.`,
  } as const;

  const owner = $derived((page.data as { me?: { owner?: boolean } } | undefined)?.me?.owner === true);
  const wide = new MediaQuery('(width >= 900px)', true);

  /* THE LATEST TURNS FIRST, as the record hands them; "Show earlier asks" reads back from an earlier turn. */
  let from = $state<number | null>(null);
  const convo = read<Conversation | null>(
    () => `conversation:${apiBase()}:${run}:${String(from ?? '')}`,
    async () => {
      const out = await readConversation(apiBase(), run, recordNow(), undefined, undefined, from === null ? {} : { from });
      return out.ok ? out : { ok: false, refusal: { code: out.code ?? 'UNREACHABLE', fix: out.fix } };
    },
    { empty: (v) => v === null },
  );

  let tickAt = $state(0);
  /* THE RECORD'S CLOCK, read again each tick and whenever an answer lands (the first may land before the clock is known). */
  const now = $derived.by(() => {
    void tickAt;
    void convo.value;
    return recordNow();
  });

  /* THE RECORD'S ZONE, so a time and a day break are the record's, as "today" is. */
  const zone = $derived.by(() => {
    void now;
    return recordZone();
  });

  /* ONE NAME FOR A SESSION ON THE BOARD AND ON ITS PAGE (`board-names.ts`): the board's, where this tab has read it. */
  let namesRead = $state(0);
  const boardNamed = $derived.by(() => {
    void namesRead;
    return boardName(run);
  });
  const c = $derived(namedAs(convo.value, boardNamed));
  const s = $derived(c?.session ?? null);
  const turns = $derived(c?.turns ?? []);
  const model = $derived(modelSaid(s?.model ?? null));
  const busy = $derived(s?.state === 'working');
  const lastTurn = $derived(turns.at(-1) ?? null);

  /* ── how much is open ───────────────────────────────────────────────── */

  let level = $state<Level>('worked');

  /* ── his messages from this tab ─────────────────────────────────────── */

  const mine = $derived(sentMessages.all.filter((m) => m.run === run));
  /* ONE PLACE EACH: a message the record already shows (an ask's thread, or its own card) is not drawn again here. */
  const inTurns = $derived(new Set(turns.flatMap((t) => [...(t.told ? [t.told] : []), ...t.cards.flatMap((x) => (x.kind === 'relay' ? [x.relay.id] : []))])));
  const answers = $derived(turns.flatMap((t) => (t.answer ? [Date.parse(t.answer.at)] : [])));
  /* AND ONE THAT IS ANSWERED IS AN ASK BY NOW: on the thread, or by the first answer after the session read it. */
  const settled = (m: SentMessage): boolean => {
    const t = sentMessages.track(m);
    const seen = t.read || t.delivered;
    return t.answered !== null || (!!seen && answers.some((a) => a >= Date.parse(seen)));
  };
  const pending = $derived(mine.filter((m) => !inTurns.has(m.id) && !settled(m)));
  const trackFor = (told: string | null | undefined): { track: ReturnType<typeof sentMessages.track>; queued: boolean; busy: boolean; host: string | null } | null => {
    const m = told ? mine.find((x) => x.id === told) : undefined;
    if (!m) return null;
    const track = sentMessages.track(m);
    return track.answered === null ? { track, queued: m.queued, busy: m.busy, host: m.host } : null;
  };

  /* ── the footer ─────────────────────────────────────────────────────── */

  let draft = $state('');
  let queued = $state(false);
  let sending = $state(false);
  let fault = $state<string | null>(null);

  async function send(text: string): Promise<void> {
    if (!s || sending) return;
    sending = true;
    fault = null;
    try {
      const out =
        s.state === 'ended' && s.project && !s.resumes
          ? await tellNew(apiBase(), { key: s.project.id, name: s.project.name }, null, text)
          : await tellSession(apiBase(), s, text, queued, 'conversation');
      if (!out.ok) {
        fault = out.fix;
        return;
      }
      draft = '';
      await tick();
      toEnd(true);
      void follow();
    } finally {
      sending = false;
    }
  }

  async function nowInstead(m: SentMessage): Promise<void> {
    const out = await sendNowInstead(apiBase(), m);
    if (out === null) return;
    fault = out.ok ? null : out.fix;
    void follow();
  }

  let following = false;
  /* ASKED AGAIN SOON AFTER A MESSAGE MOVED, LESS OFTEN WHILE NONE DOES (`followAfter`), and not at all once none is on
     its way or the tab is hidden. */
  let followGap = FOLLOW_FIRST_MS;
  let followNext = 0;
  async function follow(): Promise<void> {
    if (following) return;
    following = true;
    try {
      const out = await control(apiBase()).threads(30, run);
      followGap = followAfter(followGap, out.ok && sentMessages.hear(out.value));
    } finally {
      followNext = Date.now() + followGap;
      following = false;
    }
  }

  const route = $derived(s ? (s.state === 'ended' && s.resumes ? words.endedAgain(s.where.host) : s.state === 'ended' && s.project ? words.endedNew(s.project.name) : routeLine(s)) : '');
  const short = $derived(s ? routeShort(s) : '');

  /* ── moving through it ──────────────────────────────────────────────── */

  let scroller = $state<HTMLElement | null>(null);
  let doc = $state<HTMLElement | null>(null);
  let top = $state<HTMLElement | null>(null);
  let cur = $state(0);
  let asksOpen = $state(false);
  let sheetOpen = $state(false);

  /** What scrolls the conversation: its own column on a laptop, the page's scroller on a phone. */
  function scrollerOf(el: HTMLElement | null): HTMLElement {
    for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if (o === 'auto' || o === 'scroll') return n;
    }
    return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
  }

  const pane = (): HTMLElement | null => (wide.current ? scroller : doc ? scrollerOf(doc) : null);
  /** How far under the scroller's top the floating bar reaches, so a turn is brought to just under it. */
  const offset = (): number => (wide.current ? 12 : (top?.offsetHeight ?? 0) + 12);
  const yOf = (el: HTMLElement, sc: HTMLElement): number => el.getBoundingClientRect().top - (sc === document.scrollingElement ? 0 : sc.getBoundingClientRect().top) + sc.scrollTop;
  const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

  function goTurn(i: number, glide = true): void {
    const sc = pane();
    const t = turns[i];
    const el = t ? doc?.querySelector<HTMLElement>(`#ask-${t.n}`) : null;
    if (!sc || !el) return;
    sc.scrollTo({ top: Math.max(0, yOf(el, sc) - offset()), behavior: glide ? smooth() : 'auto' });
    cur = i;
  }

  function toEnd(glide: boolean): void {
    const sc = pane();
    if (sc) sc.scrollTo({ top: sc.scrollHeight, behavior: glide ? smooth() : 'auto' });
  }

  /* WHICH ASK HE IS ON: the last whose top is above the line under the bar, or the last once at the end. */
  function mark(): void {
    const sc = pane();
    if (!sc || !doc) return;
    const els = [...doc.querySelectorAll<HTMLElement>('[data-turn]')];
    if (els.length === 0) return;
    const line = sc.scrollTop + offset() + 40;
    let at = 0;
    els.forEach((el, i) => {
      if (yOf(el, sc) <= line) at = i;
    });
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) at = els.length - 1;
    cur = Math.min(at, Math.max(0, turns.length - 1));
  }

  /* THE FIRST TIME IT IS DRAWN, it opens at his last ask, as a chat opens at its end. */
  let placed = $state<string | null>(null);
  $effect(() => {
    if (convo.state !== 'ready' || turns.length === 0 || untrack(() => placed) === run) return;
    placed = run;
    void tick().then(() => goTurn(turns.length - 1, false));
  });

  /* A LEVEL CHANGED KEEPS HIS PLACE: the ask he was on is brought back under the bar. */
  let lastLevel: Level = 'worked';
  $effect(() => {
    const l = level;
    if (l === lastLevel) return;
    lastLevel = l;
    const i = untrack(() => cur);
    void tick().then(() => goTurn(i, false));
  });

  $effect(() => {
    const sc = pane();
    if (!sc) return;
    const target: EventTarget = sc === document.scrollingElement ? window : sc;
    const on = (): void => mark();
    target.addEventListener('scroll', on, { passive: true });
    return () => target.removeEventListener('scroll', on);
  });

  /* ON A LAPTOP THE COLUMNS FILL THE WORK'S HEIGHT, each scrolling on its own: what the page's scroller shows below
     the columns' top, so a line the shell puts above them (a first-run question) takes its room from the columns, not
     from under the composer. Asked again when the scroller or what it holds changes size. */
  function fill(node: HTMLElement): () => void {
    const sc = scrollerOf(node);
    const set = (): void => {
      const doc = sc === document.scrollingElement;
      const cs = getComputedStyle(sc);
      const top = node.getBoundingClientRect().top + (doc ? scrollY : sc.scrollTop - sc.getBoundingClientRect().top);
      const h = (doc ? innerHeight : sc.clientHeight - parseFloat(cs.paddingBlockEnd)) - top;
      node.style.setProperty('--pane-h', `${String(Math.max(320, Math.floor(h)))}px`);
    };
    const ro = new ResizeObserver(set);
    ro.observe(sc);
    if (sc.firstElementChild) ro.observe(sc.firstElementChild);
    set();
    return () => ro.disconnect();
  }

  /* ── the picture, enlarged ──────────────────────────────────────────── */

  let zoom = $state<{ sha: string; caption: string } | null>(null);
  let zoomBox = $state<HTMLDialogElement | null>(null);
  $effect(() => {
    if (zoom && zoomBox && !zoomBox.open) zoomBox.showModal();
  });

  /* ── the page around it ─────────────────────────────────────────────── */

  onMount(() => {
    /* OPENED BEFORE THE BOARD: the board is read once, for the names it gives its sessions. */
    if (!boardHeard())
      void readBoard(apiBase(), recordNow())
        .then((out) => {
          if (!out.ok) return;
          heardBoard(out.value);
          heardWorking(apiBase(), boardWorking(out.value.sessions));
          namesRead += 1;
        })
        .catch(() => {});
    /* NO TAB BAR UNDER A CONVERSATION ON A PHONE: its own bar and composer float there instead. */
    document.documentElement.dataset.convo = '';
    const offTold = told.on(() => void convo.reread());
    const clockId = setInterval(() => {
      if (document.hidden) return;
      tickAt += 1;
      if (sentMessages.moving && Date.now() >= followNext) void follow();
      if (busy && tickAt % 3 === 0) void convo.reread();
    }, 5_000);
    return () => {
      delete document.documentElement.dataset.convo;
      offTold();
      clearInterval(clockId);
    };
  });

  function keys(e: KeyboardEvent): void {
    if (e.key === 'Escape' && asksOpen) {
      asksOpen = false;
      e.stopPropagation();
    }
  }

  const nowLine = $derived(s && busy && s.now ? { label: words.now, text: s.now, meta: words.nowIn(minsBetween(s.lastAsk?.at ?? lastTurn?.at, now), lastTurn?.work?.steps ?? null) } : null);
  const needsLine = $derived(s && s.asking && !busy ? s.asking : null);

  function goAsk(): void {
    /* THE QUESTION IS AT THE FOOT OF HIS LAST ASK, where the session asked it; folded away there (Asks only), the sheet
       holds it on a phone. */
    const turn = lastTurn ? doc?.querySelector<HTMLElement>(`#ask-${lastTurn.n}`) : null;
    const card = turn?.querySelector<HTMLElement>('.call') ?? null;
    if (card) card.scrollIntoView({ block: 'center', behavior: smooth() });
    else if (!wide.current && s?.asking) sheetOpen = true;
    else turn?.scrollIntoView({ block: 'end', behavior: smooth() });
  }
</script>

<svelte:window onkeydown={keys} />

{#snippet levels()}
  <div class="mseg" role="group" aria-label={words.levels}>
    {#each LEVELS as l (l.key)}<button type="button" aria-pressed={level === l.key} onclick={() => (level = l.key)}><span class="ml">{l.label}</span></button>{/each}
  </div>
{/snippet}

{#snippet asksList()}
  <div class="al">
    {#each turns as t, i (t.n)}
      <button type="button" class="ali" aria-current={i === cur ? 'true' : undefined} onclick={() => ((asksOpen = false), (sheetOpen = false), goTurn(i))}>
        <span class="when">{clock(t.ask?.at ?? t.at, now, zone)}</span>
        <span class="alt">
          <span class="alq" dir="auto">{t.ask?.text ?? words.before}{#if t.more.length > 0}{' '}<span class="quiet">{words.more(t.more.length)}</span>{/if}</span>
          <span class="alo" dir="auto">{outcomeOf(t)}</span>
        </span>
      </button>
    {/each}
  </div>
{/snippet}

{#snippet theDoc(cv: Conversation)}
  <div class="doc" bind:this={doc}>
    <p class="intro">{introOf(cv, (iso) => clock(iso, now, zone))}</p>
    {#if (cv.turns[0]?.n ?? 1) > 1}
      {@const first = cv.turns[0]?.n ?? 1}
      <button type="button" class="earlier" onclick={() => (from = Math.max(1, first - EARLIER))}><Icon name="chevron-up" />{words.earlier(Math.min(EARLIER, first - 1), first - 1)}</button>
    {/if}
    {#each cv.turns as t, i (t.n)}
      {@const before = beforeOf(i > 0 ? cv.turns[i - 1]! : null, t, zone)}
      {#if before}<div class:day={before.kind === 'day'} class:gap={before.kind === 'gap'}>{before.text}</div>{/if}
      <TurnView turn={t} of={cv.total} session={cv.session} last={i === cv.turns.length - 1} {level} {now} {model} {owner} asking={cv.session.asking} track={trackFor(t.told)} onzoom={(z) => (zoom = z)} onanswered={() => void convo.reread()} />
    {/each}
    {#each pending as m (m.id)}
      {@const t = trackOf(sentMessages.track(m), { now, zone, fresh: m.fresh, busy: m.busy, queued: m.queued, host: m.host })}
      <section class="mine">
        <div class="ask">
          <span class="time"><b>{hm(m.at, zone)}</b></span>
          <i class="dot" aria-hidden="true"></i>
          <div class="askh"><span>{words.you}</span><span class="no">{m.queued ? words.queued : words.sentHere}</span></div>
          <p class="q" dir="auto">{m.text}</p>
        </div>
        <TrackLine steps={t.steps} note={m.restart && t.steps.every((x, i) => i === 0 || x.state !== 'on') ? restartSaid(m.restart, (iso) => hm(iso, zone)) : t.note} held={t.held} busy={sentMessages.going.has(m.id)} onnow={() => void nowInstead(m)} />
      </section>
    {/each}
    <div class="end"></div>
  </div>
{/snippet}

{#snippet foot(cv: Conversation)}
  {#if nowLine}
    <div class="nowbar"><span class="sdot" data-dot="working" aria-hidden="true"></span><span class="nowt"><b>{nowLine.label}</b> <span dir="auto">{nowLine.text}</span></span><span class="when">{nowLine.meta}</span></div>
  {:else if needsLine && owner && !wide.current}
    <div class="nowbar"><span class="sdot" data-dot="asks" aria-hidden="true"></span><span class="nowt"><b>{words.needs}</b> <span dir="auto">{needsLine.q}</span></span><button type="button" class="cap" onclick={goAsk}>{words.answer}</button></div>
  {/if}
  {#if owner}
    <Composer bind:value={draft} placeholder={words.tell(cv.session.name)} busy={sending} onsend={(t) => void send(t)} />
    <div class="route">
      <span class="routet"><Icon name="laptop" /><span class="rfull">{route}</span><span class="rshort">{short}</span></span>
      {#if busy}
        <div class="mseg" role="group" aria-label={words.when}>
          <button type="button" aria-pressed={!queued} onclick={() => (queued = false)}><span class="ml">{words.sendNow}</span></button>
          <button type="button" aria-pressed={queued} onclick={() => (queued = true)}><span class="ml">{words.queue}</span></button>
        </div>
      {/if}
    </div>
    {#if fault}<p class="fault" role="alert">{fault}</p>{/if}
  {/if}
{/snippet}

{#if convo.state !== 'ready' || !c || !s}
  <div class="cv-wait">
    <div class="ctop">
      {#if !inIosApp}<a class="circ" href={at(home)} aria-label={words.back}><Icon name="chevron-left" /></a>{/if}
    </div>
    {#if convo.state === 'empty'}
      <div class="gone"><p>{words.gone}</p><a class="lk" href={at(home)}>{words.toAgents}</a></div>
    {:else}
      <ReadState state={convo.state === 'ready' ? 'waiting' : convo.state} refusal={convo.refusal} onretry={convo.reread} />
    {/if}
  </div>
{:else if isDuet(s)}
  <DuetDay convo={c} {home} {now} {zone} {owner} />
{:else if wide.current}
  <div class="cv" {@attach fill}>
    <div class="cmain">
      <div class="ctop">
        {#if !inIosApp}<a class="circ" href={at(home)} aria-label={words.back}><Icon name="chevron-left" /></a>{/if}
        <SessionMark project={s.project} size={28} />
        <div class="ttl"><h1>{s.name}</h1><StateWord tone={toneOf(s)} word={wordOf(s)} /></div>
        <div class="topr">
          {#if turns.length > 0}{@render levels()}{/if}
          {#if turns.length > 0}<div class="nav">
            <button type="button" class="circ sm" aria-label={words.prev} disabled={cur <= 0} onclick={() => goTurn(stepTo(cur, -1, turns.length))}><Icon name="chevron-up" /></button>
            <button type="button" class="capg" aria-expanded={asksOpen} aria-label={words.asks} onclick={() => (asksOpen = !asksOpen)}><Icon name="list" /><span>{positionSaid((turns[cur]?.n ?? cur + 1) - 1, c?.total ?? turns.length)}</span></button>
            <button type="button" class="circ sm" aria-label={words.next} disabled={cur >= turns.length - 1} onclick={() => goTurn(stepTo(cur, 1, turns.length))}><Icon name="chevron-down" /></button>
          </div>{/if}
        </div>
      </div>
      {#if asksOpen}
        <button type="button" class="away" tabindex="-1" aria-label={words.close} onclick={() => (asksOpen = false)}></button>
        <div class="pop" role="dialog" aria-label={words.asksTitle}>
          <div class="poph"><b>{words.asksTitle}</b><span class="quiet">{words.asksSub(turns.length, c?.total ?? turns.length)}</span></div>
          {@render asksList()}
        </div>
      {/if}
      <div class="cscroll" bind:this={scroller}>{@render theDoc(c)}</div>
      <div class="cfoot">{@render foot(c)}</div>
    </div>
    <aside class="cside" aria-label={words.sheet}>
      <div class="sidein"><SessionSheet convo={c} {now} {owner} {model} {home} asks="folded" onturn={(n) => goTurn(turns.findIndex((t) => t.n === n))} onchanged={() => void convo.reread()} /></div>
    </aside>
  </div>
{:else}
  <div class="ph">
    <div class="ptop" bind:this={top}>
      <div class="pbar">
        {#if !inIosApp}<a class="circ" href={at(home)} aria-label={words.back}><Icon name="chevron-left" /></a>{/if}
        <div class="ptitle"><SessionMark project={s.project} size={20} /><h1>{s.name}</h1><StateWord tone={toneOf(s)} word={wordOf(s)} /></div>
        {#if turns.length > 0}<button type="button" class="circ" aria-label={words.asks} aria-haspopup="dialog" onclick={() => (sheetOpen = false, asksOpen = true)}><Icon name="list" /></button>{/if}
        <button type="button" class="circ" aria-label={words.sheet} aria-haspopup="dialog" onclick={() => (asksOpen = false, sheetOpen = true)}><Icon name="layout-list" /></button>
      </div>
      {#if turns.length > 0}{@render levels()}{/if}
    </div>
    {@render theDoc(c)}
    <div class="pfoot">{@render foot(c)}</div>
  </div>
  <Sheet bind:open={sheetOpen} title={s.name} caret={false}>
    <SessionSheet convo={c} {now} {owner} {model} {home} onturn={(n) => ((sheetOpen = false), goTurn(turns.findIndex((t) => t.n === n)))} onchanged={() => void convo.reread()} />
  </Sheet>
  <Sheet bind:open={asksOpen} title={words.asksTitle} subtitle={words.asksSub(turns.length, c?.total ?? turns.length)} caret={false}>
    {@render asksList()}
  </Sheet>
{/if}

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions: a press on the dim around the picture closes it; Esc is the dialog's own -->
<dialog class="zoom" bind:this={zoomBox} aria-label={zoom?.caption || words.picture} onclose={() => (zoom = null)} onclick={(e) => e.target === zoomBox && zoomBox?.close()}>
  {#if zoom}
    <div class="zh"><span>{zoom.caption}</span><button type="button" class="circ" aria-label={words.close} onclick={() => zoomBox?.close()}><Icon name="close" /></button></div>
    <div class="zb"><img src="{apiBase()}/api/files/{zoom.sha}" alt={zoom.caption || words.picture} /></div>
  {/if}
</dialog>

<style>
  /* ── shared ── */
  .quiet {
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .when {
    font-size: var(--fs-meta);
    color: var(--ink-3);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .lk {
    color: var(--ink-2);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  .circ {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 34px;
    block-size: 34px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-pill);
    background: var(--tile);
    color: var(--ink-2);
  }

  .circ:hover {
    color: var(--ink);
  }

  .circ.sm {
    inline-size: 32px;
    block-size: 32px;
  }

  .circ:disabled {
    opacity: 0.35;
  }

  .capg {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    block-size: 32px;
    padding: 0 12px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-pill);
    background: var(--tile);
    color: var(--ink);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .mseg {
    display: inline-flex;
    flex: none;
    gap: 2px;
    padding: 3px;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
  }

  .mseg button {
    block-size: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-meta) / 1 var(--font-ui);
    white-space: nowrap;
  }

  .mseg button[aria-pressed='true'] {
    background: var(--tile);
    color: var(--ink);
    font-weight: var(--fw-semi);
    box-shadow: var(--shadow-raised);
  }

  /* A WAY THE PHONE HAS NO ROOM FOR IS CUT, never pushed past the screen's edge: "Queue for its next stop" reached 259px
     on a 240px one. In the label and not the button, which would cut its press to the size it is drawn. */
  .ml {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .cap {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    block-size: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    white-space: nowrap;
  }

  .cap:hover {
    background: var(--soft-fill-hover);
  }

  .sdot {
    display: inline-block;
    flex: none;
    inline-size: 8px;
    block-size: 8px;
    border-radius: var(--r-pill);
    background: var(--ink-3);
  }

  .sdot[data-dot='working'] {
    position: relative;
    background: var(--info);
  }

  .sdot[data-dot='working']::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--info);
    animation: beat 1.6s ease-out infinite;
  }

  .sdot[data-dot='asks'] {
    background: var(--red-fill);
  }

  /* THE BEAT IS A COPY OF THE DOT growing out of it and fading, so nothing is drawn as a shadow. */
  @keyframes beat {
    0% {
      opacity: 0.45;
      transform: scale(1);
    }

    100% {
      opacity: 0;
      transform: scale(2.5);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sdot[data-dot='working']::after {
      animation: none;
      opacity: 0;
    }
  }

  /* ── the conversation, one document with its spine ── */
  /* THE CONVERSATION IS THE COLUMN, edge to edge, as the board's tiles are: never a narrower card on the ground. */
  .doc {
    position: relative;
    padding-block: 20px 6px;
    padding-inline: 84px 28px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--shadow-card);
  }

  .doc::before {
    content: '';
    position: absolute;
    inset-inline-start: 66px;
    inset-block: 58px 26px;
    inline-size: 1px;
    background: var(--rule-strong);
  }

  .earlier {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-block-end: 14px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--link);
    font: var(--fw-medium) var(--fs-meta) / 1.4 var(--font-ui);
  }

  .earlier:hover {
    text-decoration: underline;
  }

  .intro {
    margin: 0 0 12px;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--ink-3);
  }

  .day,
  .gap {
    position: relative;
    z-index: var(--z-raise);
    inline-size: max-content;
    max-inline-size: 100%;
    margin-block: 4px 12px;
    margin-inline-start: -72px;
    padding-block: 3px;
    padding-inline: 0 10px;
    background: var(--tile);
    font: var(--fw-semi) var(--fs-meta) / 18px var(--font-ui);
    color: var(--ink-2);
  }

  .gap {
    font-weight: var(--fw-medium);
    color: var(--ink-3);
  }

  .mine {
    padding-block-end: 20px;
  }

  .mine .ask {
    position: relative;
    margin-block-end: 6px;
  }

  .time {
    position: absolute;
    inset-inline-start: -72px;
    inset-block-start: 0;
    inline-size: 44px;
    text-align: end;
    font-size: var(--fs-meta);
    line-height: 20px;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .time b {
    font-weight: var(--fw-semi);
    color: var(--ink-2);
  }

  .dot {
    position: absolute;
    inset-inline-start: -23px;
    inset-block-start: 5px;
    inline-size: 11px;
    block-size: 11px;
    border-radius: var(--r-pill);
    background: var(--red-fill);
    outline: 4px solid var(--tile);
  }

  .askh {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block-end: 2px;
    font-size: var(--fs-meta);
    line-height: 20px;
    color: var(--ink-3);
  }

  .no {
    margin-inline-start: auto;
  }

  .q {
    margin: 0 0 6px;
    font: var(--fw-medium) calc(var(--fs-row) + 1px) / 24px var(--font-ui);
    color: var(--ink);
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  .end {
    block-size: 6px;
  }

  /* ── the footer ── */
  .nowbar {
    display: flex;
    align-items: center;
    gap: 10px;
    min-inline-size: 0;
    padding: 8px 12px;
    border-radius: 14px;
    background: var(--tile);
    border: 1px solid var(--sep);
    font-size: var(--fs-ctl);
    line-height: 1.4;
  }

  .nowt {
    flex: 1;
    min-inline-size: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .nowt b {
    margin-inline-end: 4px;
    font-weight: var(--fw-semi);
  }

  .route {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }

  .routet {
    display: flex;
    flex: 1 1 280px;
    gap: 7px;
    min-inline-size: 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .routet > :global(.icon) {
    flex: none;
    margin-block-start: 2px;
  }

  .rshort {
    display: none;
  }

  .fault {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--red);
  }

  /* ── a laptop: two columns, each its own scroll ── */
  /* ITS EDGES ON THE PAGE'S GUTTER: the back button's and the sheet's own 16px in from it. */
  .cv {
    display: grid;
    --pane-h: calc(100dvh - 72px); /* until `fill` measures it, on the element itself, which wins over this */
    grid-template-columns: minmax(0, 1fr) 326px;
    block-size: var(--pane-h);
    padding-inline: max(0px, calc(var(--gutter, 32px) - 16px));
  }

  .cmain {
    position: relative;
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 0;
  }

  .ctop {
    display: flex;
    flex: none;
    align-items: center;
    gap: 10px;
    padding-block: 12px 10px;
    padding-inline: 16px;
  }

  .ttl {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-inline-size: 0;
  }

  .ttl h1,
  .ptitle h1 {
    margin: 0;
    font: var(--fw-semi) calc(var(--fs-row) + 1px) / 20px var(--font-ui);
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  .topr {
    display: flex;
    flex: none;
    align-items: center;
    gap: 10px;
    margin-inline-start: auto;
  }

  .nav {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .cscroll {
    position: relative;
    flex: 1;
    min-block-size: 0;
    padding-block: 4px 16px;
    padding-inline: 16px;
    overflow: hidden auto;
    scrollbar-width: thin;
  }

  .cfoot {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 8px;
    padding-block: 8px 14px;
    padding-inline: 16px;
  }

  .cside {
    min-block-size: 0;
    padding-block: 12px 14px;
    padding-inline: 0 14px;
    overflow-y: auto;
    scrollbar-width: thin;
  }

  .sidein {
    padding: 2px 16px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--shadow-card);
  }

  .away {
    position: absolute;
    z-index: calc(var(--z-sheet) - 1);
    inset: 0;
    border: 0;
    background: transparent;
  }

  .pop {
    position: absolute;
    z-index: var(--z-sheet);
    inset-block-start: 54px;
    inset-inline-end: 16px;
    display: flex;
    flex-direction: column;
    inline-size: 440px;
    max-block-size: calc(100% - 150px);
    overflow: hidden;
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--elev-popover);
  }

  .poph {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding-block: 14px 8px;
    padding-inline: 16px;
    font-size: var(--fs-row);
  }

  .poph b {
    font-weight: var(--fw-semi);
  }

  .al {
    position: relative;
    display: flex;
    flex-direction: column;
    padding-block: 0 8px;
    padding-inline: 8px;
    overflow-y: auto;
    scrollbar-width: thin;
  }

  .ali {
    display: grid;
    flex: none;
    grid-template-columns: 70px minmax(0, 1fr);
    gap: 10px;
    inline-size: 100%;
    min-block-size: 40px;
    padding: 8px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    text-align: start;
  }

  .ali:hover {
    background: var(--row-wash);
  }

  .ali[aria-current='true'] {
    background: var(--soft-fill);
  }

  .ali .when {
    line-height: 19px;
    white-space: normal;
  }

  .alt {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-inline-size: 0;
  }

  .alq {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font-size: calc(var(--fs-ctl) + 0.5px);
    font-weight: var(--fw-medium);
    line-height: 1.4;
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .alq .quiet {
    font-weight: var(--fw-regular);
  }

  .alo {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
    line-clamp: 1;
    overflow: hidden;
    font-size: var(--fs-meta);
    line-height: 1.4;
    color: var(--ink-3);
  }

  .cv-wait {
    padding: var(--page-top) var(--gutter) var(--page-bottom);
  }

  .cv-wait .ctop {
    padding: 0 0 16px;
  }

  .gone p {
    margin: 0 0 8px;
    font-size: var(--fs-body);
    color: var(--ink-2);
  }

  /* ── the picture, enlarged ── */
  .zoom {
    inline-size: min(1100px, calc(100vw - 140px));
    max-inline-size: none;
    max-block-size: calc(100dvh - 82px);
    padding: 0;
    border: 0;
    border-radius: 20px;
    background: var(--tile);
    color: var(--ink);
    box-shadow: var(--elev-modal);
  }

  .zoom::backdrop {
    background: var(--scrim);
  }

  .zh {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-block: 12px 8px;
    padding-inline: 18px 12px;
    font: var(--fw-semi) var(--fs-row) / 20px var(--font-ui);
  }

  .zb {
    display: grid;
    place-items: start center;
    padding-block: 0 18px;
    padding-inline: 18px;
    overflow: auto;
  }

  .zb img {
    display: block;
    max-inline-size: 100%;
    block-size: auto;
    border-radius: 10px;
    outline: 1px solid var(--sep);
  }

  /* ── a phone: one scroll, the bars floating over it ── */
  /* THE COMPOSER STANDS AT THE FOOT OF THE SCREEN even when there is little above it. */
  .ph {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    min-block-size: 100dvh;
    padding-inline: 10px;
  }

  .ph > .pfoot {
    margin-block-start: auto;
  }

  /* THE PHONE'S BARS ARE SOLID: the page's own ground, so what scrolls under them is hidden, never blurred (glass is the
     shell's alone). Above the day and gap lines, which ride over the spine. */
  .ptop {
    position: sticky;
    z-index: calc(var(--z-raise) + 1);
    inset-block-start: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-inline: -10px;
    padding-block: calc(8px + env(safe-area-inset-top, 0px)) 8px;
    padding-inline: 10px;
    background: var(--board);
  }

  /* IN THE IPHONE APP THE SHELL HAS PAID THE TOP ALREADY (`AppFrame`, `.body`): the bar stands under native's and sticks
     there, rather than a second inset's height below it. */
  :global(html[data-shell='ios']) .ptop {
    inset-block-start: calc(env(safe-area-inset-top, 0px) / var(--shell-zoom, 1));
    padding-block-start: 8px;
  }

  .pbar {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ph .circ {
    inline-size: 40px;
    block-size: 40px;
    border: 0;
    background: var(--glass-regular);
    box-shadow: var(--glass-edge);
    color: var(--ink);
  }

  .ptitle {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 7px;
    min-inline-size: 0;
    block-size: 40px;
    padding: 0 10px;
    border-radius: var(--r-pill);
    background: var(--glass-regular);
    box-shadow: var(--glass-edge);
  }

  .ptitle h1 {
    overflow: hidden;
    font-size: var(--fs-body);
    text-overflow: ellipsis;
  }

  .ptop .mseg {
    display: flex;
    inline-size: 100%;
  }

  .ptop .mseg button,
  .pfoot .mseg button {
    flex: 1;
    min-inline-size: 0;
    block-size: 36px;
  }

  /* A THUMB'S 44 (13 §7): the round buttons, the ways to send and the answer keep the size they are drawn at, and take
     the rest of 44 round them unseen, as `.tap` does. */
  .ph :is(.circ, .cap, .mseg button),
  .cv-wait .circ {
    position: relative;
  }

  .ph :is(.circ, .cap, .mseg button)::before,
  .cv-wait .circ::before {
    content: '';
    position: absolute;
    inset: min(0px, calc((100% - var(--tap)) / 2));
  }

  .ph .doc {
    margin-block: 4px 0;
    padding-block: 16px 4px;
    padding-inline: 30px 14px;
  }

  .ph .doc::before {
    inset-inline-start: 14px;
    inset-block-start: 50px;
  }

  .ph .time {
    display: none;
  }

  .ph .dot {
    inset-inline-start: -21px;
  }

  .ph .day,
  .ph .gap {
    margin-inline-start: -24px;
    padding-inline-start: 0;
  }

  .pfoot {
    position: sticky;
    z-index: calc(var(--z-raise) + 1);
    inset-block-end: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-inline: -10px;
    padding-block: 10px calc(10px + env(safe-area-inset-bottom, 0px));
    padding-inline: 10px;
    background: var(--board);
  }

  .pfoot .route {
    padding-inline: 6px;
  }

  .pfoot .routet {
    flex-basis: 100%;
  }

  .pfoot .rfull {
    display: none;
  }

  .pfoot .rshort {
    display: inline;
  }

  .pfoot .mseg {
    display: flex;
    inline-size: 100%;
  }

  .ph .nowt {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    white-space: normal;
  }

  .ph .cap {
    block-size: 40px;
    padding: 0 14px;
  }

  @media (width < 900px) {
    :global(html[data-convo] .tab-slot) {
      display: none;
    }

    :global(html[data-convo] main#main) {
      padding-block-end: 0;
    }

    .zoom {
      inline-size: calc(100vw - 20px);
      max-block-size: calc(100dvh - 98px);
    }

    .zh .circ {
      position: relative;
      inline-size: 40px;
      block-size: 40px;
    }

    .zh .circ::before {
      content: '';
      position: absolute;
      inset: -2px;
    }
  }
</style>

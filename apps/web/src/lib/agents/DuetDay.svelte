<!--
  CLAUDE DUET'S DAY (the Duet build of 12 Dec): its one session of the day, drawn as checks on a timeline rather than a
  conversation, since Duet comes back on its own every few hours and does not hear him in between.

  THE TIMELINE: each check with when, what kind, what it read (and how many tokens), what it did and what came out; a
  check that found nothing new is one quiet line. What he told it sits at its time, with the instruction's handle. The
  last line is its next check, about when, and what it will read.

  AN INSTRUCTION IT TOOK OR PASSED ON is a block of its own under the timeline, opened by its handle (`#in-IN3`): his
  words, the four steps (told, taken, passed on, answered) with their times, the lease a session holds it by, and the
  answer, with the holding session's question where it asks him.

  BESIDE IT: how Duet works here (its standing, that it always asks after reading outside text, its reach, what was kept
  of its suggestions), what it read today as small bars, and its next check with the way to a session that hears him in
  seconds. The composer says the same honest reach: at its next check, never "15 seconds".

  ON A PHONE one column, the timeline first, the cards after the composer.

  Drawn by `Conversation.svelte` for a session that is Duet's (`duet.ts` `isDuet`); every part hides where the record
  does not say it.
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { createClient } from '@braindog/client';
  import { apiBase, at } from '$lib/at.ts';
  import { inIosApp } from '$lib/shell.ts';
  import { read } from '$lib/data/read.svelte.ts';
  import { recordNow } from '$lib/record/boot-live.ts';
  import { readBoard } from '$lib/record/conversation-live.ts';
  import { control, told } from '$lib/record/instruct.ts';
  import { toasts } from '$lib/ui/toast.svelte.ts';
  import Icon from '../ui/Icon.svelte';
  import AgentTile from './AgentTile.svelte';
  import AskCard from './AskCard.svelte';
  import Composer from './Composer.svelte';
  import DuetMark from './DuetMark.svelte';
  import SessionMark from './SessionMark.svelte';
  import StateWord from './StateWord.svelte';
  import TrackLine from './TrackLine.svelte';
  import { hm, num, pl } from './board.ts';
  import type { Board, Conversation, Session } from './convo-shape.ts';
  import { LEVEL_WORDS } from './profile.ts';
  import { sentMessages } from './sent.svelte.ts';
  import {
    DUET,
    DUET_NAME,
    aboutClock,
    aboutSaid,
    checksOf,
    daySub,
    duetReach,
    duetTrack,
    leaseLine,
    onDay,
    passOnOf,
    quickHost,
    stepOf,
    tokensRead,
    toldDuet,
    trackStops,
    type Check,
    type PassOn,
  } from './duet.ts';

  let {
    convo,
    home,
    now,
    zone,
    owner,
  }: { convo: Conversation; home: string; now: number; zone: string; owner: boolean } = $props();

  const words = {
    back: 'Back to Agents',
    agents: 'Agents',
    checksIn: 'Checks in',
    tell: 'Tell Duet',
    pause: 'Pause',
    paused: `${DUET_NAME} stops at its next check, until you resume it.`,
    settings: 'Settings',
    today: 'Today',
    todaySub: (n: number, run: string) => `${pl(n, 'check')} · one session, ${run}`,
    noChecks: 'No check yet today. Its first check is the morning brief.',
    read: 'Read',
    did: 'Did',
    out: 'Out',
    wrote: (n: number) => `Wrote ${pl(n, 'change')} here.`,
    calls: (n: number) => `in ${pl(n, 'call')}`,
    note: 'Its note:',
    nothingNew: 'Nothing new',
    youTold: `You told ${DUET_NAME}`,
    nextCheck: (about: string) => `Next check, ${about}.`,
    readsSince: (t: string) => `It reads what changed since ${t}.`,
    readsAll: 'It reads what changed since its last check.',
    yourInstruction: 'your instruction',
    how: 'How Duet works here',
    standing: 'Standing',
    outside: 'Outside text',
    outsideSaid: 'Reads it, so it always asks',
    reach: 'Reach',
    reachSaid: 'Hears you at its next check',
    kept: 'Kept',
    keptSaid: (k: number, of: number) => `${num(k)} of ${pl(of, 'suggestion')} unchanged in 90 days`,
    readToday: 'What it read today',
    readTotal: 'tokens read from BrainDog',
    readNote: 'Duet’s checks count on your Claude weekly limit. BrainDog keeps what each check reads small; nothing new is one line.',
    next: 'Next check',
    cantWait: 'Can’t wait? Send it to a session instead',
    placeholder: `Tell ${DUET_NAME}…`,
    answeredOn: (id: string, t: string) => `answered on ${id} at ${t}`,
    waitsOnYou: 'Waits on you',
    answered: 'Answered',
    backWithYou: 'Back with you',
    withSession: 'With a session',
    waitsCheck: 'Waits for its next check',
  } as const;

  const wide = new MediaQuery('(width >= 900px)', true);

  const s = $derived(convo.session);
  const checks = $derived<Check[]>(checksOf(convo.checks));
  const about = $derived(aboutSaid(s.nextCheckAt, now, zone));
  /* WHEN ITS NEWEST CHECK BEGAN: what its next check reads from. */
  const lastAt = $derived(s.lastCheckAt ?? checks.at(-1)?.at ?? null);

  /* ── the board, for the sessions it passed work to and the one that hears him in seconds ── */

  const board = read<Board>(
    () => `agents-board:${apiBase()}`,
    async () => {
      const out = await readBoard(apiBase(), recordNow());
      return out.ok ? out : { ok: false, refusal: { code: out.code ?? 'UNREACHABLE', fix: out.fix } };
    },
  );
  const sessions = $derived(board.value?.sessions ?? []);
  const host = $derived(quickHost(sessions));
  const reach = $derived(duetReach(about, host));
  const sessionOf = (run: string | null | undefined): Session | null => (run ? (sessions.find((x) => x.run === run) ?? null) : null);

  /* ── what he told it, and what it passed on ─────────────────────────── */

  type Told = { id: string; said: string; at: string };
  let toldRows = $state.raw<Told[]>([]);
  let passOns = $state.raw<PassOn[]>([]);

  const dayOf = (iso: string): string => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.parse(iso));
  const todayKey = $derived(dayOf(new Date(now).toISOString()));
  const isToday = (iso: string | null | undefined): boolean => !!iso && !Number.isNaN(Date.parse(iso)) && dayOf(iso) === todayKey;

  async function readThreads(): Promise<void> {
    const out = await control(apiBase()).threads(50);
    if (!out.ok) return;
    const rows = out.value as unknown as Record<string, unknown>[];
    /* TO DUET: by its kind, or taken by its session. */
    const mine = rows.filter((t) => t.to_agent === DUET || passOnOf(t)?.trail.some((x) => x.by === DUET_NAME || x.run === s.run));
    toldRows = mine
      .flatMap((t): Told[] => (typeof t.id === 'string' && typeof t.said === 'string' && typeof t.at === 'string' ? [{ id: t.id, said: t.said, at: t.at }] : []))
      .filter((t) => isToday(t.at));
    passOns = mine
      .map(passOnOf)
      .filter((p): p is PassOn => p !== null && onDay(p, todayKey, zone))
      .sort((a, b) => Date.parse(a.trail[0]!.at) - Date.parse(b.trail[0]!.at));
  }

  onMount(() => {
    void readThreads();
    return told.on(() => void readThreads());
  });

  /* ── how it is set up here ──────────────────────────────────────────── */

  type Setup = { standing: string | null; kept: { kept: number; of: number } | null };
  let setup = $state.raw<Setup | null>(null);
  onMount(() => {
    if (!owner) return;
    const client = createClient({ base: apiBase() }) as unknown as {
      agentProfiles: () => Promise<{ ok: boolean; value?: Record<string, unknown>[] }>;
    };
    void client
      .agentProfiles()
      .then((out) => {
        if (!out.ok || !Array.isArray(out.value)) return;
        const row = out.value.find((p) => {
          const m = (p.match ?? {}) as Record<string, unknown>;
          return m.kind === DUET && !m.token && !m.host && !m.seat && !p.retired_at;
        });
        if (!row) return;
        const ceiling = row.ceiling as keyof typeof LEVEL_WORDS | undefined;
        const total = (row.kept_total ?? null) as { kept?: unknown; of?: unknown } | null;
        const k = typeof total?.kept === 'number' ? total.kept : 0;
        const of = typeof total?.of === 'number' ? total.of : 0;
        setup = { standing: ceiling && LEVEL_WORDS[ceiling] ? LEVEL_WORDS[ceiling] : null, kept: of > 0 ? { kept: k, of } : null };
      })
      .catch(() => undefined);
  });

  /* ── the timeline ───────────────────────────────────────────────────── */

  type Item = { key: string; at: string; check?: Check; told?: Told };
  const items = $derived<Item[]>(
    [
      ...checks.map((c, i): Item => ({ key: `c${String(i)}`, at: c.at, check: c })),
      ...toldRows.map((t): Item => ({ key: `t${t.id}`, at: t.at, told: t })),
    ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
  );

  /* WHAT IT READ TODAY, one bar a check, its tokens over it and its time under. */
  const bars = $derived.by(() => {
    const read = checks.filter((c) => c.readTokens !== null);
    const most = Math.max(1, ...read.map((c) => c.readTokens ?? 0));
    return read.map((c) => ({ at: hm(c.at, zone), n: c.readTokens ?? 0, h: Math.max(3, Math.round(((c.readTokens ?? 0) / most) * 100)) }));
  });
  const total = $derived(bars.reduce((n, b) => n + b.n, 0));

  /* ── telling it ─────────────────────────────────────────────────────── */

  let draft = $state('');
  let input = $state<HTMLInputElement | null>(null);
  let busy = $state(false);
  let fault = $state<string | null>(null);
  const mine = $derived(sentMessages.all.filter((m) => m.run === null && !m.fresh && m.to === DUET_NAME && !toldRows.some((t) => t.id === m.id)));

  async function send(text: string): Promise<void> {
    if (busy) return;
    busy = true;
    fault = null;
    try {
      const out = await control(apiBase()).send({ said: text, kind: 'tell', to: 'agent', to_agent: DUET });
      if (!out.ok) {
        fault = out.fix;
        return;
      }
      sentMessages.add({ id: out.value.id, run: null, to: DUET_NAME, text, at: out.value.at, queued: false, fresh: false, busy: false, host: null, from: 'conversation' });
      told.say();
      toasts.push(toldDuet(aboutClock(s.nextCheckAt, now, zone)));
      draft = '';
    } finally {
      busy = false;
    }
  }

  function tellIt(): void {
    input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    input?.focus({ preventScroll: true });
  }

  let pausing = $state(false);
  async function pause(): Promise<void> {
    if (pausing) return;
    pausing = true;
    try {
      const out = await control(apiBase()).hold(s.run, 'pause', '');
      if (out.ok) {
        told.say();
        toasts.push(words.paused);
      } else toasts.push(out.fix, { intent: 'bad' });
    } finally {
      pausing = false;
    }
  }

  /* ── one instruction's block ────────────────────────────────────────── */

  function statusOf(p: PassOn): { tone: 'bad' | 'good' | 'warn' | 'info' | 'mute'; word: string } {
    const h = sessionOf(p.holder?.run);
    if (h?.asking) return { tone: 'bad', word: words.waitsOnYou };
    if (stepOf(p, 'answered')) return { tone: 'good', word: words.answered };
    if (stepOf(p, 'let_go')) return { tone: 'warn', word: words.backWithYou };
    if (stepOf(p, 'passed')) return { tone: 'info', word: words.withSession };
    return { tone: 'mute', word: words.waitsCheck };
  }

</script>

{#snippet controls()}
  <div class="ctl">
    {#if owner}
      <button type="button" class="pill" onclick={tellIt}><Icon name="send" size="s" />{words.tell}</button>
      <button type="button" class="pill" disabled={pausing} onclick={() => void pause()}><Icon name="pause" size="s" />{words.pause}</button>
      <a class="pill" href={at('/settings/agents/duet')}><Icon name="settings" size="s" />{words.settings}</a>
    {/if}
  </div>
{/snippet}

{#snippet timeline()}
  <AgentTile>
    <div class="tlh">
      <Icon name="clock" />
      <h2>{words.today}</h2>
      {#if checks.length > 0}<span class="quiet">{words.todaySub(s.checksToday ?? checks.length, s.run)}</span>{/if}
    </div>
    {#if items.length === 0}
      <p class="quiet none">{words.noChecks}</p>
    {/if}
    <ol class="tl">
      {#each items as it (it.key)}
        {#if it.check && it.check.nothing}
          <li class="ti hush">
            <span class="tm">{hm(it.at, zone)}</span><i class="dot hollow"></i>
            <span class="tb">{[it.check.kind, words.nothingNew, it.check.readTokens !== null ? tokensRead(it.check.readTokens) : null].filter(Boolean).join(' · ')}</span>
          </li>
        {:else if it.check}
          {@const c = it.check}
          <li class="ti">
            <span class="tm">{hm(c.at, zone)}</span><i class="dot"></i>
            <div class="tb">
              <h3 class="tk">{c.kind}</h3>
              <dl class="dg">
                {#if c.handles.length > 0 || c.readTokens !== null}
                  <dt>{words.read}</dt>
                  <dd>
                    {#each c.handles as h (h)}<a class="handle" href="#in-{h}"><Icon name="code" size="s" />{h}</a>{/each}
                    {#if c.readTokens !== null}<span class="tok">{tokensRead(c.readTokens)}</span>{/if}
                    {#if c.calls}<span class="quiet">{words.calls(c.calls)}</span>{/if}
                  </dd>
                {/if}
                {#if c.did || c.wrote > 0}
                  <dt>{words.did}</dt>
                  <dd>{c.did || words.wrote(c.wrote)}</dd>
                {/if}
                {#if c.out}
                  <dt>{words.out}</dt>
                  <dd>{c.out}</dd>
                {/if}
              </dl>
            </div>
          </li>
        {:else if it.told}
          {@const t = it.told}
          <li class="ti you">
            <span class="tm">{hm(t.at, zone)}</span><i class="dot"></i>
            <div class="tb">
              <div class="yh"><b>{words.youTold}</b><a class="handle" href="#in-{t.id}"><Icon name="code" size="s" />{t.id}</a></div>
              <p class="yq" dir="auto">“{t.said}”</p>
            </div>
          </li>
        {/if}
      {/each}
      {#if about}
        <li class="ti hush next">
          <span class="tm">{aboutClock(s.nextCheckAt, now, zone) ?? ''}</span><i class="dot hollow ink"></i>
          <span class="tb"><b>{words.nextCheck(about)}</b> {lastAt ? words.readsSince(hm(lastAt, zone)) : words.readsAll}</span>
        </li>
      {/if}
    </ol>
  </AgentTile>
{/snippet}

{#snippet block(p: PassOn)}
  {@const st = statusOf(p)}
  {@const h = sessionOf(p.holder?.run)}
  {@const answered = stepOf(p, 'answered')}
  {@const lease = leaseLine(p, zone)}
  <section class="atile inb" id="in-{p.id}" aria-label={p.id}>
    <div class="inh">
      <Icon name="code" />
      <b>{p.id}</b>
      <span class="quiet">{words.yourInstruction}{p.task ? ` · ${p.task}` : ''}</span>
      <span class="inst"><StateWord tone={st.tone} word={st.word} /></span>
    </div>
    {#if p.said}<p class="inq" dir="auto">“{p.said}”</p>{/if}
    <ol class="trk">
      {#each trackStops(p) as stop (stop.key)}
        <li data-done={stop.done ? '' : undefined} data-let={stop.key === 'let_go' ? '' : undefined}>
          <i class="tc">{#if stop.done}<Icon name="check" size="s" />{/if}</i>
          <span class="tt">{stop.at ? hm(stop.at, zone) : ''}</span>
          <span class="tl2">{stop.said}</span>
        </li>
      {/each}
    </ol>
    {#if p.note}<p class="quiet pnote">{words.note} {p.note}</p>{/if}
    {#if lease}
      <p class="lease"><Icon name="clock" size="s" /><span>{lease}</span></p>
    {/if}
    {#if p.answer}
      <div class="ina">
        <div class="inah">
          {#if h}<SessionMark project={h.project} size={20} />{/if}
          <b>{answered?.by ?? p.holder?.name ?? DUET_NAME}</b>
          <span class="quiet">{[answered?.run ?? p.holder?.run ?? null, answered ? words.answeredOn(p.id, hm(answered.at, zone)) : null].filter(Boolean).join(' · ')}</span>
        </div>
        <p class="inat" dir="auto">{p.answer.said}</p>
      </div>
    {/if}
    {#if h?.asking && owner}
      <div class="inask"><AskCard asking={h.asking} session={h} onanswered={() => void board.reread()} /></div>
    {/if}
  </section>
{/snippet}

{#snippet compose()}
  {#if owner}
    <div class="cmp">
      {#each mine as m (m.id)}
        {@const t = duetTrack(sentMessages.track(m), { now, zone, about })}
        <div class="senti">
          <p class="sentq"><span class="you">{words.youTold}</span> <span dir="auto">“{m.text}”</span></p>
          <TrackLine steps={t.steps} note={t.note} />
        </div>
      {/each}
      <Composer bind:value={draft} bind:input placeholder={words.placeholder} {busy} onsend={(t) => void send(t)} />
      <p class="route"><Icon name="cloud" size="s" /><span>{reach}</span></p>
      {#if fault}<p class="fault" role="alert">{fault}</p>{/if}
    </div>
  {/if}
{/snippet}

{#snippet cards()}
  <AgentTile icon="shield" title={words.how}>
    {#snippet aside()}{#if owner}<a class="lk" href={at('/settings/agents/duet')}>{words.settings}<Icon name="chevron" size="s" /></a>{/if}{/snippet}
    <dl class="kv">
      {#if setup?.standing}<dt>{words.standing}</dt><dd><b>{setup.standing}</b></dd>{/if}
      <dt>{words.outside}</dt><dd>{words.outsideSaid}</dd>
      <dt>{words.reach}</dt><dd>{words.reachSaid}</dd>
      {#if setup?.kept}<dt>{words.kept}</dt><dd>{words.keptSaid(setup.kept.kept, setup.kept.of)}</dd>{/if}
    </dl>
  </AgentTile>
  {#if bars.length > 0}
    <AgentTile icon="chart-column" title={words.readToday}>
      <div class="bars" role="img" aria-label={`${words.readToday}: ${bars.map((b) => `${b.at} ${tokensRead(b.n)}`).join(', ')}`}>
        {#each bars as b, i (i)}
          <div class="bar">
            <span class="bn">{num(b.n)}</span>
            <span class="bw"><i style:block-size="{b.h}%"></i></span>
            <span class="bt">{b.at}</span>
          </div>
        {/each}
      </div>
      <p class="tot"><b>{num(total)}</b><span class="quiet">{words.readTotal}</span></p>
      <p class="quiet">{words.readNote}</p>
    </AgentTile>
  {/if}
  {#if about}
    <AgentTile icon="clock" title={words.next}>
      <p class="big">{about}</p>
      <p class="quiet">{lastAt ? words.readsSince(hm(lastAt, zone)) : words.readsAll}</p>
      <a class="lk more" href={at(home)}>{words.cantWait}<Icon name="chevron" size="s" /></a>
    </AgentTile>
  {/if}
{/snippet}

<div class="dd">
  <header class="hd">
    {#if !wide.current && !inIosApp}<a class="backl" href={at(home)}><Icon name="chevron-left" size="s" />{words.agents}</a>{/if}
    <div class="hrow">
      {#if wide.current && !inIosApp}<a class="circ" href={at(home)} aria-label={words.back}><Icon name="chevron-left" /></a>{/if}
      <DuetMark size="l" tile />
      <div class="ht">
        <div class="hn"><h1>{DUET_NAME}</h1><StateWord tone="info" word={words.checksIn} /></div>
        <p class="hs">{daySub(s.run, checks, s.checksToday ?? null, about, zone)}</p>
      </div>
      {#if wide.current}{@render controls()}{/if}
    </div>
    {#if !wide.current}{@render controls()}{/if}
  </header>

  <div class="cols">
    <div class="main">
      {@render timeline()}
      {#each passOns as p (p.id)}{@render block(p)}{/each}
      {@render compose()}
    </div>
    <aside class="side" aria-label={words.how}>{@render cards()}</aside>
  </div>
</div>

<style>
  .dd {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-block: 12px 32px;
    padding-inline: var(--gutter, 32px);
  }

  .quiet {
    margin: 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .lk {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font: var(--fw-medium) var(--fs-ctl) / 20px var(--font-ui);
    color: var(--ink-2);
    text-decoration: none;
    white-space: nowrap;
  }

  .lk:hover {
    color: var(--ink);
  }

  /* ── the head ── */

  .hd {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .backl {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    align-self: flex-start;
    min-block-size: 32px;
    font: var(--fw-medium) var(--fs-body) / 20px var(--font-ui);
    color: var(--ink-2);
    text-decoration: none;
  }

  .hrow {
    display: flex;
    align-items: center;
    gap: 12px;
    min-inline-size: 0;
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

  .ht {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
    min-inline-size: 0;
  }

  .hn {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
  }

  .hn h1 {
    margin: 0;
    font: var(--fw-semi) var(--fs-page) / 1.15 var(--font-ui);
    letter-spacing: -0.015em;
  }

  .hs {
    margin: 0;
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .ctl {
    display: flex;
    flex: none;
    gap: 8px;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    block-size: 34px;
    padding: 0 14px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-pill);
    background: var(--tile);
    color: var(--ink);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    text-decoration: none;
    white-space: nowrap;
  }

  .pill:hover {
    background: var(--soft-fill-hover);
  }

  .pill:disabled {
    opacity: 0.5;
  }

  /* ── two columns ── */

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 316px;
    gap: 16px;
    align-items: start;
  }

  .main,
  .side {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-inline-size: 0;
  }

  /* ── the timeline ── */

  .tlh {
    display: flex;
    align-items: baseline;
    gap: 8px;
    margin-block-end: 14px;
    color: var(--ink-2);
  }

  .tlh > :global(.icon) {
    align-self: center;
  }

  .tlh h2 {
    margin: 0;
    font: var(--fw-semi) var(--fs-row) / var(--lead-row) var(--font-ui);
    color: var(--ink);
  }

  .none {
    margin-block-end: 4px;
  }

  .tl {
    position: relative;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* THE SPINE runs through the dots, from the first to the last. */
  .tl::before {
    content: '';
    position: absolute;
    inset-block: 10px 10px;
    inset-inline-start: 58px;
    inline-size: 1px;
    background: var(--rule-strong);
  }

  .ti {
    position: relative;
    display: grid;
    grid-template-columns: 52px 13px minmax(0, 1fr);
    column-gap: 10px;
    align-items: start;
    padding-block: 0 20px;
  }

  .ti:last-child {
    padding-block-end: 0;
  }

  .tm {
    padding-block-start: 1px;
    font-size: var(--fs-ctl);
    line-height: 20px;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .dot {
    position: relative;
    z-index: 1;
    inline-size: 11px;
    block-size: 11px;
    margin-block-start: 5px;
    border-radius: var(--r-pill);
    background: var(--cat-sky);
    box-shadow: 0 0 0 3px var(--tile);
  }

  .dot.hollow {
    background: var(--tile);
    box-shadow:
      inset 0 0 0 1.5px var(--cat-sky),
      0 0 0 3px var(--tile);
  }

  .dot.hollow.ink {
    box-shadow:
      inset 0 0 0 1.5px var(--ink-3),
      0 0 0 3px var(--tile);
  }

  .you .dot {
    background: var(--ink);
  }

  .tb {
    min-inline-size: 0;
    font-size: var(--fs-body);
    line-height: 1.5;
  }

  .hush .tb {
    font-size: var(--fs-ctl);
    line-height: 22px;
    color: var(--ink-3);
  }

  .hush.next .tb b {
    font-weight: var(--fw-semi);
    color: var(--ink-2);
  }

  .tk {
    margin: 0 0 6px;
    font: var(--fw-semi) var(--fs-row) / 22px var(--font-ui);
  }

  .dg {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr);
    gap: 6px 10px;
    margin: 0;
  }

  .dg dt {
    font-size: var(--fs-meta);
    line-height: 22px;
    color: var(--ink-3);
  }

  .dg dd {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin: 0;
    font-size: var(--fs-ctl);
    line-height: 22px;
    color: var(--ink-2);
  }

  .tok {
    display: inline-flex;
    align-items: center;
    block-size: 20px;
    padding: 0 8px;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .yh {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    font-size: var(--fs-ctl);
    line-height: 22px;
  }

  .yh b {
    font-weight: var(--fw-semi);
  }

  .yq {
    margin: 4px 0 0;
    font-size: calc(var(--fs-row) + 2px);
    line-height: 1.4;
    color: var(--ink);
  }

  /* A HANDLE: IN3, in the sky blue, with the code glyph before it. */
  .handle {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 3px;
    block-size: 20px;
    padding: 0 7px 0 5px;
    border-radius: 6px;
    background: color-mix(in srgb, var(--cat-sky) 13%, var(--tile));
    color: var(--cat-sky);
    font: var(--fw-semi) var(--fs-meta) / 1 var(--font-ui);
    font-variant-numeric: tabular-nums;
    text-decoration: none;
    white-space: nowrap;
  }

  .handle > :global(.icon) {
    inline-size: 12px;
    block-size: 12px;
  }

  /* ── an instruction's block ── */

  .inb {
    scroll-margin-block-start: 24px;
    padding: 20px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--shadow-card);
  }

  .inb:target {
    border-color: color-mix(in srgb, var(--cat-sky) 55%, var(--card-edge));
  }

  .inh {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    color: var(--ink-2);
  }

  .inh b {
    font: var(--fw-semi) var(--fs-row) / 22px var(--font-ui);
    color: var(--ink);
  }

  .inst {
    margin-inline-start: auto;
  }

  .inq {
    margin: 10px 0 16px;
    font-size: calc(var(--fs-row) + 1px);
    line-height: 1.45;
    color: var(--ink);
  }

  .trk {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .trk li {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding-inline-end: 12px;
  }

  /* THE LINE BETWEEN TWO STEPS, green where the next one is done too. */
  .trk li:not(:last-child)::after {
    content: '';
    position: absolute;
    inset-block-start: 9px;
    inset-inline: 22px 4px;
    block-size: 1.5px;
    background: var(--rule-strong);
  }

  .trk li[data-done]:has(+ li[data-done])::after {
    background: var(--good);
    opacity: 0.55;
  }

  .tc {
    display: grid;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    margin-block-end: 6px;
    border-radius: var(--r-pill);
    box-shadow: inset 0 0 0 1.5px var(--rule-strong);
    color: var(--tile);
  }

  .trk li[data-done] .tc {
    background: var(--good);
    box-shadow: none;
  }

  .trk li[data-let] .tc {
    background: var(--warn);
  }

  .tc :global(.icon) {
    inline-size: 12px;
    block-size: 12px;
    stroke-width: 2.6;
  }

  .tt {
    font: var(--fw-semi) var(--fs-ctl) / 18px var(--font-ui);
    font-variant-numeric: tabular-nums;
  }

  .tl2 {
    font-size: var(--fs-ctl);
    line-height: 1.4;
    color: var(--ink-2);
  }

  .pnote {
    margin-block-start: 12px;
  }

  .lease {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 16px 0 0;
    padding: 10px 14px;
    border-radius: var(--r-field);
    background: color-mix(in srgb, var(--warn) 9%, var(--tile));
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-2);
  }

  .lease > :global(.icon) {
    flex: none;
    margin-block-start: 2px;
    color: var(--warn);
  }

  .ina {
    margin-block-start: 16px;
    padding-block-start: 14px;
    border-block-start: 1px solid var(--sep);
  }

  .inah {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    font-size: var(--fs-ctl);
    line-height: 22px;
  }

  .inah b {
    font-weight: var(--fw-semi);
  }

  .inat {
    margin: 6px 0 0;
    font-size: var(--fs-body);
    line-height: 1.5;
  }

  .inask {
    margin-block-start: 12px;
  }

  /* ── the composer ── */

  .cmp {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .senti {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-tile);
    background: var(--tile);
  }

  .sentq {
    margin: 0;
    font-size: var(--fs-ctl);
    line-height: 1.45;
  }

  .sentq .you {
    font-weight: var(--fw-semi);
  }

  .route {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    padding-inline: 14px;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-2);
  }

  .route > :global(.icon) {
    flex: none;
    margin-block-start: 2px;
    color: var(--cat-sky);
  }

  .fault {
    margin: 0;
    padding-inline: 14px;
    font-size: var(--fs-meta);
    color: var(--red);
  }

  /* ── the cards ── */

  .kv {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    margin: 0;
  }

  .kv dt,
  .kv dd {
    margin: 0;
    padding-block: 8px;
    border-block-start: 1px solid var(--sep);
    font-size: var(--fs-ctl);
    line-height: 1.4;
  }

  .kv dt:first-of-type,
  .kv dt:first-of-type + dd {
    border-block-start: 0;
    padding-block-start: 0;
  }

  .kv dt {
    color: var(--ink-3);
  }

  .kv dd b {
    font-weight: var(--fw-semi);
  }

  .bars {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: 8px;
    padding-block-end: 4px;
    border-block-end: 0;
  }

  .bar {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }

  .bn {
    font: var(--fw-semi) var(--fs-meta) / 16px var(--font-ui);
    font-variant-numeric: tabular-nums;
  }

  .bw {
    position: relative;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    inline-size: 100%;
    block-size: 84px;
    border-block-end: 1px solid var(--rule-strong);
  }

  .bw i {
    inline-size: min(22px, 70%);
    border-radius: 4px 4px 0 0;
    background: var(--cat-sky);
  }

  .bt {
    font-size: 11px;
    line-height: 14px;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .tot {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 10px;
    margin: 14px 0 6px;
  }

  .tot b {
    font: var(--fw-semi) var(--fs-figure) / 1.1 var(--font-ui);
    font-variant-numeric: tabular-nums;
  }

  .big {
    margin: 0 0 2px;
    font: var(--fw-semi) var(--fs-figure) / 1.2 var(--font-ui);
    font-variant-numeric: tabular-nums;
  }

  .more {
    margin-block-start: 10px;
  }

  /* ── a phone: one column, the timeline first, the cards after the composer ── */

  @media (width < 900px) {
    .dd {
      gap: 14px;
      padding-inline: 12px;
      padding-block: 8px 24px;
    }

    .cols {
      grid-template-columns: minmax(0, 1fr);
    }

    .ctl {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .pill {
      block-size: 40px;
      padding-inline: 8px;
    }

    .tl::before {
      inset-inline-start: 5px;
    }

    /* TIMES INLINE: the dot at the edge, the time before the check's name and the rest under both. */
    .ti {
      grid-template-columns: 11px minmax(0, 1fr);
      column-gap: 12px;
    }

    .ti .tm,
    .ti .tb {
      grid-row: 1;
      grid-column: 2;
    }

    .ti .tm {
      font-weight: var(--fw-semi);
      color: var(--ink-2);
    }

    .ti .tk,
    .ti .yh,
    .ti.hush .tb {
      padding-inline-start: 50px;
    }

    .trk {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }

    .trk li {
      display: grid;
      grid-template-columns: 18px 44px minmax(0, 1fr);
      column-gap: 10px;
      align-items: start;
    }

    .trk li:not(:last-child)::after {
      inset-block: 22px -10px;
      inset-inline: 8.25px auto;
      inline-size: 1.5px;
      block-size: auto;
    }

    .tc {
      margin: 0;
    }

    .kv {
      grid-template-columns: 110px minmax(0, 1fr);
    }
  }
</style>

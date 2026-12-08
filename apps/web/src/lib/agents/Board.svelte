<!--
  THE AGENTS BOARD (the rewrite of 2 Dec, his words: "the claude conversations, agent management, all that part needs to
  be much much better"). What the Agents page leads with, in place of its declared blocks; Runs and setup (`?more`) keeps
  everything else the page declares.

  THE MAIN COLUMN: Tell an agent (who to, a new session on a project, a route line that says honestly where the message
  goes and when it is read, Send now or Queue while the session is mid-task, and each message sent with Sent, Delivered,
  Read where it was, Replied), then the sessions grouped by what each needs from him (Needs you, Working, Ready to read or check),
  the stopped and ended ones folded under Earlier. Each session is one row: its project's mark, its name and state, what
  it is doing now, his last ask, its model and its size in plain numbers. A question is answered on the row.

  THE RAIL: today in numbers with each session's lane across the day, the relay between sessions, the steps left for
  the next run (`StepsPanel`), and Setup on one line that opens Runs and setup.

  EVERYTHING IS READ THROUGH ONE READER (`conversation-live.ts`): the record's `agentsBoard`, or today's reads standing in
  for it on a record without it, said plainly in the numbers tile.
-->
<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { createClient } from '@braindog/client';
  import { apiBase, at } from '$lib/at.ts';
  import { read } from '$lib/data/read.svelte.ts';
  import { recordNow } from '$lib/record/boot-live.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import { checkSession, readBoard } from '$lib/record/conversation-live.ts';
  import { aim, control, fill, told, type Project } from '$lib/record/instruct.ts';
  import StepsPanel from '$lib/page/panels/StepsPanel.svelte';
  import AgentMark from '../ui/AgentMark.svelte';
  import Icon from '../ui/Icon.svelte';
  import PageHead from '../ui/PageHead.svelte';
  import ReadState from '../ui/ReadState.svelte';
  import AgentTile from './AgentTile.svelte';
  import AskCard from './AskCard.svelte';
  import Composer from './Composer.svelte';
  import Lanes from './Lanes.svelte';
  import SessionMark from './SessionMark.svelte';
  import StateWord from './StateWord.svelte';
  import TrackLine from './TrackLine.svelte';
  import {
    EARLIER_TITLE,
    FOLLOW_FIRST_MS,
    GROUPS,
    axisOf,
    boardSub,
    checkLine,
    clock,
    dotOf,
    dur,
    flowSaid,
    flowSub,
    followAfter,
    grouped,
    isBusy,
    isChecked,
    lanesOf,
    markedAs,
    minsBetween,
    modelSaid,
    newRouteLine,
    pl,
    readWord,
    recapLine,
    recapOf,
    relayLine,
    routeLine,
    sinceTitle,
    sizeLine,
    targetOf,
    toCheck,
    toRow,
    toneOf,
    trackOf,
    wordOf,
    type MadePage,
  } from './board.ts';
  import { heardBoard } from './board-names.ts';
  import { boardWorking } from './working.ts';
  import { heardWorking } from '$lib/home/waits.svelte.ts';
  import { hostName, restartSaid, type Board, type Session } from './convo-shape.ts';
  import { sendNowInstead, startOf, tellNew, tellSession, type Start } from './send.ts';
  import { sentMessages, type SentMessage } from './sent.svelte.ts';

  let { home, title = 'Agents' }: { home: string; title?: string } = $props();

  const words = {
    tell: 'Tell an agent',
    to: 'To',
    on: 'On',
    newSession: 'New session',
    tellThe: (name: string) => `Tell the ${name} session…`,
    whatNew: 'What should the new session do?',
    noSessions: 'What should a new session do?',
    sendNow: 'Send now',
    queue: 'Queue for its next stop',
    when: 'When to deliver',
    toName: (name: string) => `To ${name}`,
    toNew: (name: string) => `To a new ${name} session`,
    open: 'Open',
    openSession: (name: string) => `Open the ${name} session`,
    you: (when: string) => `You, ${when}`,
    now: 'now',
    tellIt: 'Tell it something',
    into: (mins: number, builders: number | null) => `${dur(mins)} into your ask${builders ? ` · ${pl(builders, 'builder')} so far` : ''}`,
    older: 'Older runs are kept under Runs and setup.',
    relay: 'Relay today',
    noRelay: 'Nothing passed between sessions today.',
    relayMore: (n: number) => `Show ${n.toLocaleString('en')} more`,
    relayFewer: 'Show fewer',
    upNext: 'Up next',
    setup: 'Setup',
    online: 'Online',
    openHere: (n: number) => (n === 1 ? 'One session open on it.' : `${n} sessions open on it.`),
    noMachine: 'No session is open on any machine now.',
    setupMore: 'Runs, setup and your other machines',
    thin: 'Steps, sizes and the day’s lanes show here once this BrainDog keeps whole conversations. For now it has who is open and what you told them.',
    stepsOpen: (n: number) => (n === 1 ? 'session open' : 'sessions open'),
    sent: 'Sent',
    noProject: 'No project',
    markChecked: 'Mark checked',
    checked: 'Checked. Anything new it leaves shows here again.',
    undo: 'Undo',
  } as const;

  const owner = $derived((page.data as { me?: { owner?: boolean } } | undefined)?.me?.owner === true);

  const board = read<Board>(
    () => `agents-board:${apiBase()}`,
    async () => {
      const out = await readBoard(apiBase(), recordNow());
      if (out.ok) {
        heardBoard(out.value);
        /* THE RAIL'S COUNT AND THE PROJECTS' DOTS ARE THIS PAGE'S WORKING GROUP (`home/board-working.ts`). */
        heardWorking(apiBase(), boardWorking(out.value.sessions));
      }
      return out.ok ? out : { ok: false, refusal: { code: out.code ?? 'UNREACHABLE', fix: out.fix } };
    },
  );

  let tickAt = $state(0);
  /* THE RECORD'S CLOCK, read again each tick and whenever an answer lands (the first may land before the clock is known). */
  const now = $derived.by(() => {
    void tickAt;
    void board.value;
    return recordNow();
  });
  /* AND ITS ZONE, so a time and a day break are the record's, as "today" is. */
  const zone = $derived.by(() => {
    void board.value;
    return recordZone();
  });

  /* HIS MARK CHECKED, OR ITS UNDO, BY RUN, drawn the moment he presses (`markedAs`) and until the record has answered and
     the board been read again; taken back at once if the record refuses. A press on its way holds the row: a second
     press on it does nothing until the first is answered. */
  let pressed = $state.raw<ReadonlyMap<string, boolean>>(new Map());
  let checkFault = $state<{ run: string; fix: string } | null>(null);

  const sessions = $derived((board.value?.sessions ?? []).map((s) => (pressed.has(s.run) ? markedAs(s, pressed.get(s.run)!) : s)));
  const groups = $derived(grouped(sessions));
  const open = $derived([...groups.asks, ...groups.working, ...groups.ready]);

  /* WHAT A SESSION THAT IS DONE LEFT TO READ: the pages its run wrote (`recapOf`), read again only when the sessions
     done with their turn change, which is when a new recap can have landed, never on every move of a busy record. */
  let made = $state.raw<MadePage[]>([]);
  const doneRuns = $derived(groups.ready.map((s) => s.run).sort().join(' '));
  $effect(() => {
    if (doneRuns === '') return;
    let gone = false;
    void createClient({ base: apiBase() })
      .docPages()
      .then((out) => {
        if (!gone && out.ok) made = out.value.pages;
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  });
  const sub = $derived(boardSub(groups));

  /* ── the Tell box ───────────────────────────────────────────────────── */

  let to = $state<string | null>(null);
  let projectKey = $state<string | null>(null);
  let queued = $state(false);
  let draft = $state('');
  let busy = $state(false);
  let fault = $state<string | null>(null);
  let input = $state<HTMLInputElement | null>(null);
  let tellBox = $state<HTMLElement | null>(null);
  let projects = $state.raw<Project[]>([]);
  let starts = $state.raw<ReadonlyMap<string, Start>>(new Map());

  /* THE SESSION HE IS WRITING TO, AS LAST SEEN, so one that stops or ends while he types is still the one it goes to. */
  let kept = $state.raw<Session | null>(null);
  /* WHO IT GOES TO (`targetOf`): the session that needs him, else the one working, else a new one, until he picks one or
     starts typing; from then on, that one, whatever it does meanwhile. */
  const target = $derived(targetOf(to, sessions, open, kept));
  const shownTo = $derived(toRow(open, target));
  const targetBusy = $derived(target !== 'new' && isBusy(target));
  const project = $derived(projects.find((p) => p.key === projectKey) ?? null);
  const start = $derived(projectKey === null ? null : (starts.get(projectKey) ?? null));
  const startAsked = $derived(projectKey === null || starts.has(projectKey));
  /* EVERY MACHINE ON THE BOARD, so two of one kind are told apart wherever one is named (`hostName`). */
  const hosts = $derived(sessions.map((s) => s.where.host));
  const route = $derived(target === 'new' ? newRouteLine(project?.name ?? null, start?.kind ?? null, start?.host ?? null, startAsked) : routeLine(target, hosts));

  /** Fix who the message goes to: a session he picked, the one shown when he began typing, or a new one. */
  function pin(at: Session | 'new'): void {
    to = at === 'new' ? 'new' : at.run;
    kept = at === 'new' ? null : at;
  }

  /* THE MOMENT HE TYPES, THE TARGET SHOWN IS THE ONE IT GOES TO. */
  $effect(() => {
    if (draft !== '' && to === null) untrack(() => pin(target));
  });
  /* AND IT IS KEPT AS EACH READ SEES IT, so the route line says what became of it. */
  $effect(() => {
    const run = to;
    const seen = run === null || run === 'new' ? undefined : sessions.find((s) => s.run === run);
    if (seen) kept = seen;
  });

  /* ASKED ONCE A PAGE: a record with no projects answers none, and asking again on that answer would never stop. */
  let projectsAsked = false;
  async function loadProjects(): Promise<void> {
    if (projectsAsked) return;
    projectsAsked = true;
    const got = await control(apiBase())
      .projects([])
      .catch(() => new Map<string, Project>());
    projects = [...got.values()];
    projectKey ??= projects[0]?.key ?? null;
  }

  /** Where a new session on the project can start, asked once a project. */
  async function startFor(key: string): Promise<Start> {
    const known = starts.get(key);
    if (known !== undefined || starts.has(key)) return known ?? null;
    const s = await startOf(apiBase(), key);
    starts = new Map([...starts, [key, s]]);
    return s;
  }

  $effect(() => {
    if (target === 'new') void untrack(loadProjects);
  });

  $effect(() => {
    const key = projectKey;
    if (target !== 'new' || key === null || starts.has(key)) return;
    void untrack(() => startFor(key));
  });

  async function send(text: string): Promise<void> {
    if (busy) return;
    busy = true;
    fault = null;
    try {
      const at = target;
      const on = project;
      /* A NEW SESSION'S FIRST MESSAGE WAITS FOR WHERE IT CAN START, so it never goes to whoever opens next by default. */
      const out = at === 'new' ? await tellNew(apiBase(), on ? { key: on.key, name: on.name } : null, on ? await startFor(on.key) : null, text) : await tellSession(apiBase(), at, text, queued, 'board');
      if (!out.ok) {
        fault = out.fix;
        return;
      }
      draft = '';
      void board.reread();
      void follow();
    } finally {
      busy = false;
    }
  }

  async function nowInstead(m: SentMessage): Promise<void> {
    const out = await sendNowInstead(apiBase(), m);
    if (out === null) return;
    fault = out.ok ? null : out.fix;
    void follow();
  }

  async function check(s: Session, on: boolean): Promise<void> {
    if (pressed.has(s.run)) return;
    pressed = new Map([...pressed, [s.run, on]]);
    checkFault = null;
    /* THE BUTTON HE PRESSED GIVES WAY TO ITS OPPOSITE, which takes the focus, so a key press can undo it. */
    void tick().then(() => document.querySelector<HTMLElement>(`[data-check="${s.run}"]`)?.focus());
    try {
      const fix = await checkSession(apiBase(), s.run, !on);
      if (fix !== null) checkFault = { run: s.run, fix };
      else await board.reread();
    } finally {
      const rest = new Map(pressed);
      rest.delete(s.run);
      pressed = rest;
    }
  }

  async function aimAt(run: string): Promise<void> {
    const s = sessions.find((x) => x.run === run);
    if (s) pin(s);
    else to = run;
    await tick();
    tellBox?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    input?.focus();
  }

  const mine = $derived([...sentMessages.all].filter((m) => m.from === 'board').reverse());

  /* WHERE EACH MESSAGE IS, read off its instruction while any is still on its way. */
  let following = false;
  /* ASKED AGAIN SOON AFTER A MESSAGE MOVED, LESS OFTEN WHILE NONE DOES (`followAfter`), and not at all once none is on
     its way or the tab is hidden. */
  let followGap = FOLLOW_FIRST_MS;
  let followNext = 0;
  async function follow(): Promise<void> {
    if (following) return;
    following = true;
    try {
      const out = await control(apiBase()).threads(30);
      followGap = followAfter(followGap, out.ok && sentMessages.hear(out.value));
    } finally {
      followNext = Date.now() + followGap;
      following = false;
    }
  }

  /* AN AGENT'S TASK LINKS HERE WITH ITS RUN (`?run=S12`, the Work tab's link): that opens the session's conversation. */
  const askedRun = $derived(/^S\d+$/u.exec(page.url.searchParams.get('run') ?? '')?.[0] ?? null);
  $effect(() => {
    if (askedRun !== null) void goto(at(`/agents/${askedRun}`), { replaceState: true });
  });

  onMount(() => {
    const offTold = told.on(() => void board.reread());
    /* A RUN'S TELL ELSEWHERE ON THE PAGE AIMS THIS BOX AT IT; A STEP TAKEN FROM UP NEXT FILLS IT, FOR WHOEVER STARTS NEXT. */
    const offAim = aim.on((run) => void aimAt(run));
    const offFill = fill.on((said) => {
      pin('new');
      draft = said;
      void tick().then(() => input?.focus());
    });
    const clock = setInterval(() => {
      if (document.hidden) return;
      tickAt += 1;
      if (sentMessages.moving && Date.now() >= followNext) void follow();
      if (tickAt % 6 === 0) void board.reread();
    }, 5_000);
    return () => {
      offTold();
      offAim();
      offFill();
      clearInterval(clock);
    };
  });

  /* ── the rail ───────────────────────────────────────────────────────── */

  const today = $derived(board.value?.today ?? null);
  const from = $derived(today?.since ? Date.parse(today.since) : now - 16 * 3_600_000);
  const lanes = $derived(board.value ? lanesOf(board.value.lanes, sessions, from, now) : []);
  const axis = $derived(axisOf(from, now, zone));
  const compactions = $derived(sessions.reduce((n, s) => n + (s.compactions ?? 0), 0));
  const flow = $derived(today ? flowSaid(today) : null);
  const flowLine = $derived(today ? flowSub(today, compactions) : null);
  /* BETWEEN SESSIONS: what he sent them is in the Tell tile and on each conversation, so Relay is what they handed each other, newest first. */
  const relay = $derived(
    (board.value?.relay ?? [])
      .filter((r) => r.from.run !== null)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .map((r) => relayLine(r, now, zone)),
  );
  /* THE NEWEST FEW, AND THE REST ON A PRESS: a busy day's relay ran the rail a screen past the sessions beside it, and
     the main column ended over an empty band. Up next keeps its first three the same way (`StepsPanel`). */
  const RELAY_FIRST = 4;
  let relayAll = $state(false);
  const relayShown = $derived(relayAll ? relay : relay.slice(0, RELAY_FIRST));
  const machines = $derived.by(() => {
    const by = new Map<string, number>();
    for (const s of open) if (s.where.host) by.set(s.where.host, (by.get(s.where.host) ?? 0) + 1);
    return [...by.entries()].slice(0, 2).map(([host, n]) => [hostName(host, hosts) ?? host, n] as const);
  });

  let earlier = $state(false);
</script>

{#snippet row(s: Session)}
  {@const model = modelSaid(s.model)}
  {@const working = s.state === 'working'}
  {@const recap = recapOf(s, made)}
  <div class="srow">
    <a class="sbtn" href={at(`/agents/${s.run}`)} aria-label={words.openSession(s.name)}>
      <SessionMark project={s.project} />
      <span class="smain">
        <span class="sh">
          <span class="sn">{s.name}</span>
          <StateWord tone={toneOf(s)} word={wordOf(s)} />
          <span class="when">
            {#if model}<span class="mdl"><AgentMark kind="claude" size="s" />{model} ·</span>{/if}
            {working ? words.now : clock(s.lastAt, now, zone)}
          </span>
        </span>
        {#if s.now}<span class="snow">{#if working}<span class="sdot" data-dot="working"></span>{/if}<span dir="auto">{s.now}</span></span>{/if}
        {#if s.lastAsk}<span class="sask"><span class="you">{words.you(clock(s.lastAsk.at, now, zone))}</span> <span dir="auto">“{s.lastAsk.text}”</span></span>{/if}
        {#if sizeLine(s) || model}<span class="ssize">{#if model}<span class="mdl2">{sizeLine(s) ? `${model} · ` : model}</span>{/if}{sizeLine(s)}</span>{/if}
      </span>
      <Icon name="chevron" />
    </a>
    {#if s.asking && owner}
      <div class="sx"><AskCard asking={s.asking} session={s} onanswered={() => void board.reread()} /></div>
    {:else if working && owner}
      <div class="sx act">
        <button type="button" class="cap" onclick={() => void aimAt(s.run)}><Icon name="send" />{words.tellIt}</button>
        {#if s.lastAsk}<span class="quiet">{words.into(minsBetween(s.lastAsk.at, now), s.builders)}</span>{/if}
      </div>
    {:else if owner && s.state === 'check' && toCheck(s).length > 0}
      <div class="sx">
        <div class="act">
          <button type="button" class="cap" data-check={s.run} onclick={() => void check(s, true)}><Icon name="check" />{words.markChecked}</button>
          <span class="quiet">{checkLine(toCheck(s), now, zone)}</span>
        </div>
        {#if checkFault?.run === s.run}<p class="fault" role="alert">{checkFault.fix}</p>{/if}
      </div>
    {:else if owner && s.state === 'ready' && isChecked(s)}
      <div class="sx">
        <div class="done-line" role="status">
          <Icon name="check" /><span>{words.checked}</span>
          <button type="button" class="undo" data-check={s.run} aria-disabled={pressed.has(s.run) ? 'true' : undefined} onclick={() => void check(s, false)}>{words.undo}</button>
        </div>
        {#if checkFault?.run === s.run}<p class="fault" role="alert">{checkFault.fix}</p>{/if}
      </div>
    {:else if recap}
      <div class="sx act">
        <a class="cap" data-weight="primary" href={at(`/p/${encodeURIComponent(recap.slug)}`)}><Icon name="doc" />{readWord(recap.kind)}</a>
        <span class="quiet">{recapLine(recap, now, zone)}</span>
      </div>
    {/if}
  </div>
{/snippet}

<PageHead {title} icon="session" sentence={board.value ? sub : undefined} needs={groups.asks.length > 0 ? `${groups.asks.length} needs you` : undefined} />

<div class="board">
  {#if board.state !== 'ready' && board.state !== 'empty'}
    <div class="bmain"><ReadState state={board.state} refusal={board.refusal} onretry={board.reread} /></div>
  {:else}
    <div class="bmain">
      {#if owner}
        <div bind:this={tellBox}>
          <AgentTile icon="send" title={words.tell}>
            <div class="torow">
              <span class="tolab">{words.to}</span>
              <div class="tos" role="group" aria-label={words.to}>
                {#each shownTo as s (s.run)}
                  <button type="button" class="to" aria-pressed={target !== 'new' && target.run === s.run} onclick={() => pin(s)}><span class="sdot" data-dot={dotOf(s)}></span><span class="ton">{s.name}</span></button>
                {/each}
                <button type="button" class="to" aria-pressed={target === 'new'} onclick={() => pin('new')}><Icon name="plus" size="s" /><span class="ton">{words.newSession}</span></button>
              </div>
            </div>
            {#if target === 'new'}
              <div class="torow">
                <span class="tolab">{words.on}</span>
                <div class="tos" role="group" aria-label={words.on}>
                  {#each projects as p (p.key)}
                    <button type="button" class="to" aria-pressed={projectKey === p.key} onclick={() => (projectKey = p.key)}><SessionMark project={{ id: p.key, name: p.name, mark: null, hue: p.hue }} size={16} /><span class="ton">{p.name}</span></button>
                  {/each}
                  {#if projects.length === 0}<span class="quiet tonone">{words.noProject}</span>{/if}
                </div>
              </div>
            {/if}
            <div class="cmp">
              <Composer bind:value={draft} bind:input placeholder={target === 'new' ? (open.length > 0 ? words.whatNew : words.noSessions) : words.tellThe(target.name)} {busy} onsend={(t) => void send(t)} />
            </div>
            <div class="route">
              <span class="routet"><Icon name="laptop" /><span>{route}</span></span>
              {#if targetBusy}
                <div class="mseg" role="group" aria-label={words.when}>
                  <button type="button" aria-pressed={!queued} onclick={() => (queued = false)}><span class="ml">{words.sendNow}</span></button>
                  <button type="button" aria-pressed={queued} onclick={() => (queued = true)}><span class="ml">{words.queue}</span></button>
                </div>
              {/if}
            </div>
            {#if fault}<p class="fault" role="alert">{fault}</p>{/if}
            {#if mine.length > 0}
              <div class="sent" aria-label={words.sent}>
                {#each mine as m (m.id)}
                  {@const t = trackOf(sentMessages.track(m), { now, zone, fresh: m.fresh, busy: m.busy, queued: m.queued, host: m.host })}
                  <div class="senti">
                    <div class="sentq">
                      <span><span class="you">{m.fresh ? words.toNew(m.to) : words.toName(m.to)}</span> <span dir="auto">“{m.text}”</span></span>
                      {#if m.run}<a class="cap" href={at(`/agents/${m.run}`)}>{words.open}</a>{/if}
                    </div>
                    <TrackLine steps={t.steps} note={m.restart && t.steps.every((x, i) => i === 0 || x.state !== 'on') ? restartSaid(m.restart, (iso) => clock(iso, now, zone)) : t.note} held={t.held} busy={sentMessages.going.has(m.id)} onnow={() => void nowInstead(m)} />
                  </div>
                {/each}
              </div>
            {/if}
          </AgentTile>
        </div>
      {/if}

      {#each GROUPS as g (g.key)}
        {@const list = groups[g.key]}
        <div class="grp">
          <!-- AN EMPTY GROUP IS ITS HEADING AND ONE QUIET LINE, never a card holding nothing. -->
          <div class="sech"><span>{g.title}</span><span class="n">{list.length}</span>{#if list.length === 0}<span class="nonel">{g.none}</span>{/if}</div>
          {#if list.length > 0}
            <AgentTile flush label={g.title}>
              {#each list as s (s.run)}{@render row(s)}{/each}
            </AgentTile>
          {/if}
        </div>
      {/each}

      {#if groups.earlier.length > 0}
        <div class="grp">
          <button type="button" class="oldb" aria-expanded={earlier} onclick={() => (earlier = !earlier)}>
            <Icon name={earlier ? 'chevron-up' : 'chevron-down'} /><span>{EARLIER_TITLE}</span><span class="n">{groups.earlier.length}</span>
          </button>
          {#if earlier}
            <AgentTile flush label={EARLIER_TITLE}>
              {#each groups.earlier as s (s.run)}
                <a class="oldr" href={at(`/agents/${s.run}`)}>
                  <span class="sh"><span class="sn">{s.name}</span>{#if s.where.host}<span class="quiet">{hostName(s.where.host, hosts)}</span>{/if}<StateWord tone="mute" word={wordOf(s)} /></span>
                  {#if s.now || s.lastAsk}<span class="snow"><span dir="auto">{s.now || `“${s.lastAsk?.text ?? ''}”`}</span></span>{/if}
                </a>
              {/each}
              <p class="none"><a class="lk" href={at(`${home}?more`)}>{words.older}</a></p>
            </AgentTile>
          {/if}
        </div>
      {/if}
    </div>

    <div class="brail">
      {#if today && flow}
        <AgentTile icon="activity" title={sinceTitle(today, now, zone)}>
          <div class="flow">
            <div><b>{flow.asks}</b><span>{flow.asksWord}</span></div>
            <Icon name="arrow-right" />
            {#if flow.steps !== null}
              <div><b>{flow.steps}</b><span>{flow.stepsWord}</span></div>
            {:else}
              <div><b>{today.sessions ?? open.length}</b><span>{words.stepsOpen(today.sessions ?? open.length)}</span></div>
            {/if}
          </div>
          {#if flowLine}<p class="fsub">{flowLine}</p>{/if}
          {#if board.value?.thin}<p class="fsub">{words.thin}</p>{/if}
          {#if lanes.length > 0}<Lanes rows={lanes} {axis} />{/if}
        </AgentTile>
      {/if}

      {#if !board.value?.thin}
        <AgentTile icon="messages-square" title={words.relay}>
          {#if relay.length > 0}
            <div class="rls">
              {#each relayShown as r (r.key)}
                <a class="rl" href={at(`/agents/${r.run ?? ''}`)}>
                  <span class="rlh">
                    <span class="rlw"><b>{r.from}</b>{#if r.read}<span class="rlv">read</span>{:else}<Icon name="arrow-right" size="s" />{/if}<b>{r.to}</b></span>
                    <span class="when">{r.when}</span>
                  </span>
                  {#if r.text}<span class="rlt" dir="auto">{r.text}</span>{/if}
                  {#if r.status}<span class="rlst">{r.status}</span>{/if}
                </a>
              {/each}
            </div>
            {#if relay.length > RELAY_FIRST}<button type="button" class="rlmore" aria-expanded={relayAll} onclick={() => (relayAll = !relayAll)}>{relayAll ? words.relayFewer : words.relayMore(relay.length - RELAY_FIRST)}</button>{/if}
          {:else}
            <p class="none flat">{words.noRelay}</p>
          {/if}
        </AgentTile>
      {/if}

      <div class="upnext">
        <AgentTile icon="arrow" title={words.upNext}><StepsPanel {owner} /></AgentTile>
      </div>

      <AgentTile icon="laptop" title={words.setup}>
        {#if machines.length > 0}
          {#each machines as [name, n] (name)}
            <div class="mac"><b>{name}</b><StateWord tone="good" word={words.online} /><span class="quiet">{words.openHere(n)}</span></div>
          {/each}
        {:else}
          <p class="quiet flat">{words.noMachine}</p>
        {/if}
        <a class="more" href={at(`${home}?more`)}>{words.setupMore}</a>
      </AgentTile>
    </div>
  {/if}
</div>

<style>
  .board {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 20px;
    align-items: start;
    padding: var(--page-head-gap) var(--gutter) var(--page-bottom);
  }

  .bmain,
  .brail {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-inline-size: 0;
  }

  .grp {
    min-inline-size: 0;
  }

  .sech {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block: 0 8px;
    margin-inline-start: 4px;
    font: var(--fw-semi) var(--fs-ctl) / 18px var(--font-ui);
    color: var(--ink-2);
  }

  .n {
    color: var(--ink-3);
    font-weight: var(--fw-medium);
  }

  .none {
    margin: 0;
    padding: 12px;
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .none.flat {
    padding: 0;
  }

  .quiet {
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .flat {
    margin: 0;
  }

  .when {
    font-size: var(--fs-meta);
    color: var(--ink-3);
    white-space: nowrap;
  }

  .lk {
    color: var(--ink-2);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  /* the dot beside a name: working pulses, a question is red, ready is green */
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

  .sdot[data-dot='ready'] {
    background: var(--good);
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

  .cap {
    display: inline-flex;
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
    text-decoration: none;
  }

  .cap:hover {
    background: var(--soft-fill-hover);
  }

  .cap[data-weight='primary'] {
    background: var(--red-fill);
    color: var(--on-red);
  }

  .cap[data-weight='primary']:hover {
    background: var(--red-fill-hover);
  }

  .nonel {
    font-weight: var(--fw-regular);
    color: var(--ink-3);
  }

  /* tell an agent */
  .torow {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    margin-block-end: 10px;
  }

  .tolab {
    flex: none;
    inline-size: 20px;
    font-size: var(--fs-meta);
    color: var(--ink-3);
    line-height: 32px;
  }

  .tos {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    min-inline-size: 0;
  }

  .tonone {
    line-height: 32px;
  }

  .to {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    block-size: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    white-space: nowrap;
    transition: background-color var(--d-state) ease;
  }

  .to:hover {
    background: var(--soft-fill-hover);
  }

  .to[aria-pressed='true'] {
    background: var(--ink);
    color: var(--tile);
  }

  /* A NAME LONGER THAN THE CARD IS CUT IN ITS CHIP, never pushed past the card's edge: a session's long name reached
     320px on a 240px phone. In the label and not the chip, which would cut its press to the size it is drawn; `ml` is
     the same for the ways to send. */
  .to {
    max-inline-size: 100%;
  }

  .ton,
  .ml {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ml {
    display: block;
  }

  .cmp {
    margin: 2px 0 10px;
  }

  .route {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
  }

  .routet {
    display: flex;
    gap: 7px;
    flex: 1 1 280px;
    min-inline-size: 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .routet > :global(.icon) {
    flex: none;
    margin-block-start: 2px;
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

  .fault {
    margin: 8px 0 0;
    font-size: var(--fs-meta);
    color: var(--red);
  }

  .sent {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-block-start: 14px;
    padding-block-start: 12px;
    border-block-start: 1px solid var(--sep);
  }

  .sentq {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    font-size: calc(var(--fs-ctl) + 0.5px);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }

  .sentq > span {
    flex: 1;
    min-inline-size: 0;
    padding-block-start: 5px;
  }

  .sentq .cap {
    flex: none;
  }

  .you {
    font-weight: var(--fw-medium);
    color: var(--ink-3);
  }

  /* a session */
  .srow + .srow,
  .oldr + .oldr {
    border-block-start: 1px solid var(--sep);
  }

  .sbtn {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    inline-size: 100%;
    padding-block: 12px;
    padding-inline: 12px 10px;
    border-radius: var(--r-field);
    color: inherit;
    text-decoration: none;
    transition: background-color var(--d-state) ease;
  }

  .sbtn:hover,
  .oldr:hover,
  .rl:hover {
    background: var(--row-wash);
  }

  .sbtn > :global(.icon) {
    flex: none;
    color: var(--ink-3);
    margin-block-start: 10px;
  }

  .smain {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    min-inline-size: 0;
  }

  .sh {
    display: flex;
    align-items: center;
    gap: 10px;
    min-inline-size: 0;
  }

  .sn {
    min-inline-size: 0;
    font: var(--fw-semi) var(--fs-row) / 20px var(--font-ui);
    color: var(--ink);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* THE STATE WORD AND THE TIME KEEP THEIR WIDTH; the name is what gives way. */
  .sh > :global(*) {
    flex: none;
  }

  .sh > .sn {
    flex: 0 1 auto;
  }

  .sh .when {
    margin-inline-start: auto;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .mdl {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .mdl2 {
    display: none;
  }

  .snow {
    display: flex;
    gap: 8px;
    align-items: baseline;
    font-size: var(--fs-body);
    line-height: 1.45;
    color: var(--ink);
  }

  .snow .sdot {
    position: relative;
    inset-block-start: -1px;
  }

  .sask {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 1;
    line-clamp: 1;
    overflow: hidden;
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  .ssize {
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .sx {
    padding-block: 0 12px;
    padding-inline: 60px 12px;
  }

  .act {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }

  .act .quiet {
    flex: 1 1 220px;
  }

  /* MARKED CHECKED: what was done, and its Undo at the end of the line */
  .done-line {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px;
    border-radius: var(--r-field);
    background: var(--good-tint);
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-2);
  }

  .done-line > :global(.icon) {
    flex: none;
    color: var(--good);
  }

  .undo {
    margin-inline-start: auto;
    flex: none;
    border: 0;
    background: none;
    padding: 2px 4px;
    color: var(--link);
    font: var(--fw-semi) var(--fs-ctl) / 1 var(--font-ui);
  }

  .oldb {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 32px;
    padding: 6px 4px;
    border: 0;
    background: none;
    font: var(--fw-semi) var(--fs-ctl) / 18px var(--font-ui);
    color: var(--ink-2);
  }

  .oldb + :global(.atile) {
    margin-block-start: 6px;
  }

  .oldr {
    display: flex;
    flex-direction: column;
    gap: 4px;
    inline-size: 100%;
    padding: 12px;
    border-radius: var(--r-field);
    color: inherit;
    text-decoration: none;
  }

  .oldr .snow {
    font-size: calc(var(--fs-ctl) + 0.5px);
    color: var(--ink-2);
  }

  /* the rail */
  .flow {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .flow > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-inline-size: 0;
  }

  .flow > div:first-child {
    flex: none;
  }

  .flow b {
    font: var(--fw-semi) calc(var(--fs-figure) + 4px) / 30px var(--font-ui);
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
  }

  .flow span {
    font-size: var(--fs-meta);
    line-height: 1.35;
    color: var(--ink-3);
  }

  .flow > :global(.icon) {
    flex: none;
    color: var(--ink-3);
    margin-block-start: 7px;
  }

  .fsub {
    margin: 10px 0 14px;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--ink-2);
  }

  .rls {
    display: flex;
    flex-direction: column;
    margin: -4px -8px;
  }

  .rlmore {
    align-self: flex-start;
    min-block-size: var(--btn-h-sm, var(--ctl-h-sm));
    margin-block-start: 8px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink-2);
    font: inherit;
    font-size: var(--fs-meta);
    cursor: pointer;
  }

  .rlmore:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  @media (hover: hover) and (pointer: fine) {
    .rlmore:hover {
      color: var(--ink);
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }

  .rl {
    display: flex;
    flex-direction: column;
    gap: 2px;
    inline-size: 100%;
    min-block-size: 40px;
    padding: 9px 8px;
    border-radius: var(--r-ctl);
    color: inherit;
    text-decoration: none;
  }

  .rl + .rl {
    border-block-start: 1px solid var(--sep);
  }

  .rlh {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-inline-size: 0;
    font-size: calc(var(--fs-ctl) + 0.5px);
    line-height: 1.4;
  }

  .rlw {
    flex: 1;
    min-inline-size: 0;
  }

  .rlw b {
    font-weight: var(--fw-semi);
  }

  .rlw > :global(.icon) {
    display: inline-block;
    margin: 0 5px;
    vertical-align: -2px;
    color: var(--ink-3);
  }

  .rlh .when {
    flex: none;
  }

  .rlv {
    margin: 0 5px;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .rlt {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-2);
  }

  .rlst {
    overflow: hidden;
    font-size: var(--fs-meta);
    line-height: 1.4;
    color: var(--ink-3);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* UP NEXT IS LEFT OUT WHOLE when no step is waiting, as the page leaves out a panel that drew nothing. */
  .upnext:has(:global([data-seen-none])) {
    display: none;
  }

  .mac {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 10px;
    margin-block-end: 8px;
  }

  .mac b {
    font: var(--fw-semi) var(--fs-body) / 20px var(--font-ui);
  }

  .mac .quiet {
    flex-basis: 100%;
  }

  .more {
    display: inline-block;
    margin-block-start: 6px;
    padding: 4px 0;
    font: var(--fw-medium) var(--fs-ctl) / 20px var(--font-ui);
    color: var(--ink-2);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  .more:hover {
    text-decoration-color: var(--ink-3);
  }

  @media (width < 900px) {
    .board {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }

    .sx {
      padding-inline-start: 12px;
    }

    .sask {
      -webkit-line-clamp: 2;
      line-clamp: 2;
    }

    .to {
      block-size: 40px;
      padding: 0 14px;
    }

    .tolab {
      display: none;
    }

    .oldb,
    .more {
      min-block-size: 40px;
    }

    .cap {
      block-size: 40px;
      padding: 0 14px;
    }

    .undo {
      min-block-size: 40px;
      min-inline-size: 44px;
    }

    .mseg {
      inline-size: 100%;
    }

    .mseg button {
      flex: 1;
      min-inline-size: 0;
      block-size: 36px;
    }

    /* A THUMB'S 44 (13 §7): the chips, the presses on a session, the ways to send and the links under them keep the size
       they are drawn at, and take the rest of 44 round them unseen, as `.tap` does. */
    :is(.to, .cap, .oldb, .more, .undo, .mseg button) {
      position: relative;
    }

    :is(.to, .cap, .oldb, .more, .undo, .mseg button)::before {
      content: '';
      position: absolute;
      inset: min(0px, calc((100% - var(--tap)) / 2));
    }

    /* ONE LINE ON A PHONE: the name gives way before the state word or the time wraps under it. */
    .sh {
      gap: 8px;
    }

    .mdl {
      display: none;
    }

    .mdl2 {
      display: inline;
    }
  }
</style>

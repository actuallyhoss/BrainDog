<!--
  ONE TURN OF A CONVERSATION (the rewrite of 2 Dec): his ask on the spine with its time, the work under it folded to
  one line that opens to its kinds of step and its builders, then the answer's first lines with Show all, and what the
  turn left (screenshots, pages, drafts, a question, a relay). Marks sit where they happened: a handover before the
  ask, a summary of the context after the work.

  AT ASKS ONLY a turn is the ask and one line of how it ended, which opens that one turn; at Everything every turn
  is open with every answer whole. His word moves each turn's fold on its own.
-->
<script lang="ts">
  import { apiBase } from '$lib/at.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import AgentMark from '../ui/AgentMark.svelte';
  import Icon from '../ui/Icon.svelte';
  import CardView from './CardView.svelte';
  import Prose from './Prose.svelte';
  import TrackLine from './TrackLine.svelte';
  import { clock, dur, hm, minsBetween, pl, type Track, trackOf } from './board.ts';
  import type { Asking, Session, Turn } from './convo-shape.ts';
  import { STRAIGHT, builderMeta, isLive, outcomeOf, stepRows, stepsFoot, workLine, type Level } from './talk.ts';

  let {
    turn,
    of,
    session,
    last,
    level,
    now,
    model,
    owner,
    asking,
    track = null,
    onzoom,
    onanswered,
  }: {
    turn: Turn;
    /** How many turns the conversation has, this one's number (`turn.n`) among them. */
    of: number;
    session: Session;
    last: boolean;
    level: Level;
    now: number;
    model: string | null;
    owner: boolean;
    asking: Asking | null;
    /** Where his message is, when he sent it from BrainDog in this tab and it is not answered yet. */
    track?: { track: Track; queued: boolean; busy: boolean; host: string | null } | null;
    onzoom: (shot: { sha: string; caption: string }) => void;
    onanswered?: (() => void) | undefined;
  } = $props();

  /* THE RECORD'S ZONE, so a time and a day break are the record's, as "today" is. */
  const zone = $derived.by(() => {
    void now;
    return recordZone();
  });

  const words = {
    you: 'You',
    of: (n: number, all: number) => `${n.toLocaleString('en-US')} of ${all.toLocaleString('en-US')}`,
    session: (name: string) => `${name} session`,
    stillWorking: (when: string) => (when ? `${when}, still working` : 'Still working'),
    waitsOnYou: (when: string) => (when ? `${when}, waiting on your answer` : 'Waiting on your answer'),
    fold: 'Fold this ask',
    failedB: 'did not finish',
    working: 'working, ',
    summarised: (when: string) => `Context summarised here, ${when}.`,
    kept: 'The session kept a summary; everything said before it is still here.',
    builders: 'Builders',
    picture: 'A picture you sent',
    pictures: (n: number) => `${pl(n, 'picture')} sent with it, not kept here`,
    before: 'Already at work before your first ask here.',
    session0: 'The session',
    more: (n: number) => `and ${n.toLocaleString('en-US')} more`,
  } as const;

  /* HIS WORD ON THIS TURN, over the level's: open or folded, whole or the first lines. `null` follows the level. */
  let one = $state(false);
  let foldOver = $state<boolean | null>(null);
  let allOver = $state<boolean | null>(null);

  const live = $derived(isLive(turn, session, last));
  const asksOnly = $derived(level === 'asks' && !one);
  const open = $derived(foldOver ?? level === 'all');
  const all = $derived(allOver ?? level === 'all');
  const work = $derived(workLine(turn, live));
  const rows = $derived(stepRows(turn.work?.groups ?? []));
  const foot = $derived(stepsFoot(turn, model));
  const handovers = $derived(turn.markers.filter((m) => m.kind === 'handover'));
  const gaps = $derived(turn.markers.filter((m) => m.kind === 'gap'));
  const compacts = $derived(turn.markers.filter((m) => m.kind === 'compact'));
  /* A MODEL CHANGED, A TURN STOPPED ON AN ERROR, THE SESSION ENDED: said after the work, where they happened. */
  const afters = $derived(turn.markers.filter((m) => m.kind === 'model' || m.kind === 'error' || m.kind === 'end'));
  const askAt = $derived(turn.ask?.at ?? turn.at);
  const unseen = $derived(turn.ask ? turn.ask.pictures - turn.ask.images.length : 0);
  /* A BUILDER IS AT WORK while the record says it is running, or, where it says no state, while the turn is and it has not reported. */
  const running = (b: { state: string | null; report: string | null }): boolean => (b.state !== null ? b.state === 'running' : live && b.report === null);
  const at = (iso: string | null): string => clock(iso, now, zone);
  const shown = $derived(track ? trackOf(track.track, { now, zone, fresh: false, busy: track.busy, queued: track.queued, host: track.host }) : null);
</script>

<section class="turn" id="ask-{turn.n}" data-turn={turn.n} data-live={live ? '' : undefined} aria-label="{turn.ask ? words.you : words.session0}, {at(askAt)}">
  {#if !asksOnly}
    {#each gaps as m, i (i)}<p class="mk"><span>{m.text}</span></p>{/each}
    {#each handovers as m, i (i)}<p class="mk rel"><Icon name="messages-square" /><span><b>{m.text}</b>{#if m.at}{' '}<span class="mkst">{at(m.at)}</span>{/if}</span></p>{/each}
  {/if}

  <div class="ask" data-none={turn.ask ? undefined : ''}>
    <span class="time"><b>{hm(askAt, zone)}</b></span>
    <i class="dot" aria-hidden="true"></i>
    {#if turn.ask}
      <div class="askh"><span class="you">{words.you}</span><span class="when">{at(turn.ask.at)}</span><span class="no">{words.of(turn.n, of)}</span></div>
      <p class="q" dir="auto">{turn.ask.text}</p>
    {:else}
      <div class="askh"><span class="you">{words.session0}</span><span class="when">{at(turn.at)}</span></div>
      <p class="q q0">{words.before}</p>
    {/if}
    {#each turn.more as m, i (i)}
      <p class="q" dir="auto">{#if hm(m.at, zone) !== hm(i === 0 ? askAt : turn.more[i - 1]!.at, zone)}<span class="qat">{hm(m.at, zone)}</span>{/if}{m.text}</p>
    {/each}
    {#if turn.ask && turn.ask.images.length > 0}
      <div class="pics">
        {#each turn.ask.images as p (p.sha)}
          <button type="button" class="pic" aria-label={words.picture} onclick={() => onzoom({ sha: p.sha, caption: '' })}><img src="{apiBase()}/api/files/{p.sha}" alt="" loading="lazy" decoding="async" /></button>
        {/each}
      </div>
    {/if}
    {#if unseen > 0}<p class="unseen"><Icon name="image" />{words.pictures(unseen)}</p>{/if}
    {#if shown}<TrackLine steps={shown.steps} note={shown.note} />{/if}
  </div>

  {#if asksOnly}
    <button type="button" class="out" aria-expanded="false" onclick={() => (one = true)}>
      <span dir="auto">{outcomeOf(turn)}</span>
      <span class="outm">{live ? words.working : ''}{dur(turn.work?.mins ?? minsBetween(turn.at, now))}{#if turn.work}{' · '}{pl(turn.work.steps, 'step')}{/if}<Icon name="chevron-down" /></span>
    </button>
  {:else}
    {#if work}
      <button type="button" class="work" aria-expanded={open} onclick={() => (foldOver = !open)}>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} />
        {#if live}<span class="sdot" aria-hidden="true"></span>{/if}
        <span>{work.said}{#if work.failed}{' · '}<span class="bad">{work.failed}</span>{/if}</span>
      </button>
    {:else}
      <p class="work work0">{STRAIGHT}</p>
    {/if}

    {#if open && turn.work && (turn.work.steps > 0 || live)}
      <div class="steps">
        {#each rows as r (r.key)}
          <!-- THE NAMES SAY WHAT THE TAIL WOULD ("of the code"), so a row says one or the other; the builders' row names
               nobody, since each builder is drawn under it. -->
          {@const names = r.builders && turn.work.builders.length > 0 ? [] : r.items}
          <div class="g">
            <span class="gk"><Icon name={r.icon} />{r.label}</span>
            <div class="gv">
              <b>{r.count}</b>{#if r.tail && names.length === 0}{' '}{r.tail}{/if}{#if r.failed}{' · '}<span class="bad">{r.failed}</span>{/if}
              {#if names.length > 0 && r.list}
                <ul class="ran">{#each names as item, i (i)}<li dir="auto">{item}</li>{/each}</ul>
                {#if r.more > 0}<span class="and">{words.more(r.more)}</span>{/if}
              {:else if names.length > 0}
                <span class="names" dir="auto">{names.join(', ')}{#if r.more > 0}{' '}<span class="and">{words.more(r.more)}</span>{/if}</span>
              {/if}
              {#if r.builders}
                {#each turn.work.builders as b, i (i)}
                  <div class="b">
                    <div class="bh">{#if running(b)}<span class="sdot" aria-hidden="true"></span>{/if}<b>{b.name}</b><span>{builderMeta(b, at, running(b))}</span>{#if b.state === 'failed'}<span class="bad">{words.failedB}</span>{/if}</div>
                    {#if b.report}<div class="br" dir="auto">{b.report}</div>{/if}
                  </div>
                {/each}
              {/if}
            </div>
          </div>
        {/each}
        {#if turn.work.builders.length > 0 && !rows.some((r) => r.builders)}
          <div class="g">
            <span class="gk"><Icon name="split" />{words.builders}</span>
            <div class="gv">
              <b>{pl(turn.work.builders.length, 'builder')}</b>
              {#each turn.work.builders as b, i (i)}
                <div class="b">
                  <div class="bh">{#if running(b)}<span class="sdot" aria-hidden="true"></span>{/if}<b>{b.name}</b><span>{builderMeta(b, at, running(b))}</span>{#if b.state === 'failed'}<span class="bad">{words.failedB}</span>{/if}</div>
                  {#if b.report}<div class="br" dir="auto">{b.report}</div>{/if}
                </div>
              {/each}
            </div>
          </div>
        {/if}
        <div class="sfoot">{foot.said}{#if foot.failed}{' · '}<span class="bad">{foot.failed}</span>{/if}</div>
      </div>
    {/if}

    {#each compacts as m, i (i)}<p class="mk"><i class="dia" aria-hidden="true"></i><span><b>{words.summarised(hm(m.at, zone))}</b> {m.text || words.kept}</span></p>{/each}
    {#each afters as m, i (i)}<p class="mk" data-tone={m.kind === 'error' ? 'bad' : undefined}><Icon name={m.kind === 'error' ? 'alert' : m.kind === 'end' ? 'stop' : 'cpu'} /><span>{m.text}{#if m.at}{' '}<span class="mkst">{at(m.at)}</span>{/if}</span></p>{/each}

    {#if turn.answer}
      <div class="ans">
        <div class="ansh"><AgentMark kind="claude" size="s" /><span class="who">{words.session(session.name)}</span><span class="when">{at(turn.answer.at)}</span></div>
        <Prose text={turn.answer.text} bind:all={() => all, (v) => (allOver = v)} />
        <CardView cards={turn.cards} {now} {session} {asking} {owner} {onzoom} {onanswered} />
      </div>
    {:else if live || (last && session.asking)}
      <div class="ans">
        <div class="ansh"><AgentMark kind="claude" size="s" /><span class="who">{words.session(session.name)}</span><span class="when">{live ? words.stillWorking(at(session.lastAt)) : words.waitsOnYou(at(session.lastAt))}</span></div>
        {#if session.now}<div class="prose-now" dir="auto">{session.now}</div>{/if}
        <CardView cards={turn.cards} {now} {session} {asking} {owner} {onzoom} {onanswered} />
        {#if last && session.asking && owner && !turn.cards.some((c) => c.kind === 'asks')}
          <CardView cards={[{ kind: 'asks', id: session.asking.id, q: session.asking.q }]} {now} {session} {asking} {owner} {onzoom} {onanswered} />
        {/if}
      </div>
    {:else if turn.cards.length > 0}
      <CardView cards={turn.cards} {now} {session} {asking} {owner} {onzoom} {onanswered} />
    {/if}

    {#if level === 'asks'}<button type="button" class="more" onclick={() => (one = false)}>{words.fold}</button>{/if}
  {/if}
</section>

<style>
  .turn {
    padding-block-end: 26px;
    scroll-margin-block-start: 12px;
  }

  .ask {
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
    background: var(--ink);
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

  /* ON A LAPTOP THE ASK'S TIME IS ON THE SPINE; on a phone, with no spine, it is beside "You". */
  .askh .when {
    display: none;
  }

  .no {
    margin-inline-start: auto;
    font-variant-numeric: tabular-nums;
  }

  .q {
    margin: 0 0 6px;
    font: var(--fw-medium) calc(var(--fs-row) + 1px) / 24px var(--font-ui);
    color: var(--ink);
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  .qat {
    margin-inline-end: 8px;
    font: var(--fw-regular) var(--fs-meta) / 24px var(--font-ui);
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .pics {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 4px 0 8px;
  }

  .pic {
    padding: 0;
    border: 0;
    background: none;
  }

  .pic img {
    display: block;
    inline-size: 96px;
    block-size: 64px;
    object-fit: cover;
    border-radius: var(--r-ctl);
    background: var(--soft-fill);
    outline: 1px solid var(--sep);
  }

  .out {
    display: flex;
    gap: 14px;
    align-items: baseline;
    inline-size: calc(100% + 16px);
    min-block-size: 32px;
    margin: 0 -8px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--r-ctl);
    background: transparent;
    text-align: start;
    font-size: var(--fs-body);
    line-height: 1.45;
    color: var(--ink-2);
  }

  .out > span:first-child {
    flex: 1;
    min-inline-size: 0;
  }

  .out:hover,
  button.work:hover {
    background: var(--row-wash);
  }

  .outm {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: var(--fs-meta);
    color: var(--ink-3);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .work {
    display: flex;
    align-items: center;
    gap: 8px;
    inline-size: calc(100% + 16px);
    margin: 0 -8px 6px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--r-ctl);
    background: transparent;
    text-align: start;
    font: var(--fw-medium) var(--fs-ctl) / 20px var(--font-ui);
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  button.work:hover {
    color: var(--ink-2);
  }

  .work > :global(.icon) {
    flex: none;
  }

  .work0 {
    inline-size: auto;
    margin: 0 0 6px;
    padding: 6px 0;
    font-weight: var(--fw-regular);
  }

  .bad {
    color: var(--red);
  }

  .sdot {
    display: inline-block;
    flex: none;
    inline-size: 8px;
    block-size: 8px;
    position: relative;
    border-radius: var(--r-pill);
    background: var(--info);
  }

  .sdot::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--info);
    animation: beat 1.6s ease-out infinite;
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
    .sdot::after {
      animation: none;
      opacity: 0;
    }
  }

  .steps {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0 0 12px;
    padding: 12px 14px;
    border-radius: var(--r-field);
    background: var(--tile-2);
    border: 1px solid var(--sep);
  }

  .g {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr);
    gap: 10px;
    font-size: var(--fs-ctl);
    line-height: 1.5;
  }

  .gk {
    display: flex;
    align-items: center;
    gap: 6px;
    block-size: 20px;
    font-weight: var(--fw-medium);
    color: var(--ink-3);
  }

  .gv {
    min-inline-size: 0;
    color: var(--ink-2);
  }

  .gv > b {
    font-weight: var(--fw-semi);
    color: var(--ink);
  }

  .b {
    margin-block-start: 8px;
    padding-block-start: 8px;
    border-block-start: 1px solid var(--sep);
  }

  .bh {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 10px;
  }

  .bh .sdot {
    align-self: center;
  }

  .bh b {
    font-weight: var(--fw-semi);
    color: var(--ink);
  }

  .bh span:not(.sdot) {
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .br {
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  .sfoot {
    padding-block-start: 8px;
    border-block-start: 1px solid var(--sep);
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .mk {
    position: relative;
    display: flex;
    gap: 8px;
    align-items: flex-start;
    margin: 4px 0 10px;
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--ink-3);
  }

  .mk b {
    font-weight: var(--fw-semi);
    color: var(--ink-2);
  }

  .mk.rel {
    padding: 10px 12px;
    border-radius: var(--r-field);
    background: color-mix(in srgb, var(--info) 7%, transparent);
    color: var(--ink-2);
  }

  .mk.rel > :global(.icon) {
    flex: none;
    margin-block-start: 2px;
    color: var(--info);
  }

  .mk > span {
    flex: 1;
    min-inline-size: 0;
  }

  .mkst {
    color: var(--ink-3);
  }

  .dia {
    position: absolute;
    inset-inline-start: -22.5px;
    inset-block-start: 5px;
    inline-size: 9px;
    block-size: 9px;
    transform: rotate(45deg);
    border: 1.5px solid var(--warn);
    background: var(--tile);
    outline: 3px solid var(--tile);
  }

  .ans {
    margin-block-start: 2px;
  }

  .ansh {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-block-end: 4px;
    font-size: var(--fs-meta);
    line-height: 20px;
    color: var(--ink-3);
  }

  .ansh .who {
    font-weight: var(--fw-semi);
    color: var(--ink-2);
  }

  .prose-now {
    margin: 0 0 8px;
    font-size: calc(var(--fs-body) + 0.5px);
    line-height: 1.62;
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .more {
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-ctl) / 20px var(--font-ui);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  @media (width < 900px) {
    .time {
      display: none;
    }

    .askh .when {
      display: inline;
    }

    .dot {
      inset-inline-start: -21px;
    }

    .dia {
      inset-inline-start: -20.5px;
    }

    .q {
      line-height: 23px;
    }

    .g {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }

    .out,
    .work,
    .more {
      min-block-size: 40px;
    }

    .out {
      flex-direction: column;
      gap: 2px;
      align-items: flex-start;
    }
  }
</style>

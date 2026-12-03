<!--
  ABOUT ONE SESSION (the conversation of 2 Dec): beside the conversation on a laptop, a bottom sheet on a phone. What it
  is doing now and where, the question it waits on, its plan, what it changed, the pages it made, the tasks it holds,
  its builders, what passed between it and other sessions, and its size in plain numbers. Then his hand on it: pause,
  resume or stop it, what it changed with Undo this run on the run's own page, and Forget this conversation.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { apiBase, at } from '$lib/at.ts';
  import { forgetConversation } from '$lib/record/conversation-live.ts';
  import { control, told } from '$lib/record/instruct.ts';
  import { rowHref } from '$lib/record/row-href.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import Icon from '../ui/Icon.svelte';
  import type { IconName } from '../ui/icons.ts';
  import AgentMark from '../ui/AgentMark.svelte';
  import AskCard from './AskCard.svelte';
  import StateWord from './StateWord.svelte';
  import { clock, dur, minsBetween, num, pl, relayLine, toneOf, wordOf } from './board.ts';
  import { hostName, type Conversation } from './convo-shape.ts';
  import { sizeRows } from './talk.ts';

  let {
    convo,
    now,
    owner,
    model,
    home,
    onturn,
    onchanged,
    asks = 'open',
  }: {
    convo: Conversation;
    now: number;
    owner: boolean;
    model: string | null;
    /** The Agents board, where a forgotten conversation goes back to. */
    home: string;
    /** Go to the turn a builder was started under. */
    onturn: (n: number) => void;
    /**
     * Its question whole (`open`), or one line that opens to its answers (`folded`): beside the conversation, whose last
     * turn draws it whole, the sheet says it once more only as a line.
     */
    asks?: 'open' | 'folded';
    /** Read the conversation again: a question answered, the run paused or stopped. */
    onchanged: () => void;
  } = $props();

  /* THE RECORD'S ZONE, so a time and a day break are the record's, as "today" is. */
  const zone = $derived.by(() => {
    void now;
    return recordZone();
  });

  const words = {
    now: 'Now',
    inFor: (mins: number) => `${dur(mins)} in`,
    last: (when: string) => `last ${when}`,
    waits: 'Waits on you',
    plan: 'Plan',
    changed: 'Changed',
    pages: 'Pages it made',
    version: (n: number) => `version ${num(n)}`,
    tasks: 'Tasks it holds',
    builders: 'Builders',
    showAll: (n: number) => `Show all ${num(n)}`,
    fewer: 'Show fewer',
    relay: 'Relay',
    from: (name: string) => `From ${name}`,
    to: (name: string) => `To ${name}`,
    size: 'Size',
    run: 'This run',
    pause: 'Pause',
    resume: 'Resume',
    stop: 'Stop',
    stopSure: 'Stop it? It stops at its next step and does not start again.',
    stopYes: 'Stop it',
    keep: 'Keep it going',
    held: 'Sent. It hears this at its next step.',
    undo: 'What it changed, and Undo this run',
    forget: 'Forget this conversation',
    forgetSure: 'Forget what BrainDog kept of this conversation? Its messages, answers and steps go; the run and what it changed stay.',
    forgetYes: 'Forget it',
    cancel: 'Cancel',
  } as const;

  const s = $derived(convo.session);
  let askOpen = $state(false);
  const sheet = $derived(convo.sheet);
  const busy = $derived(s.state === 'working');
  const ended = $derived(s.state === 'ended');
  const paused = $derived(s.state === 'stopped' && /^paused/iu.test(s.word));
  const stopped = $derived(s.state === 'stopped' && !paused);
  const at_ = (iso: string | null): string => clock(iso, now, zone);
  const size = $derived(sizeRows(s, convo.turns, model, (iso) => clock(iso, now, zone)));
  const runPage = $derived(rowHref(`session#${s.run.slice(1)}`) ?? `/r/session/${s.run.slice(1)}`);
  const where = $derived([hostName(s.where.host), s.where.cwd ? s.where.cwd.split(/[\\/]/u).filter(Boolean).pop() : null].filter((x): x is string => !!x).join(' · '));

  /* WHICH BUILDERS ARE NAMED: the four with the most steps, or all once he asks. */
  let allBuilders = $state(false);
  const builders = $derived([...sheet.builders].sort((a, b) => (b.steps ?? 0) - (a.steps ?? 0)));
  /* BETWEEN SESSIONS: what he told this one is on the conversation itself. */
  const relay = $derived(sheet.relay.filter((r) => r.from.run !== null));
  const shownBuilders = $derived(allBuilders ? builders : builders.slice(0, 4));
  const turnOf = (name: string): number | null => convo.turns.find((t) => t.work?.builders.some((b) => b.name === name))?.n ?? null;

  let sure = $state<'stop' | 'forget' | null>(null);
  let doing = $state(false);
  let said = $state<string | null>(null);

  async function hold(kind: 'stop' | 'pause' | 'resume'): Promise<void> {
    if (doing) return;
    doing = true;
    said = null;
    try {
      const out = await control(apiBase()).hold(s.run, kind, '');
      said = out.ok ? words.held : out.fix;
      if (out.ok) {
        sure = null;
        told.say();
        onchanged();
      }
    } finally {
      doing = false;
    }
  }

  async function forget(): Promise<void> {
    if (doing) return;
    doing = true;
    said = null;
    try {
      const fix = await forgetConversation(apiBase(), s.run);
      if (fix === null) await goto(at(home));
      else said = fix;
      sure = null;
    } finally {
      doing = false;
    }
  }
</script>

{#snippet head(icon: IconName, title: string, n?: number)}
  <div class="sech"><Icon name={icon} /><span>{title}</span>{#if n !== undefined}<span class="n">{num(n)}</span>{/if}</div>
{/snippet}

<section class="sec">
  {@render head('activity', words.now)}
  <div class="sn1"><StateWord tone={toneOf(s)} word={wordOf(s)} /><span class="when">{busy && s.lastAsk ? words.inFor(minsBetween(s.lastAsk.at, now)) : s.lastAt ? words.last(at_(s.lastAt)) : ''}</span></div>
  {#if sheet.now || s.now}<p class="p" dir="auto">{sheet.now || s.now}</p>{/if}
  {#if where || model}
    <p class="quiet where">{#if where}<span class="wp"><Icon name="laptop" /><span>{where}</span></span>{/if}{#if model}<span class="wp"><AgentMark kind="claude" size="s" /><span>{model}</span></span>{/if}</p>
  {/if}
</section>

{#if s.asking && owner}
  <section class="sec">
    {@render head('ask', words.waits, Math.max(1, sheet.waits))}
    {#if asks === 'open'}
      <AskCard asking={s.asking} session={s} onanswered={onchanged} />
    {:else}
      <button type="button" class="wq" aria-expanded={askOpen} onclick={() => (askOpen = !askOpen)}><span dir="auto">{s.asking.q}</span><Icon name={askOpen ? 'chevron-up' : 'chevron-down'} size="s" /></button>
      {#if askOpen}<div class="wb"><AskCard asking={s.asking} session={s} bare onanswered={onchanged} /></div>{/if}
    {/if}
  </section>
{/if}

{#if sheet.plan.length > 0}
  <section class="sec">
    {@render head('list-todo', words.plan)}
    <ul class="plan">
      {#each sheet.plan as p, i (i)}
        {@const doingNow = !p.done && sheet.plan.findIndex((x) => !x.done) === i && busy}
        <li data-state={p.done ? 'done' : doingNow ? 'doing' : 'todo'}><i aria-hidden="true">{#if p.done}<Icon name="check" size="s" />{/if}</i><span dir="auto">{p.text}</span></li>
      {/each}
    </ul>
  </section>
{/if}

{#if sheet.changed.length > 0}
  <section class="sec">
    {@render head('edit', words.changed, sheet.changed.length)}
    {#each sheet.changed as c, i (i)}<div class="ch" dir="auto">{c}</div>{/each}
  </section>
{/if}

{#if sheet.pages.length > 0}
  <section class="sec">
    {@render head('doc', words.pages, sheet.pages.length)}
    {#each sheet.pages as p, i (i)}
      {@const meta = [p.kind, p.version !== null ? words.version(p.version) : ''].filter(Boolean).join(' · ')}
      {#if p.slug}
        <a class="lrow" href={at(`/p/${encodeURIComponent(p.slug)}`)}><span><b>{p.title}</b><span class="quiet">{meta}</span></span><Icon name="chevron" /></a>
      {:else}
        <div class="lrow"><span><b>{p.title}</b><span class="quiet">{meta}</span></span></div>
      {/if}
    {/each}
  </section>
{/if}

{#if sheet.tasks.length > 0}
  <section class="sec">
    {@render head('task', words.tasks, sheet.tasks.length)}
    {#each sheet.tasks as t (t.id)}
      {@const href = rowHref(t.id)}
      {#if href}
        <a class="lrow" href={at(href)}><span><b>{t.title}</b>{#if t.state}<span class="quiet">{t.state}</span>{/if}</span><Icon name="chevron" /></a>
      {:else}
        <div class="lrow"><span><b>{t.title}</b>{#if t.state}<span class="quiet">{t.state}</span>{/if}</span></div>
      {/if}
    {/each}
  </section>
{/if}

{#if builders.length > 0}
  <section class="sec">
    {@render head('split', words.builders, s.builders ?? builders.length)}
    {#each shownBuilders as b, i (i)}
      {@const n = turnOf(b.name)}
      <button type="button" class="lrow" disabled={n === null} onclick={() => n !== null && onturn(n)}>
        <span><b>{b.name}</b><span class="quiet">{[b.steps !== null ? pl(b.steps, 'step') : '', b.mins !== null ? dur(b.mins) : '', b.state].filter(Boolean).join(' · ')}</span></span>
        {#if n !== null}<Icon name="chevron" />{/if}
      </button>
    {/each}
    {#if builders.length > 4}<button type="button" class="more" onclick={() => (allBuilders = !allBuilders)}>{allBuilders ? words.fewer : words.showAll(builders.length)}</button>{/if}
  </section>
{/if}

{#if relay.length > 0}
  <section class="sec">
    {@render head('messages-square', words.relay, relay.length)}
    {#each relay as r (r.id)}
      {@const other = r.from.run === s.run ? r.to : r.from}
      {@const label = r.from.run === s.run ? words.to(r.to?.name ?? '') : words.from(r.from.name)}
      {#if other?.run}
        <a class="lrow" href={at(`/agents/${other.run}`)}><span><b>{label}</b><span class="quiet">{at_(r.at)}{r.text ? ` · ${r.text}` : ''}</span><span class="quiet">{relayLine(r, now, zone).status}</span></span><Icon name="chevron" /></a>
      {/if}
    {/each}
  </section>
{/if}

{#if size.length > 0}
  <section class="sec">
    {@render head('chart-column', words.size)}
    {#each size as [k, v] (k)}<div class="fl"><span class="k">{k}</span><span>{v}</span></div>{/each}
  </section>
{/if}

{#if owner}
  <section class="sec">
    {@render head('session', words.run)}
    {#if !ended}
      <div class="acts">
        {#if paused}
          <button type="button" class="cap" disabled={doing} onclick={() => void hold('resume')}><Icon name="play" />{words.resume}</button>
        {:else if !stopped}
          <button type="button" class="cap" disabled={doing} onclick={() => void hold('pause')}><Icon name="circle-pause" />{words.pause}</button>
        {/if}
        {#if !stopped}<button type="button" class="cap" disabled={doing} aria-expanded={sure === 'stop'} onclick={() => (sure = sure === 'stop' ? null : 'stop')}><Icon name="circle-stop" />{words.stop}</button>{/if}
      </div>
      {#if sure === 'stop'}
        <div class="sure" role="group" aria-label={words.stop}>
          <p>{words.stopSure}</p>
          <div class="acts"><button type="button" class="cap" data-weight="primary" disabled={doing} onclick={() => void hold('stop')}>{words.stopYes}</button><button type="button" class="cap" onclick={() => (sure = null)}>{words.keep}</button></div>
        </div>
      {/if}
    {/if}
    <a class="lrow" href={at(runPage)}><span><b>{words.undo}</b></span><Icon name="chevron" /></a>
    {#if !convo.thin}
      <button type="button" class="lrow" aria-expanded={sure === 'forget'} onclick={() => (sure = sure === 'forget' ? null : 'forget')}><span><b>{words.forget}</b></span><Icon name="trash" /></button>
      {#if sure === 'forget'}
        <div class="sure" role="group" aria-label={words.forget}>
          <p>{words.forgetSure}</p>
          <div class="acts"><button type="button" class="cap" data-weight="primary" disabled={doing} onclick={() => void forget()}>{words.forgetYes}</button><button type="button" class="cap" onclick={() => (sure = null)}>{words.cancel}</button></div>
        </div>
      {/if}
    {/if}
    {#if said}<p class="quiet said" role="status">{said}</p>{/if}
  </section>
{/if}

<style>
  .sec {
    min-inline-size: 0;
    padding: 14px 0;
    border-block-start: 1px solid var(--sep);
  }

  .sec:first-child {
    border-block-start: 0;
  }

  .sech {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-block-end: 8px;
    font: var(--fw-semi) var(--fs-ctl) / 18px var(--font-ui);
    color: var(--ink-2);
  }

  .sech > :global(.icon) {
    color: var(--ink-3);
  }

  .n {
    color: var(--ink-3);
    font-weight: var(--fw-medium);
  }

  .quiet {
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .when {
    margin-inline-start: auto;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  /* HIS QUESTION AS ONE ROW, opening to what a yes does and the answers. */
  .wq {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    inline-size: calc(100% + 16px);
    margin: 0 -8px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--r-ctl);
    background: transparent;
    color: var(--ink);
    font: var(--fw-medium) var(--fs-body) / 1.4 var(--font-ui);
    text-align: start;
  }

  .wq:hover {
    background: var(--soft-fill);
  }

  .wq > :global(.icon) {
    flex: none;
    margin-block-start: 3px;
    color: var(--ink-3);
  }

  .wb {
    padding-block: 4px 2px;
  }

  .sn1 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-block-end: 4px;
  }

  .p {
    margin: 0 0 8px;
    font-size: calc(var(--fs-ctl) + 0.5px);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  /* A MACHINE'S LONG NAME WRAPS BESIDE ITS ICON, never leaving the icon alone on a line. */
  .where {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 4px 10px;
    margin: 6px 0 0;
  }

  .wp {
    display: inline-flex;
    align-items: flex-start;
    gap: 6px;
    min-inline-size: 0;
  }

  .wp > :global(.icon),
  .wp > :global(svg) {
    flex: none;
    margin-block-start: 2px;
  }

  .plan {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .plan li {
    display: flex;
    gap: 9px;
    align-items: flex-start;
    font-size: calc(var(--fs-ctl) + 0.5px);
    line-height: 1.4;
  }

  .plan i {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 16px;
    block-size: 16px;
    margin-block-start: 1.5px;
    border: 1.5px solid var(--rule-strong);
    border-radius: var(--r-pill);
    color: var(--tile);
  }

  .plan [data-state='done'] i {
    border-color: var(--good);
    background: var(--good);
  }

  .plan [data-state='done'] > span {
    color: var(--ink-2);
  }

  .plan [data-state='doing'] i {
    border-color: var(--info);
  }

  .plan [data-state='doing'] i::after {
    content: '';
    inline-size: 6px;
    block-size: 6px;
    border-radius: var(--r-pill);
    background: var(--info);
  }

  .ch {
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  .ch + .ch {
    margin-block-start: 6px;
  }

  .lrow {
    display: flex;
    align-items: center;
    gap: 8px;
    inline-size: calc(100% + 16px);
    min-block-size: 40px;
    margin: 0 -8px;
    padding: 6px 8px;
    border: 0;
    border-radius: var(--r-ctl);
    background: transparent;
    color: inherit;
    text-align: start;
    text-decoration: none;
  }

  a.lrow:hover,
  button.lrow:not(:disabled):hover {
    background: var(--row-wash);
  }

  .lrow > span {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    min-inline-size: 0;
  }

  .lrow b {
    font-size: calc(var(--fs-ctl) + 0.5px);
    font-weight: var(--fw-medium);
    line-height: 1.35;
  }

  .lrow > :global(.icon) {
    flex: none;
    color: var(--ink-3);
  }

  .more {
    margin-block-start: 4px;
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-ctl) / 20px var(--font-ui);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  .fl {
    display: grid;
    grid-template-columns: 118px minmax(0, 1fr);
    gap: 8px;
    padding: 6px 0;
    border-block-end: 1px solid var(--sep);
    font-size: var(--fs-ctl);
  }

  .fl:last-child {
    border-block-end: 0;
  }

  .fl .k {
    padding-block-start: 1px;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-block-end: 6px;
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

  .sure {
    margin: 4px 0 8px;
    padding: 12px;
    border-radius: var(--r-field);
    background: var(--tile-2);
    border: 1px solid var(--sep);
  }

  .sure p {
    margin: 0 0 10px;
    font-size: var(--fs-ctl);
    line-height: 1.45;
    color: var(--ink-2);
  }

  .sure .acts {
    margin: 0;
  }

  .said {
    margin: 8px 0 0;
  }

  @media (width < 900px) {
    .cap {
      block-size: 40px;
      padding: 0 14px;
    }

    .more {
      min-block-size: 40px;
    }
  }
</style>

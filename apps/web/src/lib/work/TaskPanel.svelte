<!--
  One task, opened beside Work (`Panel.svelte`: docked from 1,280, a sheet below), said by whose move it is.

  YOURS: the tick and the whole title at 17/600 (a paragraph cut, and said whole under it), its note, then Project, When, Whose
  move and Came from, then Tomorrow, Monday, Hand to an agent and Drop.
  SOMEBODY ELSE'S: "Nothing for you to do", and when it comes back; Next, and whose move with since when; then Draft a
  nudge, Look again Monday and Drop. A nudge is drafted here for the reader to send: nothing is sent from this panel.
  AN AGENT'S: the session that has it and that it closes with its proof, or that none is open on its project; State,
  and whose move as a link to the session; then Open the conversation or Start a session, and Drop.
  ONE THAT NEEDS THE READER: the ask itself, answered in place (`AskRow`).

  EVERY CHANGE IS THE ROW'S OWN UPDATE, handed back to Work (`onwrite`), which draws it at once and says it with its Undo.
-->
<script lang="ts">
  import { at as inApp } from '$lib/at.ts';
  import type { Identity } from '$lib/record/api.ts';
  import type { Entry, Fields } from '$lib/record/schema.ts';
  import Button from '$lib/ui/Button.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import Panel from '$lib/ui/Panel.svelte';
  import type { AskItem } from './ask.ts';
  import AskRow from './AskRow.svelte';
  import { addDays, daySaid, nextMonday, type Shape } from './board.ts';
  import { TASKS } from './list.ts';
  import Proj from './Proj.svelte';
  import type { Section, SessionLine } from './whose.ts';
  import { shortOf, waitSaid, whenSaid } from './view.ts';

  let {
    open,
    task,
    section,
    shape,
    today,
    project = null,
    session = null,
    who = null,
    since = null,
    ask = null,
    sessionHref,
    onclose,
    onwrite,
    ontick,
    onhand,
    onanswered,
  }: {
    open: boolean;
    task: Entry | null;
    section: Section | null;
    shape: Shape;
    today: string;
    project?: { name: string; identity: Identity | null } | null;
    session?: SessionLine | null;
    who?: string | null;
    since?: string | null;
    ask?: AskItem | null;
    sessionHref: (run: string) => string;
    onclose: () => void;
    onwrite: (task: Entry, patch: Fields, said: string) => void;
    ontick: (task: Entry) => void;
    onhand: (task: Entry) => void;
    onanswered: (key: string | null, entry?: Entry) => void;
  } = $props();

  const kind = $derived(section === 'agents' ? 'agent' : section === 'waiting' ? 'other' : section === 'needs' ? 'needs' : 'own');
  const full = $derived(task ? String(task.fields[shape.title] ?? '').trim() : '');
  /** The panel has room for the whole title; only a paragraph is cut, and then said whole under it. */
  const title = $derived(shortOf(full, 160));
  const note = $derived(task && shape.note ? String(task.fields[shape.note] ?? '').trim() : '');
  const due = $derived(task && shape.due ? String(task.fields[shape.due] ?? '').slice(0, 10) : '');
  const cameFrom = $derived(task && shape.cameFrom ? String(task.fields[shape.cameFrom] ?? '').trim() : '');
  const dropped = $derived(shape.done.find((v) => v !== shape.tickTo) ?? null);
  const monday = $derived(nextMonday(today));

  /* A NUDGE DRAFTED HERE, for the reader to send: copied, never sent from this panel. */
  let draft = $state<string | null>(null);
  let copied = $state(false);
  $effect(() => {
    void task?.seq;
    draft = null;
    copied = false;
  });

  function nudge() {
    if (!task) return;
    const name = who ? who.split(/\s+/u)[0] : '';
    draft = `Hi${name ? ` ${name}` : ''}, any news on ${title.short.replace(/[.…]$/u, '')}?`;
  }

  async function copy() {
    if (draft === null) return;
    try {
      await navigator.clipboard.writeText(draft);
      copied = true;
    } catch {
      copied = false;
    }
  }

  /** Put it off to a day: the day it is looked at again where the list says one, else its due day. */
  function putOff(day: string, word: string) {
    if (!task) return;
    const field = shape.lookAgain ?? shape.due;
    if (!field) return;
    onwrite(task, { [field]: day }, `Off your list until ${word}.`);
  }

  function drop() {
    if (!task || !shape.state || !dropped) return;
    onwrite(task, { [shape.state]: dropped }, 'Dropped.');
  }
</script>

<Panel open={open && task !== null} title="Task" over {onclose}>
  {#if task}
    <div class="body" data-kind={kind}>
      <div class="head">
        {#if kind === 'own'}
          <button type="button" class="chk" aria-label="Done" onclick={() => ontick(task)}><Icon name="check" size="s" /></button>
        {/if}
        <h3 class="title">{title.short}</h3>
      </div>

      {#if kind === 'other'}
        <p class="note">Nothing for you to do. It comes back to your list when {who ?? 'they'} answer{who ? 's' : ''}, or on the day you set.</p>
      {:else if kind === 'agent'}
        <p class="note">
          {#if session}The {session.name} has this. It closes with its proof when the session finishes.{:else if project}Marked for an agent, but no session is open on {project.name}.{:else}Marked for an agent, but no session is open.{/if}
        </p>
      {/if}
      {#if title.cut}<p class="note">{full}</p>{/if}
      {#if note && kind !== 'agent'}<p class="note long">{note}</p>{/if}

      {#if kind === 'needs' && ask}
        <div class="ask"><AskRow id={`${TASKS}#${task.seq}`} item={{ ...ask, effect: null }} headless {onanswered} /></div>
      {/if}

      <dl class="fields">
        {#if project}<div class="fl"><dt>Project</dt><dd><Proj name={project.name} identity={project.identity} /></dd></div>{/if}
        {#if kind === 'other'}
          <div class="fl"><dt>Next</dt><dd>{waitSaid(task, shape, today)}</dd></div>
        {:else if kind === 'agent'}
          <div class="fl"><dt>State</dt><dd data-tone={session?.state === 'needs_you' ? 'bad' : undefined}>{session ? session.word : 'Not started'}</dd></div>
        {:else if due}
          <div class="fl"><dt>When</dt><dd data-tone={due < today ? 'bad' : undefined}>{whenSaid(due, today)}</dd></div>
        {/if}
        <div class="fl">
          <dt>Whose move</dt>
          <dd>
            {#if kind === 'other'}{who ?? 'Somebody else'}{#if since}, {since}{/if}
            {:else if kind === 'agent'}{#if session}<a class="lnk" href={inApp(sessionHref(session.run))}>{session.name}</a>{:else}An agent, not started{/if}
            {:else}Yours{/if}
          </dd>
        </div>
        {#if cameFrom}<div class="fl"><dt>Came from</dt><dd>{#if /^https?:\/\//u.test(cameFrom)}<a class="lnk" href={cameFrom} rel="noopener noreferrer" target="_blank">{cameFrom.replace(/^https?:\/\/(www\.)?/u, '')}</a>{:else}{cameFrom}{/if}</dd></div>{/if}
      </dl>

      {#if draft !== null}
        <div class="draft">
          <textarea bind:value={draft} rows="3" aria-label="Your nudge"></textarea>
          <div class="verbs">
            <Button weight="ink" size="sm" onclick={copy}>{copied ? 'Copied' : 'Copy it'}</Button>
            <span class="quiet">Yours to send. Nothing is sent from here.</span>
          </div>
        </div>
      {/if}

      <div class="verbs">
        {#if kind === 'other'}
          {#if draft === null}<Button weight="ink" size="sm" onclick={nudge}>Draft a nudge</Button>{/if}
          {#if shape.lookAgain}<Button size="sm" onclick={() => task && onwrite(task, { [shape.lookAgain!]: monday }, `It comes back ${daySaid(monday)}.`)}><Icon name="clock" size="s" />Look again Monday</Button>{/if}
        {:else if kind === 'agent'}
          {#if session}<Button weight="ink" size="sm" href={sessionHref(session.run)}>Open the conversation</Button>{:else}<Button weight="ink" size="sm" onclick={() => onhand(task)}>Start a session</Button>{/if}
        {:else if kind === 'own'}
          <Button size="sm" onclick={() => putOff(addDays(today, 1), 'tomorrow')}><Icon name="clock" size="s" />Tomorrow</Button>
          <Button size="sm" onclick={() => putOff(monday, 'Monday')}>Monday</Button>
          <Button size="sm" onclick={() => onhand(task)}><Icon name="session" size="s" />Hand to an agent</Button>
        {/if}
        {#if dropped}<Button size="sm" onclick={drop}>Drop</Button>{/if}
      </div>

      <a class="more" href={inApp(`/r/${TASKS}/${task.seq}`)}>All its fields</a>
    </div>
  {/if}
</Panel>

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .head {
    display: flex;
    align-items: flex-start;
    gap: 12px;
  }

  .title {
    margin: 0;
    font-size: var(--fs-head);
    font-weight: 600;
    line-height: 24px;
    letter-spacing: -0.01em;
    overflow-wrap: anywhere;
  }

  .note {
    margin: 0;
    font-size: var(--fs-body);
    line-height: 1.55;
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  .note.long {
    white-space: pre-line;
    max-block-size: 40vh;
    overflow: auto;
  }

  .fields {
    margin: 0;
  }

  .fl {
    display: grid;
    grid-template-columns: 116px minmax(0, 1fr);
    gap: 8px;
    padding-block: 8px;
    border-block-start: 1px solid var(--sep);
    font-size: var(--fs-ctl);
  }

  .fl:first-child {
    border-block-start: 0;
  }

  dt {
    color: var(--ink-3);
  }

  dd {
    margin: 0;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  dd[data-tone='bad'] {
    color: var(--red);
  }

  .verbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .verbs :global(.btn .icon) {
    margin-inline-end: 4px;
  }

  .draft {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .draft textarea {
    inline-size: 100%;
    padding: 10px 12px;
    border: 1px solid var(--rule-strong);
    border-radius: var(--r-field, 10px);
    background: var(--tile);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-body);
    resize: vertical;
  }

  .quiet {
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .lnk,
  .more {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  .more {
    align-self: flex-start;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .chk {
    position: relative;
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 22px;
    block-size: 22px;
    margin-block-start: 1px;
    padding: 0;
    border: 1.75px solid var(--rule-strong);
    border-radius: 50%;
    background: transparent;
    color: transparent;
    cursor: pointer;
  }

  .chk::before {
    content: '';
    position: absolute;
    inset: -11px;
  }

  .chk:hover {
    border-color: var(--ink-3);
    color: var(--ink-3);
  }
</style>

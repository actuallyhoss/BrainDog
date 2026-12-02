<!--
  One task in a Work section, drawn by whose move it is.

  YOURS: a 22px tick, the short title, its project and anything quiet under it, and the day at the end (red once it has
  gone by). On a pointer the end gives way to two small verbs while the row is hovered: put it off, and hand it to an
  agent.
  AN AGENT'S: the agent's mark, the title, and under it the session's dot, its name and its state in words ("Waits on
  your answer" in red, "Done, ready to read" in green); at the end Open, to the session, or Start one when none is open.
  SOMEBODY ELSE'S: their initial, the title, who, the project and since when, and at the end when to look again or how
  long it has been quiet, and Nudge.

  THE WHOLE ROW OPENS THE TASK. The title is the row's one button, stretched over it, so the tick and the verbs at the end
  stay buttons of their own and nothing is a button inside a button. A row just ticked stays where it was, struck
  through, with its Undo, until the list is read again.
-->
<script module lang="ts">
  /** A day the row can be put off to, with its word: Tomorrow, Monday. */
  export type Later = { label: string; day: string };
</script>

<script lang="ts">
  import type { Identity } from '$lib/record/api.ts';
  import AgentMark from '$lib/ui/AgentMark.svelte';
  import Button from '$lib/ui/Button.svelte';
  import Face from '$lib/ui/Face.svelte';
  import { agentKindOf } from '$lib/ui/face.ts';
  import Icon from '$lib/ui/Icon.svelte';
  import Proj from './Proj.svelte';
  import type { SessionLine } from './whose.ts';

  let {
    seq,
    title,
    kind,
    project = null,
    when = '',
    late = false,
    quiet = null,
    agent = '',
    session = null,
    who = null,
    since = null,
    wait = '',
    ticked = false,
    pointer = true,
    laters = [],
    onopen,
    ontick,
    onlater,
    onhand,
    onnudge,
    sessionHref,
  }: {
    seq: number;
    title: string;
    kind: 'own' | 'agent' | 'other';
    project?: { name: string; identity: Identity | null } | null;
    when?: string;
    late?: boolean;
    /** A quiet word after the project: "added just now", "the Kiln session can do this". */
    quiet?: string | null;
    agent?: string;
    session?: SessionLine | null;
    who?: string | null;
    since?: string | null;
    wait?: string;
    ticked?: boolean;
    /** A pointer can hover, so the row's verbs wait at its end. */
    pointer?: boolean;
    laters?: readonly Later[];
    onopen: () => void;
    ontick?: (() => void) | undefined;
    onlater?: ((day: Later) => void) | undefined;
    onhand?: (() => void) | undefined;
    onnudge?: (() => void) | undefined;
    sessionHref?: ((run: string) => string) | undefined;
  } = $props();

  let menu = $state(false);

  const dot = $derived(session === null ? 'none' : session.state === 'needs_you' ? 'asks' : session.state === 'working' ? 'working' : session.state === 'ready' || session.state === 'check' ? 'read' : 'idle');
  const tone = $derived(session?.state === 'needs_you' ? 'bad' : session?.state === 'ready' || session?.state === 'check' ? 'good' : undefined);
</script>

<div class="row" data-kind={kind} data-ticked={ticked ? '' : undefined} data-task={seq}>
  {#if kind === 'own'}
    <button type="button" class="chk" data-on={ticked ? '' : undefined} aria-label={ticked ? 'Not done' : 'Done'} aria-pressed={ticked} onclick={() => ontick?.()}
      ><Icon name="check" size="s" /></button
    >
  {:else if kind === 'agent'}
    <span class="ico" aria-hidden="true"><AgentMark kind={agentKindOf(agent || 'claude')} size="s" /></span>
  {:else}
    <span class="face" aria-hidden="true"><Face name={who ?? '?'} size="m" /></span>
  {/if}

  <span class="main">
    <button type="button" class="open" onclick={onopen} disabled={ticked}><span class="rt">{title}</span></button>
    {#if kind === 'agent'}
      <span class="rs">
        <span class="sdot" data-dot={dot} aria-hidden="true"></span>
        {#if session}<span>{session.name}</span><span class="sep" aria-hidden="true">{' · '}</span><span class="state" data-tone={tone}>{session.word}</span
          >{:else if project}<span>{project.name}</span><span class="sep" aria-hidden="true">{' · '}</span><span>No {project.name} session is open</span
          >{:else}<span>No session is open</span>{/if}
      </span>
    {:else if kind === 'other'}
      <span class="rs">
        {#if who}<span>{who}</span>{/if}
        {#if project}{#if who}<span class="sep" aria-hidden="true">{' · '}</span>{/if}<Proj name={project.name} identity={project.identity} />{/if}
        {#if since}<span class="sep" aria-hidden="true">{' · '}</span><span>{since}</span>{/if}
      </span>
      {#if wait}<span class="rs wait-under">{wait}</span>{/if}
    {:else if project || quiet}
      <span class="rs">
        {#if project}<Proj name={project.name} identity={project.identity} />{/if}
        {#if quiet}{#if project}<span class="sep" aria-hidden="true">{' · '}</span>{/if}<span>{quiet}</span>{/if}
      </span>
    {/if}
  </span>

  {#if ticked}
    <Button weight="bare" size="sm" onclick={() => ontick?.()}>Undo</Button>
  {:else if kind === 'own'}
    {#if menu}
      <span class="menu">
        {#each laters as l (l.day)}<Button size="sm" onclick={() => ((menu = false), onlater?.(l))}>{l.label}</Button>{/each}
        <button type="button" class="circ" aria-label="Keep it" onclick={() => (menu = false)}><Icon name="close" size="s" /></button>
      </span>
    {:else}
      {#if pointer && (onlater || onhand)}
        <span class="acts">
          {#if onlater && laters.length > 0}<button type="button" class="circ" aria-label="Put it off" onclick={() => (menu = true)}><Icon name="clock" size="s" /></button>{/if}
          {#if onhand}<button type="button" class="circ" aria-label="Hand to an agent" onclick={onhand}><Icon name="session" size="s" /></button>{/if}
        </span>
      {/if}
      {#if when}<span class="when" data-late={late ? '' : undefined}>{when}</span>{/if}
    {/if}
  {:else if kind === 'agent'}
    {#if session && sessionHref}
      <Button size="sm" href={sessionHref(session.run)}>Open</Button>
    {:else if onhand}
      <Button size="sm" onclick={onhand}>Start one</Button>
    {/if}
  {:else}
    {#if wait}<span class="when wait">{wait}</span>{/if}
    {#if onnudge}<Button size="sm" onclick={onnudge}>Nudge</Button>{/if}
  {/if}
</div>

<style>
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 46px;
    padding: 8px;
    border-radius: 10px;
  }

  .row:not([data-ticked]):hover {
    background: var(--row-wash);
  }

  .main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-inline-size: 0;
  }

  /* THE ROW'S ONE BUTTON, stretched over the row, under the tick and the verbs. */
  .open {
    all: unset;
    display: block;
    min-inline-size: 0;
    cursor: pointer;
    text-align: start;
  }

  .open::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }

  .open:focus-visible::after {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  .open:disabled {
    cursor: default;
  }

  .chk,
  .circ,
  .row :global(.btn),
  .menu,
  .acts {
    position: relative;
    z-index: var(--z-raise);
  }

  .rt {
    display: block;
    font-size: var(--fs-body);
    font-weight: 500;
    line-height: 1.35;
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .row[data-ticked] .rt {
    color: var(--ink-3);
    text-decoration: line-through;
  }

  .rs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 6px;
    margin-block-start: 2px;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .row[data-kind='agent'] .rs {
    display: block;
  }

  .row[data-kind='agent'] .rs > * + * {
    margin-inline-start: 4px;
  }

  .state[data-tone='bad'] {
    color: var(--red);
  }

  .state[data-tone='good'] {
    color: var(--good);
  }

  .sdot {
    display: inline-block;
    inline-size: 8px;
    block-size: 8px;
    margin-inline-end: 3px;
    border-radius: 50%;
    background: var(--ink-3);
    vertical-align: 1px;
  }

  .sdot[data-dot='none'] {
    opacity: 0.45;
  }

  .sdot[data-dot='working'] {
    background: var(--info);
    animation: pulse 1.6s ease-out infinite;
  }

  .sdot[data-dot='asks'] {
    background: var(--red-fill);
  }

  .sdot[data-dot='read'] {
    background: var(--good);
  }

  @keyframes pulse {
    0% {
      outline: 0 solid color-mix(in srgb, var(--info) 45%, transparent);
    }
    100% {
      outline: 6px solid transparent;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sdot[data-dot='working'] {
      animation: none;
    }
  }

  .chk {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 22px;
    block-size: 22px;
    margin: 0 2px;
    padding: 0;
    border: 1.75px solid var(--rule-strong);
    border-radius: 50%;
    background: transparent;
    color: transparent;
    cursor: pointer;
  }

  /* A THUMB'S WORTH TO PRESS, 44 square, though the ring is 22. */
  .chk::before {
    content: '';
    position: absolute;
    inset: -11px;
  }

  .chk:hover {
    border-color: var(--ink-3);
    color: var(--ink-3);
  }

  .chk[data-on] {
    border-color: var(--good);
    background: var(--good);
    color: var(--tile);
  }

  .ico,
  .face {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 26px;
    block-size: 26px;
    border-radius: 50%;
  }

  .ico {
    background: var(--soft-fill);
    color: var(--ink-2);
  }

  .when {
    flex: none;
    font-size: var(--fs-meta);
    color: var(--ink-3);
    white-space: nowrap;
  }

  .when[data-late] {
    color: var(--red);
  }

  .wait {
    max-inline-size: 40%;
    white-space: normal;
    text-align: end;
  }

  /* ON A PHONE THE TITLE KEEPS THE ROW'S WIDTH: when it comes back goes under it, and the end keeps only Nudge. */
  .wait-under {
    display: none;
  }

  @container work (max-width: 639px) {
    .wait {
      display: none;
    }

    .wait-under {
      display: block;
    }
  }

  .acts {
    display: none;
    flex: none;
    gap: 4px;
  }

  .row:hover .acts {
    display: inline-flex;
  }

  .row:hover .acts + .when {
    display: none;
  }

  .menu {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 4px;
  }

  .circ {
    display: grid;
    place-items: center;
    inline-size: 28px;
    block-size: 28px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--g-fill);
    box-shadow: inset 0 0 0 0.5px var(--g-line);
    color: var(--ink-2);
    cursor: pointer;
  }

  .circ:hover {
    color: var(--ink);
  }

  .sep {
    color: var(--ink-3);
  }
</style>

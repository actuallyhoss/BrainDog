<!--
  CLAUDE DUET'S OWN TILE ON ITS SETTINGS PAGE (the Duet build of 12 Dec): drawn above the settings every agent has, on
  `/settings/agents/duet` alone. It says how Duet stands, that it always reads outside text, when it comes back, what
  of its suggestions were kept, which apps share its sign-in, and holds Pause and Disconnect.

  EVERY ROW IS A FACT THE RECORD SAID OR ONE FIXED FOR DUET (`duet-settings.ts`). A host that answers no duet fields
  draws Standing, Reads outside text and Reach at its default, and leaves the rest out.

  THE LADDER IS A PICTURE OF WHERE IT IS, NOT A CONTROL: How far it may go, below, is the one control for its standing,
  as it is for every agent.
-->
<script lang="ts">
  import AgentMark from '$lib/ui/AgentMark.svelte';
  import Button from '$lib/ui/Button.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import { toasts } from '$lib/ui/toast.svelte.ts';
  import { agentKindOf } from '$lib/ui/face.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import { takeBack } from '$lib/record/trust.ts';
  import { wrote } from '$lib/record/settings-write.ts';
  import { closed, opened } from '$lib/ui/screen.svelte.ts';
  import type { AgentRow } from '$lib/agents/profile.ts';
  import type { createClient } from '@braindog/client';
  import { checksSaid, daySaid, dotsOf, duetRowOf, duetTodayOf, duetWords as w, type DuetToday } from './duet-settings.ts';

  type Client = ReturnType<typeof createClient>;

  let {
    row,
    client,
    keys,
    onchanged,
    onsuggest,
  }: {
    row: AgentRow;
    client: () => Client;
    /** The reader's own live keys Duet signed in with, which Disconnect revokes. None: no Disconnect. */
    keys: readonly string[];
    /** After a press that changed something here, the page reads its rows again. */
    onchanged: () => Promise<void> | void;
    /** Read to Suggest, the one standing this part offers to change, saved as the page's own Save does. */
    onsuggest: () => Promise<boolean>;
  } = $props();

  const zone = recordZone();
  const facts = $derived(duetRowOf(row.stored));
  const standing = $derived(row.may ?? 'propose');

  /* ITS SESSION TODAY, read once from `presence` (when it checked, when it will, whether it is paused). Nothing heard
     today leaves the Reach row at its cadence and Pause out. */
  let today = $state<DuetToday | null>(null);
  async function readToday(): Promise<void> {
    const out = await client()
      .presence()
      .catch(() => null);
    const rows: unknown = out !== null && out.ok ? out.value : null;
    today = Array.isArray(rows) ? duetTodayOf(rows) : null;
  }
  $effect(() => {
    void readToday();
  });

  const checks = $derived(checksSaid(today, zone));
  const connected = $derived(daySaid(facts.connectedAt, zone));
  const step = $derived(standing === 'write' ? 2 : 0);

  let busy = $state<string | null>(null);

  async function askAgain(kind: string, label: string): Promise<void> {
    if (busy !== null || facts.grant === null) return;
    busy = `kind:${kind}`;
    const mark = opened();
    /* THE LADDER'S OWN NAME FOR ITS KEY (contract item 8, `grant`), not the kind: the rung is per key. */
    const out = await takeBack(client(), { agent: facts.grant, kind });
    closed(true, mark);
    busy = null;
    if (!out.ok) {
      toasts.push(out.fix, { intent: 'warn' });
      return;
    }
    toasts.push(w.askedAgain(label), { intent: 'good' });
    await onchanged();
  }

  async function pauseOrResume(): Promise<void> {
    if (busy !== null || today === null) return;
    const resume = today.paused || today.stopped;
    busy = 'pause';
    const mark = opened();
    const out = wrote(await client().instruct({ said: resume ? w.resumeSaid : w.pauseSaid, kind: resume ? 'resume' : 'pause', to: 'run', to_run: today.run }));
    closed(true, mark);
    busy = null;
    if (!out.ok) {
      toasts.push(out.fix, { intent: 'warn' });
      return;
    }
    toasts.push(resume ? w.resumed : w.paused, { intent: 'good' });
    await readToday();
  }

  async function disconnect(): Promise<void> {
    if (busy !== null || keys.length === 0) return;
    busy = 'disconnect';
    const mark = opened();
    let fix: string | null = null;
    for (const id of keys) {
      const out = wrote(await client().revokeToken({ id }));
      if (!out.ok) {
        fix = out.fix;
        break;
      }
    }
    closed(true, mark);
    busy = null;
    if (fix !== null) {
      toasts.push(fix, { intent: 'warn' });
      return;
    }
    toasts.push(w.disconnected, { intent: 'good' });
    await onchanged();
  }

  async function suggest(): Promise<void> {
    if (busy !== null) return;
    busy = 'suggest';
    await onsuggest();
    busy = null;
  }
</script>

{#snippet dots(kept: number, of: number, small = false)}
  {@const d = dotsOf(kept, of)}
  <span class="d-dots" class:d-small={small} aria-hidden="true">{#each { length: d.all } as _, i (i)}<i data-on={i < d.on ? '' : undefined}></i>{/each}</span>
{/snippet}

<section class="duet" data-surface="tile" aria-labelledby="duet-head" data-duet-part>
  <div class="d-head">
    <span class="d-well"><AgentMark kind="duet" size="l" /></span>
    <p class="d-head-words" id="duet-head">
      <span>{w.connected(connected)}</span><span class="d-sep" aria-hidden="true">{' · '}</span><span>{w.signs}</span>
    </p>
    <span class="d-tag">{w.checksIn}</span>
  </div>

  <div class="d-rows">
    <!-- STANDING: where it is on the ladder, and what that means for Duet. -->
    <div class="d-row">
      <div class="d-label"><Icon name="vault" size="s" /><span>{w.standing}</span></div>
      <div class="d-value">
        {#if standing === 'read'}
          <div class="d-said"><b>Read</b><Button size="sm" disabled={busy !== null} onclick={() => void suggest()}>{w.letSuggest}</Button></div>
          <p class="d-line">{w.standingLine.read}</p>
        {:else}
          <div class="d-said"><b>{standing === 'write' ? 'Write' : 'Suggest'}</b></div>
          <ol class="d-ladder" aria-label={w.standing}>
            {#each w.ladder as s, i (s)}
              <li class="d-step" data-on={i === step ? '' : undefined} aria-current={i === step ? 'step' : undefined}>
                <span class="d-bar" style:--h="{12 + i * 9}px"></span><span class="d-step-word">{s}</span>
              </li>
            {/each}
          </ol>
          <p class="d-line">{w.standingLine[standing]}</p>
        {/if}
      </div>
    </div>

    <!-- READS OUTSIDE TEXT: always on for Duet, and said to be fixed. -->
    <div class="d-row">
      <div class="d-label"><Icon name="mail" size="s" /><span>{w.outside}</span></div>
      <div class="d-value">
        <div class="d-said">
          <b>{w.on}</b>
          <span class="d-lock"><Icon name="lock" size="s" />{w.fixed}</span>
          <button type="button" class="switch d-fixed" role="switch" aria-checked="true" aria-label={w.outsideLabel} disabled><span class="switch-track"></span></button>
        </div>
        <p class="d-line">{w.outsideLine}</p>
      </div>
    </div>

    <!-- REACH: it comes back on its own; when it last did and next will, when today said so. -->
    <div class="d-row">
      <div class="d-label"><Icon name="clock" size="s" /><span>{w.reach}</span></div>
      <div class="d-value">
        <div class="d-said"><b>{w.reachSaid(facts.cadence)}</b></div>
        {#if checks}<p class="d-line">{checks}</p>{/if}
        <p class="d-line d-with-icon"><Icon name="bell" size="s" /><span>{w.pushed}</span></p>
      </div>
    </div>

    <!-- KEPT UNCHANGED: over 90 days, and per kind with its Ask again. Left out on a host that does not count. -->
    {#if facts.kept !== null && facts.keptTotal !== null}
      <div class="d-row">
        <div class="d-label"><Icon name="check" size="s" /><span>{w.kept}</span></div>
        <div class="d-value">
          {#if facts.keptTotal.of === 0}
            <p class="d-line">{w.keptNone}</p>
          {:else}
            <div class="d-said"><b>{w.keptSaid(facts.keptTotal.kept, facts.keptTotal.of)}</b>{@render dots(facts.keptTotal.kept, facts.keptTotal.of)}</div>
            {#if facts.kept.length > 0}
              <ul class="d-kinds">
                {#each facts.kept as k (k.kind)}
                  <li class="d-kind">
                    <span class="d-kind-words">
                      <span class="d-kind-name">{k.label}</span>
                      <span class="d-kind-count">{@render dots(k.kept, k.of, true)}<span class="d-kind-n">{w.keptKind(k.kept, k.of)}</span></span>
                    </span>
                    {#if facts.grant !== null}
                      <Button size="sm" disabled={busy !== null} onclick={() => void askAgain(k.kind, k.label)}>{w.askAgain}</Button>
                    {/if}
                  </li>
                {/each}
              </ul>
              {#if facts.grant !== null && facts.same.length > 0}<p class="d-line">{w.askAgainToo(facts.same)}</p>{/if}
            {/if}
          {/if}
        </div>
      </div>
    {/if}

    <!-- SAME SIGN-IN AS: the other apps seen on its key, each by its name and mark. -->
    {#if facts.same.length > 0}
      <div class="d-row">
        <div class="d-label"><Icon name="link" size="s" /><span>{w.same}</span></div>
        <div class="d-value">
          <div class="d-said d-chips">
            {#each facts.same as name (name)}<span class="d-chip"><AgentMark kind={agentKindOf(name)} />{name}</span>{/each}
          </div>
          <p class="d-line">{w.sameLine(facts.same)}</p>
        </div>
      </div>
    {/if}
  </div>

  {#if today !== null || keys.length > 0}
    <div class="d-foot">
      {#if today !== null}
        <Button disabled={busy !== null} onclick={() => void pauseOrResume()}>
          <Icon name={today.paused || today.stopped ? 'play' : 'pause'} size="s" />{today.paused || today.stopped ? w.resume : w.pause}
        </Button>
      {/if}
      {#if keys.length > 0}
        <Button tone="bad" disabled={busy !== null} onclick={() => void disconnect()}><Icon name="close" size="s" />{w.disconnect}</Button>
      {/if}
    </div>
  {/if}
</section>

<style>
  /* A CARD LIKE THE PARTS BELOW IT (`ProfileSheet`'s page): the tile's fill, its edge and shadow, radius 16. Its rows
     carry their own padding, so the card has none of its own and the rows' rules run edge to edge. */
  .duet {
    container-type: inline-size;
    display: grid;
    background: var(--tile);
    border-radius: var(--r-tile);
    box-shadow: var(--card);
    overflow: hidden;
  }

  .d-head {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--tile-pad);
    padding-block-end: var(--sp-4);
  }

  /* THE MARK IN A SQUARE OF CLAUDE'S OWN WASH, the size of a project's square in a head. */
  .d-well {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 40px;
    block-size: 40px;
    border-radius: var(--r-ctl);
    background: color-mix(in srgb, var(--agent-claude) 12%, var(--tile));
  }

  .d-well :global(.agent-mark) {
    inline-size: 22px;
    block-size: 22px;
  }

  .d-head-words {
    flex: 1;
    min-inline-size: 0;
    margin: 0;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: var(--lead-meta, 18px);
  }

  .d-sep {
    color: var(--ink-3);
  }

  /* CHECKS IN, IN DUET'S SKY: what kind of agent it is, not a state. */
  .d-tag {
    flex: none;
    padding: 2px var(--sp-2);
    border-radius: var(--r-round);
    background: var(--cat-sky-tint);
    color: var(--cat-sky);
    font-size: var(--fs-cap);
    font-weight: var(--fw-medium, 500);
    line-height: 18px;
  }

  .d-rows {
    display: grid;
  }

  /* ONE ROW: its name on the left, what is so on the right; stacked once the tile is a phone's width. */
  .d-row {
    display: grid;
    grid-template-columns: 172px minmax(0, 1fr);
    gap: var(--sp-3);
    padding: var(--sp-4) var(--tile-pad);
    border-block-start: 1px solid var(--rule);
  }

  @container (width < 560px) {
    .d-row {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--sp-2);
    }
  }

  .d-label {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    color: var(--ink);
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi, 600);
    line-height: 20px;
  }

  .d-label :global(.icon) {
    flex: none;
    margin-block-start: 2px;
    color: var(--ink-3);
  }

  .d-value {
    display: grid;
    gap: var(--sp-2);
    min-inline-size: 0;
  }

  .d-said {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    color: var(--ink);
    font-size: var(--fs-body);
    line-height: 20px;
  }

  .d-said b {
    font-weight: var(--fw-semi, 600);
  }

  .d-line {
    margin: 0;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: var(--lead-meta, 18px);
  }

  .d-with-icon {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
  }

  .d-with-icon :global(.icon) {
    flex: none;
    margin-block-start: 1px;
    color: var(--ink-3);
  }

  /* THE LADDER: three steps that rise, the one it stands on filled. A picture, so nothing in it is pressed. */
  .d-ladder {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--sp-2);
    max-inline-size: 440px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* EACH STEP IS A 30 BAND WITH ITS BAR STANDING ON THE BAND'S FLOOR, then its word: the bars share one floor however
     many lines a word takes. */
  .d-step {
    display: grid;
    grid-template-rows: 30px auto;
    gap: 6px;
    align-content: start;
  }

  .d-bar {
    display: block;
    align-self: end;
    block-size: var(--h);
    border-radius: 7px 7px 4px 4px;
    background: var(--soft-fill);
    box-shadow: inset 0 0 0 1px var(--rule);
  }

  .d-step[data-on] .d-bar {
    background: var(--info);
    box-shadow: none;
  }

  .d-step-word {
    color: var(--ink-3);
    font-size: var(--fs-cap);
    line-height: 16px;
  }

  .d-step[data-on] .d-step-word {
    color: var(--ink);
    font-weight: var(--fw-semi, 600);
  }

  .d-lock {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--ink-3);
    font-size: var(--fs-cap);
    font-weight: var(--fw-medium, 500);
  }

  /* THE SWITCH IS ON AND CANNOT BE TURNED OFF: drawn whole, not greyed, since on is the fact it states. */
  .switch.d-fixed {
    margin-inline-start: auto;
    opacity: 1;
    cursor: default;
  }

  .d-dots {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .d-dots i {
    inline-size: 9px;
    block-size: 9px;
    border-radius: 50%;
    box-shadow: inset 0 0 0 1.5px var(--rule-strong);
  }

  .d-dots i[data-on] {
    background: var(--good);
    box-shadow: none;
  }

  .d-dots.d-small {
    gap: 3px;
  }

  .d-dots.d-small i {
    inline-size: 7px;
    block-size: 7px;
  }

  .d-kinds {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .d-kind {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-block-size: 52px;
    padding-block: var(--sp-2);
    border-block-start: 1px solid var(--rule);
  }

  .d-kind:first-child {
    border-block-start: 0;
  }

  .d-kind-words {
    display: grid;
    flex: 1;
    gap: 4px;
    min-inline-size: 0;
  }

  .d-kind-name {
    color: var(--ink);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium, 500);
    line-height: 18px;
  }

  .d-kind-count {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }

  .d-kind-n {
    color: var(--ink-3);
    font-size: var(--fs-cap);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .d-chips {
    gap: var(--sp-2);
  }

  .d-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    block-size: 28px;
    padding: 0 var(--sp-3) 0 var(--sp-2);
    border-radius: var(--r-round);
    background: var(--soft-fill);
    color: var(--ink);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium, 500);
  }

  .d-foot {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--tile-pad);
    border-block-start: 1px solid var(--rule);
    background: var(--tile-2);
  }

  @container (width < 560px) {
    .d-foot {
      flex-direction: column;
    }
  }
</style>

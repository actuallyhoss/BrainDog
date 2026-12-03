<!--
  "Write recaps" (Settings > Agents, beside Keep conversations): one switch row, the owner's. On, BrainDog writes each
  project's recap itself every Monday morning, and again when a session ends that shipped something or left him a
  question (`packages/record/src/methods/recaps.ts`); each waits under New to read and nothing notifies him. The record
  keeps the switch as the owner's `agents.write_recaps` through `setPref`, on unless he turns it off.

  AND THE PROJECTS THAT STOPPED: a project's weekly recap stops after two go unread, kept in `agents.recaps_off`, and each
  is one quiet line here with its own press to turn it back on.
-->
<script lang="ts">
  import { createClient } from '@braindog/client';
  import { TONES } from 'braindog-render';

  import { apiBase } from '$lib/at.ts';
  import { copy } from '$lib/copy.ts';
  import { handOver } from '$lib/motion/open.ts';
  import { RECAPS_OFF_PREF, WRITE_RECAPS_PREF, offOf, recapWords } from '$lib/record/recaps-live.ts';

  let { prefs }: { prefs?: Record<string, unknown> | undefined } = $props();

  /** What the last press kept, over what `boot` answered. */
  let kept = $state<boolean | null>(null);
  let off = $state<Record<string, { at: string; name: string }> | null>(null);
  let busy = $state(false);
  let refusal = $state('');
  const on = $derived(kept ?? prefs?.[WRITE_RECAPS_PREF] !== false);
  const stopped = $derived(Object.entries(off ?? offOf(prefs)).sort((a, b) => a[1].name.localeCompare(b[1].name)));

  /* THE LINE HANDS OVER ONLY ON A PRESS, never when the live shell's prefs land over the local copy's. */
  let pressed = false;
  const said = (node: Element) => (pressed ? handOver(node) : { duration: 0 });

  async function send(key: string, value: unknown): Promise<boolean> {
    busy = true;
    refusal = '';
    /* THE KEYS ARE THE RECORD'S NEW ONES, which the client's types do not name until they land. */
    const out = await createClient({ base: apiBase() })
      .setPref(key as never, value as never)
      .catch(() => null);
    busy = false;
    if (out?.ok) return true;
    refusal = out && 'refusal' in out ? out.refusal.fix : copy.recordNotReached;
    return false;
  }

  async function flip(): Promise<void> {
    if (busy) return;
    const was = on;
    pressed = true;
    kept = !was;
    if (!(await send(WRITE_RECAPS_PREF, !was))) kept = was;
  }

  type Off = Record<string, { at: string; name: string }>;
  const without = (from: Off, ref: string): Off => Object.fromEntries(Object.entries(from).filter(([k]) => k !== ref));

  /** The projects whose recaps are off as the record holds them now, or `null` where it could not be read. */
  async function offNow(): Promise<Off | null> {
    const out = await createClient({ base: apiBase() })
      .boot()
      .catch(() => null);
    return out?.ok ? offOf(out.value.me?.prefs as Record<string, unknown> | undefined) : null;
  }

  /* ONE PROJECT BACK ON, WRITTEN OVER THE RECORD'S LIST AS IT STANDS NOW: the list loaded with the page can be older than
     a project the record stopped since, and writing it back whole would turn that one on again unasked. */
  async function back(ref: string): Promise<void> {
    if (busy) return;
    const was = off ?? offOf(prefs);
    off = without(was, ref);
    busy = true;
    refusal = '';
    const now = await offNow();
    busy = false;
    if (now === null) {
      off = was;
      refusal = copy.recordNotReached;
      return;
    }
    const rest = without(now, ref);
    off = rest;
    if (!(await send(RECAPS_OFF_PREF, Object.keys(rest).length === 0 ? null : rest))) off = now;
  }
</script>

<div class="answer-switch" data-part="write-recaps">
  <div class="switch-row">
    <div class="switch-row-words">
      <span class="switch-row-title">{recapWords.title}</span>
      {#key on}<p class="switch-row-line" in:said id="write-recaps-said">{on ? recapWords.on : recapWords.off}</p>{/key}
    </div>
    <button type="button" class="switch" role="switch" aria-checked={on} aria-label={recapWords.title} aria-describedby="write-recaps-said" aria-busy={busy} onclick={() => void flip()}
      ><span class="switch-track"></span></button
    >
  </div>
  {#if on && stopped.length > 0}
    <ul class="recaps-off" aria-label={recapWords.stoppedLabel}>
      {#each stopped as [ref, p] (ref)}
        <li>
          <span>{recapWords.stopped(p.name)}</span>
          <button type="button" class="recaps-back" disabled={busy} onclick={() => void back(ref)}>{recapWords.turnBackOn}</button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if refusal}<p class="recaps-refused" role="status" in:handOver><span role="img" aria-label={TONES.bad.label}>{TONES.bad.glyph}</span> {refusal}</p>{/if}
</div>

<style>
  .recaps-off {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-meta);
    line-height: var(--lead-meta);
    color: var(--ink-2);
  }

  .recaps-off li {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    align-items: baseline;
  }

  .recaps-back {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .recaps-refused {
    margin: 0;
    max-inline-size: 75ch;
    color: var(--ink);
    font-size: var(--fs-meta);
    line-height: var(--lead-meta);
  }

  .recaps-refused > span {
    color: var(--red);
  }
</style>

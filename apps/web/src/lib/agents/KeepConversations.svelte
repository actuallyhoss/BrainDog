<!--
  "Keep conversations" (Settings > Agents, the rewrite of 2 Dec): one switch row, the owner's, in the Answering tile.
  On, BrainDog keeps what is said in each Claude session, read from the hooks it already runs, so the Agents board and
  each conversation can show it; one plain line says what is kept and what never is. The record keeps the switch as
  the owner's `agents.keep_conversations` through `setPref`. On unless he turns it off: keeping them is what the Agents
  screens are for. Each conversation can be forgotten on its own, from its sheet.
-->
<script lang="ts">
  import { createClient } from '@braindog/client';
  import { TONES } from 'braindog-render';

  import { apiBase } from '$lib/at.ts';
  import { copy } from '$lib/copy.ts';
  import { handOver } from '$lib/motion/open.ts';
  import { KEEP_PREF } from '$lib/record/conversation-live.ts';

  let { prefs }: { prefs?: Record<string, unknown> | undefined } = $props();

  const words = {
    title: 'Keep conversations',
    on: 'Kept: your messages and each agent’s answers, its steps as names and sizes, never their output. Keys and passwords are cut before anything is kept, and the session’s own transcript file is never read. Forget any one from its sheet.',
    off: 'Not kept. The Agents screens show only what you sent from BrainDog and what each session says it is doing.',
  } as const;

  /** What the last press kept, over what `boot` answered. */
  let kept = $state<boolean | null>(null);
  let busy = $state(false);
  let refusal = $state('');
  const on = $derived(kept ?? prefs?.[KEEP_PREF] !== false);

  /* THE LINE HANDS OVER ONLY ON A PRESS, never when the live shell's prefs land over the local copy's. */
  let pressed = false;
  const said = (node: Element) => (pressed ? handOver(node) : { duration: 0 });

  async function flip(): Promise<void> {
    if (busy) return;
    const was = on;
    pressed = true;
    busy = true;
    refusal = '';
    kept = !was;
    /* THE KEY IS THE RECORD'S NEW ONE (Lane C's `PREF_KEYS`), which the client's types do not name until it lands. */
    const out = await createClient({ base: apiBase() })
      .setPref(KEEP_PREF as never, !was as never)
      .catch(() => null);
    busy = false;
    if (out?.ok) return;
    kept = was;
    refusal = out && 'refusal' in out ? out.refusal.fix : copy.recordNotReached;
  }
</script>

<div class="answer-switch" data-part="keep-conversations">
  <div class="switch-row">
    <div class="switch-row-words">
      <span class="switch-row-title">{words.title}</span>
      {#key on}<p class="switch-row-line" in:said id="keep-conversations-said">{on ? words.on : words.off}</p>{/key}
    </div>
    <button type="button" class="switch" role="switch" aria-checked={on} aria-label={words.title} aria-describedby="keep-conversations-said" aria-busy={busy} onclick={() => void flip()}
      ><span class="switch-track"></span></button
    >
  </div>
  {#if refusal}<p class="keep-refused" role="status" in:handOver><span role="img" aria-label={TONES.bad.label}>{TONES.bad.glyph}</span> {refusal}</p>{/if}
</div>

<style>
  .keep-refused {
    margin: 0;
    max-inline-size: 75ch;
    color: var(--ink);
    font-size: var(--fs-meta);
    line-height: var(--lead-meta);
  }

  .keep-refused > span {
    color: var(--red);
  }
</style>

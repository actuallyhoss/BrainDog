<!--
  WHERE A MESSAGE HE SENT IS (the Agents board of 2 Dec): Sent, Delivered, Read where it was, Replied, each with its time once it
  happened, the next one ringed while it is on its way, and one plain line under them. A message held for the
  session's next stop offers to send it now instead.
-->
<script lang="ts">
  import type { TrackStep } from './board.ts';

  let { steps, note, held = false, onnow, busy = false }: { steps: TrackStep[]; note: string; held?: boolean; onnow?: (() => void) | undefined; busy?: boolean } = $props();

  const words = { now: 'Send now instead', where: 'Where it is' } as const;
</script>

<div class="track">
  <ol class="sts" aria-label={words.where}>
    {#each steps as s (s.label)}
      <li class="st" data-state={s.state}><i aria-hidden="true"></i>{s.label}{#if s.at}<span>{s.at}</span>{/if}</li>
    {/each}
  </ol>
  <div class="stn" aria-live="polite">
    <span>{note}</span>
    {#if held && onnow}<button type="button" class="cap" disabled={busy} aria-busy={busy ? 'true' : undefined} onclick={onnow}>{words.now}</button>{/if}
  </div>
</div>

<style>
  .track {
    margin-block-start: 6px;
  }

  .sts {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 0;
    align-items: center;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .st {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    color: var(--ink-3);
    white-space: nowrap;
  }

  .st i {
    inline-size: 7px;
    block-size: 7px;
    border: 1.5px solid var(--rule-strong);
    border-radius: var(--r-pill);
    flex: none;
  }

  .st span {
    font-weight: var(--fw-regular);
    font-variant-numeric: tabular-nums;
  }

  .st[data-state='on'] {
    color: var(--ink);
  }

  .st[data-state='on'] i {
    border-color: var(--good);
    background: var(--good);
  }

  .st[data-state='next'] i {
    position: relative;
    border-color: var(--info);
  }

  /* THE NEXT STEP RINGS: a copy of its ring growing and fading, so nothing is drawn as a shadow. */
  .st[data-state='next'] i::after {
    content: '';
    position: absolute;
    inset: -1.5px;
    border: 1.5px solid var(--info);
    border-radius: inherit;
    animation: ring 1.6s ease-out infinite;
  }

  .st + .st::before {
    content: '';
    inline-size: 16px;
    block-size: 1px;
    background: var(--rule-strong);
    margin-inline: 8px 6px;
  }

  .stn {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
    align-items: center;
    margin-block-start: 4px;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .cap {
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

  .cap:disabled {
    color: var(--ink-3);
  }

  @keyframes ring {
    0% {
      opacity: 0.6;
      transform: scale(1);
    }

    100% {
      opacity: 0;
      transform: scale(2.2);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .st[data-state='next'] i::after {
      animation: none;
      opacity: 0;
    }
  }

  @media (width < 900px) {
    .sts {
      gap: 4px 14px;
    }

    .st + .st::before {
      display: none;
    }

    .cap {
      block-size: 40px;
      padding: 0 14px;
    }
  }
</style>

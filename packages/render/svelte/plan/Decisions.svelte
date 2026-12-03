<!--
  A plan's decisions, as `decisionsHTML` in `src/plan.ts` writes them: how many are agreed, to change and left, then
  one numbered row each, the first few open, the rest folded. A row says the call and what is suggested; open, why and
  what would change it, then his answer.

  HE ANSWERS IN PLACE where the host can keep it (`opts.recap.decide`): Agree, or Change with his words, which go to the
  session that wrote the plan; Undo takes either back. Where the host cannot, the two ways are drawn as words, as a
  printed page shows them. A decision that a later one replaces says so and is never answered again.
-->
<script lang="ts">
  import { inline } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import type { Raw } from '../../src/recap.ts';
  import { PLAN_GLYPHS, PLAN_WORDS, decisionDone, decisionWord, decisionsPlan, type Decision } from '../../src/plan.ts';
  import Text from '../Text.svelte';
  import Glyph from '../recap/Glyph.svelte';
  import Head from '../recap/Head.svelte';
  import Fold from '../recap/Fold.svelte';

  let { r, id, opts = {} }: { r: Raw; id?: string | undefined; opts?: RenderOptions } = $props();

  const decide = $derived(opts.recap?.decide);
  /* WHAT HE ANSWERED HERE, by number, until the page is read again with it: an answer, or null where he took it back. */
  let mine = $state<Record<string, { word: 'agree' | 'change'; said: string | null } | null>>({});
  /* THE ROWS HE ACTED ON STAY OPEN, so the line that says what happened is in front of him. */
  let touched = $state<Record<number, true>>({});
  let editing = $state<number | null>(null);
  let said = $state('');
  let busy = $state(false);
  let lastAll = $state<number[]>([]);

  const replies = $derived.by(() => {
    const kept: Record<string, unknown> = { ...((r.replies as Record<string, unknown> | undefined) ?? {}) };
    for (const [n, a] of Object.entries(mine)) {
      if (a === null) delete kept[n];
      else kept[n] = a;
    }
    return kept;
  });
  const p = $derived(decisionsPlan({ ...r, replies }, opts));
  const live = $derived([...p.shown, ...p.rest].filter((d) => d.state === null));

  async function answer(d: Decision, word: 'agree' | 'change' | null, words: string | null = null): Promise<boolean> {
    if (!decide || busy) return false;
    busy = true;
    try {
      const key = word === 'agree' ? d.ask?.agree : word === 'change' ? d.ask?.change : null;
      const ok = await decide(d.n, word, words, d.ask && key ? { ref: d.ask.ref, key } : null);
      if (ok) {
        mine = { ...mine, [d.n]: word === null ? null : { word, said: words } };
        touched = { ...touched, [d.n]: true };
      }
      return ok;
    } finally {
      busy = false;
    }
  }

  async function send(d: Decision): Promise<void> {
    const words = said.trim();
    if (words === '') return;
    if (await answer(d, 'change', words)) {
      editing = null;
      said = '';
    }
  }

  async function agreeAll(): Promise<void> {
    const done: number[] = [];
    for (const d of live) if (await answer(d, 'agree')) done.push(d.n);
    lastAll = done;
  }

  async function undoAll(): Promise<void> {
    const all = [...p.shown, ...p.rest];
    for (const n of lastAll) {
      const d = all.find((x) => x.n === n);
      if (d && d.state === 'agreed') await answer(d, null);
    }
    lastAll = [];
  }
</script>

{#snippet act()}{#if decide}{#if live.length}<button type="button" class="pg-cap pg-hc" data-sm="" disabled={busy} onclick={agreeAll}
        >{PLAN_WORDS.agreeAll(live.length, p.agreed + p.change === 0)}</button
      >{:else if lastAll.length}<button type="button" class="pg-cap pg-hc" data-sm="" disabled={busy} onclick={undoAll}>{PLAN_WORDS.undo}</button>{/if}{/if}{/snippet}

{#snippet row(d: Decision)}{@const w = decisionWord(d)}{@const done = decisionDone(d)}<details
    class="pg-dec"
    id={d.anchor}
    data-state={d.state ?? undefined}
    open={d.open || touched[d.n] === true || editing === d.n}
    ><summary class="pg-dech"
      ><span class="pg-n">{d.n}</span><span class="pg-dect"
        ><b>{d.call}</b><span><Text nodes={inline(d.says, opts)} {opts} /></span>{#if d.replaces !== null}<i>{PLAN_WORDS.replaces(d.replaces)}</i>{/if}</span
      >{#if w}<span class="pg-kw" data-tone={w.tone ?? undefined}>{w.word}</span>{/if}<Glyph name={PLAN_GLYPHS.chev} {opts} cls="pg-gl pg-chev" /></summary
    ><div class="pg-decb"
      ><div class="pg-dw"><span class="k">{PLAN_WORDS.why}</span><span><Text nodes={inline(d.why, opts)} {opts} /></span></div
      ><div class="pg-dw"><span class="k">{PLAN_WORDS.unless}</span><span><Text nodes={inline(d.unless, opts)} {opts} /></span></div
      >{#if done}<p class="pg-done" data-tone={done.tone ?? undefined}
          ><Glyph name={done.glyph} {opts} /><span>{done.text}</span>{#if decide && (d.state === 'agreed' || d.state === 'change')}<button
              type="button"
              class="pg-undo"
              disabled={busy}
              onclick={() => answer(d, null)}>{PLAN_WORDS.undo}</button
            >{/if}</p
        >{:else if decide && editing === d.n}<div class="pg-say"
          ><form
            class="pg-field"
            onsubmit={(e) => {
              e.preventDefault();
              void send(d);
            }}
            ><input
              bind:value={said}
              placeholder={PLAN_WORDS.instead}
              aria-label={PLAN_WORDS.instead}
              maxlength="600"
              onkeydown={(e) => {
                if (e.key === 'Escape') editing = null;
              }}
            /><button type="submit" class="pg-send" aria-label={PLAN_WORDS.send} disabled={busy || said.trim() === ''}><Glyph name={PLAN_GLYPHS.send} {opts} bare /></button></form
          ><button type="button" class="pg-q" onclick={() => (editing = null)}>{PLAN_WORDS.cancel}</button></div
        >{:else if decide}<p class="pg-ca"
          ><button type="button" class="pg-cap" data-pri="" disabled={busy} onclick={() => answer(d, 'agree')}>{PLAN_WORDS.agree}</button><button
            type="button"
            class="pg-cap"
            disabled={busy}
            onclick={() => {
              said = '';
              editing = d.n;
            }}>{PLAN_WORDS.change}</button
          ></p
        >{:else}<p class="pg-ca"><span class="pg-cap" data-pri="">{PLAN_WORDS.agree}</span><span class="pg-cap">{PLAN_WORDS.change}</span></p>{/if}</div
    ></details
  >{/snippet}

<div class="pg-b" {id}
  >{#if p.head}<Head head={p.head} {opts} {act} />{/if}<section class="pg-tile pg-decs"
    ><div class="pg-dprog"
      ><span class="pg-dbar" aria-hidden="true"><i data-tone="good" style="flex:{p.agreed}"></i><i data-tone="info" style="flex:{p.change}"></i><i style="flex:{p.left}"></i></span><span
        ><b>{p.agreed}</b> {PLAN_WORDS.nAgreed}</span
      ><span><b>{p.change}</b> {PLAN_WORDS.nChange}</span><span><b>{p.left}</b> {PLAN_WORDS.nLeft}</span></div
    >{#each p.shown as d (d.anchor)}{@render row(d)}{/each}{#if p.rest.length}<Fold label={p.more} {opts}>{#each p.rest as d (d.anchor)}{@render row(d)}{/each}</Fold>{/if}</section
  ></div
>

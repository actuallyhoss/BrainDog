<!--
  What's next, as `nextHTML` in `src/recap.ts` writes it: one switch for who has to act, each with how many steps are
  still open, then that one's groups. Every group is drawn and the others hidden, so the page prints whole.

  A STEP THAT IS A TASK IS WORK'S OWN ROW. Where the host can tick (`opts.recap.tick`) its box is a toggle that ticks it
  in the record, and Work with it; where it cannot, the box says done or not done. A step that is a question jumps to
  where it is answered on the page. A line that is neither is a line, with no box to tick, since nothing would keep it.
-->
<script lang="ts">
  import { RECAP_GLYPHS, RECAP_WORDS, askAnchor, type NextPlan, type Step, type Who } from '../../src/recap.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import Glyph from './Glyph.svelte';
  import Head from './Head.svelte';

  let { plan, id = null, opts = {} }: { plan: NextPlan; id?: string | null; opts?: RenderOptions } = $props();

  let chosen = $state<Who | null>(null);
  const who = $derived(chosen ?? plan.first);
  const tick = $derived(opts.recap?.tick);
  /* WHAT THIS READER TICKED HERE, by handle, until the page is read again with it. */
  let ticked = $state<Record<string, boolean>>({});
  let busy = $state<string | null>(null);

  const done = (s: Extract<Step, { kind: 'task' }>): boolean => ticked[s.ref] ?? s.done;
  const counts = $derived(
    Object.fromEntries(
      plan.whos.map((w) => [w.who, plan.groups.filter((g) => g.who === w.who).reduce((n, g) => n + g.steps.filter((s) => (s.kind === 'task' ? !done(s) : s.kind === 'ask' ? !s.done : true)).length, 0)]),
    ) as Record<Who, number>,
  );

  async function toggle(s: Extract<Step, { kind: 'task' }>): Promise<void> {
    if (!tick || busy) return;
    const to = !done(s);
    busy = s.ref;
    try {
      if (await tick(s.ref, s.row, to)) ticked = { ...ticked, [s.ref]: to };
    } finally {
      busy = null;
    }
  }
</script>

{#snippet due(d: string | null, late: boolean)}{#if d}<span class="pg-due" data-tone={late ? 'bad' : undefined}>{d}</span>{/if}{/snippet}

{#snippet step(s: Step, w: Who)}{#if s.kind === 'task'}{@const on = done(s)}<div class="pg-st" data-done={on ? '' : undefined}
      >{#if w !== 'you'}<Glyph name={w === 'agents' ? RECAP_GLYPHS.agent : RECAP_GLYPHS.other} {opts} cls="pg-sti" /><span class="pg-rm"
          ><span class="pg-rt">{s.title}</span>{#if s.state}<span class="pg-rs">{s.state}</span>{/if}</span
        >{:else}{#if tick}<button
            type="button"
            class="pg-chk"
            aria-pressed={on}
            aria-label={RECAP_WORDS.tickOf(s.title)}
            data-on={on ? '' : undefined}
            disabled={busy === s.ref}
            onclick={() => toggle(s)}><Glyph name={RECAP_GLYPHS.ok} {opts} bare /></button
          >{:else}<span class="pg-chk" role="img" aria-label={on ? RECAP_WORDS.done : RECAP_WORDS.notDone} data-on={on ? '' : undefined}
            ><Glyph name={RECAP_GLYPHS.ok} {opts} bare /></span
          >{/if}<span class="pg-rm"><span class="pg-rt">{s.title}</span></span>{@render due(s.due, s.late && !on)}{/if}{#if s.href}<a
          class="pg-stgo"
          href={s.href}
          aria-label={RECAP_WORDS.openInWork}><Glyph name={RECAP_GLYPHS.open} {opts} bare /></a
        >{/if}</div
    >{:else if s.kind === 'ask'}<div class="pg-st" data-done={s.done ? '' : undefined}
      ><Glyph name={s.done ? RECAP_GLYPHS.ok : RECAP_GLYPHS.hand} {opts} cls="pg-sti" /><span class="pg-rm"><span class="pg-rt">{s.title}</span></span>{#if s.done}<span
          class="pg-due"
          data-tone="good">{RECAP_WORDS.decided}</span
        >{:else}<a class="pg-cap" data-sm="" href="#{askAnchor(s.ref)}">{RECAP_WORDS.answer}</a>{/if}</div
    >{:else}<div class="pg-st"
      ><span class="pg-sti" aria-hidden="true"><span class="pg-dot"></span></span><span class="pg-rm"><span class="pg-rt">{s.title}</span></span>{@render due(s.due, s.late)}</div
    >{/if}{/snippet}

<div class="pg-b" id={id ?? undefined}
  >{#if plan.head}<Head head={plan.head} {opts} />{/if}<section class="pg-tile pg-next"
    >{#if plan.whos.length > 1}<div class="pg-seg pg-who" role="group" aria-label={RECAP_WORDS.who}
        >{#each plan.whos as w}<button type="button" aria-pressed={w.who === who} onclick={() => (chosen = w.who)}>{w.label}<span class="n">{counts[w.who]}</span></button>{/each}</div
      >{/if}{#each plan.groups as g}<div class="pg-grp" data-who={g.who} data-whose={plan.whos.find((w) => w.who === g.who)?.label} hidden={g.who !== who}
        ><p class="pg-grph"><span>{g.title}</span><span class="n">{g.steps.length}</span></p>{#each g.steps as s}{@render step(s, g.who)}{/each}</div
      >{/each}{#if plan.missing}<p class="pg-none">{RECAP_WORDS.missing}</p>{/if}</section
  ></div
>

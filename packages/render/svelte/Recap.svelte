<!--
  `lede`, `numbers`, `prose`, `asks`, `shipped`, `compare`, `shots`, `next`, `dates`, `provenance`: the kinds a recap,
  a plan or a report is written in, drawn from the one plan in `src/recap.ts`, to the tree `recapHTML` writes. The
  agent sent data; every colour, chart, fold and control here is BrainDog's, the same on the web and on a phone, in
  light and in dark (`packages/skin/kinds/recap.css`).

  What a reader can do on the page (answer an ask, tick a step) is the host's to say (`opts.recap`): with nothing
  handed, the page is drawn as printed. A plan's own kinds are drawn by `Plan.svelte`, in the same frame.
-->
<script lang="ts">
  import { inline } from '../src/inline.ts';
  import type { Block } from '../src/parse.ts';
  import type { RenderOptions } from '../src/html.ts';
  import {
    RECAP_GLYPHS,
    RECAP_WORDS,
    anchorOf,
    asksPlan,
    comparePlan,
    datesPlan,
    jumpTo,
    nextPlan,
    numbersPlan,
    prosePlan,
    provenancePlan,
    recapOf,
    shippedPlan,
    shotsPlan,
    type RecapHead,
  } from '../src/recap.ts';
  import Text from './Text.svelte';
  import Glyph from './recap/Glyph.svelte';
  import Head from './recap/Head.svelte';
  import Chart from './recap/Chart.svelte';
  import Ask from './recap/Ask.svelte';
  import Area from './recap/Area.svelte';
  import Compare from './recap/Compare.svelte';
  import Shots from './recap/Shots.svelte';
  import Next from './recap/Next.svelte';
  import Plan from './Plan.svelte';

  let { block, opts = {} }: { block: Block; opts?: RenderOptions } = $props();

  const r = $derived(recapOf(block));
  const id = $derived(r ? (anchorOf(r) ?? undefined) : undefined);
  const headOf = (raw: Readonly<Record<string, unknown>>): RecapHead => (typeof raw.heading === 'string' && raw.heading.trim() !== '' ? { heading: raw.heading, count: null, body: typeof raw.body === 'string' && raw.body.trim() !== '' ? raw.body : null, work: null } : null);
</script>

{#snippet head(h: RecapHead)}{#if h}<Head head={h} {opts} />{/if}{/snippet}

{#if r}
  {#if block.kind === 'lede'}<p class="pg-lede" {id}><Text nodes={inline(String(r.body ?? ''), opts)} {opts} /></p
    >{:else if block.kind === 'numbers'}{@const p = numbersPlan(r, opts)}<div class="pg-b" {id}
      >{@render head(p.head)}<div class="pg-nums"
        >{#each p.tiles as t}{#snippet inner()}<span class="pg-ntl"
              >{#if t.icon}<Glyph name={t.icon} {opts} />{/if}<span>{t.label}</span></span
            ><span class="pg-fig"
              >{#if t.from !== null}<s>{t.from}</s><Glyph name={RECAP_GLYPHS.jump} {opts} />{/if}<b>{t.value}{#if t.unit}<small>{' '}{t.unit}</small>{/if}</b
              >{#if t.of !== null}<em>{t.of}</em>{/if}</span
            >{#if t.line}<span class="pg-dl" data-tone={t.tone ?? undefined}><Text nodes={inline(t.line, opts)} {opts} /></span>{/if}{#if t.chart}<span class="pg-chw"
                ><Chart chart={t.chart} /></span
              >{/if}{#if t.source}<span class="pg-src">{t.source}</span>{/if}{/snippet}{#if t.jump}<a class="pg-tile pg-nt" href={jumpTo(t.jump)}>{@render inner()}</a
            >{:else}<div class="pg-tile pg-nt">{@render inner()}</div>{/if}{/each}</div
      ></div
    >{:else if block.kind === 'prose'}{@const p = prosePlan(r)}<div class="pg-b" {id}
      >{@render head(p.head)}<section class="pg-tile pg-short"
        ><ul>
          {#each p.lines as l}<li
              ><span><Text nodes={inline(l.text, opts)} {opts} /></span>{#if l.jump}<a class="pg-go" href={jumpTo(l.jump)} aria-label={RECAP_WORDS.seeBelow}
                  ><Glyph name={RECAP_GLYPHS.jump} {opts} bare /></a
                >{/if}</li
            >{/each}
        </ul></section
      ></div
    >{:else if block.kind === 'asks'}{@const p = asksPlan(r, opts)}<div class="pg-b" {id}
      >{@render head(p.head)}<section class="pg-tile pg-asks"
        >{#each p.asks as a}<Ask ask={a} {opts} />{/each}{#if p.hidden}<p class="pg-none">{RECAP_WORDS.notYours}</p>{/if}</section
      ></div
    >{:else if block.kind === 'shipped'}<Area plan={shippedPlan(r, opts)} {opts} />{:else if block.kind === 'compare'}<div class="pg-b" {id}
      >{@render head(headOf(r))}<section class="pg-tile pg-cmpt"><Compare plan={comparePlan(r.parts, r.shape, r.like, opts)} {opts} /></section></div
    >{:else if block.kind === 'shots'}<div class="pg-b" {id}
      >{@render head(headOf(r))}<section class="pg-tile pg-shots"><Shots plan={shotsPlan(r.parts, r.shape, r.show, opts)} {opts} /></section></div
    >{:else if block.kind === 'next'}<Next plan={nextPlan(r, opts)} id={id ?? null} {opts} />{:else if block.kind === 'dates'}{@const p = datesPlan(r, opts)}<div class="pg-b" {id}
      >{@render head(p.head)}<section class="pg-tile pg-tl"
        ><div class="pg-tls" aria-hidden="true"
          ><span class="pg-ax"></span>{#each p.events as e}<i style="--x:{e.left}" data-now={e.now ? '' : undefined}></i>{/each}{#each p.marks as m}<span
              class="pg-m"
              style="--x:{m.left}"
              data-end={m.end ? '' : undefined}>{m.label}</span
            >{/each}</div
        ><ol class="pg-tlrows">
          {#each p.events as e}<li class="pg-tlr" data-now={e.now ? '' : undefined}
              ><span class="d"><b>{e.day}</b><i>{e.weekday}</i></span><span class="pg-pt" aria-hidden="true"></span><span class="t"><Text nodes={inline(e.text, opts)} {opts} /></span></li
            >{/each}
        </ol></section
      ></div
    >{:else if block.kind === 'provenance'}{@const p = provenancePlan(r, opts)}<div class="pg-b" {id}
      >{@render head(p.head)}<section class="pg-tile pg-prov"
        ><div>
          <p class="pg-pvh"><Glyph name={RECAP_GLYPHS.ok} {opts} />{RECAP_WORDS.read}</p>
          <ul>
            {#each p.read as l}<li>{#if l.href}<a href={l.href} rel="noreferrer"><Text nodes={inline(l.text, opts)} {opts} /></a>{:else}<Text nodes={inline(l.text, opts)} {opts} />{/if}</li>{/each}
          </ul>
        </div><div data-no="">
          <p class="pg-pvh"><Glyph name={RECAP_GLYPHS.wait} {opts} />{RECAP_WORDS.unchecked}</p>
          {#if p.unchecked.length}<ul>
              {#each p.unchecked as l}<li>{#if l.href}<a href={l.href} rel="noreferrer"><Text nodes={inline(l.text, opts)} {opts} /></a>{:else}<Text nodes={inline(l.text, opts)} {opts} />{/if}</li>{/each}
            </ul>{:else}<p class="pg-none">{RECAP_WORDS.nothingUnchecked}</p>{/if}
        </div></section
      ></div
    >{:else}<Plan {block} {opts} />{/if}
{/if}

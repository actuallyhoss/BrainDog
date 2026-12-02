<!--
  A plan's stages, as `stagesHTML` in `src/plan.ts` writes them: the road to scale (each stage as long as its days,
  today a dot on it, the last go-or-stop day a diamond at its end, the days and months under it), then a card for each
  stage. The one under way is open; each says what it is, its picture, what it passes on and when it stops.

  A PASS MARK IS A TARGET until the record reads it: the bar shows where the mark is set and where the stage stops, and
  only a reading bound to the record puts today's number on it.
-->
<script lang="ts">
  import { inline } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import type { Raw, Shot } from '../../src/recap.ts';
  import { PLAN_GLYPHS, PLAN_WORDS, stagesPlan, type Mark } from '../../src/plan.ts';
  import Text from '../Text.svelte';
  import Glyph from '../recap/Glyph.svelte';
  import Head from '../recap/Head.svelte';
  import Light from '../recap/Light.svelte';

  let { r, id, opts = {} }: { r: Raw; id?: string | undefined; opts?: RenderOptions } = $props();

  const p = $derived(stagesPlan(r, opts));
  const shots = $derived(p.stages.flatMap((s) => (s.picture?.src ? [s.picture] : [])));
  let open = $state<number | null>(null);

  function show(e: MouseEvent, shot: Shot): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    open = shots.indexOf(shot);
  }
</script>

{#snippet mark(m: Mark)}{#if m.type === 'call'}<div class="pg-mk"
      ><span class="pg-mkc" data-on={m.done ? '' : undefined}>{#if m.done}<Glyph name={PLAN_GLYPHS.ok} {opts} bare />{/if}</span><span class="pg-mkt">{m.text}</span
      >{#if m.ask}{#if m.ask.open}<a class="pg-cap" data-sm="" href="#{m.ask.anchor}">{PLAN_WORDS.answer}</a>{:else}<span class="pg-mkv" data-tone="good"
            >{PLAN_WORDS.settled}</span
          >{/if}{/if}</div
    >{:else}<div class="pg-mk pg-num" data-met={m.met === null ? undefined : m.met ? 'yes' : 'no'}
      ><span class="pg-mkt">{m.text}{#if m.note}<i>{m.note}</i>{/if}{#if m.reading}<i class="pg-mkr">{m.reading}</i>{/if}</span
      >{#if m.chart.type === 'dots'}<span class="pg-mdots" aria-hidden="true"
          >{#each m.chart.dots as d}<i data-need={d.need ? '' : undefined} data-have={d.have ? '' : undefined}></i>{/each}</span
        >{:else}<span class="pg-bul" aria-hidden="true"
          >{#each m.chart.zones as z}<i data-zone={z.zone} style="left:{z.left};width:{z.width}"></i>{/each}<b style="left:{m.chart.pass}"></b>{#if m.chart.now}<em
              style="left:{m.chart.now}"
            ></em>{/if}</span
        >{/if}<span class="pg-mkv"><b>{m.target}</b>{#if m.stop}<i>{m.stop}</i>{/if}</span></div
    >{/if}{/snippet}

<div class="pg-b" {id}
  >{#if p.head}<Head head={p.head} {opts} />{/if}{#if p.road}{@const road = p.road}<section class="pg-tile pg-road"
      ><div class="pg-rdw"
        ><div class="pg-rdbar"
          >{#if road.lead > 0}<span class="pg-rdgap" style="flex:{road.lead}"></span>{/if}{#each road.segs as s}{#if s.gap > 0}<span class="pg-rdgap" style="flex:{s.gap}"></span>{/if}<a
              class="pg-rdseg"
              href={s.href}
              style="flex:{s.flex}"
              data-state={s.state}
              title={s.name}><span class="w">{s.name}</span><span class="p">{s.n}</span></a
            >{/each}{#if road.now}<span class="pg-rdnow" data-over={road.over ? '' : undefined} style="left:{road.now}" title={PLAN_WORDS.today}></span>{/if}<span class="pg-rdgate" title={road.gate}></span></div
        ><div class="pg-rdax">{#each road.ticks as t}<span class={t.cls ?? undefined} style="left:{t.left}">{t.label}</span>{/each}</div
        ><div class="pg-rdmo" aria-hidden="true">{#each road.months as m}<span style="flex:{m.flex}">{m.label}</span>{/each}</div></div
      ></section
    >{/if}<div class="pg-stages"
    >{#each p.stages as s (s.anchor)}<details class="pg-tile pg-stage" id={s.anchor} data-state={s.state} open={s.open}
        ><summary class="pg-sth"
          ><span class="pg-n">{s.n}</span><span class="pg-stt"><b>{s.name}</b><span class="pg-hw" data-tone={s.tone ?? undefined}><i></i>{s.word}</span></span><span class="pg-std"
            >{s.day}</span
          ><Glyph name={PLAN_GLYPHS.chev} {opts} cls="pg-gl pg-chev" /></summary
        ><div class="pg-stb"
          >{#if s.what || s.picture}<div class="pg-stbt"
              >{#if s.what}<p><Text nodes={inline(s.what, opts)} {opts} /></p>{/if}{#if s.picture}{@const pic = s.picture}{#if pic.src}<a
                    class="pg-th pg-stfig"
                    href={pic.src}
                    style="aspect-ratio:{pic.ratio}"
                    onclick={(e) => show(e, pic)}><img src={pic.src} alt={pic.alt} loading="lazy" decoding="async" /></a
                  >{:else}<span class="pg-th pg-stfig" style="aspect-ratio:{pic.ratio}"></span>{/if}{/if}</div
            >{/if}<p class="pg-mkh">{PLAN_WORDS.passesWhen}</p><div class="pg-mks">{#each s.marks as m}{@render mark(m)}{/each}</div><p class="pg-mkn"
            ><Glyph name={PLAN_GLYPHS.target} {opts} /><span>{s.note}</span></p
          >{#if s.fail}<p class="pg-fail"><Glyph name={PLAN_GLYPHS.fail} {opts} /><span><Text nodes={inline(s.fail, opts)} {opts} /></span></p>{/if}</div
        ></details
      >{/each}</div
  ></div
>
{#if open !== null}<Light {shots} at={open} {opts} onclose={() => (open = null)} />{/if}

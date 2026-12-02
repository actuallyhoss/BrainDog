<!--
  A figure's small chart, as `chartHTML` in `src/recap.ts` writes it: dots for a count of things each good or not,
  two bars for before and now, a run of steps from one value to another, bars side by side, or a field of dots for a
  share of a whole. Every length and place is the plan's; the skin paints them.
-->
<script lang="ts">
  import type { Chart } from '../../src/recap.ts';

  let { chart }: { chart: Chart } = $props();
</script>

{#if chart.type === 'dots'}<svg class="pg-svg pg-sdots" viewBox="0 0 {chart.width} 12" style="--w:{chart.width}" aria-hidden="true"
    >{#each chart.dots as d}<circle cx={d.x} cy="6" r={d.r} data-tone={d.tone}></circle>{/each}</svg
  >{:else if chart.type === 'two' || chart.type === 'bars'}<span class="pg-mini" data-wide={chart.type === 'bars' ? '' : undefined}
    >{#each chart.rows as r}<span class="r"><em>{r.label}</em><span class="pg-bar"><i style="--w:{r.width}" data-tone={r.tone}></i></span><b>{r.value}</b></span>{/each}</span
  >{:else if chart.type === 'range'}<svg class="pg-svg pg-srange" viewBox="0 0 200 30" aria-hidden="true"
    ><path d="M8 9H192"></path>{#each chart.dots as d}<circle cx={d.x} cy="9" r={d.end ? '5' : '2.6'} data-end={d.end ?? undefined}></circle>{/each}<text x="2" y="28">{chart.from}</text><text
      x="198"
      y="28"
      text-anchor="end">{chart.to}</text
    ></svg
  >{:else if chart.type === 'share'}<svg class="pg-svg pg-sshare" viewBox="0 0 180 {chart.height}" data-tone={chart.tone} aria-hidden="true"
    >{#each chart.dots as d}<circle cx={d.x} cy={d.y} r={d.on ? '1.35' : '1.9'} data-on={d.on ? '' : undefined}></circle>{/each}</svg
  >{/if}

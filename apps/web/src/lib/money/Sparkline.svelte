<!--
  A FIGURE'S WALK AS A SMALL LINE (the Money board of 2 Dec): the values oldest first, drawn edge to edge in the tile's
  width, and the area under them a wash of the line's own colour. What the line says is the
  sentence beside it and the `label` a screen reader reads; the line draws no numbers of its own.
-->
<script lang="ts">
  /* `color` the line's own, where it is not the board's teal: a gold price's yellow (`--cat-yellow`). */
  let { values, label, height = 56, color }: { values: readonly number[]; label: string; height?: number; color?: string | undefined } = $props();

  const W = 300;
  const shape = $derived.by(() => {
    if (values.length < 2) return null;
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const span = hi - lo || 1;
    const pad = 4;
    const pts = values.map((v, i) => [(i / (values.length - 1)) * W, pad + (1 - (v - lo) / span) * (height - pad * 2)] as const);
    const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    return { line, area: `${line} L${W} ${height} L0 ${height} Z` };
  });
</script>

{#if shape}
  <svg class="sparkline" viewBox="0 0 {W} {height}" preserveAspectRatio="none" role="img" aria-label={label} style:block-size="{height}px" style:color={color}>
    <path class="area" d={shape.area} />
    <path class="stroke" d={shape.line} vector-effect="non-scaling-stroke" />
  </svg>
{/if}

<style>
  .sparkline {
    display: block;
    inline-size: 100%;
    overflow: visible;
    color: var(--cat-teal);
  }

  .area {
    fill: currentColor;
    opacity: 0.12;
  }

  .stroke {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
  }
</style>

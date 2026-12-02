<!--
  MONEY'S OWN PAGE, ONCE ITS LEAD WALKS AHEAD (`home.ts`): the board (`Board.svelte`) as soon as the record's ledger is
  known. The ledger is found by the quick-add host, mounted here as every declared page mounts one; until it answers the
  page's head stands, and a record that keeps no ledger is handed back to its own blocks (`onnot`).
-->
<script lang="ts">
  import { apiBase } from '$lib/at.ts';
  import type { LivePage } from '../record/page-live.ts';
  import PageHead from '../ui/PageHead.svelte';
  import Board from './Board.svelte';
  import QuickHost from './QuickHost.svelte';
  import { quick } from './quick.svelte.ts';

  let { home, title, got, onnot }: { home: string; title: string; got: LivePage; onnot: () => void } = $props();

  const ledger = $derived(quick.base === apiBase() ? quick.ledger : null);
  $effect(() => {
    if (ledger === null && quick.settled === apiBase()) onnot();
  });
</script>

<QuickHost />
{#if ledger}
  <Board {home} {title} {got} {ledger} />
{:else}
  <PageHead {title} sentence="" />
{/if}

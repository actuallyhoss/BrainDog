<!--
  A `month` BLOCK ON A PAGE: the board the record answered in the page's own read, with what needs the reader read as
  Work reads it, for this month's board only. Fetched with the block (`BlockSlot.svelte`), never with the app.
-->
<script lang="ts">
  import type { MonthBoard as Board } from '@braindog/kernel';
  import { recordToday } from '../record/zone.ts';
  import MonthBoard from './MonthBoard.svelte';
  import { readNeeds, type MonthNeeds } from './needs.ts';

  let { board }: { board: Board } = $props();

  let needs = $state.raw<MonthNeeds | null>(null);
  $effect(() => {
    const ref = board.about?.ref ?? null;
    if (!board.current) {
      needs = null;
      return;
    }
    const m = ref === null ? null : /^([a-z][a-z0-9_]*)#(\d+)$/u.exec(ref);
    let gone = false;
    void readNeeds(m ? { register: m[1]!, seq: Number(m[2]), spoken: ref! } : null, recordToday()).then((got) => {
      if (!gone) needs = got;
    });
    return () => {
      gone = true;
    };
  });
</script>

<MonthBoard {board} {needs} />

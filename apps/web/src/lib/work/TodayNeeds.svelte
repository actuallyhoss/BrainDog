<!--
  WHAT NEEDS YOU, AS WORK READS IT, FOR TODAY'S TOP (the rewrite of 2 Dec): the same items in the same order as Work
  (`needs.ts`), read once and kept for the tab under Work's own name, so opening Work after Today reads nothing again.

  IT DRAWS ONLY THE ROWS (`AskRow`), the first `most` answered where they stand; the tile round them, its heading and
  its foot are Today's, handed the view through `children`. What an agent asked back is left to the foot Today hands
  in, so nothing is said twice.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { untrack } from 'svelte';
  import { apiBase } from '$lib/at.ts';
  import { keep, keptAnswer } from '$lib/data/kept.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import { listen } from '$lib/page/listen.svelte.ts';
  import type { Identity } from '$lib/record/api.ts';
  import type { Entry } from '$lib/record/schema.ts';
  import AskRow from './AskRow.svelte';
  import { dayOf } from './board.ts';
  import { WORK_KEPT, needsOf, needsTotal, type NeedsView } from './needs.ts';
  import { drawingNeeds, heardNeeds } from './needs-heard.svelte.ts';
  import { markNow, marksHeld } from './held.ts';
  import { toldHeard, toldNow } from '$lib/home/told-now.svelte.ts';
  import { readWorkOrNeeds, type WorkRead } from './read.ts';
  import { page } from '$app/state';
  import { workOf } from '$lib/nav.ts';
  import { sortWork, type WhoseContext } from './whose.ts';

  let { now, most = 3, children }: { now: number; most?: number; children: Snippet<[NeedsView]> } = $props();

  const today = $derived(dayOf(now));
  let read = $state.raw<WorkRead | null>(null);
  /* ASKED AND ANSWERED OR NOT: a read that failed draws no skeleton for ever, only what the foot knows. */
  let asked = $state(false);
  /* ANSWERED HERE, by key, with when the answer landed, until a read asked after it lands (`held.ts`). */
  let answered = $state<Record<string, number>>({});
  /* THE NEWEST READ ASKED: an older one landing after it is dropped. */
  let started = 0;

  async function load(): Promise<void> {
    const version = live.version;
    const mine = ++started;
    const from = markNow();
    const got = await readWorkOrNeeds(today).catch(() => null);
    if (mine !== started) return;
    asked = true;
    if (got === null) return;
    read = got;
    answered = marksHeld(answered, from);
    keep(WORK_KEPT, apiBase(), version, { ok: true, value: got });
  }

  const ctx = $derived<WhoseContext>({ today, me: read?.me ?? new Set(), sessions: read?.sessions ?? [] });
  const needs = $derived.by(() => {
    if (!read) return [];
    const sorted = sortWork(read.open, read.shape, ctx);
    return needsOf(read, read.open, sorted, ctx, (key) => answered[key] !== undefined);
  });
  /* WHAT AN AGENT ASKED BACK IS THE FOOT'S, answered there; the rest are drawn here. */
  const mine = $derived(needs.filter((n) => !n.key.startsWith('m:')));
  const drawn = $derived(mine.slice(0, most));

  const proj = (seq: number | null): { name: string; identity: Identity | null } | null => {
    if (seq === null || !read?.shape.project) return null;
    const key = `${read.shape.project.to}#${seq}`;
    const name = read.names.get(key);
    return name ? { name, identity: (read.names as { marks?: ReadonlyMap<string, Identity> }).marks?.get(key) ?? null } : null;
  };

  function land(e: Entry): void {
    if (!read) return;
    const at = read.open.findIndex((r) => r.seq === e.seq);
    read = { ...read, open: at < 0 ? [e, ...read.open] : read.open.map((r) => (r.seq === e.seq ? e : r)) };
  }

  $effect(() => {
    untrack(() => {
      const was = keptAnswer<WorkRead>(WORK_KEPT, apiBase(), live.version);
      if (was !== null && was.got.ok) read = was.got.value;
      if (was === null || !was.fresh) void load();
    });
  });

  /* THE RECORD MOVED: what waits is read again. */
  let busy = 0;
  listen(
    async () => {
      busy += 1;
      try {
        await load();
      } finally {
        busy -= 1;
      }
    },
    () => busy > 0,
  );

  /* WHAT AN AGENT ASKED BACK IS COUNTED AS THE FOOT DRAWS IT, from the shell's list (`told-now`): answered there it leaves
     that list at once, and the count with it. Before the shell has heard it, this read's own. */
  const toldN = $derived(toldHeard() ? toldNow().needs.length : needs.length - mine.length);
  const total = $derived(read ? needsTotal(read, mine) + toldN : 0);
  /* THE SHELL'S BADGE SAYS THIS NUMBER (`needs-heard`), and does not read Work again while this tile is drawn. */
  $effect(() => drawingNeeds());
  $effect(() => {
    if (read) heardNeeds(total);
  });
  /* NOT READ IS NOT NOTHING: a read that failed, or the tasks of a record that holds some, unread, is said as such. */
  const holds = $derived(workOf((page.data as { index?: { registers?: { id: string; count: number }[] } } | undefined)?.index?.registers ?? []) !== null);
  const failed = $derived(!asked ? null : read === null ? 'all' : read.tasks === false && holds ? 'tasks' : null);
  const view = $derived<NeedsView>({ reading: read === null && !asked, failed, total, drawn: drawn.length, more: mine.length - drawn.length, rows });
</script>

{#snippet rows()}
  <div class="needs-list">
    {#each drawn as n (n.key)}
      <!-- A ROW OF THE PAGE'S CURSOR (`PageBody`, `data-home-top`): `j` stops here and a number answers it. -->
      <div class="need" data-row={n.key}>
        <AskRow
          id={n.id}
          item={n.item}
          project={proj(n.project)}
          onanswered={(key, entry) => {
            if (entry) land(entry);
            if (key !== null) answered[n.key] = markNow();
            else delete answered[n.key];
          }}
        />
      </div>
    {/each}
  </div>
{/snippet}

{@render children(view)}

<style>
  .needs-list {
    display: flex;
    flex-direction: column;
  }

  .need {
    display: flex;
    flex-direction: column;
    padding-block: 12px;
    border-block-start: 1px solid var(--sep);
  }

  .need:first-child {
    padding-block-start: 0;
    border-block-start: 0;
  }

  .need > :global(.ask) {
    flex: 1;
  }

  /* THE ROW CURSOR'S RING, as the page draws it on the board's rows. */
  .need:global([data-row-cursor]) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
    border-radius: var(--r-xs);
  }
</style>

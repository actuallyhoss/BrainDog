<!--
  A PROJECT'S OWN PAGES (the rewrite of 2 Dec): its recaps, plans and reports as the record lists them (`docPages`), the
  newest first, each saying what kind it is and when it was written, and New where this reader has not read it yet.

  A record that answers no pages, or none of this project's, draws nothing here: the tile is not an empty state.

  AND ONE QUIET LINE WHEN ITS WEEKLY RECAP STOPPED after two went unread (`agents.recaps_off`, `recaps-live.ts`), with the
  press that turns it back on. Never a bell, never a mail: the project says so here, once.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { page } from '$app/state';
  import { apiBase, at } from '$lib/at.ts';
  import { isNew } from './doc-seen.ts';
  import { storeOf } from './byline.ts';
  import { writtenWords } from './doc.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import Tile from '$lib/ui/Tile.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import { RECAPS_OFF_PREF, offOf, recapWords } from '$lib/record/recaps-live.ts';

  let { name, key, now }: { name: string; key: string; now: number } = $props();

  type Doc = { slug: string; title: string; kind: string; project: string | null; project_ref: string | null; version: number; written: string | null; waits: number };
  const SHOWN = 4;
  const KIND: Readonly<Record<string, string>> = { recap: 'Recap', plan: 'Plan', report: 'Report' };

  let docs = $state.raw<Doc[]>([]);
  $effect(() => {
    void key;
    untrack(() => {
      void import('@braindog/client')
        .then(({ createClient }) => createClient({ base: apiBase() }).docPages())
        .then((out) => (docs = out.ok ? (out.value.pages as Doc[]) : []))
        .catch(() => (docs = []));
    });
  });

  /* WHETHER THIS PROJECT'S WEEKLY RECAP STOPPED, as his prefs say it, and what his press here kept since. */
  const prefs = $derived((page.data as { me?: { prefs?: Record<string, unknown> } }).me?.prefs);
  let backOn = $state(false);
  let turning = $state(false);
  const stopped = $derived(!backOn && Object.hasOwn(offOf(prefs), key));
  async function turnBackOn(): Promise<void> {
    if (turning) return;
    turning = true;
    const rest = Object.fromEntries(Object.entries(offOf(prefs)).filter(([k]) => k !== key));
    const out = await import('@braindog/client')
      .then(({ createClient }) => createClient({ base: apiBase() }).setPref(RECAPS_OFF_PREF as never, (Object.keys(rest).length === 0 ? null : rest) as never))
      .catch(() => null);
    turning = false;
    if (out?.ok) backOn = true;
  }

  const store = storeOf();
  const opts = $derived({ now, zone: recordZone() });
  const mine = $derived(docs.filter((p) => p.project_ref === key || (p.project !== null && p.project === name)).sort((a, b) => (b.written ?? '').localeCompare(a.written ?? '')));
  const icon = (kind: string): 'history' | 'flag' | 'doc' => (kind === 'recap' ? 'history' : kind === 'plan' ? 'flag' : 'doc');
  const subOf = (p: Doc): string => [KIND[p.kind] ?? 'Page', p.written ? writtenWords(p.written, opts) : '', p.waits > 0 ? `${p.waits} wait on you` : ''].filter(Boolean).join(' · ');
</script>

{#if mine.length > 0}
  <Tile icon="doc" title="Pages" count={mine.length} href="/pages" hrefLabel="All" class="t-pages" id="part-pages" data-part="Pages" data-part-icon="doc">
    <ul class="d-list">
      {#each mine.slice(0, SHOWN) as p (p.slug)}
        <li>
          <a class="d-row" href={at(`/p/${p.slug}`)}>
            <Icon name={icon(p.kind)} size="s" />
            <span class="d-words"><span class="d-title own-dir">{p.title}</span><span class="d-sub">{subOf(p)}</span></span>
            {#if isNew(p, store, now)}<span class="d-new">New</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
    {#if stopped}
      <p class="d-off" data-part="recaps-off">
        <Icon name="history" size="s" /><span>{recapWords.quiet}</span>
        <button type="button" class="d-back" disabled={turning} onclick={() => void turnBackOn()}>{recapWords.turnBackOn}</button>
      </p>
    {/if}
  </Tile>
{/if}

<style>
  .d-list {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .d-row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    padding: 8px 0;
    color: var(--ink-3);
    text-decoration: none;
  }

  .d-words {
    display: grid;
    min-inline-size: 0;
  }

  .d-title {
    overflow: hidden;
    color: var(--ink);
    font-size: var(--fs-ctl);
    line-height: 1.4;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .d-sub {
    color: var(--ink-3);
    font-size: var(--fs-meta);
    line-height: 1.4;
  }

  .d-off {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    align-items: center;
    margin: 8px 0 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    line-height: 1.4;
  }

  .d-back {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  .d-new {
    color: var(--red);
    font-size: var(--fs-cap);
    font-weight: var(--fw-semi);
  }

  @media (hover: hover) and (pointer: fine) {
    .d-row:hover .d-title {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }
</style>

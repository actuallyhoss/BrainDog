<!--
  EACH PERSON'S CLAUDE DUET, IN PEOPLE AND SHARING (the Duet build of 12 Dec): on a record with a team, every person
  whose Duet works here, with when it last checked in and what it last did. One Duet a person, its newest session.

  WHAT IT READS: the runs said to be Duet (`list` of `session`, `agent` is `duet`), the keys they signed in with
  (`listTokens`, which names whose each key is), and today's `presence` for the exact time of the last check. All three
  are the owner's reads. A record with no Duet, or a host older than Duet, draws nothing at all.
-->
<script lang="ts">
  import { createClient } from '@braindog/client';
  import { apiBase } from '$lib/at.ts';
  import AgentMark from '$lib/ui/AgentMark.svelte';
  import Face from '$lib/ui/Face.svelte';
  import Tile from '$lib/ui/Tile.svelte';
  import { recordZone } from '$lib/record/zone.ts';
  import { recordNow } from '$lib/record/boot-live.ts';
  import { clock } from '$lib/agents/board.ts';
  import { teamDuetsOf, teamWords as w, type TeamDuet } from './team-duets.ts';

  let { me, names }: { me: string | null; names: ReadonlyMap<string, string> } = $props();

  let duets = $state<TeamDuet[]>([]);
  const zone = recordZone();

  $effect(() => {
    const c = createClient({ base: apiBase() });
    void Promise.all([
      c.list({ register: 'session', where: { field: 'agent', is: 'duet' }, order: [{ field: 'last_seen', dir: 'desc' }], limit: 100 }).catch(() => null),
      c.listTokens().catch(() => null),
      c.presence().catch(() => null),
    ]).then(([runs, keys, here]) => {
      duets = teamDuetsOf({
        runs: runs?.ok ? runs.value.rows : [],
        tokens: keys?.ok ? (keys.value as unknown[]) : [],
        presence: here?.ok && Array.isArray(here.value) ? here.value : [],
        names,
        me,
      });
    });
  });

  const when = (d: TeamDuet): string => clock(d.at, recordNow(), zone);
</script>

{#if duets.length > 0}
  <Tile icon="people" class="section" data-surface="tile" title={w.title} count={duets.length}>
    <div class="section-body">
      <p class="td-hint">{w.hint}</p>
      <ul class="team-duets">
        {#each duets as d (d.person)}
          <li class="td">
            <span class="td-who">
              <Face name={d.you ? w.youName : d.name} you={d.you} kind="person" />
              <span class="td-name">{d.you ? w.youName : d.name}</span>
            </span>
            <span class="td-duet">
              <span class="td-head"
                ><span class="td-mark"><AgentMark kind="duet" size="s" /></span><b>{w.theirs(d.first, d.you)}</b><span class="td-sep" aria-hidden="true">{' · '}</span
                ><span>{d.checked ? w.lastCheck(when(d)) : w.lastHeard(when(d))}</span></span
              >
              {#if d.did}<span class="td-did">{d.did}</span>{/if}
            </span>
          </li>
        {/each}
      </ul>
    </div>
  </Tile>
{/if}

<style>
  .td-hint {
    margin: 0 0 var(--sp-2);
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: var(--lead-meta, 18px);
  }

  .team-duets {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* ONE PERSON A ROW: who on the left, their Duet on the right; stacked on a phone. */
  .td {
    display: grid;
    grid-template-columns: minmax(160px, 220px) minmax(0, 1fr);
    gap: var(--sp-2) var(--sp-4);
    align-items: start;
    padding-block: var(--sp-3);
    border-block-start: 1px solid var(--rule);
  }

  .td:first-child {
    border-block-start: 0;
  }

  @media (width < 640px) {
    .td {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .td-who {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-inline-size: 0;
  }

  .td-name {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-inline-size: 0;
    color: var(--ink);
    font-size: var(--fs-body);
    font-weight: var(--fw-medium, 500);
  }

  .td-duet {
    display: grid;
    gap: 2px;
    min-inline-size: 0;
  }

  .td-head {
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: 20px;
  }

  .td-head b {
    color: var(--ink);
    font-weight: var(--fw-semi, 600);
  }

  .td-mark {
    display: inline-block;
    margin-inline-end: 6px;
    vertical-align: -2px;
  }

  .td-mark :global(.agent-mark) {
    display: block;
    inline-size: 14px;
    block-size: 14px;
  }

  .td-sep {
    color: var(--ink-3);
  }

  .td-did {
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: var(--lead-meta, 18px);
  }
</style>

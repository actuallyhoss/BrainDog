<!--
  WHAT A TURN LEFT BEHIND, UNDER ITS ANSWER (the conversation of 2 Dec): the screenshots it took, each one opening
  larger; what it shipped; a page it made, which opens here; a draft it left for him to send; the question it asked;
  and a message it passed to or from another session. Screenshots side by side, the rest one card each.
-->
<script lang="ts">
  import { apiBase, at } from '$lib/at.ts';
  import Icon from '../ui/Icon.svelte';
  import AskCard from './AskCard.svelte';
  import { clock } from './board.ts';
  import type { Asking, Card } from './convo-shape.ts';

  let {
    cards,
    now,
    asking = null,
    owner = false,
    onzoom,
    onanswered,
  }: {
    cards: readonly Card[];
    now: number;
    /** The question the session waits on, drawn where its card is. */
    asking?: Asking | null;
    owner?: boolean;
    onzoom: (shot: { sha: string; caption: string }) => void;
    onanswered?: (() => void) | undefined;
  } = $props();

  const words = {
    enlarge: (what: string) => `Enlarge: ${what}`,
    picture: 'A screenshot',
    pageMade: 'Page made',
    version: (n: number) => `version ${n.toLocaleString('en-US')}`,
    opensHere: 'It opens here in BrainDog.',
    draft: 'Draft, you send it',
    stays: (where: string) => `It stays a draft until you press send in ${where}.`,
    failed: 'did not finish',
    asked: 'It asked you something here. That question is answered or closed.',
    to: (name: string) => `To the ${name} session`,
    from: (name: string) => `From the ${name} session`,
    delivered: (t: string) => `Delivered ${t}`,
    read: (t: string) => `read ${t}`,
    answered: (t: string) => `answered ${t}`,
    waiting: 'Not delivered yet',
  } as const;

  const shots = $derived(cards.flatMap((c) => (c.kind === 'shot' ? [c] : [])));
  const ships = $derived(cards.flatMap((c) => (c.kind === 'deploy' ? [c] : [])));
  const rest = $derived(cards.filter((c) => c.kind !== 'shot' && c.kind !== 'deploy'));

  const relayStatus = (r: { delivered: string | null; read: string | null; answered: string | null }): string => {
    const parts: string[] = [];
    if (r.delivered) parts.push(words.delivered(clock(r.delivered, now)));
    if (r.read) parts.push(words.read(clock(r.read, now)));
    if (r.answered) parts.push(words.answered(clock(r.answered, now)));
    return parts.length > 0 ? parts.join(' · ') : words.waiting;
  };
</script>

{#if shots.length > 0}
  <div class="shots">
    {#each shots as s (s.sha)}
      <button type="button" class="shot" aria-label={words.enlarge(s.caption || words.picture)} onclick={() => onzoom(s)}>
        <img src="{apiBase()}/api/files/{s.sha}" alt="" loading="lazy" decoding="async" />
        {#if s.caption}<span>{s.caption}</span>{/if}
      </button>
    {/each}
  </div>
{/if}

{#if ships.length > 0}
  <div class="ship">
    {#each ships as d, i (i)}
      <div data-ok={d.ok ? '' : undefined}><Icon name={d.ok ? 'git-branch' : 'alert'} /><span><b>{d.what}</b>{#if d.at}{' '}{clock(d.at, now)}{/if}{#if !d.ok}{' · '}<span class="bad">{words.failed}</span>{/if}</span></div>
    {/each}
  </div>
{/if}

{#each rest as c, i (i)}
  {#if c.kind === 'page'}
    <a class="card go" href={at(`/p/${encodeURIComponent(c.slug)}`)}>
      <span class="cardk"><Icon name="doc" /><span>{words.pageMade}</span>{#if c.pageKind || c.version !== null}<span class="quiet">{[c.pageKind, c.version !== null ? words.version(c.version) : ''].filter(Boolean).join(' · ')}</span>{/if}</span>
      <span class="cardt">{c.title}</span>
      <span class="quiet">{words.opensHere}</span>
      <Icon name="chevron" />
    </a>
  {:else if c.kind === 'draft'}
    <div class="card">
      <span class="cardk"><Icon name="message-square" /><span>{words.draft}</span><span class="quiet">{[c.where, c.to].filter(Boolean).join(' · ')}</span></span>
      <span class="quiet">{words.stays(c.where || 'its app')}</span>
    </div>
  {:else if c.kind === 'question'}
    {#if asking && asking.id === c.id && owner}
      <div class="ask"><AskCard {asking} {onanswered} /></div>
    {:else}
      <p class="quiet asked"><Icon name="ask" />{words.asked}</p>
    {/if}
  {:else if c.kind === 'relay'}
    {@const r = c.relay}
    {@const other = r.to ?? r.from}
    <a class="mk rel go" href={at(`/agents/${other.run}`)}>
      <Icon name="messages-square" />
      <span><b>{r.to ? words.to(r.to.name) : words.from(r.from.name)}, {clock(r.at, now)}.</b> {r.text}<span class="mkst">{relayStatus(r)}</span></span>
      <Icon name="chevron" />
    </a>
  {/if}
{/each}

<style>
  .quiet {
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .shots {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin: 10px 0;
  }

  .shot {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-inline-size: 0;
    padding: 0;
    border: 0;
    background: none;
    text-align: start;
  }

  .shot img {
    display: block;
    inline-size: 100%;
    block-size: 88px;
    object-fit: cover;
    object-position: top;
    border-radius: 10px;
    background: var(--soft-fill);
    box-shadow: 0 0 0 1px var(--sep);
  }

  .shot:hover img {
    box-shadow: 0 0 0 1px var(--rule-strong);
  }

  .shot span {
    font-size: var(--fs-cap);
    line-height: 1.35;
    color: var(--ink-3);
  }

  .ship {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 10px 0;
    font-size: var(--fs-ctl);
    line-height: 1.5;
    color: var(--ink-2);
  }

  .ship > div {
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }

  .ship > div > :global(.icon) {
    flex: none;
    margin-block-start: 3px;
    color: var(--red);
  }

  .ship > div[data-ok] > :global(.icon) {
    color: var(--good);
  }

  .ship b {
    font-weight: var(--fw-semi);
    color: var(--ink);
  }

  .bad {
    color: var(--red);
  }

  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 4px;
    inline-size: 100%;
    margin: 10px 0;
    padding: 12px 14px;
    border-radius: var(--r-field);
    background: var(--tile-2);
    box-shadow: inset 0 0 0 1px var(--sep);
    color: inherit;
    text-decoration: none;
  }

  .card.go {
    padding-inline-end: 40px;
  }

  .card.go:hover {
    box-shadow: inset 0 0 0 1px var(--rule-strong);
  }

  .card.go > :global(.icon:last-child) {
    position: absolute;
    inset-inline-end: 12px;
    inset-block-start: 50%;
    margin-block-start: -8px;
    color: var(--ink-3);
  }

  .cardk {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
    color: var(--ink-2);
  }

  .cardk .quiet {
    margin-inline-start: auto;
    font-weight: var(--fw-regular);
  }

  .cardt {
    font: var(--fw-semi) var(--fs-row) / 21px var(--font-ui);
  }

  .ask {
    margin: 10px 0;
  }

  .asked {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 8px 0;
  }

  .mk {
    position: relative;
    display: flex;
    gap: 8px;
    align-items: flex-start;
    inline-size: 100%;
    margin: 4px 0 10px;
    padding: 10px 12px;
    border-radius: var(--r-field);
    background: color-mix(in srgb, var(--info) 7%, transparent);
    font-size: var(--fs-meta);
    line-height: 1.5;
    color: var(--ink-2);
    text-decoration: none;
  }

  .mk > :global(.icon:first-child) {
    flex: none;
    margin-block-start: 2px;
    color: var(--info);
  }

  .mk > :global(.icon:last-child) {
    flex: none;
    margin-block-start: 3px;
    color: var(--ink-3);
  }

  .mk > span {
    flex: 1;
    min-inline-size: 0;
  }

  .mk b {
    font-weight: var(--fw-semi);
  }

  .mkst {
    display: block;
    color: var(--ink-3);
  }

  @media (width < 900px) {
    .shots {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .shot img {
      block-size: 96px;
    }
  }
</style>

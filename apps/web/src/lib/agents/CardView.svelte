<!--
  WHAT A TURN LEFT BEHIND, UNDER ITS ANSWER (the conversation of 2 Dec): the screenshots it took, each one opening
  larger; what it shipped; a page it made, which opens here; a draft it left for him to send; the question it asked;
  and a message it passed to or from another session. Screenshots side by side, the rest one card each. What he told
  it from BrainDog and is not answered yet is his own card, with how far it got.
-->
<script lang="ts">
  import { apiBase, at } from '$lib/at.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import Icon from '../ui/Icon.svelte';
  import AskCard from './AskCard.svelte';
  import TrackLine from './TrackLine.svelte';
  import { clock, trackOf } from './board.ts';
  import { restartSaid, type Asking, type Card, type Restart, type Session } from './convo-shape.ts';

  let {
    cards,
    now,
    session = null,
    asking = null,
    owner = false,
    onzoom,
    onanswered,
  }: {
    cards: readonly Card[];
    now: number;
    /** The session these are in: a relay is said from its side, and a question with no id is answered by telling it. */
    session?: Pick<Session, 'run' | 'name' | 'state' | 'where'> | null;
    /** The question the session waits on, drawn where its card is. */
    asking?: Asking | null;
    owner?: boolean;
    onzoom: (shot: { sha: string; caption: string }) => void;
    onanswered?: (() => void) | undefined;
  } = $props();

  /* THE RECORD'S ZONE, so a time and a day break are the record's, as "today" is. */
  const zone = $derived.by(() => {
    void now;
    return recordZone();
  });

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
    askedQ: (q: string) => `It asked you: “${q}” That one is answered or closed.`,
    noFile: 'No picture was kept of this one.',
    to: (name: string) => `To the ${name} session`,
    from: (name: string) => `From the ${name} session`,
    fromYou: 'You, from BrainDog',
    delivered: (t: string) => `Delivered ${t}`,
    read: (t: string) => `read ${t}`,
    answered: (t: string) => `answered ${t}`,
    waiting: 'Not delivered yet',
  } as const;

  const shots = $derived(cards.flatMap((c) => (c.kind === 'shot' ? [c] : [])));
  const ships = $derived(cards.flatMap((c) => (c.kind === 'deploy' ? [c] : [])));
  const rest = $derived(cards.filter((c) => c.kind !== 'shot' && c.kind !== 'deploy'));

  /* THE QUESTION THIS CARD IS, when it is the one still waiting: by its id, or by its words when it has none. */
  const waiting = (c: { id: string; q: string }): boolean => !!asking && (asking.id !== '' ? asking.id === c.id : c.q !== '' && asking.q === c.q);

  const relayStatus = (r: { delivered: string | null; read: string | null; answered: string | null; restart?: Restart | null }): string => {
    const parts: string[] = r.restart ? [restartSaid(r.restart, (iso) => clock(iso, now, zone))] : [];
    if (r.delivered) parts.push(words.delivered(clock(r.delivered, now, zone)));
    if (r.read) parts.push(words.read(clock(r.read, now, zone)));
    if (r.answered) parts.push(words.answered(clock(r.answered, now, zone)));
    return parts.length > 0 ? parts.join(' · ') : words.waiting;
  };
</script>

{#if shots.length > 0}
  <div class="shots">
    {#each shots as s, i (i)}
      {#if s.sha}
        {@const sha = s.sha}
        <button type="button" class="shot" aria-label={words.enlarge(s.caption || words.picture)} onclick={() => onzoom({ sha, caption: s.caption })}>
          <img src="{apiBase()}/api/files/{sha}" alt="" loading="lazy" decoding="async" />
          {#if s.caption}<span>{s.caption}</span>{/if}
        </button>
      {:else}
        <div class="shot none" title={words.noFile}>
          <span class="blank"><Icon name="image" /></span>
          <span>{s.caption || words.picture}</span>
        </div>
      {/if}
    {/each}
  </div>
{/if}

{#if ships.length > 0}
  <div class="ship">
    {#each ships as d, i (i)}
      <div data-ok={d.ok ? '' : undefined}><Icon name={d.ok ? 'git-branch' : 'alert'} /><span><b>{d.what}</b>{#if d.at}{' '}{clock(d.at, now, zone)}{/if}{#if !d.ok}{' · '}<span class="bad">{words.failed}</span>{/if}</span></div>
    {/each}
  </div>
{/if}

{#each rest as c, i (i)}
  {#if c.kind === 'page'}
    {@const meta = [c.pageKind, c.version !== null ? words.version(c.version) : ''].filter(Boolean).join(' · ')}
    {#if c.slug}
      <a class="card go" href={at(`/p/${encodeURIComponent(c.slug)}`)}>
        <span class="cardk"><Icon name="doc" /><span>{words.pageMade}</span>{#if meta}<span class="quiet">{meta}</span>{/if}</span>
        <span class="cardt">{c.title}</span>
        <span class="quiet">{words.opensHere}</span>
        <Icon name="chevron" />
      </a>
    {:else}
      <div class="card">
        <span class="cardk"><Icon name="doc" /><span>{words.pageMade}</span>{#if meta}<span class="quiet">{meta}</span>{/if}</span>
        <span class="cardt">{c.title}</span>
      </div>
    {/if}
  {:else if c.kind === 'draft'}
    <div class="card">
      <span class="cardk"><Icon name="notebook-pen" /><span>{words.draft}</span><span class="quiet">{[c.where, c.to].filter(Boolean).join(' · ')}</span></span>
      <span class="quiet">{words.stays(c.where || 'its app')}</span>
    </div>
  {:else if c.kind === 'asks'}
    {#if asking && owner && waiting(c)}
      <div class="ask"><AskCard {asking} {session} {onanswered} /></div>
    {:else}
      <p class="quiet asked"><Icon name="ask" /><span dir="auto">{c.q ? words.askedQ(c.q) : words.asked}</span></p>
    {/if}
  {:else if c.kind === 'relay'}
    {@const r = c.relay}
    {#if r.from.run === null}
      {@const t = trackOf({ sent: r.at, delivered: r.delivered, read: r.read, answered: r.answered }, { now, zone, fresh: false, busy: session?.state === 'working', queued: false, host: session?.where.host ?? null })}
      <div class="mine">
        <span class="cardk"><Icon name="send" /><span>{words.fromYou}</span><span class="quiet">{clock(r.at, now, zone)}</span></span>
        <p class="minet" dir="auto">{r.text}</p>
        <TrackLine steps={t.steps} note={r.restart ? restartSaid(r.restart, (iso) => clock(iso, now, zone)) : t.note} held={t.held || r.restart?.state === 'held'} />
      </div>
    {:else}
      {@const out = session === null || r.from.run === session.run}
      {@const other = out ? (r.to ?? r.from) : r.from}
      <a class="mk rel go" href={at(`/agents/${other.run ?? ''}`)}>
        <Icon name="messages-square" />
        <span><b>{out && r.to ? words.to(r.to.name) : words.from(r.from.name)}, {clock(r.at, now, zone)}.</b> {r.text}<span class="mkst">{relayStatus(r)}</span></span>
        <Icon name="chevron" />
      </a>
    {/if}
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
    outline: 1px solid var(--sep);
  }

  .shot:hover img {
    outline-color: var(--rule-strong);
  }

  .shot span {
    font-size: var(--fs-cap);
    line-height: 1.35;
    color: var(--ink-3);
  }

  /* A SCREENSHOT THE RECORD KEPT NO FILE FOR: the well where it would be, and its caption. */
  .shot .blank {
    display: grid;
    place-items: center;
    block-size: 88px;
    border-radius: 10px;
    background: var(--soft-fill);
    color: var(--ink-3);
  }

  /* WHAT HE SENT FROM BRAINDOG, while it is on its way or waits for its answer. */
  .mine {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 10px 0;
    padding: 12px 14px;
    border-radius: var(--r-field);
    background: var(--tile-2);
    border: 1px solid var(--sep);
  }

  .minet {
    margin: 0;
    font-size: var(--fs-body);
    line-height: 1.5;
    color: var(--ink);
    overflow-wrap: anywhere;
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
    border: 1px solid var(--sep);
    color: inherit;
    text-decoration: none;
  }

  .card.go {
    padding-inline-end: 40px;
  }

  .card.go:hover {
    border-color: var(--rule-strong);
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

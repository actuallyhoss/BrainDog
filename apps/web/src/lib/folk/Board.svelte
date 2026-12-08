<!--
  THE PEOPLE BOARD (the rewrite of 2 Dec, decision 25: People stays as it was and gains what is open between you, both
  ways). What the People page draws in place of its declared blocks: the list of people and companies beside the one
  chosen, on a laptop; the list, and a person on a page of their own with the way back, on a phone.

  THE LIST: People and Companies, each counted. A person's row is their face, their name and their line (titles, else
  what an agent reads about them first, else what they do and where), with their first project's mark at the end. A
  company's row is its name, kind, how many of the people are with it and its projects. Under the list, one line says
  where the other organisations went: shops and payees a bank text named live in Money.

  THE CHOICE IS IN THE ADDRESS (`?person=12`, `?company=4`, `?seg=companies`), so a person is a link, Back undoes a
  choice and a reload keeps it.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { MediaQuery } from 'svelte/reactivity';
  import { apiBase, at } from '$lib/at.ts';
  import { folkKey, heardCount } from '$lib/shell/live-count.svelte.ts';
  import { read } from '$lib/data/read.svelte.ts';
  import AgentTile from '../agents/AgentTile.svelte';
  import SessionMark from '../agents/SessionMark.svelte';
  import type { Shell } from '../record/boot-live.ts';
  import { foundChip, PLATFORM_FIELDS, type FoundChip } from '../record/folk.ts';
  import { may } from '../record/may.ts';
  import { PEOPLE_IMPORT } from '../palette/create.ts';
  import type { Entry } from '../record/schema.ts';
  import Face from '../ui/Face.svelte';
  import Icon from '../ui/Icon.svelte';
  import PageHead from '../ui/PageHead.svelte';
  import ReadState from '../ui/ReadState.svelte';
  import Person from './Person.svelte';
  import { betweenOf, companiesOf, countSaid, namesFor, peopleOf, shownOf, type Between, type Company, type Person as Someone } from './board.ts';
  import { NOT_PEOPLE, readPeople, type PeopleKept, type PeopleRead } from './read.ts';

  let {
    home,
    title,
    list,
    note = null,
    onnot = () => {},
  }: {
    /** The page's own address, `/p/<slug>`. */
    home: string;
    title: string;
    /** The people list the page draws. */
    list: string;
    /** The field the page draws as who a person is. */
    note?: string | null;
    /** The list turned out not to be people: the page draws its own blocks. */
    onnot?: () => void;
  } = $props();

  const words = {
    peopleSeg: (n: number) => `People · ${n}`,
    companiesSeg: (n: number) => `Companies · ${n}`,
    add: 'Add a person',
    payees: (n: number) => `${n.toLocaleString('en-US')} more organisations are shops and payees from bank texts. They live in Money.`,
    seePayees: 'See them',
    contacts: 'Have a contacts file from your phone, Google or Outlook?',
    noPeople: 'Nobody here yet.',
    cutMost: (n: number) => `Only the first ${n.toLocaleString('en-US')} are listed here.`,
    cutFailed: 'Part of the list could not be read just now.',
    seeAll: 'See the whole list',
    noCompanies: 'No company holds a person or a project yet.',
    choose: 'Choose someone to see what is open between you.',
    open: 'Open',
    kind: 'Kind',
    at: 'People here',
    projects: 'Projects',
  } as const;

  /* WHAT THIS BOARD LAST READ, PART BY PART, so a move of the record reads again only what it could have changed. */
  const kept: PeopleKept = new Map();
  const board = read<PeopleRead>(
    () => `folk-board:${apiBase()}:${list}:${note ?? ''}`,
    async () => readPeople(list, note, kept),
  );
  /* WORK'S PART DRAWN AS LAST READ WHILE THE RECORD KEPT MOVING is read again once its quiet period is over. */
  $effect(() => {
    const due = board.value?.due ?? null;
    if (due === null) return;
    const t = setTimeout(() => void board.reread(), Math.max(0, due - Date.now()));
    return () => clearTimeout(t);
  });
  $effect(() => {
    if (board.state === 'refused' && board.refusal === NOT_PEOPLE) onnot();
  });

  const wide = new MediaQuery('(width >= 720px)', true);

  /* THE TWO HALVES OF THE LIST, as the address says them: none for the people, `seg=companies` for the companies. */
  const PERSONS = 'persons';
  const COMPANIES = 'companies';
  type Seg = typeof PERSONS | typeof COMPANIES;

  const data = $derived(board.value);
  const folk = $derived(data?.folk ?? null);
  const people = $derived<Someone[]>(data && folk ? peopleOf(data.people, folk, data.names) : []);
  const comp = $derived(data && folk ? companiesOf(data.orgs, data.orgDecl ?? undefined, people, data.names) : { companies: [] as Company[], payees: 0 });
  const entries = $derived(new Map<number, Entry>((data?.people ?? []).map((e) => [e.seq, e])));

  const asked = $derived(page.url.searchParams);
  const seg = $derived<Seg>(asked.get('seg') === COMPANIES ? COMPANIES : PERSONS);
  const askedPerson = $derived(Number(asked.get('person') ?? '') || null);
  const askedCompany = $derived(Number(asked.get('company') ?? '') || null);
  /* ON A LAPTOP SOMEBODY IS ALWAYS CHOSEN: the one asked for, else the one shown last while still listed, else the first
     (`shownOf`), so a re-read that sorts the list again never switches who is shown. */
  let lastPerson = $state<number | null>(null);
  let lastCompany = $state<number | null>(null);
  const chosen = $derived<Someone | null>(shownOf(people, askedPerson, lastPerson, wide.current && seg === PERSONS && askedCompany === null));
  const company = $derived<Company | null>(shownOf(comp.companies, askedCompany, lastCompany, wide.current && seg === COMPANIES && askedPerson === null));
  $effect(() => {
    if (askedPerson === null && chosen !== null) lastPerson = chosen.seq;
  });
  $effect(() => {
    if (askedCompany === null && company !== null) lastCompany = company.seq;
  });

  const ctx = $derived<Parameters<typeof betweenOf>[2] | null>(data?.work ? { today: data.today, me: data.work.me, sessions: data.work.sessions } : null);
  function betweenFor(p: Someone): Between[] {
    if (!data?.work || !ctx || !folk) return [];
    const e = entries.get(p.seq);
    const aliases = folk.meets.aliases && e ? (Array.isArray(e.fields[folk.meets.aliases]) ? (e.fields[folk.meets.aliases] as string[]) : []) : [];
    return betweenOf(data.work.open, data.work.shape, ctx, p.seq, namesFor(p, aliases));
  }
  const between = $derived(chosen ? betweenFor(chosen) : []);
  /* WHERE ELSE THEY ARE FOUND, by the fields the list keeps each platform in. A bare number is an id and not a handle. */
  const found = $derived.by((): FoundChip[] => {
    const e = chosen ? entries.get(chosen.seq) : undefined;
    if (!e || !folk) return [];
    const out: FoundChip[] = [];
    for (const [field, platform] of Object.entries(PLATFORM_FIELDS)) {
      if (!folk.decl.fields.some((f) => f.id === field && f.retired !== true)) continue;
      const chip = foundChip(platform, e.fields[field]);
      if (chip && !/^\d+$/u.test(chip.text) && !out.some((c) => c.text === chip.text)) out.push(chip);
    }
    return out;
  });

  const orgTo = $derived(folk?.orgTo ?? null);
  const projectsTo = $derived(folk?.projectsTo ?? null);
  const rowOf = (register: string | null, seq: number): string => (register ? `/r/${register}/${seq}` : home);

  function addressFor(q: Record<string, string | null>): string {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(q)) if (v !== null) u.set(k, v);
    const s = u.toString();
    return `${home}${s ? `?${s}` : ''}`;
  }
  const personHref = (seq: number): string => addressFor({ person: String(seq) });
  const companyHref = (seq: number): string => addressFor({ seg: COMPANIES, company: String(seq) });

  function pickSeg(to: Seg) {
    void goto(at(addressFor({ seg: to === COMPANIES ? COMPANIES : null })), { replaceState: true, noScroll: true, keepFocus: true });
  }

  const sentence = $derived(data ? countSaid(people.length, comp.companies.length) : undefined);
  /* THE COUNT THE PHONE'S MORE SAYS BESIDE PEOPLE IS THIS PAGE'S (`live-count.svelte.ts`), told whenever the whole list was read. */
  $effect(() => {
    if (data && folk && !data.cut) heardCount(apiBase(), folkKey(list), people.length);
  });
  const peopleAt = (c: Company): Someone[] => people.filter((p) => p.org?.seq === c.seq);
  /* ON A PHONE A CHOSEN PERSON OR COMPANY IS A PAGE OF ITS OWN, with the way back to the list. */
  const single = $derived(!wide.current && (chosen !== null || company !== null));
  /* ADDING IS FOR WHOEVER MAY ADD TO THE LIST: a person by hand, or a contacts file (the palette's own Import contacts). */
  const mayAdd = $derived(may(page.data as unknown as Shell, 'append', list));
</script>

{#snippet add()}
  <a class="gcirc" href={at(`/r/${list}?new=1`)} aria-label={words.add} title={words.add}><Icon name="plus" /></a>
{/snippet}

{#snippet personRow(p: Someone)}
  <a class="row" href={at(personHref(p.seq))} data-on={chosen?.seq === p.seq ? '' : undefined} aria-current={chosen?.seq === p.seq ? 'true' : undefined}>
    <Face name={p.name} kind="person" size="l" picture={p.picture} />
    <span class="rtx"><span class="rt">{p.name}</span>{#if p.line}<span class="rs">{p.line}</span>{/if}</span>
    {#if p.projects[0]}<span class="rp" title={p.projects[0].name}><SessionMark project={p.projects[0]} size={20} /></span>{/if}
  </a>
{/snippet}

{#snippet companyRow(c: Company)}
  <a class="row" href={at(companyHref(c.seq))} data-on={company?.seq === c.seq ? '' : undefined} aria-current={company?.seq === c.seq ? 'true' : undefined}>
    <Face name={c.name} of="record" size="l" />
    <span class="rtx"><span class="rt">{c.name}</span>{#if c.line}<span class="rs">{c.line}</span>{/if}</span>
    {#if c.projects[0]}<span class="rp" title={c.projects[0].name}><SessionMark project={c.projects[0]} size={20} /></span>{/if}
  </a>
{/snippet}

{#snippet cutLine(cut: 'most' | 'failed', n: number, of: string)}
  <p class="rule"><Icon name="info" size="s" /><span>{cut === 'most' ? words.cutMost(n) : words.cutFailed} <a href={at(`/r/${of}`)}>{words.seeAll}</a></span></p>
{/snippet}

{#snippet listTile()}
  <AgentTile label={title}>
    <div class="mseg" role="group" aria-label={title}>
      <button type="button" aria-pressed={seg === PERSONS} onclick={() => pickSeg(PERSONS)}>{words.peopleSeg(people.length)}</button>
      <button type="button" aria-pressed={seg === COMPANIES} onclick={() => pickSeg(COMPANIES)}>{words.companiesSeg(comp.companies.length)}</button>
    </div>
    {#if seg === PERSONS}
      {#if people.length === 0}<p class="none">{words.noPeople}</p>{/if}
      <div class="rows">{#each people as p (p.seq)}{@render personRow(p)}{/each}</div>
      {#if data?.cut}{@render cutLine(data.cut, data.people.length, list)}{/if}
    {:else}
      {#if comp.companies.length === 0}<p class="none">{words.noCompanies}</p>{/if}
      <div class="rows">{#each comp.companies as c (c.seq)}{@render companyRow(c)}{/each}</div>
      {#if data?.orgsCut && orgTo}{@render cutLine(data.orgsCut, data.orgs.length, orgTo)}{/if}
    {/if}
    {#if comp.payees > 0}
      <p class="rule"><Icon name="money" size="s" /><span>{words.payees(comp.payees)} {#if orgTo}<a href={at(`/r/${orgTo}`)}>{words.seePayees}</a>{/if}</span></p>
    {/if}
    {#if mayAdd && seg === PERSONS}
      <p class="rule"><Icon name="upload" size="s" /><span>{words.contacts} <a href={at(PEOPLE_IMPORT.href ?? '')}>{PEOPLE_IMPORT.title}</a></span></p>
    {/if}
  </AgentTile>
{/snippet}

{#snippet companyTile(c: Company)}
  <AgentTile label={c.name}>
    <div class="pn-h">
      <Face name={c.name} of="record" size="l" />
      <div class="pn-t"><h2>{c.name}</h2>{#if c.line}<p class="rs">{c.line}</p>{/if}</div>
      <a class="gcap" href={at(rowOf(orgTo, c.seq))}>{words.open}</a>
    </div>
    <dl class="fl">
      {#if c.kind}<div><dt>{words.kind}</dt><dd>{c.kind}</dd></div>{/if}
      {#if c.projects.length > 0}
        <div><dt>{words.projects}</dt><dd class="pj">{#each c.projects as p (p.id)}<a href={at(rowOf(p.id.split('#')[0] ?? null, p.seq))}><SessionMark project={p} size={16} />{p.name}</a>{/each}</dd></div>
      {/if}
    </dl>
    {#if peopleAt(c).length > 0}
      <h3 class="sub-h">{words.at}</h3>
      <div class="rows">{#each peopleAt(c) as p (p.seq)}{@render personRow(p)}{/each}</div>
    {/if}
  </AgentTile>
{/snippet}

{#if single}
  <PageHead title={chosen?.name ?? company?.name ?? title} headless kicker={title} back={seg === COMPANIES ? `${home}?seg=${COMPANIES}` : home} sentence="" />
{:else}
  <PageHead {title} {sentence} actions={mayAdd ? add : undefined} />
{/if}

<div class="pboard" data-single={single ? '' : undefined}>
  {#if board.state !== 'ready' && board.state !== 'empty'}
    <ReadState state={board.state} refusal={board.refusal} onretry={board.reread} />
  {:else if single}
    {#if chosen}
      <AgentTile label={chosen.name}>
        <Person person={chosen} {between} {found} rowHref={rowOf(list, chosen.seq)} orgHref={(seq) => rowOf(orgTo, seq)} projectHref={(seq) => rowOf(projectsTo, seq)} today={data?.today ?? ''} worked={!!data?.work} />
      </AgentTile>
    {:else if company}
      {@render companyTile(company)}
    {/if}
  {:else if wide.current}
    <div class="split">
      <div class="lcol">{@render listTile()}</div>
      <div class="dcol">
        {#if seg === COMPANIES && company}
          {@render companyTile(company)}
        {:else if chosen}
          <AgentTile label={chosen.name}>
            <Person person={chosen} {between} {found} rowHref={rowOf(list, chosen.seq)} orgHref={(seq) => rowOf(orgTo, seq)} projectHref={(seq) => rowOf(projectsTo, seq)} today={data?.today ?? ''} worked={!!data?.work} />
          </AgentTile>
        {:else}
          <AgentTile label={title}><p class="none">{words.choose}</p></AgentTile>
        {/if}
      </div>
    </div>
  {:else}
    {@render listTile()}
  {/if}
</div>

<style>
  /* A PERSON'S FACE IS A GREY DISC ON THE PEOPLE BOARD: their letter, not their hue, so the list reads as names. */
  .row :global(.face[data-kind='person']:not([data-picture])) {
    background: var(--tile-2);
    color: var(--ink-2);
  }

  .pboard {
    padding: var(--page-head-gap) var(--gutter) var(--page-bottom);
    min-inline-size: 0;
  }

  .split {
    display: grid;
    grid-template-columns: 330px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  .lcol,
  .dcol {
    min-inline-size: 0;
  }

  /* THE LIST STAYS IN VIEW WHILE A LONG PERSON SCROLLS BESIDE IT. */
  .lcol {
    position: sticky;
    inset-block-start: 16px;
  }

  .gcirc {
    display: inline-grid;
    place-items: center;
    inline-size: 36px;
    block-size: 36px;
    border-radius: 50%;
    background: var(--red-fill);
    color: var(--on-red);
  }

  .gcirc:hover {
    background: var(--red-fill-hover);
  }

  .mseg {
    display: flex;
    gap: 2px;
    padding: 3px;
    margin-block-end: 10px;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
  }

  .mseg button {
    flex: 1;
    block-size: 30px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-meta) / 1 var(--font-ui);
    white-space: nowrap;
    cursor: pointer;
  }

  .mseg button[aria-pressed='true'] {
    background: var(--tile);
    color: var(--ink);
    font-weight: var(--fw-semi);
    box-shadow: var(--shadow-raised);
  }

  /* UNDER A THUMB EACH SEGMENT IS 42 IN A 48 TRACK, as Work's are (`Segmented`): at 30 they were a third short of a press. */
  @media (width < 640px), (pointer: coarse) {
    .mseg button {
      block-size: 42px;
    }
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0 -10px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 44px;
    padding: 9px 10px;
    border-radius: 10px;
    color: var(--ink);
    text-decoration: none;
  }

  .row:hover {
    background: var(--hover);
  }

  .row[data-on] {
    background: var(--chosen);
  }

  .rtx {
    flex: 1;
    min-inline-size: 0;
    display: flex;
    flex-direction: column;
  }

  .rt {
    font: var(--fw-medium) var(--fs-body) / 20px var(--font-ui);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rs {
    font-size: var(--fs-meta);
    line-height: 17px;
    color: var(--ink-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rp {
    flex: none;
    display: inline-flex;
  }

  .rule {
    display: flex;
    gap: 8px;
    margin: 12px 0 0;
    padding-block-start: 12px;
    border-block-start: 1px solid var(--rule);
    font-size: var(--fs-meta);
    line-height: 18px;
    color: var(--ink-3);
  }

  .rule + .rule {
    margin-block-start: 8px;
    padding-block-start: 0;
    border-block-start: 0;
  }

  .rule :global(svg) {
    flex: none;
    margin-block-start: 1px;
  }

  .rule a {
    color: var(--link);
    font-weight: var(--fw-medium);
    text-decoration: none;
  }

  .none {
    margin: 4px 0;
    font-size: var(--fs-ctl);
    color: var(--ink-3);
  }

  .pn-h {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    margin-block-end: 14px;
  }

  .pn-t {
    flex: 1;
    min-inline-size: 0;
  }

  .pn-t h2 {
    margin: 0;
    font: var(--fw-semi) calc(var(--fs-head) + 3px) / 26px var(--font-ui);
    color: var(--ink);
  }

  .pn-t .rs {
    display: block;
    margin-block-start: 2px;
    white-space: normal;
  }

  .gcap {
    flex: none;
    display: inline-flex;
    align-items: center;
    block-size: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    text-decoration: none;
  }

  .gcap:hover {
    background: var(--soft-fill-hover);
  }

  .fl {
    margin: 0 0 8px;
  }

  .fl > div {
    display: grid;
    grid-template-columns: 110px minmax(0, 1fr);
    gap: 12px;
    padding: 9px 0;
    border-block-end: 1px solid var(--rule);
    font-size: var(--fs-ctl);
    line-height: 20px;
  }

  .fl > div:first-child {
    border-block-start: 1px solid var(--rule);
  }

  .fl dt {
    color: var(--ink-3);
  }

  .fl dd {
    margin: 0;
    min-inline-size: 0;
  }

  .pj {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
  }

  .pj a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ink);
    text-decoration: none;
  }

  .sub-h {
    margin: 18px 0 8px;
    font: var(--fw-semi) var(--fs-meta) / 18px var(--font-ui);
    color: var(--ink-3);
  }
</style>

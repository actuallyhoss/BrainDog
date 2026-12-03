<!--
  ONE PERSON, AS THE PEOPLE BOARD DRAWS THEM (the rewrite of 2 Dec): their face, name and line, Draft a message, where
  things stand between you in one line, their facts in a column of label and value, what an agent reads about them,
  what is open between you both ways (each row opening its task on Work), and the lines that say where you met.

  A DRAFT IS HIS TO SEND (decision 25 and the house rule): BrainDog writes it from what is open between them, he edits
  it, and Copy or his mail app send it. Nothing here sends a message as him.
-->
<script lang="ts">
  import { at } from '$lib/at.ts';
  import { WORK } from '$lib/nav.ts';
  import Face from '../ui/Face.svelte';
  import Icon from '../ui/Icon.svelte';
  import SessionMark from '../agents/SessionMark.svelte';
  import type { FoundChip } from '../record/folk.ts';
  import { dateSaid, draftOf, headLine, metOf, nextOf, standSaid, touchSaid, type Between, type Person } from './board.ts';

  let {
    person,
    between,
    found,
    rowHref,
    orgHref,
    projectHref,
    today,
    worked,
  }: {
    person: Person;
    between: readonly Between[];
    /** Where else they are found: their handles as links. */
    found: readonly FoundChip[];
    /** Their own row, where their fields are edited. */
    rowHref: string;
    orgHref: (seq: number) => string;
    projectHref: (seq: number) => string;
    today: string;
    /** Whether the tasks were read: without them nothing is said about what is open. */
    worked: boolean;
  } = $props();

  const words = {
    draft: 'Draft a message',
    stand: 'Where things stand',
    worksAt: 'Works at',
    toYou: 'To you',
    projects: 'Projects',
    lives: 'Lives in',
    touch: 'Last in touch',
    next: 'Next',
    email: 'Email',
    found: 'Found on',
    told: 'What an agent reads about them',
    toldFrom: 'From who they are, on their person page',
    edit: 'Edit',
    noNote: 'Nothing written about them yet. What you write about them is what an agent reads.',
    open: 'Open between you',
    fromYou: 'From you',
    fromThem: 'From them',
    noOpen: 'Nothing open between you.',
    together: 'Together',
    earlier: (n: number) => `${n} earlier ${n === 1 ? 'line' : 'lines'}`,
    copy: 'Copy',
    copied: 'Copied',
    mail: 'Open in mail',
    yours: 'BrainDog never sends this. You do.',
    close: 'Close',
    noWork: 'What is open between you shows once the tasks can be read.',
  } as const;

  const met = $derived(metOf(person.met));
  const touch = $derived(touchSaid(person.day, met, today));
  const head = $derived(headLine(person));
  const stand = $derived(standSaid(between));
  const next = $derived(worked ? nextOf(between, today) : null);

  let drafting = $state(false);
  let draft = $state('');
  let copied = $state(false);
  let allMet = $state(false);
  /* THE PERSON BY NUMBER, which changes only when another person is shown: every quiet re-read hands a new `person`
     object for the same one, and that must never close a draft he is writing. */
  const seq = $derived(person.seq);
  /* A NEW PERSON CLOSES THE DRAFT OF THE LAST ONE, and folds their lines again. */
  $effect(() => {
    void seq;
    drafting = false;
    copied = false;
    allMet = false;
  });

  /* WHAT BRAINDOG WROTE, AND FOR WHOM: opened again for the same person, his edits stay; left as written, it is
     written again from what is open now. */
  let wrote = $state<{ seq: number; text: string } | null>(null);
  function openDraft() {
    if (wrote === null || wrote.seq !== person.seq || draft === wrote.text) {
      draft = draftOf(person.first, between);
      wrote = { seq: person.seq, text: draft };
    }
    copied = false;
    drafting = !drafting;
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft);
      copied = true;
    } catch {
      copied = false;
    }
  }

  /* THE ADDRESS IN A `mailto:` IS ENCODED AS A URL'S PATH, its `@` kept, so a `?` or `&` in it cannot start the body. */
  const mailbox = $derived(person.email ? encodeURIComponent(person.email).replace(/%40/gu, '@') : null);
  const shownMet = $derived(allMet ? met : met.slice(0, 6));
</script>

<section class="person" aria-label={person.name}>
  <div class="pn-h">
    <span class="pn-face"><Face name={person.name} kind="person" size="l" picture={person.picture} /></span>
    <div class="pn-t">
      <h2>{person.name}</h2>
      {#if head}<p class="rs">{head}</p>{/if}
    </div>
    <button type="button" class="gcap" aria-expanded={drafting} onclick={openDraft}><Icon name="pencil" size="s" />{words.draft}</button>
  </div>

  {#if drafting}
    <div class="draft">
      <textarea bind:value={draft} rows="7" aria-label={words.draft}></textarea>
      <div class="draft-acts">
        <button type="button" class="cap pri" onclick={() => void copyDraft()}>{copied ? words.copied : words.copy}</button>
        {#if mailbox}<a class="cap" href="mailto:{mailbox}?body={encodeURIComponent(draft)}">{words.mail}</a>{/if}
        {#each found.filter((c) => c.href) as c (c.href)}<a class="cap" href={c.href} target="_blank" rel="noreferrer">{c.text}</a>{/each}
        <button type="button" class="cap quiet" onclick={() => (drafting = false)}>{words.close}</button>
      </div>
      <p class="rule"><Icon name="info" size="s" />{words.yours}</p>
    </div>
  {/if}

  {#if worked}
    <p class="stand"><Icon name="flag" size="s" /><span><b>{words.stand}:</b> {stand}</span></p>
  {/if}

  <dl class="fl">
    {#if person.org}
      <div><dt>{words.worksAt}</dt><dd><a class="lk" href={at(orgHref(person.org.seq))}>{person.org.name}</a>{#if person.roleWord}, {person.roleWord.toLowerCase()}{/if}</dd></div>
    {/if}
    {#if person.relationWord}<div><dt>{words.toYou}</dt><dd>{person.relationWord}</dd></div>{/if}
    {#if person.projects.length > 0}
      <div>
        <dt>{words.projects}</dt>
        <dd class="pj">
          {#each person.projects as p (p.id)}<a href={at(projectHref(p.seq))}><SessionMark project={p} size={16} />{p.name}</a>{/each}
        </dd>
      </div>
    {/if}
    {#if person.place}<div><dt>{words.lives}</dt><dd>{person.place}</dd></div>{/if}
    {#if touch}<div><dt>{words.touch}</dt><dd>{touch}</dd></div>{/if}
    {#if next}<div><dt>{words.next}</dt><dd><a class="lk next" href={at(`${WORK}&task=${next.seq}`)}>{next.title}, {next.when}</a></dd></div>{/if}
    {#if person.email}<div><dt>{words.email}</dt><dd class="one"><a class="lk" href="mailto:{mailbox}" title={person.email}>{person.email}</a></dd></div>{/if}
    {#if found.length > 0}
      <div>
        <dt>{words.found}</dt>
        <dd class="found">{#each found as c, i (`${c.text}${i}`)}{#if i > 0}<span class="dot" aria-hidden="true">·</span>{/if}{#if c.href}<a class="lk" href={c.href} target="_blank" rel="noreferrer">{c.text}</a>{:else}<span>{c.text}</span>{/if}{/each}</dd>
      </div>
    {/if}
  </dl>

  <h3 class="sub-h">{words.told}</h3>
  <div class="ctxcard">
    {#if person.note}<p class="ctx">{person.note}</p>{:else}<p class="ctx quiet">{words.noNote}</p>{/if}
    <p class="src">{words.toldFrom} · <a href={at(rowHref)}>{words.edit}</a></p>
  </div>

  <h3 class="sub-h">{words.open}</h3>
  {#if !worked}
    <p class="none">{words.noWork}</p>
  {:else if between.length === 0}
    <p class="none">{words.noOpen}</p>
  {:else}
    <ul class="wk-rows">
      {#each between as b (b.seq)}
        <li>
          <a class="wk" href={at(`${WORK}&task=${b.seq}`)}>
            <span class="kw" data-from={b.from}>{b.from === 'you' ? words.fromYou : words.fromThem}</span>
            <span class="wt">{b.title}</span>
            {#if b.when}<span class="when" data-late={b.late ? '' : undefined}>{b.when}</span>{/if}
          </a>
        </li>
      {/each}
    </ul>
  {/if}

  {#if met.length > 0}
    <h3 class="sub-h">{words.together}</h3>
    <ol class="tlx">
      {#each shownMet as m, i (i)}
        <li>
          <span class="t">{m.day ? dateSaid(m.day, today) : ''}</span>
          <span class="m" data-on={i === 0 ? '' : undefined} aria-hidden="true"></span>
          <span class="x">{m.text}</span>
        </li>
      {/each}
    </ol>
    {#if met.length > shownMet.length}<button type="button" class="more" onclick={() => (allMet = true)}>{words.earlier(met.length - shownMet.length)}</button>{/if}
  {/if}
</section>

<style>
  .person {
    min-inline-size: 0;
  }

  .pn-h {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    margin-block-end: 14px;
  }

  .pn-face {
    flex: none;
    padding-block-start: 2px;
  }

  /* A PERSON'S FACE IS A GREY DISC HERE, as the People board draws them: their letter, not their hue. */
  .pn-face :global(.face[data-kind='person']:not([data-picture])) {
    background: var(--tile-2);
    color: var(--ink-2);
  }

  .pn-t {
    flex: 1;
    min-inline-size: 0;
  }

  .pn-t h2 {
    margin: 0;
    font: var(--fw-semi) calc(var(--fs-head) + 3px) / 26px var(--font-ui);
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .rs {
    margin: 2px 0 0;
    font-size: var(--fs-meta);
    line-height: 18px;
    color: var(--ink-3);
  }

  .gcap {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    block-size: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    white-space: nowrap;
    cursor: pointer;
  }

  .gcap:hover {
    background: var(--soft-fill-hover);
  }

  .stand {
    display: flex;
    gap: 8px;
    margin: 0 0 16px;
    font-size: var(--fs-meta);
    line-height: 18px;
    color: var(--ink-3);
  }

  .stand :global(svg) {
    flex: none;
    margin-block-start: 2px;
  }

  .stand b {
    color: var(--ink-2);
    font-weight: var(--fw-semi);
  }

  .draft {
    margin: 0 0 16px;
    padding: 14px;
    border-radius: 14px;
    background: var(--tile-2);
  }

  .draft textarea {
    display: block;
    inline-size: 100%;
    box-sizing: border-box;
    min-block-size: 140px;
    padding: 10px 12px;
    border: 1px solid var(--rule);
    border-radius: 10px;
    background: var(--tile);
    color: var(--ink);
    font: var(--fs-ctl) / 1.55 var(--font-ui);
    resize: vertical;
  }

  .draft-acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-block-start: 10px;
  }

  .cap {
    display: inline-flex;
    align-items: center;
    block-size: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink);
    font: var(--fw-medium) var(--fs-meta) / 1 var(--font-ui);
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
  }

  .cap:hover {
    background: var(--soft-fill-hover);
  }

  .cap.pri {
    background: var(--red-fill);
    color: var(--on-red);
  }

  .cap.pri:hover {
    background: var(--red-fill-hover);
  }

  .cap.quiet {
    background: transparent;
    color: var(--ink-3);
  }

  .rule {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 10px 0 0;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .fl {
    margin: 0 0 18px;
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
    color: var(--ink);
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  /* AN ADDRESS IS ONE LINE: cut at the end rather than broken mid-word on a phone. */
  .fl dd.one {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .lk {
    color: var(--link);
    text-decoration: none;
  }

  .lk:hover {
    text-decoration: underline;
  }

  .next {
    color: var(--info);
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

  .pj a:hover {
    text-decoration: underline;
  }

  .found .dot {
    margin: 0 6px;
    color: var(--ink-3);
  }

  .sub-h {
    margin: 18px 0 8px;
    font: var(--fw-semi) var(--fs-meta) / 18px var(--font-ui);
    color: var(--ink-3);
  }

  .ctxcard {
    padding: 14px 16px;
    border-radius: 12px;
    background: var(--tile-2);
    box-shadow: inset 0 0 0 1px var(--rule);
  }

  .ctx {
    margin: 0;
    font-size: var(--fs-ctl);
    line-height: 1.6;
    color: var(--ink);
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .ctx.quiet {
    color: var(--ink-3);
  }

  .src {
    margin: 10px 0 0;
    font-size: var(--fs-cap);
    color: var(--ink-3);
  }

  .src a {
    color: var(--red);
    font-weight: var(--fw-medium);
    text-decoration: none;
  }

  .none {
    margin: 0;
    font-size: var(--fs-ctl);
    color: var(--ink-3);
  }

  .wk-rows {
    list-style: none;
    margin: 0 -10px;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .wk {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 44px;
    padding: 9px 10px;
    border-radius: 10px;
    color: var(--ink);
    text-decoration: none;
  }

  .wk:hover {
    background: var(--hover);
  }

  .kw {
    flex: none;
    min-inline-size: 72px;
    font-weight: var(--fw-semi);
    font-size: var(--fs-meta);
    color: var(--info);
  }

  .kw[data-from='them'] {
    color: var(--warn);
  }

  .wt {
    flex: 1;
    min-inline-size: 0;
    font-size: var(--fs-body);
    line-height: 20px;
  }

  .when {
    flex: none;
    font-size: var(--fs-meta);
    color: var(--ink-3);
    white-space: nowrap;
  }

  .when[data-late] {
    color: var(--red);
  }

  .tlx {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .tlx li {
    display: grid;
    grid-template-columns: 70px 18px minmax(0, 1fr);
    align-items: start;
    padding: 6px 0;
    font-size: var(--fs-ctl);
    line-height: 20px;
  }

  .tlx .t {
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  .tlx .m {
    inline-size: 7px;
    block-size: 7px;
    margin: 7px 0 0 4px;
    border-radius: 50%;
    background: var(--rule-strong);
  }

  .tlx .m[data-on] {
    background: var(--info);
  }

  .tlx .x {
    color: var(--ink-2);
    overflow-wrap: anywhere;
  }

  .more {
    margin: 4px 0 0 88px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink-3);
    font: var(--fw-medium) var(--fs-meta) / 18px var(--font-ui);
    cursor: pointer;
  }

  .more:hover {
    color: var(--ink);
  }

  @media (width < 640px) {
    /* DRAFT A MESSAGE STAYS TOP RIGHT, beside the name, which wraps in the room left. */
    .pn-h {
      gap: 10px;
    }

    .gcap {
      padding: 0 10px;
    }

    .fl > div {
      grid-template-columns: 100px minmax(0, 1fr);
    }

    .tlx li {
      grid-template-columns: 56px 16px minmax(0, 1fr);
    }

    /* ON A PHONE WHOSE MOVE AND WHEN SHARE A LINE, and the title has the row's whole width under them. */
    .wk {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'kw when' 'wt wt';
      row-gap: 2px;
    }

    .kw {
      grid-area: kw;
    }

    .when {
      grid-area: when;
    }

    .wt {
      grid-area: wt;
    }

    .more {
      margin-inline-start: 72px;
    }
  }
</style>

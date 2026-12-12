<!--
  `/duet`: BrainDog with Claude Duet, the one page on the site that names it (12 December, the Duet build; the home page
  names no product and links here from its thin line for an always-on agent).

  THE NIGHT HEAD with the two names, the page's one h1, its line and two buttons, beside a picture of one of Duet's
  checks on Maya's record; then what lands where; connecting in three steps (the address, the skill to download, the
  rules to paste, each with Copy); four routines to paste; what to expect, said plainly with where Duet stops; Duet on a
  Claude Team plan, with Maya's team each on their own Duet; the questions; and the free tile.

  Every word is `copy/duet.ts`'s; every name and figure in a drawing is `demo/maya.ts`'s. The page reads whole with
  scripting off: the Copy buttons are the only part that needs a script, and the words they copy are on the page.
-->
<script lang="ts">
  import Seo from '$lib/site/Seo.svelte';
  import { faqOf } from '$lib/site/seo.ts';
  import { shell } from '$lib/copy/shell.ts';
  import Icon from '$lib/Icon.svelte';
  import Mark from '$lib/Mark.svelte';
  import { duetPage, SKILL_ZIP } from '$lib/copy/duet.ts';
  import { DUET, slotVars } from '$lib/demo/maya.ts';
  import type { IconName } from '$lib/icons.ts';
  import Copy from '$lib/duet/Copy.svelte';
  import DuetMark from '$lib/duet/DuetMark.svelte';
  import Lands from '$lib/duet/Lands.svelte';
  import Picture from '$lib/duet/Picture.svelte';
  import Questions from '$lib/home/Questions.svelte';
  import Yours from '$lib/home/Yours.svelte';

  const d = duetPage;
  const title = d.head.title.split(/(?<=\.) /);

  let address: HTMLElement | undefined = $state();
  let rules: HTMLElement | undefined = $state();
  const routines: HTMLElement[] = $state([]);
</script>

<Seo title={shell.meta.duet.title} description={shell.meta.duet.description} path="/duet" ld={[faqOf(d.faq.questions)]} />

<section class="night head" aria-labelledby="duet-title">
  <span class="head-mark" aria-hidden="true"><Mark tone="line" height={600} /></span>
  <div class="wrap grid">
    <div class="copy">
      <p class="kick">
        <span class="pair"><DuetMark size={20} /><b>Claude Duet</b><i>+</i><span class="bdm"><Mark height={15} tone="inherit" /></span><b>BrainDog</b></span>
        <span class="sr">{d.head.kicker}</span>
      </p>
      <h1 id="duet-title">{#each title as line, i (line)}{#if i > 0}{' '}{/if}<span class="hl">{line}</span>{/each}</h1>
      <p class="lead">{d.head.lead}</p>
      <div class="ctas">
        <a class="btn red" href="#connect">{d.head.connect}</a>
        <a class="btn ghost" href="#lands">{d.head.how}<Icon name="chevron-down" size="s" /></a>
      </div>
    </div>
    <div class="picture">
      <Picture />
    </div>
  </div>
</section>

<section class="sec grey" id="lands" aria-labelledby="lands-title">
  <div class="wrap reveal">
    <div class="cols top">
      <h2 id="lands-title" class="band-h2 c7">{d.lands.title}</h2>
      <p class="band-say c5">{d.lands.say}</p>
    </div>
    <Lands />
  </div>
</section>

<section class="sec white" id="connect" aria-labelledby="connect-title">
  <div class="wrap reveal">
    <div class="cols top">
      <h2 id="connect-title" class="band-h2 c7">{d.steps.title}</h2>
      <p class="band-say c5">{d.steps.say}</p>
    </div>
    <ol class="cols trio steps">
      <li class="ftile c4 step">
        <span class="n num" aria-hidden="true">1</span>
        <h3>{d.steps.one.title}</h3>
        <p class="say">{d.steps.one.say}</p>
        <div class="foot field">
          <code bind:this={address}>{d.steps.one.address}</code>
          <Copy text={d.steps.one.address} target={address} label={d.steps.one.copy} tone="icon" />
        </div>
      </li>
      <li class="ftile c4 step">
        <span class="n num" aria-hidden="true">2</span>
        <h3>{d.steps.two.title}</h3>
        <p class="say">{d.steps.two.say}</p>
        <div class="foot">
          <p class="skill"><span class="sf"><Icon name="file" /></span><span><b>{d.steps.two.name}</b><span>{d.steps.two.sub}</span></span></p>
          <!-- rel="external": a file the skill's lane writes into `static/`, so the prerender crawler never asks for it. -->
          <a class="btn line sm dl" href={SKILL_ZIP} download rel="external"><Icon name="download" size="s" />{d.steps.two.download}</a>
        </div>
      </li>
      <li class="ftile c4 step">
        <span class="n num" aria-hidden="true">3</span>
        <h3>{d.steps.three.title}</h3>
        <p class="say">{d.steps.three.say}</p>
        <div class="foot rules">
          <p bind:this={rules}>{d.steps.three.rules}</p>
          <Copy text={d.steps.three.rules} target={rules} />
        </div>
      </li>
    </ol>
  </div>
</section>

<section class="sec grey" aria-labelledby="routines-title">
  <div class="wrap reveal">
    <div class="cols top">
      <h2 id="routines-title" class="band-h2 c7">{d.routines.title}</h2>
      <p class="band-say c5">{d.routines.say}</p>
    </div>
    <ul class="four">
      {#each d.routines.list as r, i (r.text)}
        <li class="ftile rt">
          <span class="fwell"><Icon name={r.icon as IconName} /></span>
          <p bind:this={routines[i]}>{r.text}</p>
          <Copy text={r.text} target={routines[i]} />
        </li>
      {/each}
    </ul>
  </div>
</section>

<section class="sec white" aria-labelledby="expect-title">
  <div class="wrap reveal">
    <div class="cols top">
      <h2 id="expect-title" class="band-h2 c7">{d.expect.title}</h2>
      <p class="band-say c5">{d.expect.say}</p>
    </div>
    <ul class="expect">
      {#each d.expect.list as e (e.lead)}
        <li><span class="ico"><Icon name={e.icon as IconName} /></span><p><b>{e.lead}</b> {e.rest}</p></li>
      {/each}
    </ul>
  </div>
</section>

<section class="sec grey" aria-labelledby="team-title">
  <div class="wrap reveal team">
    <div class="tw">
      <h2 id="team-title" class="band-h2">{d.team.title}</h2>
      <p class="band-say">{d.team.say}</p>
      <p class="on"><a class="onward" href={d.team.href}>{d.team.link}<Icon name="arrow-right" size="s" /></a></p>
    </div>
    <div class="snip" role="img" aria-label={d.team.label}>
      <p class="sh"><Icon name="users" /><b>{d.team.head}</b><span>{d.team.count(DUET.team.length)}</span></p>
      <ul>
        {#each DUET.team as t (t.name)}
          <li>
            <span class="face" style={slotVars(t.slot)}>{t.initials}</span>
            <p class="who"><b>{t.name}</b><span>{t.access}</span></p>
            <p class="chk"><DuetMark size={16} /><span><b>{d.team.checked(t.at)}</b><span>{t.did}</span></span></p>
          </li>
        {/each}
      </ul>
      <p class="sf2"><Icon name="inbox" />{d.team.waiting(DUET.waiting)}</p>
    </div>
  </div>
</section>

<Questions title={d.faq.title} questions={d.faq.questions} />

<Yours say={d.free.say} />

<style>
  /* ── The head ─────────────────────────────────────────────────────────── */

  .head {
    position: relative;
    overflow: hidden;
  }

  .head-mark {
    position: absolute;
    inset-inline-start: -180px;
    inset-block-end: -260px;
    width: 760px;
    color: var(--night-mark);
    pointer-events: none;
  }

  .head-mark :global(svg) {
    width: 100%;
    height: auto;
  }

  .grid {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 420px);
    gap: 48px;
    align-items: center;
    padding-block: clamp(40px, 2.2vw + 32px, 64px) clamp(48px, 2.3vw + 39px, 72px);
  }

  .kick {
    margin: 0 0 24px;
  }

  .pair {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 14px 6px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--on-night) 7%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--on-night) 12%, transparent);
    color: var(--on-night);
    font: 600 var(--t-site-14) / 1 var(--ui);
    --duet-ground: var(--night);
  }

  .pair i {
    color: var(--on-night-2);
    font-style: normal;
    font-weight: 500;
  }

  .bdm {
    display: inline-grid;
    color: var(--red-fill);
  }

  h1 {
    font-size: var(--t-page);
    line-height: 1.04;
    letter-spacing: -0.021em;
    text-wrap: balance;
  }

  .hl {
    display: block;
  }

  .lead {
    max-inline-size: 32em;
    margin: 24px 0 0;
    color: var(--on-night-2);
    font-size: var(--t-lead);
    line-height: 1.5;
    text-wrap: pretty;
  }

  .ctas {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-block-start: 32px;
  }

  .picture {
    min-inline-size: 0;
  }

  /* ── The sections, on two grounds by turns ────────────────────────────── */

  .sec {
    padding-block: var(--band-pad);
    scroll-margin-block-start: 8px;
  }

  .grey {
    background: var(--band-yours);
    color: var(--ink);
    --sec-tile: var(--band-yours-tile);
  }

  .white {
    background: var(--band-slash);
    color: var(--ink);
    --sec-tile: var(--band-slash-tile);
  }

  .top {
    align-items: end;
  }

  .top .band-say {
    margin: 0;
  }

  .ftile {
    min-inline-size: 0;
    background: var(--sec-tile);
    color: var(--ink);
    --duet-ground: var(--sec-tile);
  }

  h3 {
    margin: 0;
    font-size: var(--t-card);
    line-height: 1.2;
    letter-spacing: -0.02em;
  }

  .say {
    margin: 0;
    color: var(--ink2);
    font-size: var(--t-text);
    line-height: 1.55;
    text-wrap: pretty;
  }

  /* ── Connect in three steps ───────────────────────────────────────────── */

  .steps {
    margin-block: var(--head-gap) 0;
    padding: 0;
    list-style: none;
  }

  .step {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .n {
    display: grid;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    margin-block-end: 6px;
    border-radius: 50%;
    background: var(--ink);
    color: var(--page);
    font: 600 var(--t-site-15) / 1 var(--ui);
  }

  .foot {
    margin-block-start: auto;
    padding-block-start: 10px;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 6px;
    min-block-size: 48px;
    padding: 0 6px 0 14px;
    border-radius: 12px;
    background: var(--term);
    color: var(--term-ink);
  }

  .field code {
    flex: 1;
    min-inline-size: 0;
    overflow-wrap: anywhere;
    font: 400 var(--t-site-14) / 1.3 var(--mono);
  }

  .field :global(.ic) {
    color: var(--term-ink);
  }

  .field :global(.ic:hover) {
    background: color-mix(in srgb, var(--on-night) 10%, transparent);
    color: var(--on-night);
  }

  .skill {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0 0 12px;
  }

  .sf {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 40px;
    block-size: 44px;
    border-radius: 10px;
    background: var(--cat-sky-tint);
    color: var(--cat-sky);
  }

  .sf :global(.icon) {
    inline-size: 20px;
    block-size: 20px;
  }

  .skill > span:last-child {
    display: grid;
    gap: 2px;
    min-inline-size: 0;
  }

  .skill b {
    font-size: var(--t-site-15);
  }

  .skill span span {
    color: var(--muted);
    font-size: var(--t-site-14);
  }

  .dl {
    gap: 6px;
  }

  .rules {
    display: grid;
    gap: 12px;
    justify-items: start;
    padding: 14px;
    margin-block-start: auto;
    border-radius: 12px;
    background: var(--paper);
    box-shadow: inset 0 0 0 1px var(--rule);
  }

  .white .rules {
    background: var(--band-yours);
  }

  .rules p {
    margin: 0;
    color: var(--ink);
    font-size: var(--t-site-14);
    line-height: 1.5;
  }

  /* ── Routines ─────────────────────────────────────────────────────────── */

  .four {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    margin: var(--head-gap) 0 0;
    padding: 0;
    list-style: none;
  }

  .rt {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
  }

  .rt p {
    flex: 1;
    margin: 0;
    color: var(--ink);
    font-size: var(--t-site-17);
    line-height: 1.45;
    text-wrap: pretty;
  }

  .fwell {
    display: grid;
    place-items: center;
    inline-size: 40px;
    block-size: 40px;
    border-radius: 50%;
    background: var(--cat-sky-tint);
    color: var(--cat-sky);
  }

  .fwell :global(.icon) {
    inline-size: 20px;
    block-size: 20px;
  }

  /* ── What to expect ───────────────────────────────────────────────────── */

  .expect {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 32px 56px;
    margin: var(--head-gap) 0 0;
    padding: 0;
    list-style: none;
  }

  .expect li {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  .expect p {
    margin: 0;
    padding-block-start: 6px;
    color: var(--ink2);
    font-size: var(--t-say);
    line-height: 1.5;
    text-wrap: pretty;
  }

  .expect b {
    color: var(--ink);
  }

  .ico {
    display: grid;
    place-items: center;
    inline-size: 40px;
    block-size: 40px;
    border-radius: 50%;
    background: var(--paper);
    color: var(--ink2);
  }

  .ico :global(.icon) {
    inline-size: 20px;
    block-size: 20px;
  }

  /* ── On a Claude Team plan ────────────────────────────────────────────── */

  .team {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    gap: 56px;
    align-items: center;
  }

  .on {
    margin: 24px 0 0;
  }

  .snip {
    padding: 20px 22px;
    border: 1px solid var(--card-edge);
    border-radius: var(--r-tile);
    background: var(--band-yours-tile);
    box-shadow: var(--shadow-card);
    color: var(--ink);
    --duet-ground: var(--band-yours-tile);
  }

  .snip p {
    margin: 0;
  }

  .sh {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-block-end: 12px;
    font: 600 var(--t-site-15) / 1.2 var(--ui);
  }

  .sh :global(.icon) {
    inline-size: 18px;
    block-size: 18px;
    color: var(--muted);
  }

  .sh span {
    margin-inline-start: auto;
    color: var(--muted);
    font: 500 var(--t-site-13) / 1.2 var(--ui);
  }

  .snip ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .snip li {
    display: grid;
    grid-template-columns: 32px minmax(0, 0.9fr) minmax(0, 1.3fr);
    gap: 12px;
    align-items: center;
    padding: 12px 0;
    border-block-start: 1px solid var(--rule);
  }

  .face {
    display: grid;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    border-radius: 50%;
    background: var(--ph-tint);
    color: var(--ph);
    font: 600 12px/1 var(--ui);
  }

  .who,
  .chk > span {
    display: grid;
    min-inline-size: 0;
    gap: 2px;
    line-height: 1.3;
  }

  .who b,
  .chk b {
    font-size: var(--t-site-14);
  }

  .who span,
  .chk span span {
    overflow: hidden;
    color: var(--muted);
    font-size: var(--t-site-13);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chk {
    display: flex;
    align-items: center;
    gap: 10px;
    min-inline-size: 0;
  }

  .sf2 {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-block-start: 12px;
    border-block-start: 1px solid var(--rule);
    color: var(--ink2);
    font-size: var(--t-site-13);
  }

  .sf2 :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
    color: var(--muted);
  }

  /* ── Narrower ─────────────────────────────────────────────────────────── */

  @media (max-width: 1059px) {
    .grid,
    .team {
      grid-template-columns: minmax(0, 1fr);
      gap: 40px;
    }

    .picture {
      max-inline-size: 560px;
    }

    .top .band-say {
      margin-block-start: 0;
    }

    .four {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .expect {
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }
  }

  @media (max-width: 760px) {
    .grid {
      padding-block: 32px 40px;
    }

    .head-mark {
      width: 520px;
      inset-inline-start: auto;
      inset-inline-end: -260px;
      inset-block-end: auto;
      inset-block-start: 300px;
      opacity: 0.6;
    }

    .ctas {
      flex-direction: column;
    }

    .ctas .btn {
      inline-size: 100%;
      block-size: 48px;
    }

    .steps {
      gap: 12px;
    }

    .four {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }

    .rt p {
      font-size: var(--t-site-16);
    }

    .snip {
      padding: 16px;
    }

    /* Nothing under 14 at a phone's width. */
    .sh span,
    .who span,
    .chk span span,
    .sf2 {
      font-size: var(--t-site-14);
    }

    .snip li {
      grid-template-columns: 32px minmax(0, 1fr);
      row-gap: 8px;
    }

    .chk {
      grid-column: 2;
    }
  }
</style>

<!--
  "Yours, not your AI's" (12 December, the positioning plan): why the record lives apart from any one AI. A kicker, the
  heading and its line, then three tiles on the How it works pattern, each with a small drawing of the thing itself:
  the way to the code, the one command that runs it, and the one file an export makes.

  It took the Slash band's place and its white ground, between the together band's grey and the last ask's grey.
  THE LICENCE IS NOT NAMED HERE (the owner, 16 September: the pages that sell say open source and point at the code;
  the licence is on /legal), and the way to the code is drawn only while the repository is public (`LAUNCH.repo`).
  Every word is `copy/home.ts`'s `own`. Nothing here needs a script.
-->
<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import { home } from '$lib/copy/home.ts';
  import type { IconName } from '$lib/icons.ts';
  import { LAUNCH } from '$lib/launch.ts';
  import { SOURCE } from '$lib/links.ts';

  const o = home.own;
  const [code, run, file] = o.points;
  const repo = LAUNCH.repo && SOURCE ? SOURCE : null;
  /* Each tile's well in its own slot, as the bands above give theirs. */
  const wells = ['--well:var(--cat-violet-tint);--well-ink:var(--cat-violet)', '--well:var(--cat-teal-tint);--well-ink:var(--cat-teal)', '--well:var(--cat-sky-tint);--well-ink:var(--cat-sky)'];
</script>

<section class="band band--own" aria-labelledby="own-title">
  <div class="wrap reveal">
    <p class="kick"><span class="kwell"><Icon name="key" /></span>{o.kick}</p>
    <div class="cols head">
      <h2 id="own-title" class="band-h2 c7">{o.title}</h2>
      <p class="band-say c5">{o.say}</p>
    </div>
    <div class="cols trio">
      <article class="ftile c4">
        <span class="fwell" style={wells[0]}><Icon name={code.icon as IconName} /></span>
        <h3>{code.title}</h3>
        <p class="say">{code.say}</p>
        {#if repo}
          <p class="draw"><a class="onward" href={repo} rel="external">{code.link}<Icon name="arrow-right" size="s" /></a></p>
        {/if}
      </article>
      <article class="ftile c4">
        <span class="fwell" style={wells[1]}><Icon name={run.icon as IconName} /></span>
        <h3>{run.title}</h3>
        <p class="say">{run.say}</p>
        <p class="draw term" aria-hidden="true"><em>$</em> {run.term}</p>
      </article>
      <article class="ftile c4">
        <span class="fwell" style={wells[2]}><Icon name={file.icon as IconName} /></span>
        <h3>{file.title}</h3>
        <p class="say">{file.say}</p>
        <p class="draw file" aria-hidden="true"><Icon name="file" size="s" /><code>{file.file}</code><span class="fbtn">{file.action}</span></p>
      </article>
    </div>
  </div>
</section>

<style>
  /* THE WHITE GROUND THE SLASH BAND HAD, and its tiles the white card that ground carries. */
  .band--own {
    background: var(--band-slash);
    color: var(--ink);
  }

  .kick {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0 0 20px;
    color: var(--ink);
    font: 600 var(--t-label) / 1.2 var(--ui);
  }

  .kwell {
    display: grid;
    place-items: center;
    inline-size: 32px;
    block-size: 32px;
    border-radius: 50%;
    background: var(--red-tint);
    color: var(--red);
  }

  .kwell :global(.icon) {
    inline-size: 16px;
    block-size: 16px;
  }

  .head {
    align-items: end;
  }

  .head .band-say {
    margin: 0;
  }

  .trio {
    margin-block-start: var(--head-gap);
  }

  .ftile {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-inline-size: 0;
    background: var(--band-slash-tile);
    color: var(--ink);
  }

  .fwell {
    display: grid;
    place-items: center;
    inline-size: 40px;
    block-size: 40px;
    border-radius: 50%;
    background: var(--well);
    color: var(--well-ink);
  }

  .fwell :global(.icon) {
    inline-size: 20px;
    block-size: 20px;
  }

  h3 {
    margin-block-start: 6px;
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

  /* EACH TILE'S DRAWING AT ITS FOOT, so three tiles of different words end on one line. */
  .draw {
    margin: auto 0 0;
    padding-block-start: 12px;
  }

  .term {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 44px;
    padding: 0 14px;
    border-radius: 10px;
    background: var(--term);
    color: var(--term-ink, var(--on-night));
    font: 400 var(--t-site-14) / 1 var(--mono);
  }

  .term em {
    color: var(--red);
    font-style: normal;
  }

  .file {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 44px;
    margin-block-start: auto;
    padding: 0 6px 0 14px;
    border-radius: 10px;
    background: var(--paper);
    box-shadow: inset 0 0 0 1px var(--rule);
    color: var(--ink2);
  }

  .file code {
    flex: 1;
    min-inline-size: 0;
    color: var(--ink);
    font: 400 var(--t-site-14) / 1 var(--mono);
  }

  .fbtn {
    display: inline-flex;
    align-items: center;
    block-size: 32px;
    padding: 0 12px;
    border-radius: 999px;
    background: var(--band-slash-tile);
    box-shadow: inset 0 0 0 1px var(--rule);
    color: var(--ink);
    font: 600 var(--t-site-14) / 1 var(--ui);
  }

  @media (max-width: 1059px) {
    .head .band-say {
      margin-block-start: 0;
    }
  }

  @media (max-width: 760px) {
    .trio {
      gap: 12px;
    }
  }
</style>

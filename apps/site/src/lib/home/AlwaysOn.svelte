<!--
  One thin line for someone who runs an always-on agent (12 December): it works from BrainDog too, and the way on to
  `/duet`, the one page that names the product. The home page names none, so this line says what kind of agent it is
  and no more. Words are `copy/home.ts`'s `strip`.
-->
<script lang="ts">
  import Icon from '$lib/Icon.svelte';
  import { home } from '$lib/copy/home.ts';

  const s = home.strip;
</script>

<section class="strip" aria-label={s.say}>
  <div class="wrap">
    <div class="line">
      <span class="swell"><Icon name="clock" /></span>
      <p>{s.say}</p>
      <a class="onward" href={s.href}>{s.link}<Icon name="arrow-right" size="s" /></a>
    </div>
  </div>
</section>

<style>
  /* ON THE OWN BAND'S WHITE, A HAIRLINE ABOVE IT, and the last ask's grey under it. */
  .strip {
    background: var(--band-slash);
    color: var(--ink);
  }

  .line {
    display: flex;
    align-items: center;
    gap: 14px;
    padding-block: 22px;
    border-block-start: 1px solid var(--rule);
  }

  .swell {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 36px;
    block-size: 36px;
    border-radius: 50%;
    background: var(--cat-sky-tint);
    color: var(--cat-sky);
  }

  .swell :global(.icon) {
    inline-size: 18px;
    block-size: 18px;
  }

  p {
    flex: 1;
    min-inline-size: 0;
    margin: 0;
    font-size: var(--t-say);
    line-height: 1.45;
    text-wrap: pretty;
  }

  .onward {
    flex: none;
  }

  @media (max-width: 760px) {
    .line {
      flex-wrap: wrap;
      align-items: flex-start;
      row-gap: 10px;
      padding-block: 20px 24px;
    }

    p {
      flex: 1 1 calc(100% - 50px);
      padding-block-start: 6px;
    }

    .onward {
      margin-inline-start: 50px;
    }
  }
</style>

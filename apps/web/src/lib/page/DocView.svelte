<!--
  A PAGE WRITTEN AS A DOCUMENT (a recap, a plan, a report): what an agent sent through the one checked page write, drawn
  by BrainDog. The agent chose the blocks and their words; the frame, the charts, the sliders, the phone version and dark
  mode are all drawn here and by the renderer's recap kinds (`braindog-render/svelte` `Recap.svelte`).

  THE FRAME, as the rewrite's mockup draws it: the head (project, kind, title, the days it covers, the session that
  wrote it, its version, when it was read from live), the blocks in the order they were written, and a rail with the
  outline, what waits on the reader, who made it, the next recap, Share and Export, and "Show what the agent wrote",
  which outlines every block, names its kind and opens exactly what was sent. On a phone the rail is a sheet behind
  the top bar's contents button.

  WHAT THE READER DOES HERE LANDS IN THE RECORD: an ask answered on the page is answered in Work, a step ticked is ticked
  there (`host` below). Nothing is kept on the page itself.

  A PLAN SAYS WHAT CHANGED SINCE HE LAST READ, right under its opening lines, then the one thing it needs from him, then
  the rest (`doc.ts` `readingOrder`). He answers its decisions in place, and the record keeps the answers and the version
  he read (`plan.ts`). The rail counts the decisions answered, and its version line opens any two versions side by side.
-->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Block } from 'braindog-render/svelte';
  import { dayWords, type RecapHost } from 'braindog-render';
  import { apiBase, at as inApp } from '$lib/at.ts';
  import { WORK } from '$lib/nav.ts';
  import { draw } from '$lib/record/blocks.ts';
  import type { LivePage } from '$lib/record/page-live.ts';
  import { answerQuestion } from '$lib/record/decide-write.ts';
  import { undoDecision } from '$lib/record/undo-write.ts';
  import { tickPatch } from '$lib/record/page-write.ts';
  import { rowHref } from '$lib/record/row-href.ts';
  import { namedResolverOf } from '$lib/record/page-live.ts';
  import { recordZone } from '$lib/record/zone.ts';
  import { pictureSrc } from '$lib/picture/picture.ts';
  import { knownRow } from './known-project.ts';
  import { markSeen } from './doc-seen.ts';
  import { glyphSet, glyphSetNow, isGlyph, pathOf } from '$lib/ui/icons.ts';
  import Icon from '$lib/ui/Icon.svelte';
  import AgentMark from '$lib/ui/AgentMark.svelte';
  import ProjectPic from '$lib/ui/ProjectPic.svelte';
  import Sheet from '$lib/ui/Sheet.svelte';
  import { agentKindOf } from '$lib/ui/face.ts';
  import { toasts } from '$lib/ui/toast.svelte.ts';
  import BlockSlot from './BlockSlot.svelte';
  import PlanSince from './PlanSince.svelte';
  import VersionCompare from './VersionCompare.svelte';
  import { answerDecision, answeredNow, decisionsTally, markRead, planState, sinceOf, versionLine, withAnswers, type PlanState, type Since } from './plan.ts';
  import {
    DOC_WORDS as W,
    docOf,
    isRecapBlock,
    jsonOf,
    kindsSent,
    laidOut,
    outlineOf,
    periodWords,
    placeOf,
    byRecord,
    provenanceOf,
    readingOrder,
    saidOf,
    sentOf,
    waitsOf,
    writtenWords,
  } from './doc.ts';

  /* `owner`: the reader may answer the plan's decisions, which only the record's owner may (`planAnswer`); anybody else
     is offered no Agree or Change. `reread` reads the page again, and says when it has. */
  let { page, now, slug, reread, owner = false }: { page: LivePage; now: number; slug: string; reread?: (() => unknown) | undefined; owner?: boolean } = $props();

  const head = $derived(docOf(page.page));
  /* A PLAN AS THIS READER STANDS WITH IT (`plan.ts`): his answers, the version he read, every version kept. */
  let plan = $state<PlanState | null>(null);
  const blocks = $derived(withAnswers(laidOut(page.blocks), plan?.answers ?? {}));
  const raw = $derived(saidOf(blocks));
  const version = $derived(typeof page.page.declared_version === 'number' ? page.page.declared_version : null);
  /* THE ORDER IT READS IN (`doc.ts` `readingOrder`): a plan's one thing from him comes up under its opening lines. The
     outline follows it, so the rail and the page agree. */
  const order = $derived(head ? readingOrder(head.kind, raw) : raw.map((_, i) => i));
  const outline = $derived(outlineOf(order.map((i) => raw[i]!)));
  const waits = $derived(waitsOf(raw));
  const read = $derived(provenanceOf(raw));
  const sent = $derived(kindsSent(raw));
  const zone = recordZone();
  const project = $derived(head?.project ? (head.project.ref ? knownRow(apiBase(), head.project.ref) : null) : null);
  /* THE RECORD'S OWN RECAP IS SENT BY THE RECORD, never by a session of that name. */
  const who = $derived(byRecord(head) ? 'record' : W.session(head?.made.name ?? null));
  const agent = $derived(agentKindOf(head?.made.agent ?? head?.made.client ?? null));
  const madeLine = $derived([head?.made.model, head?.made.client ?? head?.made.agent].filter((x): x is string => typeof x === 'string' && x !== '').join(' · '));
  /* A PAGE CLAUDE DUET WROTE (the Duet build of 12 Dec) is signed with its name and mark, not "the … session": the
     routine that wrote it and its session go under the name in the rail, and the rows it read and changed join the
     byline when the record stamped them. Any other page reads as it did. */
  const duet = $derived(!byRecord(head) && agent === 'duet');
  const duetLine = $derived([head?.made.name, head?.by].filter((x): x is string => typeof x === 'string' && x !== '').join(' · '));
  const rowFacts = $derived(
    duet && head
      ? [head.made.rows_read != null ? W.rowsRead(head.made.rows_read) : null, head.made.rows_changed != null ? W.rowsChanged(head.made.rows_changed) : null].filter(
          (x): x is string => x !== null,
        )
      : [],
  );

  /* A GLYPH NAMED IN A BLOCK IS DRAWN BY THE HOST, as every block's is (`BlockSlot`'s `icon`). */
  const icon = (name: string): string | null => (isGlyph(name) ? (pathOf(name, glyphSetNow()) ?? null) : null);

  /* WHAT THE READER CAN DO ON THE PAGE, each landing in the record: a stored picture by its hash, a task's own screen,
     an ask answered (the same ask Work shows), a step ticked, and the Work tab itself over the next steps (`WORK`). */
  const host: RecapHost = {
    picture: (sha) => pictureSrc(sha),
    work: inApp(WORK),
    task: (ref) => {
      const to = rowHref(ref);
      return to === null ? null : inApp(to);
    },
    answer: async (ref, key) => {
      const out = await answerQuestion(apiBase(), ref, key).catch(() => null);
      if (out?.from === 'written') {
        reread?.();
        return true;
      }
      toasts.push(out ? out.fix : 'BrainDog could not be reached, so the answer was not kept.', { intent: 'warn' });
      return false;
    },
    tick: async (_ref, row, done) => {
      const patch = tickPatch(row, done);
      if (patch === null) return false;
      const { rowWriter } = await import('$lib/record/rows-write.ts');
      const out = await rowWriter(apiBase()).update(row.register, row.seq, patch as never, row.version).catch(() => null);
      if (out?.ok) {
        reread?.();
        return true;
      }
      toasts.push(out && !out.ok ? out.fix : 'BrainDog could not be reached, so the step was not ticked.', { intent: 'warn' });
      return false;
    },
  };
  const opts = $derived({ now, zone, href: inApp, link: rowHref, icon, iconSet: glyphSet, recap: owner ? { ...host, decide } : host });
  /* EACH BLOCK READS ITS OWN FIGURES: a `{{path}}` it names is answered from what the record read for it. */
  const optsOf = (b: { values?: Record<string, unknown>; unnamed?: string[] | undefined }) => ({ ...opts, resolve: namedResolverOf(b.values, b.unnamed) });

  /* ── a plan ── */
  const isPlan = $derived(head?.kind === 'plan');
  /* WHAT CHANGED SINCE HE LAST READ is worked out once, as the page opens: reading it is what marks it read. */
  let since = $state<Since | null>(null);
  let sinceFor = $state<string | null>(null);
  const tally = $derived(isPlan ? decisionsTally(raw, opts) : { answered: 0, of: 0 });
  let comparing = $state(false);
  const when = (iso: string): string => writtenWords(iso, opts);

  async function loadPlan(): Promise<PlanState | null> {
    const got = await planState(apiBase(), slug);
    if (got) plan = got;
    return got;
  }

  /* MARKED READ ONCE SEEN: a page opened in a tab behind another is not read until that tab is in front of him. */
  function whenSeen(go: () => void): void {
    if (document.visibilityState === 'visible') return go();
    const look = (): void => {
      if (document.visibilityState !== 'visible') return;
      document.removeEventListener('visibilitychange', look);
      go();
    };
    document.addEventListener('visibilitychange', look);
  }

  /* WHAT CHANGED IS WORKED OUT AGAINST THE VERSION DRAWN. A plan reopened in this tab is drawn first from the tab's kept
     copy, which can be a version older than the live one: then nothing is said and nothing is marked until the live read
     lands, so the since block is never worked out for a version he is not looking at, nor swallowed by the live version
     being marked read under the older one. Once said, it stays until he opens another version. */
  $effect(() => {
    if (!isPlan) return;
    const drawn = version;
    const key = `${slug}@${drawn ?? 0}`;
    untrack(() => {
      if (sinceFor === key) return;
      sinceFor = key;
      void loadPlan().then((got) => {
        if (!got || sinceFor !== key || (drawn !== null && drawn !== got.version)) return;
        const laid = saidOf(withAnswers(laidOut(page.blocks), got.answers));
        since = sinceOf(got, laid, opts, when);
        whenSeen(() => void markRead(apiBase(), slug, got.version, answeredNow(laid, opts)));
      });
    });
  });

  /* WHERE A DECISION IS: the place among the page's blocks of the block the renderer names by its anchor. */
  const blockAt = (anchor: string | null): number | undefined => {
    const at = anchor === null ? -1 : raw.findIndex((b) => placeOf(b) === anchor);
    return at === -1 ? undefined : at;
  };
  const warn = (fix: string): false => (toasts.push(fix, { intent: 'warn' }), false);
  const UNREACHED = 'BrainDog could not be reached, so the answer was not kept.';

  /* HIS ANSWER TO A DECISION: the question it is answered in Work where it is one, then kept on the page with the
     decision Work wrote; a change goes to the session that wrote the plan. The page is read again with it, and marked
     read with it answered.

     UNDO ASKS THE RECORD FIRST (`dry`): a change a run is already making is not taken back, and the answer in Work is
     left too. Then the answer in Work goes back where the page gave it, then the page's own. */
  async function decide(n: number, word: 'agree' | 'change' | null, said: string | null, ask: { ref: string; key: string } | null, anchor: string | null): Promise<boolean> {
    const block = blockAt(anchor);
    let decided: string | null = null;
    if (word === null) {
      const may = await answerDecision(apiBase(), slug, n, null, null, { block, dry: true });
      if (!may.ok) return warn(may.fix);
      if (may.decided) {
        const back = await undoDecision(apiBase(), may.decided).catch(() => null);
        if (back?.from !== 'undone') return warn(back ? back.fix : UNREACHED);
      }
    } else if (ask) {
      const out = await answerQuestion(apiBase(), ask.ref, ask.key, word === 'change' && said ? said : undefined).catch(() => null);
      if (out?.from !== 'written') return warn(out ? out.fix : UNREACHED);
      decided = out.decision;
    }
    const kept = await answerDecision(apiBase(), slug, n, word, said, { block, decided });
    if (!kept.ok) return warn(kept.fix);
    const got = await loadPlan();
    if (got && (version === null || version === got.version)) void markRead(apiBase(), slug, got.version, answeredNow(saidOf(withAnswers(laidOut(page.blocks), got.answers)), opts));
    /* THE PAGE IS READ AGAIN BEFORE THE DECISION SAYS WHAT HAPPENED, so a question taken back in Work reads open. */
    await reread?.();
    return true;
  }

  /* ── reading it ── */
  let showing = $state(false);
  let sheet = $state(false);
  let looking = $state<number | null>(null);
  let on = $state<string | null>(null);
  const looked = $derived(looking === null ? null : (blocks[looking] ?? null));

  /* THE PAGE IS READ ONCE IT IS OPENED: the Pages list stops marking it new for this reader at this version. */
  $effect(() => {
    const v = version;
    untrack(() => markSeen(slug, v ?? 0));
  });

  /* WHERE THE READER IS, for the outline: the last part whose top has passed the upper third of the screen, or the last
     part once the page is read to its foot. Read from where each part is, not from which are in view: a tall part still
     in view above the one being read held the mark on itself. Any scroll counts, the page's own or the window's. */
  let main = $state<HTMLElement | null>(null);
  $effect(() => {
    const places = outline.map((o) => o.place);
    if (!main || places.length === 0) return;
    const els = places.map((p) => main?.querySelector<HTMLElement>(`#${CSS.escape(p)}`) ?? null).filter((e): e is HTMLElement => e !== null);
    if (els.length === 0) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const line = window.innerHeight / 3;
      const passed = els.filter((el) => el.getBoundingClientRect().top <= line);
      const foot = els.at(-1)!.getBoundingClientRect().bottom <= window.innerHeight + 2;
      on = (foot ? els.at(-1) : passed.at(-1) ?? els[0])!.id;
    };
    const later = () => {
      if (frame === 0) frame = requestAnimationFrame(read);
    };
    read();
    document.addEventListener('scroll', later, { capture: true, passive: true });
    window.addEventListener('resize', later, { passive: true });
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      document.removeEventListener('scroll', later, { capture: true });
      window.removeEventListener('resize', later);
    };
  });

  function jump(place: string | null): void {
    sheet = false;
    if (!place) return;
    const el = document.getElementById(place);
    if (!el) return;
    /* A PLACE INSIDE A FOLD IS OPENED FIRST, every fold around it and the place itself where it folds (a decision past
       the first few, a stage card): a closed fold draws nothing to scroll to. */
    for (let at: HTMLElement | null = el; at; at = at.parentElement) if (at instanceof HTMLDetailsElement) at.open = true;
    on = place;
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }

  async function share(): Promise<void> {
    const url = location.href.split('#')[0] ?? location.href;
    try {
      if (typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: page.page.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toasts.push(W.linkCopied);
      }
    } catch {
      /* The reader closed the share sheet: nothing to say. */
    }
  }

  /* ON PAPER THE PAGE PRINTS WHOLE: every fold, decision and stage card closed on the screen is opened for the print and
     closed again after it, as he left them. The skin's print rules draw the groups a switch hides (`recap.css`). */
  $effect(() => {
    let opened: HTMLDetailsElement[] = [];
    const before = (): void => {
      opened = [...(main?.querySelectorAll<HTMLDetailsElement>('details:not([open])') ?? [])];
      for (const d of opened) d.open = true;
    };
    const after = (): void => {
      for (const d of opened) d.open = false;
      opened = [];
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  });

  /* EXPORT IS THE PAGE ON PAPER OR AS A PDF: the browser's print, with the rail and the app's frame left off. */
  const exportPage = (): void => {
    sheet = false;
    window.print();
  };
</script>

{#snippet side(inSheet: boolean)}
  <nav class="pg-out" aria-label={W.onThisPage}>
    {#if !inSheet}<div class="pg-rh">{W.onThisPage}</div>{/if}
    {#each outline as o (o.place)}
      <button type="button" class:on={on === o.place} aria-current={on === o.place ? 'location' : undefined} onclick={() => jump(o.place)}
        ><span>{o.label}</span>{#if o.waits > 0}<span class="n" data-tone="bad">{o.waits}</span>{/if}</button
      >
    {/each}
  </nav>
  {#if waits.refs.length > 0}
    <button type="button" class="pg-ry" onclick={() => jump(waits.place)}
      ><b>{waits.refs.length}</b><span>{W.waitOnYou(waits.refs.length)}</span><Icon name="arrow-right" size="s" /></button
    >
  {:else}
    <div class="pg-ry none"><Icon name="check" size="s" /><span>{W.nothingWaits}</span></div>
  {/if}
  {#if isPlan && tally.of > 0}
    <div class="pg-rd"><Icon name="check" size="s" /><span><b>{tally.answered} of {tally.of}</b> {W.decisionsOf(tally.of)}</span></div>
  {/if}
  {#if byRecord(head)}
    <div class="pg-rmade">
      <div class="pg-rh">{W.madeBy}</div>
      <div class="pg-rmw">
        <span class="pg-rmk"><Icon name="history" size="s" /></span>
        <span><b>BrainDog</b><i>{W.recordMade}</i></span>
      </div>
    </div>
  {:else if head?.by || head?.made.name}
    <div class="pg-rmade">
      <div class="pg-rh">{W.madeBy}</div>
      <div class="pg-rmw">
        <span class="pg-rmk"><AgentMark kind={agent} size="s" /></span>
        {#if duet}
          <span><b>{W.duet}</b>{#if duetLine}<i>{duetLine}</i>{/if}{#if rowFacts.length > 0}<i>{rowFacts.join(' · ')}</i>{/if}</span>
        {:else}
          <span><b>{who.replace(/^./u, (c) => c.toUpperCase())}</b>{#if madeLine}<i>{madeLine}</i>{/if}</span>
        {/if}
      </div>
      <!-- THE TURN THAT WROTE IT IS ITS RUN'S CONVERSATION, the owner's to open; anybody else reads the kind of agent. -->
      {#if owner && head?.by}<a class="lnk" href={inApp(`/agents/${head.by}`)}>{duet ? W.openDuetDay : W.openTurn}</a>{/if}
    </div>
  {/if}
  {#if head?.kind === 'recap' && read.next_at}
    <div class="pg-rl"><Icon name="repeat" size="s" /><span>{W.nextRecap} <b>{periodWords({ from: read.next_at, to: read.next_at }, zone)}</b>{byRecord(head) ? W.orWhenOneEnds : W.orWhenItEnds}</span></div>
  {:else if isPlan && version !== null && (plan?.versions.length ?? 0) > 1}
    <div class="pg-rl">
      <Icon name="history" size="s" /><span
        >{#if plan}{@const line = versionLine(version, plan.versions, (iso) => dayWords(iso, opts) === 'today')}{W.versionWord} <b>{line.n}</b> {line.rest}{/if}
        <button type="button" class="lnk pg-rlb" onclick={() => ((comparing = true), (sheet = false), window.scrollTo({ top: 0 }))}>{W.whatChanged}</button></span
      >
    </div>
  {:else if version !== null && head?.kind !== 'recap'}
    <div class="pg-rl"><Icon name="history" size="s" /><span>{W.versionOf(version)}</span></div>
  {/if}
  <div class="pg-ract">
    <button type="button" class="pg-q" onclick={() => void share()}><Icon name="share" size="s" />{W.share}</button>
    <button type="button" class="pg-q" onclick={exportPage}><Icon name="printer" size="s" />{W.exportPage}</button>
  </div>
  <button type="button" class="pg-sw" role="switch" aria-checked={showing} onclick={() => ((showing = !showing), (sheet = false))}
    ><span class="pg-swk" aria-hidden="true" data-on={showing ? '' : undefined}></span><span>{byRecord(head) ? W.showRecordWrote : duet ? W.showDuetWrote : W.showWritten}</span></button
  >
{/snippet}

{#if head}
  <div class="pg-page" data-doc={head.kind}>
    <div class="pg-top">
      <a class="pg-topb" href={inApp('/pages')}><Icon name="back" size="m" /><span>{W.back}</span></a>
      <span class="pg-topt">{page.page.title}</span>
      <button type="button" class="pg-ib" aria-label={W.contents} onclick={() => (sheet = true)}><Icon name="list" size="m" /></button>
    </div>
    <div class="pg-doc" class:pg-show={showing}>
      <div class="pg-main" bind:this={main}>
        <header class="pg-title">
          <a class="pg-crumb" href={inApp('/pages')}><Icon name="back" size="s" />{W.crumb}</a>
          <div class="pg-kick">
            {#if head.project}
              <ProjectPic project={{ name: head.project.name, mark: project?.mark, hue: project?.hue }} size={20} />
              <span>{head.project.name}</span><span class="pg-sep" aria-hidden="true">{'·'}</span>
            {/if}
            <span>{W.kind[head.kind]}</span>
          </div>
          <h1>{page.page.title}</h1>
          <!-- EACH PART CARRIES THE DOT AFTER IT (`.pg-by > span::after`), so a line that wraps ends on one and never starts with one. -->
          <div class="pg-by">
            {#if head.period}<span>{periodWords(head.period, zone)}</span>{/if}
            {#if byRecord(head)}
              <span>{W.writtenByRecord}{#if head.written}, {writtenWords(head.written, opts)}{/if}</span>
            {:else if duet}
              <!-- CLAUDE DUET BY NAME AND MARK, its day one press away for the owner; then when, and what it read and changed. -->
              <span
                ><span class="pg-bym"><AgentMark kind="duet" size="s" /></span>{W.writtenByAgent}
                <a class="lnk" href={inApp(owner && head.by ? `/agents/${head.by}` : '/p/agents')}>{W.duet}</a></span
              >
              {#if head.written}<span>{writtenWords(head.written, opts)}</span>{/if}
              {#each rowFacts as f (f)}<span>{f}</span>{/each}
            {:else if head.by || head.made.name}
              <span
                ><span class="pg-bym"><AgentMark kind={agent} size="s" /></span>{W.writtenBy} <a class="lnk" href={inApp('/p/agents')}>{who}</a>{#if head.written}, {writtenWords(head.written, opts)}{/if}</span
              >
            {:else}
              <span>{W.writtenByYou}{#if head.written}, {writtenWords(head.written, opts)}{/if}</span>
            {/if}
            {#if version !== null}<span>{W.version(version)}</span>{/if}
            {#if read.read_at}<span class="pg-age"><i aria-hidden="true"></i>{W.readFrom(read.read_from, writtenWords(read.read_at, opts).replace(/^today /u, ''))}</span>{/if}
          </div>
        </header>

        {#if showing}
          <div class="pg-wrote">
            <Icon name="blocks" size="s" />
            <div>
              <b>{duet ? W.duetSent(raw.length, sent.length) : W.sent(head.by || head.made.name ? who : 'agent', raw.length, sent.length)}</b>
              {W.sentRest}
              <div class="pg-wk">{#each sent as k (k.kind)}<span>{k.kind} <b>{k.n}</b></span>{/each}</div>
            </div>
            <button type="button" class="pg-q" onclick={() => (showing = false)}>{W.hide}</button>
          </div>
        {/if}

        {#if comparing && plan}
          <VersionCompare versions={plan.versions} live={raw} {opts} {when} from={plan.read !== null && plan.read < plan.version ? plan.read : null} onclose={() => (comparing = false)} />
        {:else}
        {#if since && blocks[order[0] ?? 0]?.kind !== 'lede'}<PlanSince {since} {jump} compare={() => ((comparing = true), window.scrollTo({ top: 0 }))} />{/if}
        {#each order as i (blocks[i]?.anchor ?? i)}
          {@const b = blocks[i]!}
          <div class="pg-slot" class:pg-bx={showing}>
            {#if showing}<button type="button" class="pg-bt" onclick={() => (looking = i)}>{b.kind}</button>{/if}
            {#if b.kind === 'section'}
              <!-- AS THE MOCKUP SAYS IT: the heading and the agent's line, no count; the line says how many areas. -->
              <div class="pg-h" id={placeOf(b as unknown as Record<string, unknown>)}>
                <div class="pg-hr"><h2>{b.heading ?? ''}</h2></div>
                {#if typeof (b as { body?: unknown }).body === 'string'}<p>{(b as { body: string }).body}</p>{/if}
              </div>
            {:else if isRecapBlock(b.kind)}
              {@const d = draw(b)}
              {@const own = optsOf(b)}
              {#each d.segments as s, j (j)}{#if s.type === 'block'}<Block block={s} opts={own} />{/if}{/each}
            {:else}
              <BlockSlot block={b} {i} writes={null} param={undefined} {now} long />
            {/if}
          </div>
          {#if since && i === order[0] && b.kind === 'lede'}<PlanSince {since} {jump} compare={() => ((comparing = true), window.scrollTo({ top: 0 }))} />{/if}
        {/each}
        {/if}

        <div class="pg-end">
          <Icon name="check" size="s" />
          <span>{W.end(head.kind, head.kind === 'recap' && read.next_at ? `on ${periodWords({ from: read.next_at, to: read.next_at }, zone)}` : null)}</span>
        </div>
      </div>
      <aside class="pg-rail" aria-label={W.onThisPage}><div class="pg-rin">{@render side(false)}</div></aside>
    </div>
  </div>

  <Sheet bind:open={sheet} title={W.onThisPage}><div class="pg-rin pg-in-sheet">{@render side(true)}</div></Sheet>
  <Sheet open={looked !== null} title={looked?.kind ?? ''} onclose={() => (looking = null)}>
    {#if looked}
      <div class="pg-dpb">
        {#if W.kindSaid[looked.kind]}<p class="pg-dps">{W.kindSaid[looked.kind]}</p>{/if}
        <div class="pg-dpm"><AgentMark kind={agent} size="s" /><span>{duet ? W.duetBlockSent(looked.anchor) : W.blockSent(looked.anchor, head.by || head.made.name ? who : 'agent')} {W.blockRest}</span></div>
        <pre class="pg-json">{jsonOf(sentOf(raw[looking ?? 0] ?? {}))}</pre>
      </div>
    {/if}
  </Sheet>
{/if}

<style>
  /* THE PAGE IS ITS OWN CONTAINER (`pg`), so the recap kinds and this frame lay out for the room the page has, not the
     window: a phone, a docked panel and a narrow window all get the phone's layout (`packages/skin/kinds/recap.css`). */
  .pg-page {
    container: pg / inline-size;
    box-sizing: border-box;
    inline-size: 100%;
    max-inline-size: calc(1180px + 2 * var(--gutter));
    margin-inline: auto;
    padding-inline: var(--gutter);
  }
  .pg-doc {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 226px;
    gap: 38px;
    align-items: start;
  }
  .pg-main {
    min-inline-size: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .pg-show .pg-main {
    gap: 28px;
  }
  .pg-main :global([id^='pg-']) {
    scroll-margin-block-start: 72px;
  }
  /* A PART THE OUTLINE JUMPED TO takes focus for a keyboard and a screen reader; a pointer never sees a ring there. */
  .pg-main :global([id^='pg-']:focus:not(:focus-visible)) {
    /* focus-ok: the part takes focus by script after a jump from the outline; the ring stays for a keyboard. */
    outline: none;
  }

  /* ── the head ── */
  .pg-title {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .pg-crumb {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: var(--fs-meta);
    font-weight: 500;
    color: var(--ink-3);
    text-decoration: none;
    margin-block-end: 10px;
  }
  .pg-crumb:hover {
    color: var(--ink);
  }
  .pg-kick {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: calc(var(--fs-meta) + 0.5px);
    font-weight: 500;
    color: var(--ink-2);
  }
  .pg-title h1 {
    font-family: var(--font-display);
    font-size: calc(var(--fs-hero) + 4px);
    line-height: 44px;
    font-weight: 600;
    letter-spacing: -0.028em;
    margin: 4px 0 2px;
    color: var(--ink);
  }
  .pg-by {
    display: flex;
    flex-wrap: wrap;
    gap: 3px 7px;
    align-items: center;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }
  .pg-sep {
    color: var(--ink-3);
  }
  /* THE WRITER'S MARK LEADS ITS NAME, 14 on the line, inline so the words after it keep their own spacing. */
  .pg-bym {
    display: inline-block;
    margin-inline-end: 5px;
    vertical-align: -2px;
  }
  .pg-bym :global(.agent-mark) {
    display: block;
    inline-size: 14px;
    block-size: 14px;
  }
  .pg-by > span:not(:last-child)::after {
    content: '·' / '';
    margin-inline-start: 7px;
    color: var(--ink-3);
  }
  .lnk {
    color: var(--ink-2);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }
  .lnk:hover {
    color: var(--ink);
  }
  .pg-age {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-cap);
  }
  .pg-age i {
    inline-size: 6px;
    block-size: 6px;
    border-radius: var(--r-round);
    background: var(--good);
  }

  /* ── what the agent wrote ── */
  .pg-slot {
    min-inline-size: 0;
  }
  .pg-bx {
    position: relative;
    outline: 1.5px dashed color-mix(in srgb, var(--info) 60%, transparent);
    outline-offset: 6px;
    border-radius: var(--r-xs);
  }
  .pg-bt {
    position: absolute;
    z-index: var(--z-raise);
    inset-block-start: -15px;
    inset-inline-start: 6px;
    block-size: 20px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--r-xs);
    background: var(--info);
    color: var(--knob);
    font-size: calc(var(--fs-cap) - 1px);
    font-weight: 600;
    line-height: 20px;
    white-space: nowrap;
    cursor: pointer;
  }
  .pg-bt::before {
    content: '';
    position: absolute;
    inset: -10px -6px;
  }
  .pg-wrote {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 14px 16px;
    border-radius: var(--r-tile);
    background: color-mix(in srgb, var(--info) 8%, var(--tile));
    border: 1px solid color-mix(in srgb, var(--info) 24%, transparent);
    font-size: calc(var(--fs-meta) + 0.5px);
    line-height: 1.55;
    color: var(--ink-2);
  }
  .pg-wrote > :global(svg) {
    color: var(--info);
    margin-block-start: 2px;
    flex: none;
  }
  .pg-wrote > div {
    flex: 1;
    min-inline-size: 0;
  }
  .pg-wrote b {
    font-weight: 600;
    color: var(--ink);
  }
  .pg-wk {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin-block-start: 8px;
    font-size: calc(var(--fs-cap) + 0.5px);
    color: var(--ink-3);
  }
  .pg-wk b {
    color: var(--ink-2);
  }

  /* ── a section ── */
  .pg-end {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: calc(var(--fs-cap) + 0.5px);
    color: var(--ink-3);
    margin: 18px 0 6px;
  }

  /* ── the rail ── */
  .pg-rail {
    position: sticky;
    inset-block-start: 16px;
    align-self: start;
    min-inline-size: 0;
  }
  .pg-rin {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .pg-rh {
    font-size: var(--fs-cap);
    font-weight: 600;
    color: var(--ink-3);
    margin-block-end: 6px;
  }
  .pg-out {
    display: flex;
    flex-direction: column;
  }
  .pg-out button {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    border: 0;
    border-inline-start: 2px solid var(--sep, var(--rule));
    background: none;
    text-align: start;
    font: inherit;
    font-size: var(--fs-meta);
    line-height: 18px;
    font-weight: 500;
    color: var(--ink-3);
    padding: 5px 0 5px 12px;
    cursor: pointer;
  }
  .pg-out button:hover {
    color: var(--ink);
  }
  .pg-out button.on {
    color: var(--ink);
    border-inline-start-color: var(--ink);
    font-weight: 600;
  }
  .pg-out .n {
    font-weight: 600;
    font-size: calc(var(--fs-cap) + 0.5px);
    color: var(--red);
  }
  .pg-ry {
    display: flex;
    align-items: center;
    gap: 8px;
    inline-size: 100%;
    text-align: start;
    padding: 11px 14px;
    border-radius: var(--r-tile);
    background: var(--tile);
    box-shadow: var(--card);
    border: 1px solid var(--card-edge, transparent);
    font: inherit;
    font-size: var(--fs-meta);
    font-weight: 500;
    color: var(--ink-2);
  }
  button.pg-ry {
    cursor: pointer;
  }
  .pg-ry b {
    font-size: var(--fs-figure);
    line-height: 24px;
    font-weight: 600;
    color: var(--red);
    font-variant-numeric: tabular-nums;
  }
  .pg-ry > :global(svg:last-child) {
    margin-inline-start: auto;
    color: var(--ink-3);
  }
  .pg-ry.none {
    color: var(--good);
  }
  button.pg-ry:hover {
    border-color: var(--rule-strong);
  }
  .pg-rmade {
    display: flex;
    flex-direction: column;
    font-size: calc(var(--fs-cap) + 0.5px);
  }
  .pg-rmw {
    display: flex;
    gap: 9px;
    align-items: flex-start;
    margin-block-end: 6px;
  }
  .pg-rmk {
    display: grid;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    color: var(--ink-2);
    flex: none;
  }
  .pg-rmw b {
    display: block;
    font-weight: 600;
    font-size: var(--fs-meta);
    color: var(--ink);
  }
  .pg-rmw i {
    display: block;
    font-style: normal;
    color: var(--ink-3);
    line-height: 1.45;
  }
  .pg-rmade .lnk {
    align-self: flex-start;
    font-size: calc(var(--fs-cap) + 0.5px);
  }
  .pg-rl {
    display: flex;
    gap: 8px;
    font-size: calc(var(--fs-cap) + 0.5px);
    line-height: 1.45;
    color: var(--ink-2);
  }
  .pg-rl > :global(svg) {
    color: var(--ink-3);
    margin-block-start: 1px;
    flex: none;
  }
  .pg-rlb {
    display: block;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    cursor: pointer;
  }
  .pg-rd {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-inline: 2px;
    font-size: calc(var(--fs-meta) - 0.5px);
    color: var(--ink-2);
  }
  .pg-rd > :global(svg) {
    flex: none;
    color: var(--good);
  }
  .pg-rd b {
    font-weight: var(--fw-semi);
    color: var(--ink);
  }
  .pg-rl b {
    font-weight: 600;
    color: var(--ink);
  }
  .pg-ract {
    display: flex;
    gap: 16px;
  }
  .pg-q {
    border: 0;
    background: none;
    padding: 0;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font: inherit;
    font-size: calc(var(--fs-cap) + 0.5px);
    font-weight: 500;
    color: var(--ink-2);
    white-space: nowrap;
    cursor: pointer;
  }
  .pg-q:hover {
    color: var(--ink);
  }
  .pg-sw {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    border-block-start: 1px solid var(--sep, var(--rule));
    background: none;
    padding: 14px 0 0;
    font: inherit;
    font-size: calc(var(--fs-cap) + 0.5px);
    font-weight: 500;
    color: var(--ink-2);
    text-align: start;
    inline-size: 100%;
    cursor: pointer;
  }
  /* THE SWITCH'S TRACK AND KNOB, as every switch in BrainDog draws them: the knob slides, the track takes the colour. */
  .pg-swk {
    position: relative;
    flex: none;
    inline-size: 36px;
    block-size: 20px;
    border-radius: var(--r-round);
    background: var(--rule-strong);
    transition: background-color var(--d-swap) var(--ease-standard);
  }
  .pg-swk::after {
    content: '';
    position: absolute;
    inset-block-start: 2px;
    inset-inline-start: 2px;
    inline-size: 16px;
    block-size: 16px;
    border-radius: var(--r-round);
    background: var(--knob);
    transition: transform var(--d-swap) var(--ease-standard);
  }
  .pg-swk[data-on] {
    background: var(--info);
  }
  .pg-swk[data-on]::after {
    transform: translateX(16px);
  }
  :global([dir='rtl']) .pg-swk[data-on]::after {
    transform: translateX(-16px);
  }

  /* ── the data panel ── */
  .pg-dpb {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .pg-dps {
    margin: 0;
    font-size: calc(var(--fs-body) - 0.5px);
    line-height: 1.55;
    color: var(--ink);
  }
  .pg-dpm {
    display: flex;
    gap: 9px;
    align-items: flex-start;
    font-size: calc(var(--fs-cap) + 0.5px);
    line-height: 1.5;
    color: var(--ink-3);
  }
  .pg-json {
    margin: 0;
    padding: 12px 14px;
    border-radius: var(--r-ctl);
    background: var(--soft-fill, var(--tile-2));
    border: 1px solid var(--sep, var(--rule));
    font-family: var(--font-ui);
    font-size: var(--fs-cap);
    line-height: 1.65;
    white-space: pre-wrap;
    word-break: break-word;
    color: var(--ink-2);
    tab-size: 2;
  }

  /* ── the phone ── */
  .pg-top {
    display: none;
  }
  .pg-ib {
    inline-size: 40px;
    block-size: 40px;
    border-radius: var(--r-round);
    border: 0;
    background: none;
    display: grid;
    place-items: center;
    color: var(--ink-2);
    flex: none;
    padding: 0;
    cursor: pointer;
  }
  .pg-ib:hover {
    background: var(--soft-fill, var(--hover));
  }
  .pg-in-sheet .pg-out button {
    padding: 11px 0 11px 14px;
    font-size: var(--fs-body);
  }
  @container pg (inline-size < 640px) {
    .pg-doc {
      display: block;
    }
    .pg-rail,
    .pg-crumb {
      display: none;
    }
    .pg-top {
      position: sticky;
      inset-block-start: 0;
      z-index: var(--z-raise);
      display: flex;
      align-items: center;
      gap: 2px;
      block-size: 44px;
      margin-block: -4px 14px;
      margin-inline: calc(-1 * var(--gutter));
      padding-block: 0;
      padding-inline: max(4px, calc(var(--gutter) - 12px)) max(6px, calc(var(--gutter) - 10px));
      background: var(--board);
    }
    .pg-topb {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      block-size: 40px;
      padding: 0 8px 0 2px;
      font-size: var(--fs-body);
      font-weight: 500;
      color: var(--ink-2);
      text-decoration: none;
      flex: none;
    }
    .pg-topt {
      flex: 1;
      min-inline-size: 0;
      text-align: center;
      font-size: var(--fs-ctl);
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      padding-inline-end: 6px;
      color: var(--ink);
    }
    .pg-title h1 {
      font-size: calc(var(--fs-page) + 1px);
      line-height: 35px;
    }
    .pg-wrote {
      flex-wrap: wrap;
    }
    .pg-q {
      min-block-size: 40px;
    }
  }

  /* ON PAPER the page is the column: no rail, no bar, nothing outlined. */
  @media print {
    .pg-doc {
      display: block;
    }
    .pg-rail,
    .pg-top,
    .pg-crumb,
    .pg-bt {
      display: none;
    }
    /* PAPER IS NOT PRESSED: Agree, Change, Undo and every other answer button stay on screen. */
    .pg-doc :global(button.pg-cap),
    .pg-doc :global(.pg-ca) {
      display: none;
    }
    /* THE FRAME LETS THE PAGE RUN ON. On screen the app is one window high and the work scrolls inside it, so a print
       of it was the first screen and no more: printed, the window and the frame are as long as the page, without the
       rail, the bars or the skip link. */
    :global(html:has(.pg-doc)),
    :global(html:has(.pg-doc) body),
    :global(html:has(.pg-doc) .shell),
    :global(html:has(.pg-doc) .shell > main) {
      display: block;
      block-size: auto;
      overflow: visible;
    }
    :global(html:has(.pg-doc) .side-slot),
    :global(html:has(.pg-doc) .bar-slot),
    :global(html:has(.pg-doc) .tab-slot),
    :global(html:has(.pg-doc) .skip) {
      display: none;
    }
  }
</style>

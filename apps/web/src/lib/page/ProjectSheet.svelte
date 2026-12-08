<!--
  ONE PROJECT'S PAGE AS ONE SHEET (the rewrite of 2 Dec): the hero across the top, then two columns, as the design lays
  them. On the left where it stands, its numbers, its tasks by whose move and what agents did; on the right what needs
  you here, its money, its people and partners, what was decided, and its files and feeds. On a phone one column, in the
  order a person reads it: what needs you first, then where it stands, its numbers and its tasks.

  THE HERO: its mark, its name, what it is and its lane, the one word its row on Projects says with the fact behind it,
  and where it lives (its domain, its folder, its repos, when its numbers were last read). At a desk, Ask about it, a red
  plus for a new task, and the page's Share and "⋯" lent from the head. A PARKED OR FINISHED ONE, FOR ITS OWNER, says
  Bring it back and Close it under its places, on every width: the sheet had left the two with the old side tile.

  WHAT AGENTS DID LEADS WITH THE RUNS ON IT NOW (`PresencePanel`, scoped here), with their stop, pause and Tell for the
  owner; Tell opens that run's conversation, where its box is. Ask about it stays the way to tell agents about the project.

  WHERE IT STANDS IS THE STATUS AS WRITTEN, with who wrote it and how old it is (`project-sheet.ts` `standsOf`), and a way
  to ask for a fresh one. ITS TASKS AND WHAT NEEDS YOU ARE WORK'S OWN READ (`$lib/work/`), kept for the tab, so the
  sections and the answers are Work's, narrowed to this project.

  ONE READ FOR THE REST (`shape-hold.svelte.ts`), and what each tile says is worked out in `project-sheet.ts` and
  `project-facts.ts`.
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { untrack } from 'svelte';
  import { apiBase, at } from '$lib/at.ts';
  import { keep, keptAnswer } from '$lib/data/kept.ts';
  import { live } from '$lib/data/live.svelte.ts';
  import { healthOf } from '$lib/home/projects-rows.ts';
  import { slotStyle } from '$lib/home/project-cards.ts';
  import { numberMenus } from '$lib/kpis/cell-menu.svelte.ts';
  import type { PictureTarget } from '$lib/picture/picture.ts';
  import { askAboutHref } from '$lib/query/slash.ts';
  import type { Shell } from '$lib/record/boot-live.ts';
  import { may } from '$lib/record/may.ts';
  import { aim } from '$lib/record/instruct.ts';
  import { actor } from '$lib/record/names.ts';
  import type { Entry } from '$lib/record/schema.ts';
  import { barTitled, narrow } from '$lib/shell/frame.svelte.ts';
  import AgentFace from '$lib/ui/AgentFace.svelte';
  import { ownMenu } from '$lib/ui/context-menu.ts';
  import { dbl } from '$lib/ui/dbl.ts';
  import Face from '$lib/ui/Face.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import type { IconName } from '$lib/ui/icons.ts';
  import ProjectPic from '$lib/ui/ProjectPic.svelte';
  import Tile from '$lib/ui/Tile.svelte';
  import MonthTile from '$lib/month/MonthTile.svelte';
  import { boardPath } from '$lib/month/path.ts';
  import Button from '$lib/ui/Button.svelte';
  import Waiting from '$lib/ui/Waiting.svelte';
  import { SECTIONS, TASKS, agentOf, dayOf, dueOf, ownerOf, projectOfTask, projectWork, sessionOf, shortOf, sortWork, waitSaid, waitingOnOf, type ProjectWork, type Section, type TaskRow, type WhoseContext, type WorkRead } from './page-writes.ts';
  import { knownRow } from './known-project.ts';
  import { listen } from './listen.svelte.ts';
  import { pageButtons, take } from './page-buttons.svelte.ts';
  import { numbersOf, sessionsOf } from './project-facts.ts';
  import ProjectWaiting from './ProjectWaiting.svelte';
  import PresencePanel from './panels/PresencePanel.svelte';
  import { bylineOf, decidedOf, didOf, dueSaid, feedsOf, filesOf, healthInOf, healthLineOf, heardSaid, moneyRowsOf, needsHere, numberIcon, placesOf, PROJECT_WORK_KEPT, standsOf, standsParts, subOf, type DocLine } from './project-sheet.ts';
  import type { ShapeHold } from './shape-hold.svelte.ts';

  let { hold }: { hold: ShapeHold } = $props();

  const uid = $props.id();
  const words = {
    ask: (name: string) => `Ask about ${name}`,
    add: 'New task',
    stands: 'Where it stands',
    fresh: 'Ask for a fresh one',
    freshAsk: 'Where does it stand now?',
    numbers: 'Numbers',
    fixFeed: 'Fix the feed',
    more: (n: number) => `${n} more`,
    did: 'What agents did',
    agents: 'Agents',
    needs: 'Needs you here',
    money: 'Money',
    people: 'People and partners',
    noPeople: 'No one is named on it yet.',
    decided: 'Decided',
    noDecided: 'Nothing has been decided on it yet.',
    files: 'Files and feeds',
    fewer: 'Show fewer',
    all: (n: number) => `All ${n}`,
    moneyPage: 'Money',
    andMore: (n: number) => `and ${n} more`,
    back: 'Bring it back',
    close: 'Close it',
  };
  /* LANE W'S SIX SECTIONS, BY WHOSE MOVE IT IS, in Work's own words and glyphs. Needs you is the tile of its own here. */
  const SECTION: Record<Section, { title: string; icon: IconName }> = {
    needs: { title: 'Needs you', icon: 'inbox' },
    today: { title: 'Today', icon: 'today' },
    week: { title: 'This week', icon: 'calendar' },
    agents: { title: 'With agents', icon: 'session' },
    waiting: { title: 'Waiting on others', icon: 'user-check' },
    later: { title: 'Later', icon: 'clock' },
  };
  /* HOW MANY OF EACH: four asks, six rows of work in one section or three a section among several, six files. */
  const ASKS = 4;
  const ROWS = 6;
  const ROWS_EACH = 3;
  const FILES = 6;
  const RUNS_READ = 12;
  /* WHERE MONEY LIVES, as the side bar and Today's money tiles send a person there. */
  const MONEY_PAGE = '/p/money';

  const read = $derived(hold.read);
  const facts = $derived(hold.facts);
  const nums = $derived(hold.numbers);
  const name = $derived(hold.name);
  const today = $derived(facts?.today ?? dayOf(Date.now()));
  const ref = $derived(hold.register !== '' && hold.seq > 0 ? `${hold.register}#${hold.seq}` : null);
  const shell = $derived(page.data as unknown as Shell);

  /* THE PICTURE CHANGES WHERE THE READER MAY WRITE IT, from a pointer. */
  const changing = $derived.by((): PictureTarget | null => {
    if (!read || hold.register === '' || hold.seq <= 0 || !may(shell, 'write', hold.register)) return null;
    return { register: hold.register, seq: hold.seq, ...(typeof hold.version === 'number' ? { version: hold.version } : {}), name, round: false, picture: hold.picture, mark: hold.mark, hue: hold.hue, about: ((a) => (typeof a === 'string' ? a : undefined))(read.fields.about) };
  });

  /* ── its work, read for this project alone (`readProjectWork`), kept for the tab under its own name ── */
  /* ITS READ, ITS ASKS AND THE ROW THAT ANSWERS ONE (`page-writes.ts` `projectWork`), loaded as the sheet opens. */
  let door = $state.raw<ProjectWork | null>(null);
  void projectWork().then((d) => (door = d));
  let work = $state.raw<WorkRead | null>(null);
  let answered = $state<Record<string, true>>({});
  const workDay = dayOf(Date.now());
  const keptKey = (spoken: string): string => `${apiBase()} ${spoken}`;

  async function load(): Promise<void> {
    const spoken = ref;
    if (spoken === null) return;
    const version = live.version;
    const its = door ?? (await projectWork());
    /* THE READ ASKED AS THE PAGE OPENED (`askProjectWork`), where it was asked at this version. */
    const got = await (its.takeEarly(apiBase(), spoken, version) ?? its.readProjectWork({ register: hold.register, seq: hold.seq, spoken })).catch(() => null);
    if (got === null || spoken !== ref) return;
    work = got;
    keep(PROJECT_WORK_KEPT, keptKey(spoken), version, { ok: true, value: got });
  }
  /* ITS OWN KEPT READ DRAWS AT ONCE, else Work's whole one where the tab holds it, while its own is read. */
  $effect(() => {
    const spoken = ref;
    const kept = door?.WORK_KEPT;
    if (spoken === null || kept === undefined) return;
    untrack(() => {
      const own = keptAnswer<WorkRead>(PROJECT_WORK_KEPT, keptKey(spoken), live.version);
      const was = own ?? keptAnswer<WorkRead>(kept, apiBase(), live.version);
      work = was !== null && was.got.ok ? was.got.value : null;
      if (own === null || !own.fresh) void load();
    });
  });
  let busy = 0;
  listen(
    async () => {
      busy += 1;
      try {
        await load();
      } finally {
        busy -= 1;
      }
    },
    () => busy > 0,
  );

  /** Whether Work's tasks are filed under this list of projects, so they can be narrowed to this one. */
  const ours = $derived(work !== null && hold.seq > 0 && work.shape.project?.to === hold.register);
  const ctx = $derived<WhoseContext>({ today: workDay, me: work?.me ?? new Set(), sessions: work?.sessions ?? [] });
  const mine = $derived(ours && work ? work.open.filter((t) => projectOfTask(t, work!.shape) === hold.seq) : []);
  const sorted = $derived(ours && work ? sortWork(mine, work.shape, ctx) : null);
  const needs = $derived.by(() => {
    if (!ours || !work || !door) return [];
    const all = sortWork(work.open, work.shape, ctx);
    return needsHere(door.needsOf(work, work.open, all, ctx, (key) => answered[key] === true), work.questions, { seq: hold.seq, spoken: ref ?? '' });
  });
  function land(e: Entry): void {
    if (!work) return;
    const i = work.open.findIndex((r) => r.seq === e.seq);
    work = { ...work, open: i < 0 ? [e, ...work.open] : work.open.map((r) => (r.seq === e.seq ? e : r)) };
  }
  const proj = $derived(ref ? { name, identity: work?.names.marks?.get(ref) ?? null } : null);

  /* ── the hero ── */
  const fresh = $derived.by(() => {
    const made = Date.parse(read?.row.created_at ?? '');
    return Number.isFinite(made) && (read?.now ?? 0) - made <= 7 * 86_400_000;
  });
  const health = $derived(facts && nums ? healthOf(healthInOf(facts, nums, read?.fields.health, needs.length, fresh)) : null);
  const HEALTH_ICON: Record<string, IconName> = { bad: 'alert', warn: 'alert', good: 'check', info: 'activity', mute: 'clock' };
  const sub = $derived(subOf(facts?.about ?? '', hold.status.lane));
  const places = $derived(read ? placesOf(read.fields) : { domain: null, folder: null, repos: 0 });
  const feeds = $derived(facts ? feedsOf(facts.kpis, today) : []);
  const healthLine = $derived(health && hold.heroFacts ? healthLineOf(health.word, hold.heroFacts.headline, { feeds, asks: needs.length, lead: nums?.cells[0] ?? null, today }) : '');
  const heard = $derived(feeds[0] ? { said: `${feeds[0].label} read ${heardSaid(feeds[0].at, read?.now ?? Date.now(), today)}`, quiet: feeds[0].quiet } : null);
  const askHref = $derived(ref ? askAboutHref([ref]) : null);
  /* A NEW TASK FILED UNDER IT: its work list narrowed to it, which the new-row form starts the task under (`add-start.ts`),
     and only for a reader who may add to that list. */
  const addHref = $derived(hold.workHref && read?.work && may(shell, 'append', read.work) ? `${hold.workHref}${hold.workHref.includes('?') ? '&' : '?'}new=1` : null);
  /* THE PAGE'S SHARE AND "⋯", lent to the hero's end from 900px (`page-buttons.svelte.ts`). */
  const lent = pageButtons();

  /* ── where it stands ── */
  const stands = $derived(read && facts ? standsOf(read.fields.note, hold.modelLine, facts.next, today) : null);
  const byline = $derived.by(() => {
    if (!stands || !read) return null;
    const field = stands.from === 'next' ? read.written.next : stands.from === 'note' ? read.written.note : undefined;
    const who = field ? actor(field.by) : null;
    const by = who === null ? '' : who.kind === 'you' ? 'you' : /^(An?|Someone)\b/u.test(who.name) ? who.name.charAt(0).toLowerCase() + who.name.slice(1) : who.name;
    return bylineOf(stands, field ? { by, at: field.at } : null, today);
  });
  const freshHref = $derived(askHref ? `${askHref}&q=${encodeURIComponent(words.freshAsk)}` : null);

  /* ── its numbers: four, and every one a press on All away ── */
  let numsAll = $state(false);
  const cells = $derived(numsAll && facts && nums && nums.more > 0 ? numbersOf(facts, nums.cells.length + nums.more).cells : (nums?.cells ?? []));
  /* THE MOVE IN THE INK OF WHICH WAY IS GOOD FOR IT (`k.good`): a cost going down is green, and up red. */
  const deltaTone = (c: { tone: 'good' | 'warn' | null }): 'good' | 'bad' | 'plain' => (c.tone === 'good' ? 'good' : c.tone === 'warn' ? 'bad' : 'plain');

  /* ── its tasks, by whose move ── */
  const meName = $derived(shell?.me?.name?.trim() || 'You');
  const titleOf = (t: TaskRow): string => (work ? String(t.fields[work.shape.title] ?? '').trim() : '');
  const otherOf = (t: TaskRow): string => {
    if (!work) return '?';
    const s = work.shape;
    const n = waitingOnOf(t, s);
    const o = ownerOf(t, s);
    const key = n !== null && s.waitingOn ? `${s.waitingOn.to}#${n}` : o !== null && s.owner ? `${s.owner.to}#${o}` : null;
    return (key ? work.names.get(key) : null) ?? '?';
  };
  const whenOf = (t: TaskRow, section: Section): { said: string; late: boolean } => {
    if (!work) return { said: '', late: false };
    if (section === 'waiting') return { said: waitSaid(t, work.shape, workDay), late: false };
    const due = dueSaid(dueOf(t, work.shape), workDay, section === 'later');
    if (section === 'agents' && due.said === '') return { said: sessionOf(t, ctx.sessions)?.word ?? '', late: false };
    return due;
  };
  const groups = $derived(sorted ? SECTIONS.filter((s) => s !== 'needs' && sorted[s].length > 0).map((s) => ({ section: s, rows: sorted[s] })) : []);
  /* THE TILE IS CALLED WHAT ITS LIST CALLS ITS ROWS ("Tasks", "Jobs"), off the list's own declaration. */
  const tasksTitle = $derived(((m) => m.charAt(0).toUpperCase() + m.slice(1))(facts?.called.many ?? ''));
  const taskTotal = $derived(groups.reduce((n, g) => n + g.rows.length, 0));
  const taskHref = (seq: number): string => hold.stopHref(seq) ?? `/r/${TASKS}/${seq}`;
  /* BEFORE WORK'S READ IS IN, THE PROJECT'S OWN: its tasks with you and with agents, as its read has them. */
  const held = $derived(hold.workLists);

  /* ── a parked or finished one, brought back or closed by its owner ── */
  let moving = $state(false);
  let moveSaid = $state<string | null>(null);
  async function moveTo(lane: string): Promise<void> {
    moving = true;
    moveSaid = await hold.setLane(lane);
    moving = false;
  }

  /* ── what agents did, what was decided, its money and its people ── */
  /* A RUN'S TELL OPENS ITS CONVERSATION, where its box is: the sheet draws no box of its own. */
  $effect(() => aim.on((run) => void goto(at(`/agents/${run}`))));
  /* ITS RUNS, MORE THAN THE FOUR ITS READ SAYS, so the ones that left no note can fold into one line. */
  const did = $derived(facts ? didOf(sessionsOf(facts, RUNS_READ), facts.runs, today) : []);
  const decided = $derived(read ? decidedOf(read.decided, today) : []);
  const money = $derived(facts ? moneyRowsOf(facts, hold.money) : []);
  const people = $derived(hold.people);

  /* ── its files and feeds ── */
  type Doc = DocLine & { kind: string; project: string | null; project_ref: string | null };
  let docs = $state.raw<Doc[]>([]);
  /* ITS OWN PAGES, ASKED ONCE FOR THIS PROJECT (`docPages` by its handle): not every page of the record, and not again on
     every move of the record, only when the page is another project's. */
  const docsOf = $derived(read?.key ?? null);
  $effect(() => {
    const project = docsOf;
    if (project === null) return;
    untrack(() => {
      void import('@braindog/client')
        .then(async ({ createClient }) => {
          const client = createClient({ base: apiBase() });
          const out = await client.docPages({ project });
          /* A RECORD FROM BEFORE IT TOOK `project` LISTS THEM ALL, and `ownDocs` below keeps this project's. */
          return !out.ok && 'refusal' in out && out.refusal.code === 'FIELD_UNKNOWN' ? client.docPages() : out;
        })
        .then((out) => {
          if (project === docsOf) docs = out.ok ? (out.value.pages as Doc[]) : [];
        })
        .catch(() => (docs = []));
    });
  });
  const ownDocs = $derived(docs.filter((p) => p.project_ref === read?.key || (p.project !== null && p.project === name)));
  const files = $derived(facts ? filesOf(ownDocs, feeds, facts.services, hold.runsOn, { now: read?.now ?? Date.now(), today }) : []);
  let filesOpen = $state(false);
</script>

{#if hold.drawsHero && read && facts}
  <div class="sheet" style={slotStyle(hold.hue)}>
    <!-- THE HERO. The project's name is the page's heading, and said once: where a bar over the page says it, the
         heading is heard and not seen. -->
    <section class="sh-hero surface-card" aria-labelledby="{uid}-name" data-quiet={hold.status.quiet || undefined} id="part-overview">
      <span class="sh-pic"><ProjectPic project={{ name, mark: hold.mark, hue: hold.hue }} size={56} change={changing} /></span>
      <div class="sh-main">
        <h1 class="sh-name own-dir" class:sr-only={barTitled()} id="{uid}-name">{name}</h1>
        {#if sub}<p class="sh-sub own-dir">{sub}</p>{/if}
        {#if health && hold.heroFacts}
          <p class="sh-health own-dir" data-tone={health.tone}><Icon name={HEALTH_ICON[health.tone] ?? 'activity'} size="m" /><span><b>{health.word}.</b> {healthLine}</span></p>
        {/if}
        {#if places.domain || places.folder || places.repos > 0 || heard}
          <ul class="sh-meta">
            {#if places.domain}<li><Icon name="globe" size="m" /><span class="own-dir">{places.domain}</span></li>{/if}
            {#if places.folder}<li><Icon name="folder" size="m" /><span class="own-dir">{places.folder}</span></li>{/if}
            {#if places.repos > 0}<li><Icon name="git-branch" size="m" /><span>{places.repos === 1 ? '1 repo' : `${places.repos} repos`}</span></li>{/if}
            {#if heard}<li data-tone={heard.quiet ? 'warn' : undefined}><Icon name="observe" size="m" /><span class="own-dir">{heard.said}</span></li>{/if}
          </ul>
        {/if}
        {#if hold.status.quiet && hold.owner}
          <div class="sh-lane">
            <Button size="sm" disabled={moving} onclick={() => void moveTo('building')}>{words.back}</Button>
            {#if hold.lane !== 'retired'}<Button size="sm" disabled={moving} onclick={() => void moveTo('retired')}>{words.close}</Button>{/if}
          </div>
          {#if moveSaid}<p class="sh-said" role="status">{moveSaid}</p>{/if}
        {/if}
      </div>
      {#if !narrow.current}
        <div class="sh-ctl">
          {#if askHref}<a class="sh-ask tap" href={at(askHref)}><Icon name="search" size="m" /><span class="own-dir">{words.ask(name)}</span></a>{/if}
          {#if addHref}<a class="sh-add tap" href={at(addHref)} aria-label={words.add} title={words.add}><Icon name="plus" size="m" /></a>{/if}
          {#if lent?.buttons}<div class="sh-lent" {@attach take(lent)}>{@render lent.buttons()}</div>{/if}
        </div>
      {/if}
    </section>

    <div class="cols">
      <div class="col">
        {#if stands}
          <div class="at" style:order="2">
            <Tile icon="file" title={words.stands} id="part-stands">
              <p class="st-text own-dir" data-old={byline?.old ? '' : undefined}>{#each standsParts(stands.text) as part, n (n)}{#if part.code}<code class="st-code">{part.text}</code>{:else}{part.text}{/if}{/each}</p>
              {#if byline || freshHref}
                <p class="st-by">
                  <Icon name="clock" size="m" />
                  {#if byline}<span>{byline.said} · <span class="st-age" data-old={byline.old ? '' : undefined}>{byline.age}</span></span>{/if}
                  {#if freshHref}<a class="st-fresh tap" href={at(freshHref)}>{words.fresh}</a>{/if}
                </p>
              {/if}
            </Tile>
          </div>
        {/if}

        {#if nums && (nums.cells.length > 0 || nums.plan)}
          <div class="at" style:order="3">
            {#snippet numsMore()}
              <button type="button" class="n-all tap" aria-expanded={numsAll} aria-controls="{uid}-nums" onclick={() => (numsAll = !numsAll)}>{numsAll ? words.fewer : words.all(nums!.cells.length + nums!.more)}</button>
            {/snippet}
            <Tile icon="chart-line" title={words.numbers} actions={nums.more > 0 ? numsMore : undefined} id="part-numbers">
              {#if nums.banner}
                <div class="n-ban" role="status">
                  <Icon name="alert" size="m" />
                  <span class="n-ban-words"><b>{nums.banner.said}</b> {nums.banner.why}</span>
                  <Button size="sm" href={facts.hrefs.feed}>{words.fixFeed}</Button>
                </div>
              {/if}
              {#if cells.length > 0}
                <ul class="minis" id="{uid}-nums" {@attach numberMenus.open ? ownMenu((p) => numberMenus.open?.(null, p)) : null}>
                  {#each cells as c (c.label)}
                    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                    <li class="mn" data-stale={c.stale ? '' : undefined} tabindex={numberMenus.open ? 0 : undefined} {@attach numberMenus.open ? ownMenu((p) => numberMenus.open?.(c.label, p)) : null} {@attach numberMenus.edit ? dbl(() => numberMenus.edit?.(c.label)) : null}>
                      <span class="mn-k"><Icon name={numberIcon(c.label, c.figure)} size="m" /><span class="own-dir">{c.label}</span></span>
                      <span class="mn-v num">{c.figure}</span>
                      {#if c.sub}<span class="mn-d" data-tone={deltaTone(c)}>{c.sub}</span>{/if}
                      {#if c.trail}
                        <span class="mn-sparkline" aria-hidden="true">
                          <svg viewBox="0 0 120 32" preserveAspectRatio="none"><path d={c.trail.area} class="mn-area" /><path d={c.trail.line} class="mn-line" vector-effect="non-scaling-stroke" /></svg>
                          <i class="mn-end" style:inset-inline-start="{(c.trail.end[0] / 120) * 100}%" style:inset-block-start="{(c.trail.end[1] / 32) * 100}%"></i>
                        </span>
                      {/if}
                      <span class="mn-from own-dir">{c.from}{#if c.stale}{' · '}<span class="mn-old">{c.age} days old</span>{/if}</span>
                    </li>
                  {/each}
                </ul>
              {/if}
              {#if nums.plan}<p class="n-plan num own-dir">{nums.plan}</p>{/if}
            </Tile>
          </div>
        {/if}

        {#if (sorted && taskTotal > 0) || (!sorted && held && held.total > 0)}
          <div class="at" style:order="4">
            <Tile icon="check" title={tasksTitle} count={sorted ? taskTotal : held?.total} href={hold.workHref ?? undefined} hrefLabel={hold.workHref ? 'All' : undefined} id="part-work">
              {#if sorted}
                {@const each = groups.length > 1 ? ROWS_EACH : ROWS}
                {#each groups as g (g.section)}
                  <section class="t-sec" aria-label={SECTION[g.section].title}>
                    {#if groups.length > 1}<h3 class="sech"><Icon name={SECTION[g.section].icon} size="m" />{SECTION[g.section].title}<span class="n num">{g.rows.length}</span></h3>{/if}
                    <ul class="rows">
                      {#each g.rows.slice(0, each) as t (t.seq)}
                        {@const when = whenOf(t, g.section)}
                        <li>
                          <a class="row t-row" href={at(taskHref(t.seq))}>
                            <span class="t-face" aria-hidden="true">
                              {#if g.section === 'agents'}<AgentFace agent={agentOf(t, work!.shape) || 'other'} run="" live="stopped" size="xs" />
                              {:else if g.section === 'waiting'}<Face name={otherOf(t)} size="m" />
                              {:else}<Face name={meName} size="m" />{/if}
                            </span>
                            <span class="rt own-dir">{shortOf(titleOf(t)).short}</span>
                            {#if when.said}<span class="when num" data-late={when.late ? '' : undefined}>{when.said}</span>{/if}
                          </a>
                        </li>
                      {/each}
                    </ul>
                    {#if g.rows.length > each && hold.workHref}<a class="more tap" href={at(hold.workHref)}>{words.more(g.rows.length - each)}</a>{/if}
                  </section>
                {/each}
              {:else if held}
                <ul class="rows">
                  {#each [...held.yours.map((r) => ({ ...r, agent: null as string | null })), ...held.agents.map((r) => ({ ...r, red: false }))].slice(0, ROWS) as r (r.seq)}
                    <li>
                      <a class="row t-row" href={at(taskHref(r.seq))}>
                        <span class="t-face" aria-hidden="true">{#if r.agent !== null}<AgentFace agent={r.agent} run="" live="stopped" size="xs" />{:else}<Face name={meName} size="m" />{/if}</span>
                        <span class="rt own-dir">{r.title}</span>
                        {#if r.sub}<span class="when" data-late={r.red ? '' : undefined}>{r.sub}</span>{/if}
                      </a>
                    </li>
                  {/each}
                </ul>
              {/if}
            </Tile>
          </div>
        {/if}

        {#if did.length > 0 || hold.here > 0}
          <div class="at" style:order="7">
            <Tile icon="session" title={words.did} href="/agents" hrefLabel={words.agents} id="part-agents">
              <PresencePanel owner={hold.owner} project={read.key} oncount={(n) => (hold.here = n)} />
              {#if did.length > 0}<ol class="tl">
                {#each did as d (`${d.seq}-${d.folded}`)}
                  <li class="tl-row">
                    <span class="tl-t num">{d.day}</span>
                    <span class="tl-m" data-on={d.open ? '' : undefined} aria-hidden="true"></span>
                    {#if d.folded > 0}<a class="tl-x own-dir tap" href={at('/agents')}><span class="tl-mute">{d.ended}.</span></a>
                    {:else}<a class="tl-x own-dir tap" href={at(`/agents/S${d.seq}`)}>{#if d.said}<b>{d.lead}</b> {d.said}{:else}<span class="tl-mute">{d.title}, {d.ended}.</span>{/if}</a>{/if}
                  </li>
                {/each}
              </ol>{/if}
            </Tile>
          </div>
        {:else}
          <!-- READ UNSEEN, so the tile stands the moment a run is on it. -->
          <div hidden><PresencePanel project={read.key} oncount={(n) => (hold.here = n)} /></div>
        {/if}
      </div>

      <div class="col">
        {#if needs.length > 0}
          <div class="at" style:order="1">
            <Tile icon="inbox" title={words.needs} count={needs.length} id="part-needs">
              <div class="calls">
                {#each needs.slice(0, ASKS) as n (n.key)}
                  {@const AskRow = door!.AskRow}
                  <div class="call" data-row={n.key}>
                    <AskRow
                      id={n.id}
                      item={n.item}
                      project={proj}
                      onanswered={(key, entry) => {
                        if (entry) land(entry);
                        if (key !== null) answered[n.key] = true;
                        else delete answered[n.key];
                      }}
                    />
                  </div>
                {/each}
              </div>
              {#if needs.length > ASKS && hold.workHref}<a class="more tap" href={at(hold.workHref)}>{words.more(needs.length - ASKS)}</a>{/if}
            </Tile>
          </div>
        {/if}

        <!-- THIS MONTH, AS THE RECORD WORKS IT OUT (`month/MonthTile.svelte`), opening the whole board. -->
        {#if read?.month && ref}
          <div class="at" style:order="1">
            <MonthTile glance={read.month} href={boardPath(ref)} needs={needs.length + (sorted?.today.length ?? 0)} />
          </div>
        {/if}

        {#if money.length > 0}
          <div class="at" style:order="5">
            <Tile icon="money" title={words.money} href={MONEY_PAGE} hrefLabel={words.moneyPage} id="part-money">
              <ul class="rows">
                {#each money as m, i (i)}
                  <li class="row">
                    <span class="rmain"><span class="rt own-dir">{m.title}</span>{#if m.sub}<span class="rs">{m.sub}</span>{/if}</span>
                    {#if m.amount}<span class="amt num" data-tone={m.tone}>{m.amount}</span>{/if}
                  </li>
                {/each}
              </ul>
            </Tile>
          </div>
        {/if}

        <!-- PEOPLE AND PARTNERS AND DECIDED STAND ON EVERY PROJECT, as the mockup lays them, and say so when empty. -->
        <div class="at" style:order="6">
          <Tile icon="users" title={words.people} id="part-people">
            {#if people.length === 0}<p class="none">{words.noPeople}</p>
            {:else}
              <ul class="ent">
                {#each people as p (p.key)}
                  {@const said = p.detail ? `${p.title}, ${p.detail}` : p.title}
                  <li>
                    {#if p.href}<a class="chip tap own-dir" href={at(p.href)}><Face name={p.title} size="s" />{said}</a>
                    {:else}<span class="chip own-dir"><Face name={p.title} size="s" />{said}</span>{/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </Tile>
        </div>

        <div class="at" style:order="8">
          <Tile icon="check" title={words.decided} id="part-decided">
            {#if decided.length === 0}<p class="none">{words.noDecided}</p>
            {:else}
              <ol class="tl">
                {#each decided as d, i (i)}
                  <li class="tl-row">
                    <span class="tl-t num">{d.day}</span>
                    <span class="tl-m" aria-hidden="true"></span>
                    <span class="tl-x own-dir">{d.question}{#if d.answer}<span class="tl-a">{d.answer}</span>{/if}</span>
                  </li>
                {/each}
              </ol>
            {/if}
          </Tile>
        </div>

        {#if files.length > 0}
          <div class="at" style:order="9">
            <Tile icon="folder" title={words.files} id="part-files">
              <ul class="rows" id="{uid}-files">
                {#each filesOpen ? files : files.slice(0, FILES) as l, i (i)}
                  <li>
                    <svelte:element this={l.href ? 'a' : 'div'} class="row f-row" href={l.href ? at(l.href) : undefined}>
                      <Icon name={l.icon} size="m" />
                      <span class="rt f-name own-dir">{l.name}</span>
                      {#if l.right}<span class="when num">{#if l.dot}<i class="dot" data-tone={l.dot} aria-hidden="true"></i>{/if}{l.right}</span>{/if}
                    </svelte:element>
                  </li>
                {/each}
              </ul>
              {#if files.length > FILES}<button type="button" class="more tap" aria-expanded={filesOpen} aria-controls="{uid}-files" onclick={() => (filesOpen = !filesOpen)}>{filesOpen ? words.fewer : words.andMore(files.length - FILES)}</button>{/if}
            </Tile>
          </div>
        {/if}
      </div>
    </div>

    {#if ref}
      <!-- WHAT WAS SENT FROM THE PROJECT AND WHAT CAME BACK, under the sheet, drawn only where something was. No visuals
           or attachments tiles: the mockup has none (review of 3 Dec); its row's own page keeps them. -->
      {#await import('../send/SendStrip.svelte') then { default: SendStrip }}<SendStrip {ref} kind={hold.register} label={name} />{/await}
    {/if}
  </div>
{:else if !hold.shape && hold.holds}
  <!-- A PROJECT THIS TAB HAS DRAWN WAITS IN ITS OWN SHAPE, the picture the page's read drew, never a list's bars. -->
  {@const known = knownRow(apiBase(), hold.key)}
  <div class="held">{#if known}<ProjectWaiting project={known} />{:else}<Waiting rows={3} />{/if}</div>
{/if}

<style>
  .sheet {
    container: sheet / inline-size;
    display: flex;
    flex-direction: column;
    gap: var(--tile-gap);
    min-inline-size: 0;
  }

  /* ── the hero ── */
  .sh-hero {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-4);
    padding: var(--tile-pad);
  }

  .sh-pic {
    flex: none;
  }

  .sh-main {
    flex: 1;
    min-inline-size: 0;
  }

  .sh-name {
    margin: 0;
    color: var(--ink);
    font: var(--t-page);
    letter-spacing: var(--track-page);
    overflow-wrap: anywhere;
  }

  .sh-sub {
    margin: 2px 0 0;
    color: var(--ink-3);
    font-size: var(--fs-ctl);
    line-height: 1.45;
  }

  .sh-health {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    margin: 10px 0 0;
    color: var(--ink);
    font-size: var(--fs-body);
    line-height: 1.45;
  }

  .sh-health :global(.icon) {
    flex: none;
    margin-block-start: 2px;
  }

  .sh-health b {
    font-weight: var(--fw-semi);
  }

  /* A WORD LONGER THAN THE LINE BREAKS where it must, never past the card: a folder's path reached 276px, and a name in
     the health line 252px, on a 240px phone. */
  .sh-health > span,
  .sh-meta li > span {
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  .sh-health[data-tone='bad'] :global(.icon) {
    color: var(--red);
  }

  .sh-health[data-tone='warn'] :global(.icon) {
    color: var(--warn);
  }

  .sh-health[data-tone='good'] :global(.icon) {
    color: var(--good);
  }

  .sh-health[data-tone='info'] :global(.icon) {
    color: var(--info);
  }

  .sh-health[data-tone='mute'] :global(.icon) {
    color: var(--ink-3);
  }

  .sh-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    margin: 10px 0 0;
    padding: 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    line-height: 1.45;
    list-style: none;
  }

  .sh-meta li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-inline-size: 0;
  }

  .sh-meta li[data-tone='warn'] {
    color: var(--warn);
  }

  .sh-meta :global(.icon[data-size]) {
    flex: none;
    inline-size: 14px;
    block-size: 14px;
  }

  .sh-hero[data-quiet] .sh-health {
    color: var(--ink-2);
  }

  .sh-lane {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin-block-start: var(--sp-3);
  }

  .sh-said {
    margin: var(--sp-2) 0 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  .sh-ctl {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--sp-2);
  }

  .sh-ask {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    max-inline-size: 260px;
    block-size: 36px;
    padding: 0 13px;
    border: 1px solid var(--rule);
    border-radius: var(--r-pill);
    background: var(--tile);
    color: var(--ink);
    font-size: var(--fs-ctl);
    font-weight: var(--fw-medium);
    text-decoration: none;
    white-space: nowrap;
  }

  .sh-ask > span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sh-add {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 36px;
    block-size: 36px;
    border-radius: 50%;
    background: var(--red-fill);
    color: var(--on-red);
    box-shadow: var(--shadow-raised);
    text-decoration: none;
  }

  .sh-lent {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }

  @media (hover: hover) and (pointer: fine) {
    .sh-ask:hover {
      border-color: var(--rule-strong);
    }

    .sh-add:hover {
      background: var(--red-fill-hover);
    }
  }

  /* ── the two columns: one on a phone, in the order a person reads it ── */
  .cols {
    display: flex;
    flex-direction: column;
    gap: var(--tile-gap);
    min-inline-size: 0;
  }

  .col {
    display: contents;
  }

  .at {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }

  @container sheet (min-width: 640px) {
    .cols {
      display: grid;
      grid-template-columns: minmax(0, 1.32fr) minmax(0, 1fr);
      align-items: start;
    }

    .col {
      display: flex;
      flex-direction: column;
      gap: var(--tile-gap);
      min-inline-size: 0;
    }
  }

  /* ── where it stands ── */
  /* HIS LINES KEPT AS HE WROTE THEM, and a commit, a path or a repo in code style (review of 3 Dec). */
  .st-text {
    margin: 0;
    white-space: pre-line;
    overflow-wrap: anywhere;
    color: var(--ink);
    font-size: var(--fs-body);
    line-height: 1.6;
  }

  .st-text[data-old] {
    color: var(--ink-2);
  }

  .st-code {
    padding: 1px 4px;
    border-radius: var(--r-xs);
    background: var(--soft-fill);
    font-family: var(--font-mono, ui-monospace, monospace);
    font-size: 0.88em;
  }

  .st-by {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
    margin: calc(var(--sp-2) - var(--sp-4)) 0 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    line-height: 1.45;
  }

  .st-by :global(.icon[data-size]) {
    flex: none;
    inline-size: 14px;
    block-size: 14px;
  }

  .st-age[data-old] {
    color: var(--warn);
  }

  .st-fresh {
    color: var(--link);
    font-weight: var(--fw-semi);
    text-decoration: none;
  }

  /* ── its numbers ── */
  .minis {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--sp-5) var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .mn {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
    border-radius: var(--r-xs);
  }

  .mn-k {
    display: flex;
    align-items: center;
    gap: 6px;
    min-inline-size: 0;
    color: var(--ink-2);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    line-height: 1.4;
  }

  .mn-k > span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mn-k :global(.icon[data-size]) {
    flex: none;
    inline-size: 15px;
    block-size: 15px;
    color: var(--ink-3);
  }

  .mn-v {
    margin-block-start: 6px;
    color: var(--ink);
    font: var(--t-figure);
  }

  .mn-d {
    color: var(--ink-3);
    font-size: var(--fs-cap);
    font-weight: var(--fw-medium);
    line-height: 1.4;
  }

  .mn-d[data-tone='good'] {
    color: var(--good);
  }

  .mn-d[data-tone='bad'] {
    color: var(--red);
  }

  .mn-sparkline {
    position: relative;
    display: block;
    block-size: 34px;
    margin-block-start: var(--sp-2);
  }

  .mn-sparkline svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
  }

  .mn-area {
    fill: var(--info-tint);
  }

  .mn-line {
    fill: none;
    stroke: var(--info);
    stroke-width: 1.5;
  }

  .mn-end {
    position: absolute;
    inline-size: 7px;
    block-size: 7px;
    margin-block-start: -3.5px;
    margin-inline-start: -3.5px;
    border-radius: 50%;
    background: var(--info);
  }

  .mn-from {
    margin-block-start: 6px;
    overflow: hidden;
    color: var(--ink-3);
    font-size: var(--fs-meta);
    line-height: 1.4;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mn-old {
    color: var(--warn);
  }

  .n-ban {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    color: var(--ink-2);
    font-size: var(--fs-meta);
    line-height: 1.45;
  }

  .n-ban :global(.icon) {
    color: var(--warn);
  }

  .n-ban-words {
    flex: 1 1 16em;
    min-inline-size: 0;
  }

  .n-ban b {
    color: var(--ink);
    font-weight: var(--fw-semi);
  }

  .n-all {
    padding: 0;
    border: 0;
    border-radius: var(--r-xs);
    background: none;
    color: var(--ink-2);
    font: inherit;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    white-space: nowrap;
    cursor: pointer;
  }

  @media (hover: hover) and (pointer: fine) {
    .n-all:hover {
      color: var(--ink);
    }
  }

  .n-plan {
    margin: 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  /* ── rows: tasks, money, files ── */
  .rows {
    display: flex;
    flex-direction: column;
    margin: 0 -10px;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-block-size: 44px;
    padding: 9px 10px;
    border-radius: var(--r-ctl);
    color: var(--ink);
    text-decoration: none;
  }

  .rmain {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-inline-size: 0;
  }

  .rt {
    flex: 1;
    min-inline-size: 0;
    overflow-wrap: anywhere;
    color: var(--ink);
    font-size: var(--fs-body);
    font-weight: var(--fw-medium);
    line-height: 1.4;
  }

  .rs {
    color: var(--ink-3);
    font-size: var(--fs-meta);
    line-height: 1.4;
  }

  .amt {
    flex: none;
    color: var(--ink);
    font-size: var(--fs-body);
    font-weight: var(--fw-medium);
  }

  .amt[data-tone='good'] {
    color: var(--good);
  }

  .when {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  .when[data-late] {
    color: var(--red);
  }

  .t-face {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 24px;
    block-size: 24px;
  }

  .t-sec + .t-sec {
    margin-block-start: var(--sp-2);
  }

  .sech {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    margin: 0 0 var(--sp-1);
    color: var(--ink-2);
    font-size: var(--fs-ctl);
    font-weight: var(--fw-semi);
    line-height: 18px;
  }

  .sech :global(.icon[data-size]) {
    color: var(--ink-3);
  }

  .sech .n {
    color: var(--ink-3);
    font-weight: var(--fw-medium);
  }

  .f-row :global(.icon) {
    flex: none;
    color: var(--ink-2);
  }

  .f-name {
    overflow: hidden;
    font-weight: var(--fw-regular);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dot {
    inline-size: 6px;
    block-size: 6px;
    border-radius: 50%;
    background: var(--good);
  }

  .dot[data-tone='warn'] {
    background: var(--warn);
  }

  .more {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink-2);
    font: inherit;
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
    cursor: pointer;
  }

  @media (hover: hover) and (pointer: fine) {
    a.row:hover {
      background: var(--row-wash);
    }

    .st-fresh:hover,
    .tl-x:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }

  /* ── timelines: what agents did, what was decided ── */
  .tl {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tl-row {
    display: grid;
    grid-template-columns: 70px 18px minmax(0, 1fr);
    gap: var(--sp-2);
    padding: 5px 0;
    color: var(--ink);
    font-size: var(--fs-ctl);
    line-height: 1.45;
  }

  .tl-t {
    color: var(--ink-3);
    font-size: var(--fs-cap);
    line-height: inherit;
    text-align: end;
  }

  .tl-m {
    justify-self: center;
    inline-size: 8px;
    block-size: 8px;
    margin-block-start: 6px;
    border-radius: 50%;
    background: var(--rule-strong);
  }

  .tl-m[data-on] {
    background: var(--info);
  }

  .tl-x {
    min-inline-size: 0;
    overflow-wrap: anywhere;
    color: var(--ink);
    text-decoration: none;
  }

  .tl-x b {
    font-weight: var(--fw-semi);
  }

  .tl-mute {
    color: var(--ink-3);
  }

  .tl-a {
    display: block;
    color: var(--ink-2);
  }

  /* ── what needs you here ── */
  .calls {
    display: flex;
    flex-direction: column;
  }

  .call {
    display: flex;
    flex-direction: column;
    padding-block: 12px;
    border-block-start: 1px solid var(--sep);
  }

  .call:first-child {
    padding-block-start: 0;
    border-block-start: 0;
  }

  .call > :global(.ask) {
    flex: 1;
  }

  /* ── people and partners ── */
  .none {
    margin: 0;
    color: var(--ink-3);
    font-size: var(--fs-meta);
  }

  .ent {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-inline-size: 100%;
    padding: 4px 10px 4px 4px;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink);
    font-size: var(--fs-meta);
    font-weight: var(--fw-medium);
    line-height: 20px;
    text-decoration: none;
  }

  @media (hover: hover) and (pointer: fine) {
    a.chip:hover {
      background: var(--soft-fill-hover);
    }
  }

  .held {
    min-inline-size: 0;
  }

  .sr-only {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>

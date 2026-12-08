<!--
  THE MONEY BOARD (the rewrite of 2 Dec, decision 24: agents propose with the rule, trust steps up per kind, and agents
  never move money themselves). What Money's own page draws in place of its declared blocks, every figure the record's:

    - AGENTS PROPOSE: what agents may do with money, in one line that opens on the ladder, and the questions about money
      waiting on his word, each the one decision card every place answers with.
    - ACCOUNTS, by book: what each holds, how long since it was confirmed, and where the account says otherwise than its
      lines. Two currencies are never added here. An account in no book is listed too, and with no books every account.
    - EACH BOOK BY MONTH: in and out as its own page draws them, one chart a currency.
    - CASH NOW AND AHEAD: the record's figure, its walk ahead, the lowest day ahead, and what it counts and converts at.
    - INVESTMENTS, where a page he keeps under Money reads as one (`placesUnder`, `holdingsOf`): what it is worth now,
      what was paid and the gain on it, its price line, and where it sits, opening the page (the owner, 3 Dec).
    - COMING UP: the next six weeks of what is due in and out, each a link to the row it comes from.
    - WHAT YOU OWN: the figure drawn over time, what is held beyond cash, and each plan paid in parts.

  WHICH BOOK IS IN THE ADDRESS (`?book=2`), so a reload keeps it and Back undoes it. With none named the first book is
  shown, the one kept first, and every book together is one press away (`?book=all`).
-->
<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { MediaQuery } from 'svelte/reactivity';
  import { money } from 'braindog-render';

  import { apiBase, at } from '$lib/at.ts';
  import { read } from '$lib/data/read.svelte.ts';
  import AgentTile from '../agents/AgentTile.svelte';
  import { bypassOn } from '../agents/bypass.ts';
  import QueueAnswer from '../page/QueueAnswer.svelte';
  import type { Shell } from '../record/boot-live.ts';
  import { navPrefs } from '../nav-prefs.svelte.ts';
  import { may } from '../record/may.ts';
  import { moneyInText } from '../record/money.ts';
  import type { LivePage } from '../record/page-live.ts';
  import Icon from '../ui/Icon.svelte';
  import Money from '../ui/Money.svelte';
  import PageHead from '../ui/PageHead.svelte';
  import ReadState from '../ui/ReadState.svelte';
  import Sparkline from './Sparkline.svelte';
  import { quick } from './quick.svelte.ts';
  import type { Ledger } from './ledger.ts';
  import { readMoney, type MoneyRead } from './board-read.ts';
  import {
    accountsOf,
    aheadOf,
    besideOf,
    cashOf,
    comingOf,
    daySaid,
    holdingsOf,
    ladderOf,
    ladderSaid,
    monthSaid,
    monthsOf,
    overTimeOf,
    placesUnder,
    plansOf,
    rateSaid,
    shareSaid,
    waitingSaid,
    type Account,
    type Amount,
    type BlockLike,
    type Months,
  } from './board.ts';

  let {
    home,
    title,
    got,
    ledger,
  }: {
    /** The page's own address, `/p/<slug>`. */
    home: string;
    title: string;
    /** Money's own page, as the route read it. */
    got: LivePage;
    ledger: Ledger;
  } = $props();

  const words = {
    propose: 'Agents propose',
    may: 'What agents may do with money:',
    bypassOn: 'Today one switch lets your agents do anything you can, money included.',
    bypassOff: 'Today your agents ask before amounts of money, and file only what you let them.',
    settings: 'Settings › Agents',
    questionsUnread: 'What agents wait on about money could not be read just now.',
    noAccounts: 'No accounts in this book yet.',
    noAccountsAll: 'No accounts yet.',
    bookUnread: 'This book could not be read just now.',
    looseUnread: 'The accounts in no book could not be read just now.',
    booksUnread: 'The books could not be read just now, so every account is listed together.',
    loose: 'In no book',
    apart: 'Currencies are never added together here.',
    confirmed: (when: string) => `confirmed ${when}`,
    byMonth: (book: string, unit: string | null) => (unit ? `${book}, by month, in ${unit}` : `${book}, by month`),
    inMonth: (m: string) => `In this ${m}`,
    out: 'Out',
    net: 'Net',
    inKey: 'In',
    runs: (m: string, to: string) => `${m} runs to ${to}`,
    cash: 'Cash now and ahead',
    lowest: 'Lowest ahead',
    counts: (n: number | null, asOf: string | null) => [n !== null ? `${n} ${n === 1 ? 'source' : 'sources'}` : null, asOf ? `the oldest from ${asOf}` : null].filter(Boolean).join(', '),
    rate: (from: string, rate: number, unit: string) => `${from} at ${rateSaid(rate)} ${unit}`,
    coming: 'Coming up',
    noComing: 'Nothing due in the next six weeks.',
    own: 'What you own',
    paid: (paid: number, parts: number) => `${paid} of ${parts} paid`,
    left: (left: string) => `${left} left`,
    next: (amount: string | null, day: string) => (amount ? `next ${amount} on ${day}` : `next on ${day}`),
    all: (n: number) => (n === 2 ? 'Both' : 'All'),
    add: 'Add a movement',
    every: (name: string) => `Every ${name.toLowerCase()} line`,
    open: 'Open',
    openOf: (name: string) => `Open ${name}`,
    on: (ago: string) => `against ${ago.toLowerCase()}`,
    priceWalk: (label: string, from: string, to: string) => `${label}, ${from} to ${to}`,
  } as const;

  const shell = $derived(page.data as unknown as Shell);
  const wide = new MediaQuery('(width >= 720px)', true);
  const mayAdd = $derived(may(shell, 'append', ledger.list));
  const bypass = $derived(bypassOn(shell.me?.prefs as Record<string, unknown> | undefined));

  /* THE PAGES HE KEEPS UNDER MONEY ARE READ BESIDE IT (`placesUnder`), and one that reads as investments gets its tile. */
  const moneySlug = $derived(home.slice(home.lastIndexOf('/') + 1));
  const under = $derived(placesUnder(shell.nav ?? [], navPrefs.places, moneySlug));
  const board = read<MoneyRead>(
    () => `money-board:${apiBase()}:${ledger.list}:${under.join(',')}`,
    async () => readMoney(ledger, moneySlug, got.page.requires, under),
  );
  const data = $derived(board.value);
  const today = $derived(data?.today ?? '');
  const blocks = $derived(data?.home ?? []);

  /* ── the book in the address ─────────────────────────────────────────── */
  const books = $derived(data?.books ?? []);
  const askedBook = $derived(page.url.searchParams.get('book'));
  const everyBook = $derived(askedBook === 'all');
  const chosen = $derived(everyBook ? null : (books.find((b) => b.seq === Number(askedBook)) ?? books[0] ?? null));
  const shown = $derived(chosen ? [chosen] : books);
  function pickBook(seq: number | null) {
    const url = new URL(page.url);
    if (seq === null) url.searchParams.set('book', 'all');
    else if (seq === books[0]?.seq) url.searchParams.delete('book');
    else url.searchParams.set('book', String(seq));
    /* PUSHED, so Back undoes the switch (the header says so). */
    void goto(`?${url.searchParams}`, { noScroll: true, keepFocus: true });
  }

  /* ── what the record already worked out ──────────────────────────────── */
  const cash = $derived(cashOf(blocks));
  const plans = $derived(plansOf(blocks));
  const over = $derived(overTimeOf(blocks));
  const coming = $derived(comingOf(data?.coming ?? aheadOf(blocks)));
  const invest = $derived(data?.investments ? holdingsOf(data.investments.title, data.investments.blocks) : null);
  const investHref = $derived(data?.investments ? `/p/${encodeURIComponent(data.investments.slug)}` : null);
  const perBook = $derived(
    shown.map((b) => {
      const bb = b.blocks ?? [];
      const accounts = accountsOf(bb, ledger.account.list, today);
      const months = monthsOf(bb);
      return { ...b, read: b.blocks !== null, accounts, months, unit: months.length === 1 ? months[0]!.unit : (accounts.find((a) => a.says)?.says?.currency ?? null) };
    }),
  );
  /* THE ACCOUNTS IN NO BOOK, listed where every book is: with no books (every account), all books together, or the one
     book there is. A book picked out of several shows that book alone. */
  const looseShown = $derived(books.length === 0 || everyBook || books.length === 1);
  const loose = $derived(data?.loose ? accountsOf(data.loose, ledger.account.list, today) : []);
  const looseRead = $derived(data?.loose !== null);
  /* THE ACCOUNTS TILE IS CALLED WHAT THE BOOKS' PAGES CALL THEIR CARDS, as declared, else what the list is called. */
  const accountsHeading = $derived(
    books
      .flatMap((b) => b.blocks ?? [])
      .map((x) => (x.kind === 'cards' && x.source === `register.${ledger.account.list}` && typeof x.heading === 'string' ? x.heading : null))
      .find((h) => h !== null) ??
      shell.index?.registers?.find((r) => r.id === ledger.account.list)?.name ??
      ledger.account.list,
  );
  const held = $derived(over ? (books.map((b) => besideOf(b.blocks ?? [], over.metric)).find((h) => h.length > 0) ?? []) : []);
  const questions = $derived(data?.questions ?? []);
  const questionsRead = $derived(data?.questions !== null);
  const rungs = $derived(ladderOf(bypass, data?.lifted ?? [], [ledger.name, ledger.one]));

  /* ── how a figure is said ────────────────────────────────────────────── */
  const said = (d: string | null): string => (d === null ? '' : d === today ? 'today' : daySaid(d, today));
  /** An amount inside a sentence, written by the one writer every figure is (`braindog-render`). */
  const amountText = (a: Amount): string => moneyInText(money(a.minor, a.currency));
  const maxOf = (m: Months): number => Math.max(1, ...m.months.flatMap((x) => [x.in, x.out]));
  const accountHref = (a: Account): string => `/r/${ledger.account.list}/${a.seq}`;
  const bookHref = (list: string, seq: number): string => `/r/${list}/${seq}`;
  const bookList = $derived(ledger.book?.list ?? null);
  const pct = (paid: number, parts: number): number => (parts > 0 ? Math.min(100, Math.max(0, (paid / parts) * 100)) : 0);

  function add(e: MouseEvent) {
    if (quick.start('out')) e.preventDefault();
  }
</script>

{#snippet seg()}
  {#if books.length >= 2}
    <div class="mseg" role="group" aria-label="Which book">
      {#each books as b (b.seq)}<button type="button" aria-pressed={chosen?.seq === b.seq} onclick={() => pickBook(b.seq)}>{b.name}</button>{/each}
      <button type="button" aria-pressed={chosen === null} onclick={() => pickBook(null)}>{words.all(books.length)}</button>
    </div>
  {/if}
{/snippet}

{#snippet actions()}
  {#if wide.current}{@render seg()}{/if}
  {#if mayAdd}<a class="gcirc" href={at(`/r/${ledger.list}?new=1`)} aria-label={words.add} title={words.add} onclick={add}><Icon name="plus" /></a>{/if}
{/snippet}

{#snippet accountRows(accounts: readonly Account[], unit: string | null)}
  <div class="rows">
    {#each accounts as a (a.seq)}
      <a class="row" href={at(accountHref(a))}>
        <span class="rmain">
          <span class="rt">{a.name}</span>
          {#if a.confirmed}<span class="age" data-stale={a.stale ? '' : undefined}><i class="dot"></i>{words.confirmed(said(a.confirmed))}</span>{/if}
        </span>
        <span class="amt">{#if a.says}{@render signed(a.says, unit)}{/if}</span>
      </a>
    {/each}
  </div>
{/snippet}

{#snippet signed(m: Amount, unit: string | null)}
  {m.minor < 0 ? '−' : ''}<Money minor={Math.abs(m.minor)} currency={m.currency} home={unit} form="exact" />
{/snippet}

<PageHead {title} sentence={data && questionsRead ? waitingSaid(questions.length) : ''} {actions} />
{#if !wide.current && books.length >= 2}<div class="seg-phone">{@render seg()}</div>{/if}

<div class="mboard">
  {#if board.state !== 'ready' && board.state !== 'empty'}
    <ReadState state={board.state} refusal={board.refusal} onretry={board.reread} />
  {:else}
    <AgentTile icon="shield-check" title={words.propose} count={questions.length}>
      <details class="ladder">
        <summary class="tap"><Icon name="shield-check" size="s" /><span class="lw">{words.may}</span> <span class="ls">{ladderSaid(rungs)}</span><Icon name="chevron-right" size="s" /></summary>
        <div class="rungs">
          {#each rungs as r (r.what)}<div class="rung"><span>{r.what}</span><span class="does" data-does={r.does === 'Never' ? 'never' : r.does === 'Alone' ? 'alone' : 'ask'}>{r.does}</span></div>{/each}
          <p class="rs">{bypass ? words.bypassOn : words.bypassOff} <a class="tap" href={at('/settings/agents')}>{words.settings}</a></p>
        </div>
      </details>
      {#if !questionsRead}
        <p class="none">{words.questionsUnread}</p>
      {:else if questions.length === 0}
        <!-- NOTHING WAITING IS THE PAGE'S OWN LINE ("Nothing waiting on your word") and this tile's 0: not said a third time. -->
      {:else}
        <div class="props">{#each questions as q, i (q.id)}<QueueAnswer question={q} n={i} onanswered={() => board.reread()} />{/each}</div>
      {/if}
    </AgentTile>

    <div class="cols">
      <div class="stack">
        <AgentTile icon="landmark" title={accountsHeading}>
          {#if !data?.booksRead}<p class="none">{words.booksUnread}</p>{/if}
          {#each perBook as b (b.seq)}
            {#if perBook.length > 1 || (looseShown && loose.length > 0)}
              <div class="grp"><Icon name={b.seq === books[0]?.seq ? 'user' : 'building-2'} size="s" />{#if bookList}<a href={at(bookHref(bookList, b.seq))}>{b.name}</a>{:else}{b.name}{/if}</div>
            {/if}
            {#if !b.read}<p class="none">{words.bookUnread}</p>{:else if b.accounts.length === 0}<p class="none">{words.noAccounts}</p>{/if}
            {@render accountRows(b.accounts, b.unit)}
          {/each}
          {#if looseShown}
            {#if !looseRead}
              <p class="none">{words.looseUnread}</p>
            {:else if loose.length > 0}
              {#if perBook.length > 0}<div class="grp"><Icon name="folder" size="s" />{words.loose}</div>{/if}
              {@render accountRows(loose, null)}
            {:else if perBook.length === 0}
              <p class="none">{words.noAccountsAll}</p>
            {/if}
          {/if}
          <p class="rule"><Icon name="triangle-alert" size="s" /><span>{words.apart}</span></p>
        </AgentTile>
        <AgentTile icon="calendar-clock" title={words.coming} count={coming.length}>
          {#if coming.length === 0}
            <p class="none">{words.noComing}</p>
          {:else}
            <div class="rows">
              {#each coming as c (c.key)}
                {#if c.href}
                  <a class="crow" href={at(c.href)}>{@render comingRow(c)}</a>
                {:else}
                  <div class="crow">{@render comingRow(c)}</div>
                {/if}
              {/each}
            </div>
          {/if}
        </AgentTile>
      </div>

      <div class="stack">
        {#each perBook as b (b.seq)}
          {#each b.months.filter((x) => x.months.length > 0) as m (m.unit)}
            <AgentTile icon="chart-column" title={words.byMonth(b.name, b.months.length > 1 ? m.unit : null)}>
              {#if m.now}
                <div class="kv">
                  <div><div class="k">{words.inMonth(monthSaid(m.now.key))}</div><div class="v in">+<Money minor={m.now.in} currency={m.unit} home={m.unit} form="whole" /></div></div>
                  <div><div class="k">{words.out}</div><div class="v">−<Money minor={m.now.out} currency={m.unit} home={m.unit} form="whole" /></div></div>
                  <div><div class="k">{words.net}</div><div class="v">{m.now.in - m.now.out >= 0 ? '+' : '−'}<Money minor={Math.abs(m.now.in - m.now.out)} currency={m.unit} home={m.unit} form="whole" /></div></div>
                </div>
              {/if}
              <div class="bars" role="img" aria-label={m.months.map((x) => `${monthSaid(x.key)}: in ${amountText({ minor: x.in, currency: m.unit })}, out ${amountText({ minor: x.out, currency: m.unit })}`).join('; ')}>
                {#each m.months as x (x.key)}
                  <div class="bm">
                    <div class="bp"><i style:block-size="{((x.in / maxOf(m)) * 100).toFixed(1)}%"></i><i class="o" style:block-size="{((x.out / maxOf(m)) * 100).toFixed(1)}%"></i></div>
                    <span class="bl">{monthSaid(x.key)}</span>
                  </div>
                {/each}
              </div>
              <div class="lg">
                <span><i></i>{words.inKey}</span><span><i class="o"></i>{words.out}</span>
                {#if m.now && today}<span>{words.runs(monthSaid(m.now.key), daySaid(today, today))}</span>{/if}
              </div>
            </AgentTile>
          {/each}
        {/each}

        {#if cash}
          <AgentTile icon="chart-line" title={words.cash}>
            <div class="rs">{cash.label}</div>
            <div class="big"><Money minor={cash.now.minor} currency={cash.now.currency} home={cash.now.currency} form="whole" /></div>
            {#if cash.trend.length > 1}<Sparkline values={cash.trend} label={`${cash.label}, the next ${cash.trend.length} days from today`} />{/if}
            {#if cash.low}
              <p class="cl"><span class="k">{words.lowest}</span> <span class:bad={cash.low.amount.minor < 0}><Money minor={cash.low.amount.minor} currency={cash.low.amount.currency} home={cash.low.amount.currency} form="whole" /></span> on {said(cash.low.day)}</p>
            {/if}
            {#if cash.note}<p class="cl">{cash.note}</p>{/if}
            {#each cash.beside as x (x.label)}
              <p class="cl"><span class="k">{x.label}</span> <span class:in={!x.out}>{x.out ? '−' : '+'}<Money minor={x.amount.minor} currency={x.amount.currency} home={x.amount.currency} form="whole" /></span></p>
            {/each}
            <p class="src">{words.counts(cash.accounts, cash.asOf ? said(cash.asOf) : null)}{#each cash.rates as r (r.from)}{' · '}{words.rate(r.from, r.rate, cash.now.currency)}{/each}</p>
          </AgentTile>
        {/if}

        {#if invest && investHref}
          <AgentTile icon="chart-pie" title={invest.title}>
            {#snippet aside()}<a class="open tap" href={at(investHref)} aria-label={words.openOf(invest.title)}>{words.open}<Icon name="chevron-right" size="s" /></a>{/snippet}
            {#if invest.lead}
              <div class="rs">{invest.lead.label}</div>
              <div class="big"><Money minor={invest.lead.amount.minor} currency={invest.lead.amount.currency} home={invest.lead.amount.currency} form="whole" /></div>
            {/if}
            {#if invest.beside.length > 0}
              <div class="kv">
                {#each invest.beside as f (f.label)}
                  {@const n = f.amount?.minor ?? f.share ?? 0}
                  <div>
                    <div class="k">{f.label}</div>
                    <div class="v" class:bad={n < 0}>
                      {#if f.amount}{n < 0 ? '−' : ''}<Money minor={Math.abs(f.amount.minor)} currency={f.amount.currency} home={f.amount.currency} form="whole" />{:else if f.share !== null}{shareSaid(f.share)}{/if}
                    </div>
                    {#if f.note}<div class="k">{f.note}</div>{/if}
                  </div>
                {/each}
              </div>
            {/if}
            {#if invest.price}
              {@const p = invest.price}
              <div class="isec">
                <div class="ph">
                  <span class="rs">{p.label}</span>
                  <span class="pnow"><Money minor={p.last.amount.minor} currency={p.last.amount.currency} home={p.last.amount.currency} form="whole" />{#if p.change !== null && p.against}{' '}<span class:bad={p.change < 0} class:in={p.change > 0}>{shareSaid(p.change, true)}</span> <span class="pk">{words.on(p.against)}</span>{/if}</span>
                </div>
                {#if p.trend.length > 1}
                  <Sparkline values={p.trend} label={words.priceWalk(p.label, said(p.first.day), said(p.last.day))} color="var(--cat-yellow)" />
                  <div class="sl">
                    <span>{said(p.first.day)} · <Money minor={p.first.amount.minor} currency={p.first.amount.currency} home={p.first.amount.currency} form="whole" /></span>
                    <span>{said(p.last.day)} · <Money minor={p.last.amount.minor} currency={p.last.amount.currency} home={p.last.amount.currency} form="whole" /></span>
                  </div>
                {/if}
              </div>
            {/if}
            {#if invest.split}
              {@const sp = invest.split}
              <div class="isec">
                <div class="rs">{sp.label}</div>
                <div class="track" role="img" aria-label={sp.parts.map((x) => `${x.label} ${shareSaid(x.share)}`).join(', ')}>
                  {#each sp.parts as x, i (x.key)}<i data-step={Math.min(i, 3)} style:inline-size="{(x.share * 100).toFixed(2)}%"></i>{/each}
                </div>
                <div class="parts">
                  {#each sp.parts as x, i (x.key)}
                    <div class="part">
                      <i class="pd" data-step={Math.min(i, 3)}></i><span class="pl">{x.label}</span>
                      <span class="amt"><Money minor={x.amount.minor} currency={x.amount.currency} home={x.amount.currency} form="whole" /></span>
                      <span class="ps">{shareSaid(x.share)}</span>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}
          </AgentTile>
        {/if}
      </div>
    </div>

    {#if over || held.length > 0 || plans.length > 0}
      <AgentTile icon="home" title={words.own}>
        <div class="own">
          {#if over}
            <div>
              <div class="rs">{over.label}</div>
              <div class="big"><Money minor={over.now.minor} currency={over.now.currency} home={over.now.currency} form="whole" /></div>
              {#if over.trend.length > 1}<Sparkline values={over.trend} label={over.label} height={64} />{/if}
              {#if over.note}<p class="src">{over.note}</p>{/if}
            </div>
          {/if}
          <div>
            {#each plans as p (p.name)}
              <div class="plan">
                <div class="ph"><span class="rt">{p.name}</span><span class="amt">{words.paid(p.paid, p.parts)}</span></div>
                <div class="prog" role="img" aria-label={words.paid(p.paid, p.parts)}><i style:inline-size="{pct(p.paid, p.parts).toFixed(1)}%"></i></div>
                <div class="age">
                  {#if p.left}{words.left(amountText(p.left))}{/if}{#if p.left && p.nextDue}{' · '}{/if}{#if p.nextDue}{words.next(p.next ? amountText(p.next) : null, said(p.nextDue))}{/if}
                </div>
              </div>
            {/each}
            {#each held as h (h.metric)}
              <div class="hrow"><span class="rmain"><span class="rt">{h.label}</span>{#if h.note}<span class="age">{h.note}</span>{/if}</span><span class="amt"><Money minor={h.amount.minor} currency={h.amount.currency} home={h.amount.currency} form="whole" /></span></div>
            {/each}
          </div>
        </div>
      </AgentTile>
    {/if}

    <p class="doors"><a class="tap" href={at(`/r/${ledger.list}`)}>{words.every(ledger.one || ledger.name)}</a>{#each books as b (b.seq)}{#if bookList}{' · '}<a class="tap" href={at(bookHref(bookList, b.seq))}>{b.name}</a>{/if}{/each}</p>
  {/if}
</div>

{#snippet comingRow(c: { day: string; title: string; amount: Amount | null; out: boolean })}
  <span class="cd">{said(c.day)}</span>
  <span class="ct">{c.title}</span>
  {#if c.amount}<span class="ca" class:in={!c.out}>{c.out ? '−' : '+'}<Money minor={Math.abs(c.amount.minor)} currency={c.amount.currency} form="exact" /></span>{/if}
{/snippet}

<style>
  .mboard {
    padding: var(--page-head-gap) var(--gutter) var(--page-bottom);
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-inline-size: 0;
  }

  .seg-phone {
    margin: 4px 0 0;
    padding-inline: var(--gutter);
  }

  .mseg {
    display: inline-flex;
    gap: 2px;
    padding: 3px;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
  }

  .mseg button {
    block-size: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--ink-2);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    white-space: nowrap;
    cursor: pointer;
  }

  .mseg button[aria-pressed='true'] {
    background: var(--tile);
    color: var(--ink);
    box-shadow: var(--shadow-card);
  }

  /* UNDER A THUMB EACH SEGMENT IS 42 IN A 48 TRACK, as Work's are (`Segmented`): at 30 they were a third short of a press. */
  @media (width < 640px), (pointer: coarse) {
    .mseg button {
      block-size: 42px;
    }
  }

  .gcirc {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: 36px;
    block-size: 36px;
    border-radius: var(--r-pill);
    background: var(--red-fill);
    color: var(--on-red);
  }

  .gcirc:hover {
    background: var(--red-fill-hover);
  }

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  @media (width >= 1100px) {
    .cols {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-inline-size: 0;
  }

  /* ── agents propose ── */
  .ladder {
    margin: -2px 0 10px;
  }

  .ladder summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    padding: 4px 0 6px;
    list-style: none;
    cursor: pointer;
    font: var(--fw-medium) var(--fs-ctl) / 18px var(--font-ui);
    color: var(--ink);
  }

  .ladder summary::-webkit-details-marker {
    display: none;
  }

  .ladder[open] summary :global(svg:last-child) {
    transform: rotate(90deg);
  }

  .ls {
    color: var(--ink-3);
  }

  .rungs {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 4px 0 6px;
    padding: 10px 12px;
    border-radius: 12px;
    background: var(--soft-fill);
  }

  .rung {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    font-size: var(--fs-ctl);
    color: var(--ink);
  }

  .does {
    font-weight: var(--fw-semi);
    color: var(--warn);
  }

  .does[data-does='alone'] {
    color: var(--good);
  }

  .does[data-does='never'] {
    color: var(--ink-3);
  }

  .rs {
    margin: 0;
    font-size: var(--fs-meta);
    line-height: 18px;
    color: var(--ink-3);
  }

  /* EACH TAKES A THUMB'S 44 UNSEEN (`.tap`), on one line, so its press is one box and not the halves of a wrapped one. */
  .rs a,
  .doors a {
    color: var(--link);
    text-decoration: none;
    white-space: nowrap;
  }

  .grp a {
    color: inherit;
    text-decoration: none;
  }

  .props {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .none {
    margin: 4px 0;
    font-size: var(--fs-ctl);
    color: var(--ink-3);
  }

  /* ── accounts ── */
  .grp {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 12px 0 4px;
    font: var(--fw-semi) var(--fs-meta) / 18px var(--font-ui);
    color: var(--ink-2);
  }

  .grp:first-of-type {
    margin-block-start: 0;
  }

  .rows {
    display: flex;
    flex-direction: column;
    margin: 0 -10px;
  }

  .row,
  .hrow {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-block-size: 52px;
    padding: 7px 10px;
    border-radius: 10px;
    color: var(--ink);
    text-decoration: none;
  }

  .hrow {
    padding-inline: 0;
  }

  .row:hover,
  .crow[href]:hover {
    background: var(--hover);
  }

  .rmain {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-inline-size: 0;
  }

  .rt {
    font: var(--fw-medium) var(--fs-body) / 20px var(--font-ui);
    color: var(--ink);
  }

  .age {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 4px;
    font-size: var(--fs-meta);
    line-height: 18px;
    color: var(--ink-3);
  }

  .age[data-stale] {
    color: var(--warn);
  }

  .dot {
    display: inline-block;
    inline-size: 6px;
    block-size: 6px;
    border-radius: var(--r-pill);
    background: var(--good);
  }

  .age[data-stale] .dot {
    background: var(--warn);
  }

  .amt {
    flex: none;
    text-align: end;
    font: var(--fw-medium) var(--fs-body) / 20px var(--font-ui);
    font-variant-numeric: tabular-nums;
    color: var(--ink);
  }

  .rule {
    display: flex;
    gap: 8px;
    margin: 12px 0 0;
    font-size: var(--fs-meta);
    line-height: 18px;
    color: var(--ink-3);
  }

  .rule :global(svg) {
    flex: none;
    margin-block-start: 1px;
  }

  /* ── by month ── */
  .kv {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-block-end: 14px;
  }

  .k {
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .v {
    margin-block-start: 2px;
    font: var(--fw-semi) var(--fs-row) / 22px var(--font-ui);
    font-variant-numeric: tabular-nums;
    color: var(--ink);
    white-space: nowrap;
  }

  .in {
    color: var(--good);
  }

  .bad {
    color: var(--red);
  }

  .bars {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    block-size: 110px;
  }

  .bm {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    block-size: 100%;
    min-inline-size: 0;
  }

  .bp {
    flex: 1;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    gap: 4px;
    inline-size: 100%;
  }

  .bp i {
    display: block;
    inline-size: min(14px, 40%);
    min-block-size: 2px;
    border-radius: 3px 3px 0 0;
    background: var(--cat-teal);
  }

  .bp i.o {
    background: var(--rule-strong);
  }

  .bl {
    font-size: var(--fs-cap);
    color: var(--ink-3);
  }

  .lg {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    margin-block-start: 10px;
    font-size: var(--fs-cap);
    color: var(--ink-3);
  }

  .lg span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .lg i {
    display: inline-block;
    inline-size: 8px;
    block-size: 8px;
    border-radius: 2px;
    background: var(--cat-teal);
  }

  .lg i.o {
    background: var(--rule-strong);
  }

  /* ── cash, and what you own ── */
  .big {
    margin: 2px 0 8px;
    font: var(--fw-semi) var(--fs-figure) / 30px var(--font-ui);
    font-variant-numeric: tabular-nums;
    color: var(--ink);
  }

  .cl {
    margin: 8px 0 0;
    font-size: var(--fs-ctl);
    line-height: 20px;
    color: var(--ink);
  }

  .cl .k {
    color: var(--ink-3);
  }

  .src {
    margin: 8px 0 0;
    font-size: var(--fs-meta);
    line-height: 18px;
    color: var(--ink-3);
  }

  /* ── investments and gold ── */
  .open {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font: var(--fw-medium) var(--fs-ctl) / 20px var(--font-ui);
    color: var(--link);
    text-decoration: none;
    white-space: nowrap;
  }

  /* NOT `.sec`, WHICH EVERY PAGE SECTION DRAWS BY (a global rule). */
  .isec {
    margin-block-start: 18px;
  }

  /* THE PRICE GOES UNDER ITS LABEL WHERE THE TWO DO NOT FIT ON ONE LINE (the phone), whole, never broken mid-way. */
  .isec .ph {
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 16px;
    row-gap: 2px;
    margin-block-end: 8px;
  }

  .pnow {
    font: var(--fw-medium) var(--fs-ctl) / 18px var(--font-ui);
    font-variant-numeric: tabular-nums;
    color: var(--ink);
    white-space: nowrap;
  }

  .pk {
    color: var(--ink-3);
    font-weight: var(--fw-regular);
  }

  .sl {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-block-start: 6px;
    font-size: var(--fs-cap);
    font-variant-numeric: tabular-nums;
    color: var(--ink-3);
  }

  /* WHERE IT SITS: one track, each part in its step's colour as a split draws it (`blocks-charts.css`), then its legend. */
  .track {
    display: flex;
    gap: 2px;
    block-size: 10px;
    margin: 8px 0 10px;
    border-radius: var(--r-xs);
    overflow: hidden;
  }

  .track i,
  .pd {
    display: block;
    background: var(--chart-1);
  }

  .track i[data-step='1'],
  .pd[data-step='1'] {
    background: var(--cat-blue);
  }

  .track i[data-step='2'],
  .pd[data-step='2'] {
    background: var(--cat-teal);
  }

  .track i[data-step='3'],
  .pd[data-step='3'] {
    background: var(--chart-other);
  }

  .parts {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .part {
    display: grid;
    grid-template-columns: 8px minmax(0, 1fr) auto 40px;
    align-items: center;
    gap: 10px;
    font-size: var(--fs-ctl);
    line-height: 20px;
    color: var(--ink);
  }

  .pd {
    inline-size: 8px;
    block-size: 8px;
    border-radius: 2px;
  }

  .pl {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .part .amt {
    font-size: var(--fs-ctl);
  }

  .ps {
    text-align: end;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }

  .own {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 20px 32px;
  }

  @media (width >= 900px) {
    .own {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .plan + .plan,
  .plan + .hrow {
    margin-block-start: 14px;
  }

  .ph {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }

  .prog {
    block-size: 6px;
    margin: 6px 0 4px;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    overflow: hidden;
  }

  .prog i {
    display: block;
    block-size: 100%;
    border-radius: var(--r-pill);
    background: var(--cat-teal);
  }

  /* ── coming up ── */
  .crow {
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    min-block-size: 44px;
    padding: 6px 10px;
    border-radius: 10px;
    color: var(--ink);
    text-decoration: none;
  }

  .cd {
    white-space: nowrap;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .ct {
    font-size: var(--fs-body);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .ca {
    font: var(--fw-medium) var(--fs-body) / 20px var(--font-ui);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .doors {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  @media (width < 640px) {
    .kv {
      gap: 8px;
    }

    /* A NAME TAKES A SECOND LINE ON A PHONE, never cut ("Loan, part 10…") beside a long amount. */
    .crow {
      grid-template-columns: 72px minmax(0, 1fr) auto;
    }

    .ct {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    .v {
      font-size: var(--fs-body);
    }
  }
</style>

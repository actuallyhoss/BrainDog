/**
 * Everything the Money board draws beside Money's own page, read in one go: the books, each book's own page as the record
 * answers it, the questions agents wait on about money, what is coming over the next six weeks, and how far each agent
 * was let go. Money's own page is read here as the record answers it, since the page reader reshapes its figures for drawing.
 *
 * THROUGH THE READS THE APP ALREADY HAS: the books as Which book reads them (`books.ts`), each page through the
 * client's own `page`, the questions, the accounts in no book and what is coming as a page the record holds nowhere
 * (`previewPage`, as Work reads its questions), and the ladder through `readTrust`. A part that could not be read is
 * `null`, never empty: the board draws what it was given and says what it could not read.
 */

import { createClient } from '@braindog/client';
import type { QueueQuestion } from '@braindog/kernel';

import { apiBase } from '../at.ts';
import { readTrust } from '../record/trust.ts';
import { recordToday } from '../record/zone.ts';
import { readBooks } from './books.ts';
import type { Ledger } from './ledger.ts';
import { aboutMoney, aheadOf, holdingsOf, listsOf, type BlockLike } from './board.ts';

/** One book, and its own page's blocks as the record answered them, `null` where it could not be read. */
export type BookRead = { seq: number; name: string; blocks: BlockLike[] | null };

export type MoneyRead = {
  /** Money's own page as the record answered it: the page reader draws its figures for a page, and the board reads them. */
  home: BlockLike[];
  books: BookRead[];
  /** Whether the books could be read: where they could not, `loose` holds every account. */
  booksRead: boolean;
  /**
   * The accounts in no book, as a card of them the record answered (every account where there are no books), so an
   * account nobody filed in a book is still on the board; `null` where it could not be read.
   */
  loose: BlockLike[] | null;
  /** The questions agents wait on about money, `null` where they could not be read. */
  questions: QueueQuestion[] | null;
  /** What is coming over the next weeks, read further ahead than the page's own, or `null` where it could not be. */
  coming: BlockLike | null;
  /** The kinds of change any agent does without asking first, in the record's words. */
  lifted: string[];
  /**
   * THE INVESTMENTS PAGE beside it, its name and blocks as the record answered them: the first of the pages kept under
   * Money (`placesUnder`) that reads as one (`holdingsOf`); `null` where none does or none could be read.
   */
  investments: { slug: string; title: string; blocks: BlockLike[] } | null;
  today: string;
};

/** How far ahead, and how many, the board asks what is coming: the page's own looks two weeks and six rows ahead. */
const AHEAD_DAYS = 45;
const AHEAD_MOST = 12;
/** The most questions read. */
const QUESTIONS = 30;

type Out = { ok: true; value: MoneyRead } | { ok: false; refusal: { code: string; fix: string } };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The page's timeline that looks ahead, as declared, asked again further ahead. The answer's own parts are left behind. */
function furtherAhead(block: BlockLike): Record<string, unknown> {
  const keep = ['kind', 'heading', 'icon', 'source', 'columns', 'where', 'order', 'empty'];
  const out: Record<string, unknown> = {};
  for (const k of keep) if (block[k] !== undefined) out[k] = block[k];
  return { ...out, horizon: AHEAD_DAYS, limit: AHEAD_MOST };
}

/** A page's name and blocks as the record answers them, or `null` where it does not. */
async function pageOf(slug: string): Promise<{ title: string; blocks: BlockLike[] } | null> {
  const out = await createClient({ base: apiBase() })
    .page(slug)
    .catch(() => null);
  if (!out?.ok || !isObj(out.value) || !Array.isArray(out.value.blocks)) return null;
  return { title: typeof out.value.title === 'string' ? out.value.title : '', blocks: out.value.blocks.filter(isObj) as BlockLike[] };
}

/** A page's blocks as the record answers them, or `null` where it does not. */
const blocksOf = async (slug: string): Promise<BlockLike[] | null> => (await pageOf(slug))?.blocks ?? null;

async function preview(blocks: Record<string, unknown>[]): Promise<BlockLike[] | null> {
  const client = createClient({ base: apiBase() });
  const body = { page: 'money-board', title: 'Money', blocks };
  const out = await client.call<{ blocks?: unknown }>('previewPage', { body }).catch(() => null);
  if (!out?.ok || !Array.isArray(out.value.blocks)) return null;
  return out.value.blocks.filter(isObj) as BlockLike[];
}

async function questionsOf(lists: ReadonlySet<string>): Promise<QueueQuestion[] | null> {
  const blocks = await preview([{ kind: 'queue', heading: 'Needs you', source: 'governance.open', limit: QUESTIONS }]);
  const queue = blocks?.find((b) => b.kind === 'queue');
  if (!queue || !Array.isArray(queue.queue)) return null;
  return (queue.queue as QueueQuestion[]).filter((q) => Array.isArray(q.options) && aboutMoney(q, lists));
}

/** The most accounts in no book the board reads. */
const LOOSE_MOST = 50;

/**
 * THE ACCOUNTS IN NO BOOK, read as a book's page reads its own: the same card (its columns, order and how old a balance
 * may be) where a book's page answered one, over the accounts whose book is empty; every open account where there are
 * no books. With no page to copy, the card names each account, its money and its kind, and says no confirmed day it
 * could not stand behind.
 */
export function looseCard(ledger: Ledger, card: BlockLike | undefined, inBooks: boolean): Record<string, unknown> {
  const acc = ledger.account;
  const where = [...(inBooks && ledger.book ? [`${ledger.book.field} is empty`] : []), ...(acc.state ? acc.done.map((d) => `${acc.state} is not ${d}`) : [])].join(', ');
  const columns =
    card && Array.isArray(card.columns)
      ? card.columns
      : [{ field: acc.title, as: 'title' }, ...(acc.money ? [{ field: acc.money, as: 'figure' }] : []), ...(acc.kind ? [{ field: acc.kind, as: 'fact' }] : [])];
  return {
    kind: 'cards',
    source: `register.${acc.list}`,
    ...(where === '' ? {} : { where }),
    columns,
    order: card && Array.isArray(card.order) ? card.order : [{ field: 'seq', dir: 'asc' }],
    ...(card && isObj(card.stale) ? { stale: card.stale } : {}),
    limit: LOOSE_MOST,
  };
}

/** The most pages kept under Money that are read beside it, looking for the investments page. */
const UNDER_MOST = 3;

/**
 * Money, read beside its page: `slug` is Money's own, `requires` what its page says it reads, and `under` the slugs of the
 * pages kept under it (`placesUnder`), read beside it for the investments tile.
 */
export async function readMoney(ledger: Ledger, slug: string, requires: readonly string[] | undefined, under: readonly string[] = []): Promise<Out> {
  const base = apiBase();
  const today = recordToday(Date.now());
  const book = ledger.book ?? null;

  const [home, listed, questions, trust, held] = await Promise.all([
    blocksOf(slug),
    book ? readBooks(base, book).catch(() => null) : Promise.resolve(null),
    questionsOf(listsOf(requires ?? [])).catch(() => null),
    readTrust(createClient({ base })).catch(() => null),
    Promise.all(under.slice(0, UNDER_MOST).map((s) => pageOf(s).then((p) => (p ? { slug: s, ...p } : null)).catch(() => null))),
  ]);
  if (home === null) return { ok: false, refusal: { code: 'SCHEMA_MISMATCH', fix: NOT_READ } };

  const booksRead = book === null || (listed?.ok === true && isObj(listed.value) && Array.isArray((listed.value as { rows?: unknown }).rows));
  const rows = booksRead && listed?.ok && isObj(listed.value) ? ((listed.value as { rows: unknown[] }).rows.filter(isObj) as { seq?: unknown; fields?: unknown }[]) : [];
  const named = book
    ? rows.flatMap((r) => {
        const name = isObj(r.fields) ? r.fields[book.title] : undefined;
        return typeof r.seq === 'number' && typeof name === 'string' && name.trim() !== '' ? [{ seq: r.seq, name: name.trim() }] : [];
      })
    : [];
  const ahead = aheadOf(home);
  const [pages, further] = await Promise.all([
    Promise.all(named.map((b) => blocksOf(`${book!.list}#${b.seq}`))),
    ahead ? preview([furtherAhead(ahead)]).catch(() => null) : Promise.resolve(null),
  ]);
  const books = named.map((b, i): BookRead => ({ ...b, blocks: pages[i] ?? null }));
  /* THE ACCOUNTS IN NO BOOK, as a book's page draws its own; every account where no book could be read. */
  const source = `register.${ledger.account.list}`;
  const card = pages.flatMap((p) => p ?? []).find((b) => b.kind === 'cards' && b.source === source);
  /* A CARD THE RECORD REFUSED HOLDS NO ROWS, and that is not "no account in no book": it is not read. */
  const answered = await preview([looseCard(ledger, card, named.length > 0)]).catch(() => null);
  const loose = answered?.every((b) => !Array.isArray(b.refusals) || b.refusals.length === 0) ? answered : null;

  const lifted = (trust?.agents ?? []).flatMap((a) => a.kinds.filter((k) => k.rung !== 'ask').map((k) => k.kind));
  const coming = further?.find((b) => b.kind === 'timeline') ?? null;
  return { ok: true, value: { home, books, booksRead, loose, questions, coming, lifted, investments: held.find((p) => p !== null && holdingsOf(p.title, p.blocks) !== null) ?? null, today } };
}

/** What the board says where Money's own page could not be read. */
export const NOT_READ = 'Money could not be read just now.';

/**
 * Everything the Money board draws beside Money's own page, read in one go: the books, each book's own page as the record
 * answers it, the questions agents wait on about money, what is coming over the next six weeks, and how far each agent
 * was let go. Money's own page is read here as the record answers it, since the page reader reshapes its figures for drawing.
 *
 * THROUGH THE READS THE APP ALREADY HAS: the books as Which book reads them (`books.ts`), each page through the
 * client's own `page`, the questions and what is coming as a page the record holds
 * nowhere (`previewPage`, as Work reads its questions), and the ladder through `readTrust`. Every part refused is read as
 * empty: the board draws what it was given and says what it was not.
 */

import { createClient } from '@braindog/client';
import type { QueueQuestion } from '@braindog/kernel';

import { apiBase } from '../at.ts';
import { readTrust } from '../record/trust.ts';
import { recordToday } from '../record/zone.ts';
import { readBooks } from './books.ts';
import type { Ledger } from './ledger.ts';
import { aboutMoney, aheadOf, listsOf, type BlockLike } from './board.ts';

/** One book, and its own page's blocks as the record answered them, none where it did not. */
export type BookRead = { seq: number; name: string; blocks: BlockLike[] };

export type MoneyRead = {
  /** Money's own page as the record answered it: the page reader draws its figures for a page, and the board reads them. */
  home: BlockLike[];
  books: BookRead[];
  questions: QueueQuestion[];
  /** What is coming over the next weeks, read further ahead than the page's own, or `null` where it could not be. */
  coming: BlockLike | null;
  /** The kinds of change any agent does without asking first, in the record's words. */
  lifted: string[];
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

/** A page's blocks as the record answers them, or `null` where it does not. */
async function blocksOf(slug: string): Promise<BlockLike[] | null> {
  const out = await createClient({ base: apiBase() })
    .page(slug)
    .catch(() => null);
  if (!out?.ok || !isObj(out.value) || !Array.isArray(out.value.blocks)) return null;
  return out.value.blocks.filter(isObj) as BlockLike[];
}

async function preview(blocks: Record<string, unknown>[]): Promise<BlockLike[] | null> {
  const client = createClient({ base: apiBase() });
  const body = { page: 'money-board', title: 'Money', blocks };
  const out = await client.call<{ blocks?: unknown }>('previewPage', { body }).catch(() => null);
  if (!out?.ok || !Array.isArray(out.value.blocks)) return null;
  return out.value.blocks.filter(isObj) as BlockLike[];
}

async function questionsOf(lists: ReadonlySet<string>): Promise<QueueQuestion[]> {
  const blocks = await preview([{ kind: 'queue', heading: 'Needs you', source: 'governance.open', limit: QUESTIONS }]);
  const queue = blocks?.find((b) => b.kind === 'queue');
  const all = queue && Array.isArray(queue.queue) ? (queue.queue as QueueQuestion[]).filter((q) => Array.isArray(q.options)) : [];
  return all.filter((q) => aboutMoney(q, lists));
}

/** Money, read beside its page: `slug` is Money's own, `requires` what its page says it reads. */
export async function readMoney(ledger: Ledger, slug: string, requires: readonly string[] | undefined): Promise<Out> {
  const base = apiBase();
  const today = recordToday(Date.now());
  const book = ledger.book ?? null;

  const [home, listed, questions, trust] = await Promise.all([
    blocksOf(slug),
    book ? readBooks(base, book).catch(() => null) : Promise.resolve(null),
    questionsOf(listsOf(requires ?? [])).catch(() => []),
    readTrust(createClient({ base })).catch(() => null),
  ]);
  if (home === null) return { ok: false, refusal: { code: 'SCHEMA_MISMATCH', fix: NOT_READ } };

  const rows = listed?.ok && isObj(listed.value) && Array.isArray((listed.value as { rows?: unknown }).rows) ? ((listed.value as { rows: unknown[] }).rows.filter(isObj) as { seq?: unknown; fields?: unknown }[]) : [];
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
  const books = named.map((b, i): BookRead => ({ ...b, blocks: pages[i] ?? [] }));

  const lifted = (trust?.agents ?? []).flatMap((a) => a.kinds.filter((k) => k.rung !== 'ask').map((k) => k.kind));
  const coming = further?.find((b) => b.kind === 'timeline') ?? null;
  return { ok: true, value: { home, books, questions, coming, lifted, today } };
}

/** What the board says where Money's own page could not be read. */
export const NOT_READ = 'Money could not be read just now.';

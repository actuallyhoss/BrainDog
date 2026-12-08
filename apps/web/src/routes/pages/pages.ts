/**
 * PAGES: every recap, plan and report agents wrote through the page write, newest first (`docPages`). What the list
 * works out lives here, so it is tested without a browser: the kinds and their counts, the projects to narrow by, what
 * is new for this reader, the line under the title, and each row's words.
 */

import { writtenWords, plainDay } from '../../lib/page/doc.ts';
import { dayWords, type RecapOptions } from 'braindog-render';

/** One page as the record lists it (`packages/record/src/methods/page-write.ts` `DocPage`). */
export type Listed = {
  slug: string;
  title: string;
  kind: string;
  project: string | null;
  project_ref: string | null;
  by: string | null;
  who: string | null;
  version: number;
  written: string | null;
  period: { from: string; to: string } | null;
  lede: string | null;
  next_at: string | null;
  waits: number;
};

/** The filter's four places, worded in the page's tabs. A kind the record names that is not a recap or a plan is a report. */
export type KindFilter = 'all' | 'recap' | 'plan' | 'report';
export const kindOf = (p: Pick<Listed, 'kind'>): Exclude<KindFilter, 'all'> => (p.kind === 'recap' || p.kind === 'plan' ? p.kind : 'report');

export const PAGES_WORDS = {
  title: 'Pages',
  kind: { recap: 'Recap', plan: 'Plan', report: 'Report' } as Record<Exclude<KindFilter, 'all'>, string>,
  kinds: 'Kind of page',
  everyProject: 'Every project',
  project: 'Project',
  newForYou: 'New for you',
  columns: { page: 'Page', kind: 'Kind', by: 'Made by', version: 'Version', when: 'When', waits: 'Waits on you' },
  notRead: 'Not read yet',
  noneMatch: 'No page matches.',
  showEvery: 'Show every page',
  emptyTitle: 'No pages yet',
  emptyBody: 'When an agent writes a recap, a plan or a report, it is listed here, newest first.',
  couldNotRead: 'BrainDog could not read the pages just now.',
  next: 'Next recaps',
  /** "3 pages · 1 new for you · 4 wait on you". A part at nought is not said: nothing waiting is an absence, not a line. */
  head: (pages: number, fresh: number, waits: number): string =>
    [`${pages} ${pages === 1 ? 'page' : 'pages'}`, fresh > 0 ? `${fresh} new for you` : '', waits > 0 ? `${waits} ${waits === 1 ? 'waits' : 'wait'} on you` : '']
      .filter(Boolean)
      .join(' · '),
  /** What waits on the reader in one page, or nothing at all where nothing does. */
  waits: (n: number): string => (n > 0 ? `${n} ${n === 1 ? 'waits' : 'wait'} on you` : ''),
  version: (n: number): string => `version ${n}`,
  v: (n: number): string => `v${n}`,
};

/**
 * A session's own name, where it is short enough to be a name: "Shop", not the first sentence a session was asked
 * ("Bring the record up to date from every recent session…"), which repeated down every row said nothing.
 */
export const shortName = (who: string | null): string | null => {
  const w = (who ?? '').trim();
  return w !== '' && w.length <= 24 && w.split(/\s+/u).length <= 3 && !/[.…:;!?]/u.test(w) ? w : null;
};

/** A project as the list names it: a name, or none where the page was written with none ("none", "-"). */
export const projectOf = (name: string | null): string | null => {
  const n = (name ?? '').trim();
  return n === '' || /^(?:none|null|n\/a|-+)$/iu.test(n) ? null : n;
};

/** Pages as the list draws them: a project written as "none" is no project. */
export const cleaned = (pages: readonly Listed[]): Listed[] => pages.map((p) => (projectOf(p.project) === p.project ? p : { ...p, project: null, project_ref: null }));

/** Who made a page, as a person reads it: the session by its short name, a session, or you. */
export function madeBy(p: Pick<Listed, 'who' | 'by' | 'project'>): string {
  const who = shortName(p.who);
  /* A NAME WITH NO SESSION IS THE RECORD'S OWN: a recap BrainDog wrote itself (`byRecord` in `lib/page/doc.ts`). */
  if (who && !p.by) return who;
  if (who) return `${who} session`;
  if (p.by || p.who) return p.project ? `${/^[AEIOU]/iu.test(p.project) ? 'An' : 'A'} ${p.project} session` : 'A session';
  return 'You';
}

/**
 * The short line under a new page's first lines: its kind, the session by its short name where it has one, the version
 * once it was rewritten, and when. "Report · Shop session · today 16:06".
 */
export function bylineOf(p: Pick<Listed, 'kind' | 'who' | 'by' | 'version' | 'written'>, o: RecapOptions): string {
  const who = shortName(p.who);
  const by = who === null ? '' : p.by ? `${who} session` : who;
  return [PAGES_WORDS.kind[kindOf(p)], by, p.version > 1 ? PAGES_WORDS.version(p.version) : '', whenOf(p, o)].filter(Boolean).join(' · ');
}

/** When a page was written, as the list says it: `today 16:06`, `Mon 30 Nov, 09:12`. */
export const whenOf = (p: Pick<Listed, 'written'>, o: RecapOptions): string => (p.written ? writtenWords(p.written, o) : '');

/**
 * When a page was written, short, as a phone's row says it under the title: `today 16:06`, `yesterday`, `30 Nov`, so
 * the row is two lines as the mockup draws it.
 */
export function dayOf(p: Pick<Listed, 'written'>, o: RecapOptions): string {
  if (!p.written) return '';
  const day = dayWords(p.written, o);
  return day === 'today' ? writtenWords(p.written, o) : day.replace(/^[A-Z][a-z]{2} (?=\d)/u, '');
}

/** The pages a filter keeps, in the record's order. */
export const narrowed = (pages: readonly Listed[], kind: KindFilter, project: string | null): Listed[] =>
  pages.filter((p) => (kind === 'all' || kindOf(p) === kind) && (project === null || p.project === project));

/** How many pages each place of the filter holds. */
export function kindCounts(pages: readonly Listed[]): Record<KindFilter, number> {
  const out: Record<KindFilter, number> = { all: pages.length, recap: 0, plan: 0, report: 0 };
  for (const p of pages) out[kindOf(p)] += 1;
  return out;
}

/** The projects the pages are about, each once, in the order they are first listed. */
export const projectsOf = (pages: readonly Listed[]): string[] => [...new Set(pages.flatMap((p) => (p.project ? [p.project] : [])))];

/**
 * THE NEXT RECAPS THE PAGES PROMISE: for each project, its newest recap's `next_at` where that is today or later,
 * soonest first, one entry a day with the projects due on it. "Fri 4 Dec: Shop" is said only where a recap said it.
 */
export function nextRecaps(pages: readonly Listed[], today: string, zone?: string): string[] {
  const newest = new Map<string, Listed>();
  for (const p of pages) if (kindOf(p) === 'recap' && !newest.has(p.project ?? '')) newest.set(p.project ?? '', p);
  const days = new Map<string, string[]>();
  for (const x of [...newest.values()]
    .flatMap((p) => (p.next_at && p.next_at.slice(0, 10) >= today ? [{ at: p.next_at, name: p.project }] : []))
    .sort((a, b) => a.at.localeCompare(b.at))) {
    const day = plainDay(x.at, zone);
    const names = days.get(day) ?? [];
    if (x.name && !names.includes(x.name)) names.push(x.name);
    days.set(day, names);
  }
  return [...days].map(([day, names]) => (names.length > 0 ? `${day}: ${names.join(', ')}` : day));
}

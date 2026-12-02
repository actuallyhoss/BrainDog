/**
 * The rail, in three runs: the places, then the things a place holds, then the rest.
 *
 * THE PLACES ARE THE SHELL'S (the rewrite of 2 Dec): Today, Work, Agents, Pages, Projects, People and Money, in that
 * order on every record, each where the record has it, a shop's Orders after Work, and after Money the pages a person
 * made places of their own (`nav.places`) or named in his order of places (`nav.order`). Needs you is no place any more:
 * Work's first section holds it, and `/decide` lights Work. Inbox is a tool, on the More page. Every other section, a
 * starter's own (Goals, Dashboard) among them, is on the More page with Activity, in the order its pages declare.
 *
 * THE THINGS ARE A SECTION'S OWN ROWS, never its views. Projects holds a page per project (each `row`, a page made about
 * one thing), and each is drawn under the section's name. Work's other pages, Work page and Board, are views of Work,
 * so the rail does not draw them as places too: no place is in the rail twice.
 *
 * A VIEW BELONGS TO ITS PLACE, as a saved view is its list's: the More page lists it under the place. The Work
 * screen's own page (`WORK_PAGE`) is the screen it opens, so it is no view of it, and a tabbed section's strip already
 * switches between its pages (`lib/page/tabs.ts`).
 *
 * PURE, AND NODE LOADS IT, so `rail.test.ts` holds the rule without a component.
 */
import type { Flat, FlatItem } from '../nav.ts';
import { WORK_PAGE } from '../work/page.ts';

/**
 * The sections that are places, in the order the rail draws them, by the section's plain name.
 *
 * A SHOP'S ORDERS COME STRAIGHT AFTER WORK (use case 6, step 7): they are what a shop opens the app for. The shop use
 * case names its section Shop today and Orders once it folds; both are here, so neither moves the other's rail.
 */
export const PLACES = ['work', 'orders', 'shop', 'agents', 'projects', 'people', 'money'];

/** How many places the rail draws, Today and Pages included: past it, a place is under More. */
export const RAIL_MOST = 12;

/** The Pages place: every page the record holds, the newest for you first (`routes/pages`). */
export const PAGES = '/pages';
export const PAGES_WORD = 'Pages';

/** The rail, as it is drawn. */
export type Rail<T> = {
  /** Today, then the places in the shell's order, Pages among them. */
  places: FlatItem[];
  /** Each section's own rows (a project's page per project), under the section's name. */
  things: [string, T[]][];
  /** The sections that are no place, then Activity, drawn on the More page. */
  rest: FlatItem[];
  /** Each place's views by its key (Board under Work), listed under the place on the More page. */
  views: Readonly<Record<string, T[]>>;
};

const plainOf = (s: string): string => s.trim().toLowerCase();

/**
 * Where each named place sits, whatever number its pages declare: the shell's order. Pages is the frame's and sits
 * between Agents and Projects. A page made a place of its own comes after Money (`LIFTED_AT`). On the More page a
 * starter's own section keeps the order its pages declare (`STARTER_AT`, then its own number).
 */
const PLACE_AT: Readonly<Record<string, number>> = { work: 10, orders: 20, shop: 20, agents: 26, pages: 28, projects: 30, people: 40, money: 50 };
const STARTER_AT = 51;
const LIFTED_AT = 60;

/**
 * WHERE A PLACE IS NAMED IN `nav.order` (P1, 24 Nov): `section:` and the place's name, as a section's key says it. The
 * Work screen's row is named by its section's name, so Work and a team's Tickets are each named as they are drawn.
 */
export const placeKey = (item: Pick<FlatItem, 'key' | 'label'>): string => (item.key === 'work' ? `section:${item.label}` : item.key);

/** Whether an entry of `nav.order` names a place (`placeKey`) and not a page. */
export const isPlaceKey = (entry: string): boolean => entry.startsWith('section:');

/* HIS ORDER WINS (P1, 24 Nov): a place `nav.order` names (`section:Projects`) ranks by where it is named, ahead of every
   number a page declares, so Projects stands above Work when he puts it there. */
const NAMED = -10_000;

/**
 * The rank a section is drawn at: where he named it in `nav.order`, else the shell's own place for it (`PLACE_AT`), else
 * after Money. A STARTER'S OWN SECTION (Goals, Products, Studies, a team's Sprints, a founder's Dashboard) keeps the
 * order its pages declare (`packages/record/src/places.ts`) among the others like it on the More page.
 */
function rankOf(item: FlatItem, order: readonly string[] = []): number {
  const named = order.indexOf(placeKey(item));
  if (named >= 0) return NAMED + named;
  const name = plainOf(item.key === 'work' ? 'work' : item.key.replace(/^section:/u, ''));
  const at = PLACE_AT[name];
  if (at !== undefined) return at;
  if (item.lifted === true) return LIFTED_AT;
  return typeof item.place === 'number' ? STARTER_AT + Math.min(Math.max(item.place, 0), 899) / 100 : 1000;
}

/** Whether a section is a place of the rail: named by the shell, named in his order, or lifted by him. */
const isPlace = (item: FlatItem, order: readonly string[]): boolean =>
  item.key === 'work' || item.key === 'pages' || item.lifted === true || order.includes(placeKey(item)) || PLACES.includes(plainOf(item.key.replace(/^section:/u, '')));

/**
 * The rail, from the flat nav (`flatNav`): its rows and the rows it put under More are one list again, the places
 * ordered by `PLACES` and the rest after them, and its groups keep only a page about one thing.
 *
 * TODAY, AGENTS AND PAGES ARE ALWAYS PLACES. Today and Pages are the frame's; Agents is the section the agents pack
 * declares, else a row to `agents` (where agents are connected, `agentsPlace`), since every BrainDog has agents.
 */
export function railOf<T extends { href: string; row?: boolean | undefined; tabs?: boolean | undefined }>(
  flat: Flat<T>,
  order: readonly string[] = [],
  { agents = AGENTS_SETTINGS }: { agents?: string } = {},
): Rail<T> {
  const all = [...flat.main, ...flat.more];
  const today = all.find((i) => i.key === 'today');
  const activity = all.find((i) => i.key === 'activity');
  const pages: FlatItem = { key: 'pages', href: PAGES, label: PAGES_WORD, icon: 'pages', near: [PAGES] };
  const held = all.some((i) => plainOf(i.key.replace(/^section:/u, '')) === 'agents' || i.href === AGENTS_PAGE);
  const agentsRow: FlatItem[] = held ? [] : [{ key: 'section:Agents', href: agents, label: 'Agents', icon: 'agents', near: [agents] }];
  /* A STABLE SORT, so the sections none of the places name keep the reader's order among themselves. */
  const sections = [...all.filter((i) => i.key === 'work' || i.key.startsWith('section:')), ...agentsRow, pages]
    .map((item, i) => ({ item, i }))
    .sort((a, b) => rankOf(a.item, order) - rankOf(b.item, order) || a.i - b.i)
    .map((x) => x.item);
  const things = flat.groups.flatMap(([section, list]): [string, T[]][] => {
    const rows = list.filter((e) => e.row === true);
    return rows.length > 0 ? [[section, rows]] : [];
  });
  /* ONE "HERE" AT A TIME. On Kiln's page the rail marks Kiln, under Projects, and not Projects as well: a section's own
     things are taken out of the addresses its place answers to. */
  const own = new Set(things.flatMap(([, list]) => list.map((e) => e.href)));
  /* AND A SECTION'S VIEWS ARE ITS OWN PLACE: on Board, Work is here, since Board is Work looked at another way. */
  const views = new Map(flat.groups.map(([section, list]) => [section, list.filter((e) => e.row !== true)]));
  const placed = (item: FlatItem): FlatItem => {
    const near = [...new Set([...item.near, ...(views.get(item.label) ?? []).map((e) => e.href)])].filter((h) => !own.has(h));
    return near.length === item.near.length && near.every((h, i) => h === item.near[i]) ? item : { ...item, near };
  };
  const named = sections.filter((s) => isPlace(s, order));
  const room = Math.max(0, RAIL_MOST - (today ? 1 : 0));
  const places = [...(today ? [today] : []), ...named.slice(0, room).map(placed)];
  const rest = [...[...named.slice(room), ...sections.filter((s) => !isPlace(s, order))].map(placed), ...(activity ? [activity] : [])];
  const drawn = Object.fromEntries(
    sections.flatMap((item): [string, T[]][] => {
      const list = (views.get(item.label) ?? []).filter((e) => e.tabs !== true && !(item.key === 'work' && e.href === `/p/${WORK_PAGE}`));
      return list.length > 0 ? [[item.key, list]] : [];
    }),
  );
  return { places, things, rest, views: drawn };
}

export const AGENTS_PAGE = '/p/agents';

/** Where agents are connected and set, on every BrainDog: Settings › Agents. */
export const AGENTS_SETTINGS = '/settings/agents';

/**
 * A PACK'S PAGE IS LINKED ONLY WHERE THE RECORD HOLDS IT (empty states, 2 Nov). A new BrainDog does not install the
 * agents pack, and sixteen links in the app sent a person to `/p/agents`, which answered "No page called agents". Each
 * asks here: the page's address where the record's pages (`shell.pages`, the slugs it declares) hold it, else `null`,
 * and the caller then sends the link somewhere that does exist, or draws none.
 */
export const heldPage = (pages: readonly string[] | null | undefined, slug: string): string | null =>
  pages?.includes(slug) === true ? `/p/${slug}` : null;

/**
 * An address as a link may go to it: as it is, unless it names a declared page (`/p/<slug>`, its query and fragment
 * aside) the record does not hold, which is `null`, no link.
 */
export function heldHref(pages: readonly string[] | null | undefined, href: string): string | null {
  const slug = /^\/p\/([^/?#]+)/u.exec(href)?.[1];
  if (slug === undefined) return href;
  /* A ROW'S OWN PAGE (`/p/session%23904`, `pagesByRow`) is not among the declared pages, and goes as it is. */
  if (slug.includes('%23')) return href;
  return heldPage(pages, slug) === null ? null : href;
}

/**
 * Where a link to the agents goes: their page where the record holds it, else Settings › Agents, where one is
 * connected. Every BrainDog has that.
 */
export const agentsPlace = (pages: readonly string[] | null | undefined): string => heldPage(pages, 'agents') ?? AGENTS_SETTINGS;

/**
 * Where the rail's "2 working" row goes: the Agents place, wherever the rail put it (among the seven or under More), by
 * the same plain name `PLACES` ranks it at, else the agents pack's own page where the record holds it, else Settings ›
 * Agents (`agentsPlace`).
 */
export function agentsHref(items: readonly FlatItem[], pages?: readonly string[] | null): string {
  const place = items.find((i) => plainOf(i.key.replace(/^section:/u, '')) === 'agents' || i.href === AGENTS_PAGE);
  return place?.href ?? (pages === undefined ? AGENTS_PAGE : agentsPlace(pages));
}

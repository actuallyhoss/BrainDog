/**
 * WHAT TODAY'S SET DRAWS, AND WHAT IS MONEY'S (after-live, 3 Dec). Today is the set at its top (`TodayTop.svelte`): the
 * numbers, Needs you, Your day, Coming up, Agents now, New to read and Money. His saved board stayed under it, so the
 * same tasks were drawn in four tiles, gold and property twice, and the cash beside Money's own. A widget the set already
 * draws is not drawn again under it, and one that is money's is Money's to show, never Today's: both stay in the saved
 * board as they were kept, and nothing is written. What is left, a widget of his own that is neither, is drawn under
 * the set as before.
 *
 * NEVER BY A NAME. A widget is read by what it reads: its kind, its source, the figures it adds up, and the list behind
 * it as that list declares itself. The keys are Today's own, the ones this code gives its tiles (`default-home.ts`).
 *
 * PURE, so `node --test` holds each rule (`today-set.test.ts`).
 */

/** The part of the set that draws a widget's rows, or what makes it money's. */
export type SetPart = 'needs' | 'numbers' | 'day' | 'coming' | 'agents' | 'projects' | 'money';

/** A widget as the set reads it: the few parts of a live block it looks at. */
export type SetBlock = {
  key?: string | undefined;
  kind?: unknown;
  source?: unknown;
  for?: unknown;
  /** The figures a stat draws, by name (`page-live.ts` makes them of its cells). */
  metrics?: readonly { id: string }[] | undefined;
  /** The cells a declared stat names, where the block is the declaration. */
  cells?: readonly { metric?: unknown }[] | undefined;
};

/** What a list says of itself, as the sidebar reads it too (`side-read.ts` `factsOf`). */
export type ListFacts = {
  /** The add-on it came with. */
  pack?: string | undefined;
  /** A field of it holds money. */
  money: boolean;
  /** It keeps people or organisations. */
  folk: boolean;
  /** It is the projects list. */
  projects: boolean;
  /** It links to the projects list. */
  ofProjects: boolean;
};

/** A list's declaration, as far as the facts read it. */
export type ListDecl = {
  id: string;
  pack?: string | undefined;
  fields?: readonly { type?: unknown; to?: unknown }[] | undefined;
  meets?: unknown;
  org?: unknown;
  scopes?: unknown;
};

/** What the set knows of the record: Work's list, each list's facts, and a figure's format. */
export type SetRecord = {
  /** The list Work's rows are, which Needs you and Your day draw. */
  tasks: string;
  /** A list's facts, `null` until its declaration is learnt. */
  facts: (list: string) => ListFacts | null;
  /** The add-on a list came with, as the shell says, for one whose declaration is not learnt yet. */
  pack: (list: string) => string | undefined;
  /** A figure's format, as the record declares it, or `null` for one not known. */
  format: (metric: string) => string | null;
};

/** The places a list's add-on can be named for (`nav/rail.ts` `PLACES`): `money-core` is Money's, `shop` the Shop's. */
const PLACES = ['work', 'orders', 'shop', 'agents', 'projects', 'people', 'money'] as const;

/** Today's own tiles of money, by the key this code gives them (`default-home.ts`), for a figure not learnt yet. */
const MONEY_KEYS: ReadonlySet<string> = new Set(['cash', 'worth', 'week-money', 'told-money', 'overdue-money']);

/** The kinds that draw a list's rows, one a line or a card. */
const ROWS: ReadonlySet<string> = new Set(['todo', 'list', 'table', 'cards', 'timeline', 'spec', 'board']);

/** The figures that draw the agents' sessions. */
const SESSIONS: ReadonlySet<string> = new Set(['sessions.live', 'sessions.working']);

const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const listOf = (source: string | null): string | null => (source?.startsWith('register.') ? source.slice('register.'.length) : null);

/** The facts a declaration says, as the sidebar reads them: `projects` is the list that declares `scopes`, where there is one. */
export function factsOf(d: ListDecl, projects: string | null): ListFacts {
  const fields = d.fields ?? [];
  return {
    ...(d.pack ? { pack: d.pack } : {}),
    money: fields.some((f) => f.type === 'money'),
    folk: d.meets !== undefined || d.org !== undefined,
    projects: d.scopes !== undefined,
    ofProjects: projects !== null && projects !== d.id && fields.some((f) => f.type === 'ref' && f.to === projects),
  };
}

/** The place an add-on is named for, by the words of its name (`money-core`), or `null`. */
const placeOf = (pack: string | undefined): string | null => {
  const words = (pack ?? '').toLowerCase().split(/[^a-z0-9]+/u);
  return PLACES.find((p) => words.includes(p)) ?? null;
};

/**
 * WHETHER A LIST IS MONEY'S, as the sidebar puts it under Money: an add-on named for Money (`money-core`), or a list that
 * holds money and that no other place claims, the add-on named for another place (a shop's orders are the Shop's), the
 * projects, a list of theirs, or the people.
 */
export function moneyList(list: string, r: Pick<SetRecord, 'facts' | 'pack'>): boolean {
  const f = r.facts(list);
  const place = placeOf(f?.pack ?? r.pack(list));
  if (place !== null) return place === 'money';
  if (f === null) return false;
  return f.money && !f.projects && !f.ofProjects && !f.folk;
}

/** The figures a widget adds up, by name. */
const figuresOf = (b: SetBlock): string[] => {
  const named = (b.metrics ?? []).map((m) => m.id);
  const cells = (b.cells ?? []).flatMap((c) => (typeof c.metric === 'string' ? [c.metric] : []));
  return [...named, ...cells];
};

/** Whether every figure a widget draws is money, as the record declares each. */
const allMoney = (metrics: readonly string[], r: Pick<SetRecord, 'format'>): boolean =>
  metrics.length > 0 && metrics.every((m) => r.format(m)?.startsWith('money') === true);

/**
 * The part of the set that already draws a widget, `'money'` for one that is Money's to show, or `null` for one the set
 * leaves where it is: drawn under the set as he laid it out.
 */
export function setPartOf(b: SetBlock, r: SetRecord): SetPart | null {
  const kind = str(b.kind) ?? '';
  const source = str(b.source);
  if (kind === 'queue' && source === 'governance.open') return 'needs';
  if (kind === 'kpis' && b.for === 'today') return 'numbers';
  if (source !== null && SESSIONS.has(source)) return 'agents';
  /* WHAT FALLS DUE, the money of it with its day: Coming up draws the days ahead, and Needs you's foot the late bills. */
  if (source === 'deadlines') return 'coming';
  const list = listOf(source);
  if (list !== null && ROWS.has(kind)) {
    if (list === r.tasks) return 'day';
    if (r.facts(list)?.projects === true) return 'projects';
  }
  if (list !== null && moneyList(list, r)) return 'money';
  /* A FIGURE OF MONEY, a bar or a split over one, or a stat whose every figure is money: Money says it. */
  const figures = source?.startsWith('metric.') ? [source.slice('metric.'.length)] : figuresOf(b);
  if (allMoney(figures, r)) return 'money';
  if (kind === 'stat' && b.key !== undefined && MONEY_KEYS.has(b.key)) return 'money';
  return null;
}

/** Whether Today leaves a widget out under its set: the set draws it, or it is Money's. */
export const setDraws = (b: SetBlock, r: SetRecord): boolean => setPartOf(b, r) !== null;

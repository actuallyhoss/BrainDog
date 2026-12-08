/**
 * The eight primitives, the sixty-one kinds, and the four intent words.
 *
 * A block set is a SYSTEM, not a catalogue. Every kind draws from the same eight primitives and the
 * same tokens, and no kind introduces a colour, a font or a spacing value (05 §1).
 *
 * The twenty ship as ONE table rather than twenty files, in the shape a pack's `block`
 * declaration takes, so a first-party kind and a kind a pack invented after the bundle shipped
 * travel one code path (22 §3, ADR-056).
 */

/** Closed, versioned, and the real API surface. Eight is reviewable; unbounded kinds are not. */
export const PRIMITIVES = [
  'panel',
  'grid',
  'rows',
  'proportional',
  'inline',
  'list',
  'table',
  'media',
] as const;

export type Primitive = (typeof PRIMITIVES)[number];

/**
 * The class each primitive draws with, and the ONE place the mapping is written.
 *
 * A THEME HAS TO KNOW THESE NAMES and must not import this package to learn them — it has no
 * workspace dependencies, which is what makes it a seam rather than a layer. So the names are
 * EXPORTED here and handed in there, and the one gap that mattered is why: the forced-colours
 * boundary list was hand-written against a mental model of the app, so `.prop`, `.inline` and
 * `.list` were missing — six of the sixteen kinds of the day lost every boundary under Windows High Contrast —
 * while `.card`, `.field` and `.sheet` were in it and are classes nothing emits.
 */
export const PRIMITIVE_CLASSES: Record<Primitive, string> = {
  panel: 'panel',
  grid: 'grid',
  rows: 'rows',
  proportional: 'prop',
  inline: 'inline',
  list: 'list',
  table: 'table',
  media: 'media',
};

/** An integer a pack's manifest compares against. The record refuses an install when its own is lower. */
export const PRIMITIVES_VERSION = 1;

/**
 * The four words an agent may write, and the only path by which an intent reaches the DOM.
 *
 * The GLYPH IS PART OF THE TOKEN, not a choice at the call site. Under simulated dichromacy the
 * intent hues collapse — measured, 13 §2.3 — so a component cannot render `warn` without its glyph,
 * because there is no API that lets it.
 *
 * Each glyph carries U+FE0E, the text presentation selector. Without it ⚠ and ✓ resolve to COLOUR
 * EMOJI on most platforms — which paints an intent in a colour no theme chose and no validator
 * measured, and quietly breaks the rule that no component writes a colour (22 §7 gate 3).
 */
export const TONES = {
  good: { role: 'earn', glyph: '✓︎', label: 'good' },
  warn: { role: 'warn', glyph: '⚠︎', label: 'watch this' },
  bad: { role: 'danger', glyph: '⊘︎', label: 'wrong' },
  // `info` names a role of its own rather than borrowing `accent`, because in the house theme the
  // accent IS the mark and the mark is red — see the seed in `@braindog/theme`.
  info: { role: 'info', glyph: 'ⓘ︎', label: 'note' },
} as const;

export type Tone = keyof typeof TONES;

/** An author who reaches for a colour role gets the intent, not a refusal (05 §7.4). */
export const TONE_ALIAS: Record<string, Tone> = {
  earn: 'good',
  danger: 'bad',
  accent: 'info',
  risk: 'warn',
};

/** `hole` is a tone, on `bar` only: the row that is a task, not a value (05 §7.5). */
export const BAR_HOLE = 'hole';

/**
 * The tones a `section` heading's well may take, its row's fourth cell: `thing | 4 | fold | danger`.
 *
 * ROLES AND NOT INTENTS, because the well is a wash behind a glyph and not a claim about a row: `danger` is what
 * needs the person, `action` what they can do next, `earn` what came in. Both drawers write the word as `data-tone`
 * on the well and the host's stylesheet reads it there, so nothing here names a colour. Any other word draws the
 * well as it always was.
 */
export const SECTION_TONES = ['danger', 'action', 'earn'] as const;
export type SectionTone = (typeof SECTION_TONES)[number];
export const sectionTone = (word: string | undefined): SectionTone | undefined =>
  (SECTION_TONES as readonly string[]).includes(word ?? '') ? (word as SectionTone) : undefined;

/** The head of the position column in a `sparkline`'s fold, where each drawn line's points are a column. */
export const SPARKLINE_POINT = 'Point';

export type KindSpec = {
  primitive: Primitive;
  /** How many cells a row takes, before the optional trailing tone word. */
  cells: number;
  /**
   * How many of those cells, counted from the end, a row may leave off. A tone word is read from
   * the first cell past the required ones, so a `stat` row of three cells and a tone keeps its tone
   * while a fourth cell, the trend, is still room the row has.
   */
  optional?: number;
  /**
   * The words a fence may put after the kind, before the heading: ` ```stat lead | Cash ` is the
   * `lead` form of `stat`. Any other word degrades, naming the forms there are.
   */
  forms?: readonly string[];
  /** Whether a trailing tone word is read as the row's tone. */
  tone: boolean;
  /** A row cap. Over it, the block degrades under DIALECT_ARITY — there is no DIALECT_ROWS. */
  rows?: number;
  /** Rows are taken verbatim: never split on `|`, never trimmed. */
  verbatim?: boolean;
  /**
   * The body is prose, so a line is never split into cells and can never overflow an arity.
   * `note` is the ONLY drawn kind in the `measure` class, because it is the only one that may
   * contain a paragraph (13 §4.1).
   */
  prose?: boolean;
  /** The first row fixes the column count. */
  header?: boolean;
  /** Rows carry a leading `[ ]` or `[x]`. */
  checkbox?: boolean;
  /** The list is a sequence, so its markers are numbers. */
  ordered?: boolean;
  /** A row whose tone cell is `hole` sits last, outside the scale, and is the only row that is a button. */
  hole?: boolean;
  /** Indentation is structural, two spaces per level. */
  indented?: boolean;
  /** Bound to a register rather than to authored rows, so it cannot appear in a write-up. */
  pageOnly?: boolean;
  /**
   * The narrowest `span` this kind stays legible at, out of the page's twelve columns.
   *
   * NOT a taste value and not a per-page decision — it is 13 §4.1's three width classes made
   * enforceable. Width is a property of the KIND: `measure` for prose, `room` for anything with its
   * own internal columns, `content` for a short drawn thing. A `table` at span 3 is eight columns in
   * a quarter of a page, which is not a narrow table — it is an unreadable one, and the person who
   * dragged it there gets no signal that they broke it.
   *
   * So the size control REFUSES below this rather than clamping silently. 21 §11: caps are counters,
   * not discoveries, and a closed list's control cannot express a non-member.
   */
  minSpan: number;
  /**
   * What this kind is FOR, in the picker's own grouping.
   *
   * 21 §3.3 groups the picker by purpose rather than by primitive, and the difference matters: a
   * person adding a block knows they want to show a list, and does not know or care that `todo`,
   * `steps` and `timeline` share the `list` primitive while `chips` does not. The primitive is how
   * the renderer thinks; the purpose is how the author does.
   */
  purpose: 'say' | 'figure' | 'list' | 'plan' | 'media';
};

/**
 * Thirty-nine, counted. `diagram` is post-v1 and arrives as a
 * pack, which is the whole reason the primitive layer exists (05 §2).
 *
 * THE THIRTY-FOURTH, `inputs`, AND FIVE FORMS CAME TOGETHER, for one reason: a person building a desk of their own
 * needed a card that names its next step, a path, a decision drawn
 * as what its options are, a budget as ranges, an opening sentence and a few numbers to type into, and the kernel
 * answered every one of them while this table could draw none: a fence of `steps path` degraded as
 * `"steps" takes no word after it`, and a `next` column as a column this build did not know (measured). Each form is
 * a word on a kind that already existed, so a drawer that does not know the word yet still draws the kind; only
 * `inputs` is new, because nothing here took typed input from a page except `capture`'s one line.
 *
 * The table is written `as const satisfies` so the KEYS derive the `Kind` union and every entry is
 * shape-checked — and then re-exported as `Record<Kind, KindSpec>`, because `as const` alone narrows
 * each entry to its own literal type and `KINDS[kind].ordered` stops compiling for the kinds that do
 * not set it.
 *
 * THIS TABLE IS THE RENDERER'S REGISTRY OF KINDS, and a new kind is one row here, one line apiece in the kernel's
 * registry (`packages/kernel/src/kinds/index.ts`) and the app's (`apps/web/src/lib/page/kinds/index.ts`), and a
 * module beside each of those two. The sentences that count the kinds, here and in the documents, are brought up to
 * date by the integrator, so a row is added without touching one.
 */
const TABLE = {
  /* Prose and emphasis */
  /* The `lead` form is the page's opening sentence, said from its figures. It draws as a note and carries the form on
     its figure, so the host sets it as the screen's one sentence; the plural and nought rules are the writer's
     (`apps/web`'s `noteOf`), because only the host knows which words in the body are figures. */
  note: { primitive: 'panel', cells: 0, forms: ['lead'], tone: true, prose: true, minSpan: 4, purpose: 'say' },
  quote: { primitive: 'panel', cells: 2, tone: false, rows: 1, minSpan: 4, purpose: 'say' },

  /* Figures */
  /* A stat row is `label | figure | note | trend`, the trend a run of numbers and optional. The
     `lead` form draws the first figure as the screen's one hero figure. */
  stat: { primitive: 'grid', cells: 4, optional: 1, forms: ['lead'], tone: true, rows: 6, minSpan: 4, purpose: 'figure' },
  bar: { primitive: 'proportional', cells: 3, tone: true, hole: true, minSpan: 4, purpose: 'figure' },
  gauge: { primitive: 'proportional', cells: 3, tone: true, rows: 1, minSpan: 4, purpose: 'figure' },
  chips: { primitive: 'inline', cells: 3, tone: true, minSpan: 3, purpose: 'figure' },
  /* `label | 18 20 19 24 | figure`: a small line and the figure it ends at (`src/cards.ts`'s `trendOf`). */
  sparkline: { primitive: 'proportional', cells: 3, tone: true, minSpan: 3, purpose: 'figure' },
  /* `label | value | note | colour`: one track cut into parts, with a legend, and a `hole` row after it as
     `bar` has (`src/split.ts`). The colour is optional: a slot's name or a stored hue (`splitSlot`). */
  split: { primitive: 'proportional', cells: 4, optional: 1, forms: ['donut'], tone: true, hole: true, minSpan: 4, purpose: 'figure' },
  /* `label | ±amount | note`: from the first row to the last, the rows between moving it
     (`src/bridge.ts`). */
  bridge: { primitive: 'proportional', cells: 3, tone: false, minSpan: 4, purpose: 'figure' },
  /* A header row `Month | in: Money in | out: Money out | state`, then a row a bucket: bars in above a
     zero rule and out below it, and the `net` form's line of what was left (`src/series.ts`). */
  series: { primitive: 'proportional', cells: 0, tone: false, header: true, forms: ['net'], minSpan: 6, purpose: 'figure' },
  /* A header row `Day | Revenue | was: Previous 30 days`, then a row a point: a measure over time as a line, the
     period before as a quiet dashed one, and the lead figure with its change (`src/lines.ts`). */
  lines: { primitive: 'proportional', cells: 0, tone: false, header: true, minSpan: 4, purpose: 'figure' },
  /* `label | value | target | note`: one track a row filled toward its target, and the `budget` form, where the target
     is a limit and spending past it is marked (`src/progress.ts`). */
  /* The `range` form reads the same four cells as `label | spent | low | high`: each row a band from its low to its
     high on one scale for the block, what was spent marked on it, and a total line the drawer adds up itself
     (`rangePlan`), so a total can never disagree with the rows above it. */
  progress: { primitive: 'proportional', cells: 4, optional: 1, forms: ['budget', 'range'], tone: true, minSpan: 4, purpose: 'figure' },
  /* `opening | day | label | balance`, then `past`, `step`, `horizon` and `knobs` rows: a cash walk as a
     line, with knobs where the host asks for them (`src/forecast.ts`). Page-only, because its rows are
     a walk the record computed. */
  forecast: { primitive: 'proportional', cells: 4, tone: false, pageOnly: true, minSpan: 8, purpose: 'figure' },
  /* `label | value | target`: one row is progress toward the target, and two to five rows are the parts of a whole,
     the third cell then a note (`src/ring.ts`). A 64px dial with the figure in its centre, so it sits beside a stat
     in a third of a page. FIVE AND NO MORE, because a sixth arc is a sliver nobody can find by its step: the four
     neutral steps already make a fifth part share the last, and past that the ring is a pie chart pretending to be
     a gauge. A sixth row degrades as an arity, as a seventh `stat` does. `optional` lets a proportion written as
     `3/5` or `60%` leave the target off and still take a tone word. */
  ring: { primitive: 'proportional', cells: 3, optional: 1, tone: true, rows: 5, minSpan: 3, purpose: 'figure' },

  /* Rows — `spec` is the workhorse: 194 of 7,138 rendered lines in the predecessor's census, and
     no writing guide said so (05 §7.4). */
  spec: { primitive: 'rows', cells: 3, tone: false, minSpan: 4, purpose: 'list' },
  params: { primitive: 'rows', cells: 3, tone: false, minSpan: 4, purpose: 'list' },

  /* Work */
  /* A todo row is `title | detail | fact | fact`, the two facts optional and drawn as ONE quiet line under the
     title, joined by a dot (`src/html.ts`, `svelte/p/List.svelte`).

     TWO FACTS AND NOT ONE, because what was lost was two. Work's Waiting on you said when each task fell due and
     who changed it last at 1.5.0, and on a `todo` of two cells both went, since a four-cell row written into a
     page degraded whole as DIALECT_ARITY (measured). A third cell alone would have made that page
     choose again, or join the two upstream into one string, and a joined string cannot be formatted per field:
     the due day is a date and the change is an actor and an age, and `display()` knows each only by its field.

     AND NO MORE THAN TWO, because one line under a title holds two short facts and a third is a table. A row
     of five cells still degrades. `optional` changes nothing a reader sees on a kind with no tone word, and it is
     written so the declaration says what the row means: the last two cells may be left off, and a two-cell
     todo, or one whose last two cells are blank as a page's projection pads them, draws exactly as it did. */
  todo: { primitive: 'list', cells: 4, optional: 2, tone: false, checkbox: true, minSpan: 3, purpose: 'plan' },
  /* The `path` form reads the third cell as a mark, `done`, `next` or nothing, and a last row of two cells,
     `more | N`, as how many open steps the short view left out (`src/path.ts`). */
  steps: { primitive: 'list', cells: 3, forms: ['path'], tone: false, ordered: true, minSpan: 4, purpose: 'plan' },
  /* `day | title | amount`, and since the money pages up to three more, each optional: two parts of the quiet line under
     the title ("Outing · Credit card") and the row's chip, a glyph and a category colour (`src/timeline.ts`). A row of
     three cells draws as it always did. */
  timeline: { primitive: 'list', cells: 6, optional: 3, tone: true, minSpan: 4, purpose: 'plan' },
  /* A board row is `state | title | fact | fact`, the second fact optional: the two are ONE quiet line under the
     card's title, joined by a dot, as a `todo`'s two are (`src/html.ts`, `svelte/p/Grid.svelte`). Work's board says
     the day a card is due and who holds it, and a row of three cells, or one whose fourth is blank, draws exactly
     as it did. */
  board: { primitive: 'grid', cells: 4, optional: 1, tone: false, minSpan: 6, purpose: 'plan' },
  /* `day | value`: twelve weeks by weekday ending on this one, each day washed by how busy it was (`src/heat.ts`,
     over `src/days.ts`'s grid). On `grid`, because a day is a cell to read and point at and not a magnitude along a
     track, and a drawer that does not know the kind yet falls back to the grid's label and figure, which reads as the
     day and its count. The value may be left off, and a row with none is one of something, as a register's row on a
     day is. No tone: the wash is the reading, and a tone on one day would be a fifth colour in a scale of four. */
  /* The `who` form is `day | who`: a line a person across the same twelve weeks, a dot in each week they were in
     touch (`heatPeoplePlan`), because the grid of days said when anybody was in touch and never who. It was `people`,
     and that is the name of the first-party list People, so ` ```heat people ` read as a heat of that list. */
  heat: { primitive: 'grid', cells: 2, optional: 1, forms: ['who'], tone: false, minSpan: 4, purpose: 'figure' },
  /* `title | by | effort`: a task as a bar ending on its due day, as long as its effort in days, and a task
     with no effort as a dated stem (`src/roadmap.ts`). On `list`, because the README has called a roadmap
     a list with dates since the primitive table was written, and because a drawer that does not know the
     kind yet falls back to the list's title, detail and state, which reads as the task, its day and its
     effort. On `proportional` it would have fallen back to a bar scaled off the date cell, and
     `magnitudeOfCell` reads `2026-09-10` and `2026-10-05` both as 2026 (measured), so every task would
     have drawn one identical full-length bar.
     `optional` lets a date leave the effort off and still take a tone word. Six columns wide, as `board`
     and `series` are, because a time axis narrower than half a page puts a month in a few pixels. */
  roadmap: { primitive: 'list', cells: 3, optional: 1, tone: true, minSpan: 6, purpose: 'plan' },

  /* Technical */
  code: { primitive: 'media', cells: 0, tone: false, verbatim: true, minSpan: 4, purpose: 'media' },
  tree: { primitive: 'media', cells: 0, tone: false, verbatim: true, indented: true, minSpan: 4, purpose: 'media' },
  comparison: { primitive: 'table', cells: 0, tone: false, header: true, minSpan: 6, purpose: 'list' },

  /* Register-bound */
  table: { primitive: 'table', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'list' },

  /* Page-bound, on existing primitives so `PRIMITIVES_VERSION` does not move. A `cards` fence's
     first row names what each column is on a card (`src/cards.ts`); a `section` has one row,
     `glyph | count | fold`. Both reach a fence only from a page's own evaluator (`parse`'s `page`). */
  /* The `lead` form marks the first card for the host to draw two tracks wide, as `stat lead` marks its first figure:
     told, never inferred from the width (05 §4). */
  cards: { primitive: 'grid', cells: 0, forms: ['lead'], tone: true, header: true, pageOnly: true, minSpan: 4, purpose: 'list' },
  /* A section's fourth cell is its well's tone, one of `SECTION_TONES`, and may be left off. */
  section: { primitive: 'panel', cells: 4, optional: 1, tone: false, rows: 1, pageOnly: true, minSpan: 12, purpose: 'say' },

  /* The agent path's two more, on existing primitives for the same reason. A `feed` row is
     `by | who | count | what | when`, plus a `seen` row where the reader last looked (`src/feed.ts`);
     it is page-only, because its rows are the record's activity. A sixth cell is the words of a line's fold
     ("and 39 more"), and a `day | Today` row is a heading (`src/feed.ts`). A `diff` is verbatim rows marked
     `- `, `+ ` or two spaces (`src/diff.ts`), so a write-up can carry one too. */
  feed: { primitive: 'list', cells: 6, optional: 1, tone: true, pageOnly: true, minSpan: 4, purpose: 'list' },
  diff: { primitive: 'media', cells: 0, tone: false, verbatim: true, minSpan: 4, purpose: 'media' },
  /* What each agent did, one group per agent (`src/agents.ts`): `who | count | what | when`. Page-only, as `feed` is. */
  agents: { primitive: 'list', cells: 4, tone: true, pageOnly: true, minSpan: 4, purpose: 'list' },
  /* What is waiting on a person, a question and its ways to answer (`src/queue.ts`). Two kinds of row,
     `q | id | who | when | question | why | cost` and `opt | id | key | label | because | recommended`, as
     `feed` marks one of its rows `seen`. The seventh cell is the band the record put the question in, which
     is also the order the rows arrive in. Page-only, because the questions are the record's own. */
  /* An option row's seventh cell is what the option IS (`swatch:`, `figure:` or `file:`), and the `tiles` form draws a
     tile per question led by its recommended option's visual, the ways to answer folded under it. */
  /* The `lead` form draws its first question whole, the one a person answers next: its recommendation, its why and
     its `does` lines (what accepting it changes), the rest of the questions as cards under it. */
  queue: { primitive: 'list', cells: 7, forms: ['tiles', 'lead'], tone: true, pageOnly: true, minSpan: 6, purpose: 'list' },
  /* The one-line add (`src/capture.ts`): `into | register | label | where` once, then `set | field | value` for each
     equality a new row inherits. On the panel, because it is one bounded field and not rows of anything. Page-only,
     because what it writes into is the record's, and a write-up has no host to write with. */
  capture: { primitive: 'panel', cells: 4, tone: false, pageOnly: true, minSpan: 4, purpose: 'list' },
  /* A few fields of one row to type into (`src/inputs.ts`): `field | label | type | value`, a row a field. On `rows`,
     because where the host cannot write it IS a spec of the values, drawn with the spec's own classes, so the mirror
     and the digest read the figures a verdict under it is about. Page-only, because the row is the record's. */
  inputs: { primitive: 'rows', cells: 4, tone: false, pageOnly: true, minSpan: 4, purpose: 'figure' },
  /* `title | day`, and a tone: every month from the first row's to the last row's as a grid of weeks, each day naming
     its first rows and counting the rest, then an agenda of the days that hold anything (`src/calendar.ts`). On `list`,
     because a drawer that does not know the kind yet falls back to a dated list, as `roadmap` does. */
  calendar: { primitive: 'list', cells: 2, tone: true, minSpan: 6, purpose: 'plan' },
  /* `title | start | end`, and a tone: one row a lane, its span placed between the two ends of a window of time, with
     a line where now falls (`src/lanes.ts`). The first row may be the window itself, `window | from | to | now`, which
     is why a row has room for four cells; with none, the window is the rows' own first start to last end. An end left
     off is a span still going. On `list`, for `calendar`'s reason: a drawer that does not know the kind yet falls back
     to a dated list of title, start and end. `optional` lets a row leave its end off and still take a tone word. */
  lanes: { primitive: 'list', cells: 4, optional: 2, tone: true, minSpan: 6, purpose: 'plan' },
  /* `title | url | note | icon`: an https address, a mailto or a path of this BrainDog, the host under the title and
     nothing fetched, and a glyph's name drawn in a well before the title (`src/links.ts`). */
  link: { primitive: 'list', cells: 4, optional: 2, tone: false, minSpan: 3, purpose: 'list' },
  /* `caption | file`: a tile a row, the picture where the host serves it and the file's name where it is not one
     (`src/gallery.ts`). */
  gallery: { primitive: 'grid', cells: 2, tone: false, minSpan: 4, purpose: 'media' },
  /* `url | title | aspect`, one authored row from `EMBED_PROVIDERS`, a facade until a reader presses Load
     (`src/embed.ts`). On the panel for `capture`'s reason: one bounded thing, not rows of anything. */
  embed: { primitive: 'panel', cells: 3, optional: 2, tone: false, rows: 1, pageOnly: true, minSpan: 6, purpose: 'media' },
  /* A form a page declares that writes a new row of a list (the kernel's `kinds/form.ts`): a field a row, each
     its question and its box, then the button. On `rows`, for `inputs`'s reason: where the host cannot write, it is a
     spec of what the form asks. Page-only, because what it writes into is the record's. */
  form: { primitive: 'rows', cells: 0, tone: false, pageOnly: true, minSpan: 4, purpose: 'list' },
  /* A project's key numbers, or the few that lead Today (the kernel's `sources/kpis.ts`, drawn by `svelte/Kpis.svelte`
     from `src/kpis.ts`): each its figure, its chart and why it is there. Page-only, because the numbers are the record's;
     on `grid`, so a drawer that does not know the kind yet draws them as tiles. */
  kpis: { primitive: 'grid', cells: 0, tone: false, pageOnly: true, minSpan: 4, purpose: 'figure' },
  /* A small component somebody wrote, for a visual no kind fits (Draw; `src/drawn.ts`): its code is the
     block's `code:` and the host draws it in a sandboxed frame, handed the block's rows and the theme. Page-only, because
     only a host with the frame can draw it; on the panel for `embed`'s reason, one bounded thing. */
  drawn: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 4, purpose: 'media' },
  /* Parts of a project's own shape on the page about its row (the kernel's `kinds/project.ts`): its hero,
     path, money, work, people, what it runs on or its agents, `parts:` saying which, side by side.
     Page-only, because what a part draws is read for the row the page is about; on the panel for `embed`'s reason. */
  project: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 4, purpose: 'figure' },
  /* THE KINDS A RECAP, A PLAN OR A REPORT IS WRITTEN IN (the kernel's `kinds/recap.ts`, drawn from `src/recap.ts` by
     `svelte/Recap.svelte`): what an agent sends through the one checked write, each its own data and no rows. Page-only,
     because each is written into a page; on the panel, so a drawer that does not know one yet draws one bounded thing.
     The opening lines, the figures with their source, the short list, the asks it names, an area that shipped with its
     proof, a pair of pictures, a group of them, the next steps by who acts, key dates to scale, and what was read. */
  lede: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'say' },
  numbers: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'figure' },
  prose: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'say' },
  asks: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'list' },
  shipped: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'say' },
  compare: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'media' },
  shots: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'media' },
  next: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'plan' },
  dates: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'plan' },
  provenance: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'say' },
  /* THE KINDS ONLY A PLAN IS WRITTEN IN (the kernel's `kinds/plan.ts`, drawn from `src/plan.ts` in the recap's frame):
     page-only and on the panel for the same reasons. The numbered decisions he answers in place, the stages on a road
     to scale with what each passes on, what it costs as ranges, how it could fail, what is left out, what is still
     open, and what carried over from the plan before. */
  decisions: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'list' },
  stages: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'plan' },
  costs: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'figure' },
  risks: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'say' },
  leftout: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'say' },
  unknowns: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'list' },
  carried: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 6, purpose: 'say' },
  /* A PROJECT'S MONTH, OR EVERY PROJECT'S, as the record works it out: the whole width, read and never written. */
  month: { primitive: 'panel', cells: 0, tone: false, pageOnly: true, minSpan: 12, purpose: 'plan' },
} as const satisfies Record<string, KindSpec>;

export type Kind = keyof typeof TABLE;

/** The key numbers' kind, drawn from the record's own answer and not from rows, by name for a host that branches on it. */
export const KPIS_KIND: Kind = 'kpis';

export const KINDS: Record<Kind, KindSpec> = TABLE;

export const isKind = (s: string): s is Kind => Object.hasOwn(TABLE, s);

/** The two render-time degradations. Neither is a refusal: a document is never refused for its dialect. */
export type DegradeCode = 'DIALECT_ARITY' | 'DIALECT_KIND_UNKNOWN';

/* ── widget sizes ────────────────────────────────────────────────────────────
   A WIDGET IS A BLOCK ON A BOARD (the widgets plan of 29 October, §3): the same declared block, given a frame from five
   and a place in the board's order. Each kind says which frames it draws in and how many of its things (rows, figures,
   cards) each frame shows; anything past that is "N more". The content fits the frame, never the other way round, so a
   board never shifts when its rows land.

   MIRRORED IN THE KERNEL (`packages/kernel/src/kinds/sizes.ts`), which refuses a size a kind cannot take and caps a
   read to what the size shows, and held to this table by `packages/kernel/test/widget-sizes.test.ts`. */

/** The five frames, smallest first. In board cells (laptop four columns, phone two): 1x1, 2x1, 1x2, 2x2, 4x1. */
export const WIDGET_SIZES = ['small', 'wide', 'tall', 'large', 'full'] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];

/** Each size's cells across and down, on the laptop's four columns and the phone's two (a full is a wide there). */
export const SIZE_CELLS: Readonly<Record<WidgetSize, { w: number; h: number; phone: { w: number; h: number } }>> = {
  small: { w: 1, h: 1, phone: { w: 1, h: 1 } },
  wide: { w: 2, h: 1, phone: { w: 2, h: 1 } },
  tall: { w: 1, h: 2, phone: { w: 1, h: 2 } },
  large: { w: 2, h: 2, phone: { w: 2, h: 2 } },
  full: { w: 4, h: 1, phone: { w: 2, h: 1 } },
};

/** What a size is called on the screen. */
export const SIZE_WORDS: Readonly<Record<WidgetSize, string>> = { small: 'Small', wide: 'Wide', tall: 'Tall', large: 'Large', full: 'Full' };

/**
 * What a kind draws in each size it takes: how many of its things show. A size left out is one the kind cannot take.
 * `cap` says the read may be cut to that many (and one more, to know there are more), which is true only of a kind
 * whose rows are drawn as read: a queue reads its questions whole to put the money first, and the projects' cards read
 * the whole list to choose the ones in play, so neither is cut.
 */
export type KindSizes = { shows: Partial<Record<WidgetSize, number>>; cap?: true };

const LIST: KindSizes = { shows: { small: 1, wide: 2, tall: 4, large: 5, full: 2 }, cap: true };
const FIGURE: KindSizes = { shows: { small: 1, wide: 2, tall: 4, large: 5, full: 6 } };
const CHART: KindSizes = { shows: { wide: 1, large: 1, full: 1 } };

export const KIND_SIZES: Readonly<Partial<Record<Kind, KindSizes>>> = {
  note: { shows: { small: 1, wide: 1, tall: 1, large: 1, full: 1 } },
  stat: { shows: { small: 1, wide: 3, tall: 3, large: 3, full: 5 } },
  kpis: { shows: { small: 1, wide: 2, tall: 3, large: 4, full: 4 } },
  ring: FIGURE,
  progress: FIGURE,
  gauge: FIGURE,
  bar: FIGURE,
  split: FIGURE,
  sparkline: CHART,
  series: CHART,
  lines: CHART,
  forecast: CHART,
  todo: LIST,
  timeline: LIST,
  table: LIST,
  spec: LIST,
  steps: LIST,
  link: LIST,
  queue: { shows: { small: 1, wide: 1, tall: 2, large: 2, full: 1 } },
  cards: { shows: { wide: 2, tall: 5, large: 4, full: 4 } },
  calendar: { shows: { small: 1, wide: 7, large: 31, full: 84 } },
  heat: { shows: { small: 1, wide: 7, large: 31, full: 84 } },
  feed: { shows: { wide: 2, tall: 4, large: 5, full: 2 } },
  agents: { shows: { wide: 2, tall: 4, large: 5, full: 2 } },
  drawn: { shows: { small: 1, wide: 1, tall: 1, large: 1, full: 1 } },
  gallery: { shows: { wide: 2, large: 4, full: 4 } },
  lanes: { shows: { wide: 2, large: 5, full: 3 } },
  board: { shows: { large: 5, full: 2 } },
  roadmap: { shows: { large: 5, full: 2 } },
};

/** A kind with no row of its own draws as a page block does, in a wide, large or full frame. */
const ANY: KindSizes = { shows: { wide: 2, large: 5, full: 2 } };

/** The sizes a kind takes, smallest first. */
export const sizesOf = (kind: string): WidgetSize[] => {
  const row = (Object.hasOwn(KIND_SIZES, kind) ? KIND_SIZES[kind as Kind] : undefined) ?? ANY;
  return WIDGET_SIZES.filter((s) => row.shows[s] !== undefined);
};

/** Whether `s` is one of the five sizes. */
export const isWidgetSize = (s: unknown): s is WidgetSize => typeof s === 'string' && (WIDGET_SIZES as readonly string[]).includes(s);

/** How many things a kind shows at a size, or `null` where it cannot take it. */
export const sizeShows = (kind: string, size: WidgetSize): number | null => {
  const row = (Object.hasOwn(KIND_SIZES, kind) ? KIND_SIZES[kind as Kind] : undefined) ?? ANY;
  return row.shows[size] ?? null;
};

/** The size a kind takes nearest to `want`: the same, else the next larger it takes, else the largest. */
export const nearestSize = (kind: string, want: WidgetSize): WidgetSize => {
  const can = sizesOf(kind);
  if (can.includes(want)) return want;
  const at = WIDGET_SIZES.indexOf(want);
  return can.find((s) => WIDGET_SIZES.indexOf(s) > at) ?? can[can.length - 1] ?? 'wide';
};

/** The size a kind is given when its block says none: the first of wide, large, full it takes. */
export const defaultSize = (kind: string): WidgetSize => nearestSize(kind, 'wide');

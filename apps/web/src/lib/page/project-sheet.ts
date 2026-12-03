/**
 * ONE PROJECT'S PAGE AS ONE SHEET (the rewrite of 2 Dec): the hero across the top, then two columns. On the left where
 * it stands, its numbers, its tasks by whose move and what agents did; on the right what needs you here, its money, its
 * people and partners, what was decided, and its files and feeds. On a phone one column, what needs you first
 * (`ProjectSheet.svelte`).
 *
 * THE PAGE'S PROJECT BLOCKS ARE DRAWN AS ONE (`sheeted`, in `project-parts.ts`): the template declares three rows of
 * parts, and the sheet lays every part itself, so the first block draws it and the others stand empty.
 *
 * EVERY LINE HERE IS READ OFF THE RECORD, never made up: the status is the one written in its note under a status heading
 * ("Where it stands", "Live now", "Latest"; else its model line, else its next step) with who wrote it and how old it
 * is; the health word is the one its row on Projects says (`healthOf`); its feeds are where its key numbers say they come
 * from.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it (`project-sheet.test.ts`).
 */

import { ago, daysBetween } from '../home/projects-board.ts';
import { MOVED_WORDS, causeOf, idless, type HealthIn } from '../home/projects-rows.ts';
import { whereFrom } from '../kpis/where-from.ts';
import { cadenceOf, measureStale, type FeedMeasure } from './feed-age.ts';
import type { FactDecided, FactRecurring, FactRun, FactService, FactTask, FactsIn, KpiAt, Numbers, SessionLine } from './project-facts.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const day10 = (v: string): string | null => (/^\d{4}-\d{2}-\d{2}/u.test(v) ? v.slice(0, 10) : null);
const plural = (n: number, one: string, many: string): string => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/** "1 Dec", with the year where it is not this one. */
export function daySaid(day: string, today: string): string {
  const d = Number(day.slice(8, 10));
  const m = MONTHS[Number(day.slice(5, 7)) - 1] ?? '';
  return `${d} ${m}${day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`}`;
}

/** A line cut at a word under `most`, its first sentence where that is short enough. */
function cut(s: string, most: number): string {
  const t = s.replace(/\s+/gu, ' ').trim();
  if (t.length <= most) return t;
  const head = t.slice(0, most);
  const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '));
  if (stop >= most / 2) return head.slice(0, stop + 1);
  return `${head.slice(0, Math.max(head.lastIndexOf(' '), most / 2)).replace(/[\s,;:–-]+$/u, '')}…`;
}

/* ── the hero ─────────────────────────────────────────────────────────── */

/** How long what it is may run under the name before it is cut at its first clause. */
const SUB_MOST = 64;

/** The line under the name: what it is, in its first sentence (its first clause where that runs long), and its lane. */
export function subOf(about: string, lane: string): string {
  let first = (/^(.+?[.!?])(?:\s|$)/u.exec(about.trim())?.[1] ?? about.trim()).replace(/[.]$/u, '');
  if (first.length > SUB_MOST) {
    const clause = /^(.{20,}?)[,;:(–]\s/u.exec(first)?.[1];
    first = clause && clause.length <= SUB_MOST ? clause.trim() : cut(first, SUB_MOST);
  }
  return [first, lane].filter((x) => x !== '').join(' · ');
}

/**
 * WHERE ITS WORK OPENS: the work list narrowed to it by its number, `?f=project:is:3`, which the list reads back as that
 * row whatever it is called. By its name, a name holding a comma could be no chip, and All, N more and + opened every task.
 */
export const workHrefOf = (work: string, field: string, seq: number): string => `/r/${work}?f=${field}:is:${seq}`;

/* ── what needs you here ─────────────────────────────────────────────── */

/** The project a page is about: its list, its number and its spoken id (`things#3`). */
export type ProjectAt = { register: string; seq: number; spoken: string };

/** The name a project's page keeps its own read of its work under for the tab (`kept.ts`), by its project. */
export const PROJECT_WORK_KEPT = 'project-whose-move';

/** The most of its tasks one question to the queue names. */
const ABOUT_MOST = 100;

/**
 * THE QUESTIONS ITS PAGE ASKS THE QUEUE FOR, as `where:` sentences the record narrows before its cut of twenty: those about
 * the project or one of its tasks, and those its runs open now asked (`who`, the run that filed it).
 */
export function questionsWhere(at: ProjectAt, tasks: string, open: readonly number[], runs: readonly string[]): string[] {
  const about = [at.spoken, ...open.slice(0, ABOUT_MOST).map((n) => `${tasks}#${n}`)];
  return [`about is ${about.join(' or ')}`, ...(runs.length > 0 ? [`who is ${runs.join(' or ')}`] : [])];
}

/**
 * WHAT NEEDS YOU HERE: Work's asks tied to it through a task or a run, and the questions whose subject is the project
 * itself, which Work ties to no project (review of 3 Dec), each said under its name as the rest are.
 */
export function needsHere<N extends { key: string; project: number | null; item: { project: number | null } }>(
  needs: readonly N[],
  questions: readonly { id: string; about?: string | null | undefined }[],
  at: Pick<ProjectAt, 'seq' | 'spoken'>,
): N[] {
  const about = new Set(questions.filter((q) => typeof q.about === 'string' && q.about.trim() === at.spoken).map((q) => `q:${q.id}`));
  return needs.flatMap((n) => (n.project === at.seq ? [n] : about.has(n.key) ? [{ ...n, project: at.seq, item: { ...n.item, project: at.seq } }] : []));
}

/** Where it lives: its first domain, its first folder, and how many repos. */
export function placesOf(fields: Readonly<Record<string, unknown>>): { domain: string | null; folder: string | null; repos: number } {
  const list = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map(text).filter((x) => x !== ''))] : text(v) === '' ? [] : [text(v)]);
  return { domain: list(fields.domains)[0] ?? null, folder: list(fields.folders)[0] ?? null, repos: list(fields.repos).length };
}

/** One place its numbers come from: the site or script, how often it reports, when it last did, and whether it went quiet. */
/** A feed: `source` its id (the script, else the site), `label` what a person knows it by. */
export type Feed = { source: string; label: string; every: string | null; at: string; quiet: boolean };

const EVERY_SAID: Readonly<Record<string, string>> = { '1h': 'hourly', '1d': 'daily', '1w': 'weekly', '1m': 'monthly' };
/** The days between readings a declared cadence means, as its number cells read it (`project-facts.ts`). */
const EVERY_DAYS: Readonly<Record<string, number>> = { '1h': 1, '1d': 1, '1w': 7, '1m': 31 };

/**
 * ITS FEEDS, BY WHERE ITS KEY NUMBERS SAY THEY COME FROM (`whereFrom`): the site a number is read from or the script that
 * sends it, the most recently heard first. A number typed in, or from nowhere it names, is no feed.
 *
 * A FEED IS QUIET BY ITS OWN CADENCE, the rule its number cells read (`measureStale`): once every number it sends is past
 * twice how often it arrives. Two days flat called a weekly feed quiet most of every week while its cells said fine.
 *
 * NAMED AS ITS NUMBERS NAME WHERE THEY COME FROM (review of 3 Dec): the site it reads, as each number's tile says it,
 * else the number it sends; a script's id ("kite-visits") only where nothing else names it.
 */
export function feedsOf(kpis: readonly { name?: string | undefined; measures?: string | null | undefined; source?: string | null | undefined; every: string | null; latest: KpiAt | null; points: readonly KpiAt[] }[], today: string): Feed[] {
  const by = new Map<string, Feed>();
  const measures = new Map<string, FeedMeasure[]>();
  for (const k of kpis) {
    const where = whereFrom(k);
    const source = where.feed ?? where.site;
    const at = k.latest?.at ?? k.points.at(-1)?.at ?? '';
    if (!source || at === '') continue;
    const was = by.get(source);
    const every = (k.every && EVERY_SAID[k.every]) ?? null;
    if (!was) by.set(source, { source, label: where.site ?? (k.name?.trim() || source), every, at, quiet: false });
    else by.set(source, { ...was, every: was.every ?? every, at: at > was.at ? at : was.at });
    const days = (k.every ? EVERY_DAYS[k.every] : undefined) ?? cadenceOf(k.points.map((p) => p.at));
    measures.set(source, [...(measures.get(source) ?? []), { newest: at, every: days }]);
  }
  return [...by.values()]
    .map((f) => ({ ...f, quiet: (measures.get(f.source) ?? []).every((m) => day10(m.newest) !== null && measureStale(m, today)) }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** When a feed was last heard, as the hero and the files say it: "32 min ago", "yesterday", "3 days ago". */
export function heardSaid(at: string, now: number, today: string): string {
  if (!/T\d{2}:\d{2}/u.test(at)) {
    const day = day10(at);
    if (day === null) return '';
    const n = daysBetween(day, today);
    return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
  }
  return ago(at, now);
}

/** What the hero works its one word out from, as the project's row on Projects does (`healthOf`). */
export function healthInOf(f: { tasks: readonly FactTask[]; today: string; runs: readonly Pick<FactRun, 'at'>[] }, n: Pick<Numbers, 'banner' | 'cells'>, written: unknown, asks: number, fresh: boolean): HealthIn {
  const open = f.tasks.filter((t) => !t.done && t.by !== null);
  const late = open.some((t) => t.by! < f.today);
  const due = open.some((t) => t.by! >= f.today && daysBetween(f.today, t.by!) <= 7);
  /* WHAT WAITS FIRST BY THE ONE ORDER ITS ROW ON PROJECTS READS (`causeOf`). */
  const cause = causeOf({ late, stopped: n.banner !== null, asks, due, renews: false });
  const chip: HealthIn['chip'] =
    cause === 'late'
      ? { tone: 'late', text: 'late' }
      : cause === 'stopped'
        ? { tone: 'warn', text: 'numbers stopped' }
        : cause === 'asks'
          ? { tone: 'plain', text: plural(asks, 'question waits', 'questions wait') }
          : cause === 'due'
            ? { tone: 'plain', text: 'due' }
            : null;
  const cell = n.cells[0];
  const week = f.runs.some((r) => {
    const day = day10(r.at);
    return day !== null && daysBetween(day, f.today) <= 7;
  });
  /* ITS LEAD NUMBER GONE STALE IS ITS FEED DOWN, as its row on Projects says, though the others still arrive. */
  return { health: text(written), chip, number: cell ? { kind: 'kpi', stale: n.banner !== null || cell.stale, sub: cell.sub, tone: cell.tone } : { kind: 'none' }, moving: week, facts: { fresh } };
}

/** How long the sentence after the word may run before what follows the first fact is left off. */
const HEALTH_MOST = 120;

/**
 * THE SENTENCE AFTER THE WORD SAYS WHY IT IS THAT WORD: a feed down names the feed and since when, a question waiting says
 * so, and a number moving says the number; the page's own first fact (`heroFactsOf`) follows where it fits, and stands
 * alone for every other word.
 */
export function healthLineOf(
  word: string,
  headline: string,
  f: { feeds: readonly Feed[]; asks: number; lead: { label: string; figure: string; sub: string } | null; today: string },
): string {
  const quiet = f.feeds.find((x) => x.quiet);
  const day = quiet ? day10(quiet.at) : null;
  const why =
    word === 'Feed down' && quiet && day && !/\bnumbers\b/iu.test(headline)
      ? `${quiet.label} has sent nothing since ${daySaid(day, f.today)}.`
      : word === 'Waits on you' && f.asks > 0
        ? `${plural(f.asks, 'question waits', 'questions wait')} on you here.`
        : MOVED_WORDS.has(word) && f.lead && f.lead.sub !== ''
          ? `${f.lead.label}: ${f.lead.figure}, ${f.lead.sub}.`
          : null;
  if (why === null) return headline;
  return `${why} ${headline}`.length <= HEALTH_MOST ? `${why} ${headline}` : why;
}

/** The glyph beside a number's label, read off its words: money, servers, people, what renews, else a line moving. */
export function numberIcon(label: string, figure: string): 'money' | 'server' | 'users' | 'repeat' | 'activity' {
  if (/^[^\d\s-]*[$€£¥₹]|^[A-Z]{3}\s/u.test(figure) || /\b(revenue|sales|mrr|arr|income|spend|cost)\b/iu.test(label)) return 'money';
  if (/\bservers?\b|\bguilds?\b/iu.test(label)) return 'server';
  if (/\b(players?|users?|members?|people|fans?|sign-?ups?|visitors?|followers?|subscribers?)\b/iu.test(label)) return 'users';
  if (/\b(subscriptions?|renewals?|pass)\b/iu.test(label)) return 'repeat';
  return 'activity';
}

/* ── where it stands ──────────────────────────────────────────────────── */

/** The status as written: its words, the day it says it was written where it says one, and what it was read from. */
export type Stands = { text: string; day: string | null; from: 'note' | 'model' | 'next' };

/** How long the status may run before it is cut at a sentence. */
const STANDS_MOST = 420;
/* THE HEADINGS A NOTE KEEPS ITS STATUS UNDER, the first that is there taken: "Where it stands (20 Nov):", "## Live on 20
   Nov", "Latest, 12 to 19 Nov". A heading line, with or without its marks, and short. */
const HEADS = [/where it stands/, /where things stand/, /live now/, /live on/, /latest/, /status/, /current state/];
const HEAD_MOST = 40;
const headOf = (word: RegExp): RegExp => new RegExp(`^[ \\t]*(?:#{1,6}[ \\t]*)?(?:\\*\\*)?${word.source}\\b(.{0,80})$`, 'imu');
const DATED = /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?(?:\s+(\d{4}))?/iu;
const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+/u;

/** A line of the note as words: no list mark, no bold, no code ticks, a link as its words. */
/* A LINE AS ITS WORDS: its bullet, bold and links taken off. Its code marks stay, for `standsParts` to draw. */
const plain = (line: string): string =>
  line
    .replace(BULLET, '')
    .replace(/\*\*|__/gu, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
    .trim();

/** The day a heading names, "20 Nov" or "20 Nov 2026", as `YYYY-MM-DD`: the year it names, else the last one it can be. */
export function namedDay(said: string, today: string): string | null {
  const m = DATED.exec(said);
  if (!m) return null;
  const month = MONTHS.findIndex((x) => x.toLowerCase() === m[2]!.slice(0, 3).toLowerCase()) + 1;
  const day = Number(m[1]);
  if (month < 1 || day < 1 || day > 31) return null;
  const at = (y: number): string => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (m[3]) return at(Number(m[3]));
  const year = Number(today.slice(0, 4));
  return at(year) > today ? at(year - 1) : at(year);
}

/** The paragraph or list under its note's status heading, as sentences, and the day the heading names. */
export function noteStands(note: string, today: string): { text: string; day: string | null } | null {
  /* A HEADING AND NOT A SENTENCE THAT OPENS ON THE SAME WORDS: marked as one, or closed by a colon, or short. */
  const m = HEADS.map((h) => headOf(h).exec(note)).find((x) => x !== null && (/^\s*(?:#|\*\*)/u.test(x[0]) || x[0].includes(':') || x[0].trim().length <= HEAD_MOST));
  if (!m) return null;
  const lines = note.slice(m.index + m[0].length).split('\n');
  /* WHAT THE HEADING SAYS AFTER ITS COLON ("Where it stands (20 Nov): nothing built yet") is the first of it. */
  const colon = m[1]!.indexOf(':');
  const rest = colon < 0 ? '' : plain(m[1]!.slice(colon + 1));
  const out: string[] = rest === '' ? [] : [rest];
  let i = 0;
  while (i < lines.length && lines[i]!.trim() === '') i++;
  let list = false;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim() === '') {
      /* A LIST GOES ON PAST A BLANK LINE WHERE ITS NEXT LINE IS STILL ONE OF ITS ITEMS; a paragraph ends there. */
      const next = lines.slice(i + 1).find((x) => x.trim() !== '');
      if (list && next !== undefined && BULLET.test(next)) continue;
      break;
    }
    if (/^\s*#/u.test(line)) break;
    if (BULLET.test(line)) list = true;
    const said = plain(line);
    if (said !== '') out.push(said);
  }
  /* EACH LINE A SENTENCE: a line left on a comma or a colon is closed with a stop, never ",." */
  const sentences = out.map((s) => {
    const t = s.replace(/[\s,;:–-]+$/u, '');
    return /[.!?…]$/u.test(t) ? t : `${t}.`;
  });
  const words = keptLines(sentences.join('\n'));
  return words === '' ? null : { text: cutLines(words, STANDS_MOST), day: namedDay(colon < 0 ? m[1]! : m[1]!.slice(0, colon), today) };
}

/** Each line without the record's ids, its own line still (review of 3 Dec: his status is drawn as written). */
const keptLines = (s: string): string =>
  s
    .split('\n')
    .map((l) => idless(l))
    .filter((l) => l !== '')
    .join('\n');

/** `cut`, keeping its line breaks: cut at a sentence's end, else at a word, under `most`. */
function cutLines(s: string, most: number): string {
  if (s.length <= most) return s;
  const head = s.slice(0, most);
  const flat = head.replace(/\n/gu, ' ');
  const stop = Math.max(flat.lastIndexOf('. '), flat.lastIndexOf('? '), flat.lastIndexOf('! '));
  if (stop >= most / 2) return head.slice(0, stop + 1);
  return `${head.slice(0, Math.max(flat.lastIndexOf(' '), most / 2)).replace(/[\s,;:–-]+$/u, '')}…`;
}

/** A piece of what Where it stands says: its words, or a commit, a path, a repo or a file, drawn as code. */
export type StandsPart = { text: string; code: boolean };

/* WHAT READS AS CODE IN HIS WORDS: a span he marked with backticks; a link (kept whole, as words); a path or a repo
   (`~/Developer/kite`, `kite-org/site`, `apps/web/src`); a file by its kind (`README.md`); a commit (seven to forty
   hex characters, with a digit and a letter in them). */
const CODE_LIKE = /`([^`\n]+)`|(https?:\/\/\S+)|((?:~?\/)?(?:[\w@.-]+\/)+[\w@.-]*[\w@-])|(\b[\w-]+\.(?:md|mdx|ts|tsx|js|mjs|cjs|json|svelte|py|sh|toml|ya?ml|html|css|sql|txt)\b)|(\b[0-9a-f]{7,40}\b)/gu;

/** A path that is code, not prose: from home or the root, three parts or more, or two where one is not a plain word ("and/or" is prose). */
function pathLike(m: string): boolean {
  const parts = m.replace(/^~?\//u, '').split('/').filter((x) => x !== '');
  if (!parts.some((x) => /\p{L}/u.test(x))) return false;
  return /^~?\//u.test(m) || parts.length >= 3 || parts.some((x) => /[^a-z]/u.test(x));
}

/**
 * WHERE IT STANDS, DRAWN WELL (review of 3 Dec): his words as written, with the commits, paths, repos and files in them
 * in code style. Nothing is said that he did not write.
 */
export function standsParts(text: string): StandsPart[] {
  const out: StandsPart[] = [];
  const say = (t: string, code: boolean): void => {
    if (t === '') return;
    const last = out.at(-1);
    if (last && last.code === code && !code) last.text += t;
    else out.push({ text: t, code });
  };
  let at = 0;
  for (const m of text.matchAll(CODE_LIKE)) {
    const [whole, ticked, link, path, file, hash] = m;
    const code = ticked !== undefined || file !== undefined || (path !== undefined && pathLike(path)) || (hash !== undefined && /\d/u.test(hash) && /[a-f]/u.test(hash));
    if (!code && link === undefined) continue;
    say(text.slice(at, m.index).replace(/`/gu, ''), false);
    say(ticked ?? whole, code);
    at = m.index + whole.length;
  }
  say(text.slice(at).replace(/`/gu, ''), false);
  return out;
}

/** Where it stands: its note's own status, else the model's line, else its next step. `null` where none says anything. */
export function standsOf(note: unknown, model: string | null, next: string, today: string): Stands | null {
  const own = typeof note === 'string' ? noteStands(note, today) : null;
  if (own) return { ...own, from: 'note' };
  if (model && model.trim() !== '') return { text: cutLines(keptLines(model), STANDS_MOST), day: null, from: 'model' };
  const step = keptLines(next);
  return step === '' ? null : { text: cutLines(step, STANDS_MOST), day: null, from: 'next' };
}

/** Who last wrote a field and when, off its history. */
export type Wrote = { by: string; at: string };

/** OLD AFTER TWO WEEKS: the status is drawn quieter, its age in the warning ink. */
const OLD_DAYS = 14;

/** The line under the status: who wrote it, on which day, and how old it is. `null` where nothing says when. */
export function bylineOf(stands: Stands, wrote: Wrote | null, today: string): { said: string; age: string; old: boolean } | null {
  const day = stands.day ?? (wrote ? day10(wrote.at) : null);
  if (day === null) return null;
  const n = Math.max(0, daysBetween(day, today));
  const by = wrote && wrote.by !== '' ? ` by ${wrote.by}` : '';
  const what = stands.from === 'next' ? 'Next step set' : 'Written';
  return { said: `${what}${by} on ${daySaid(day, today)}`, age: n === 0 ? 'today' : n === 1 ? '1 day old' : `${n} days old`, old: n > OLD_DAYS };
}

/* ── what agents did, and what was decided ───────────────────────────── */

/** One run on the timeline: its day, what it was, what it left, and whether it is still open; `folded` runs said as one. */
export type Did = { seq: number; day: string; title: string; lead: string; said: string | null; ended: string; open: boolean; folded: number };

/**
 * ITS RUNS, NEWEST FIRST, each on the day it was last heard, four at most. Two or more that closed leaving no note are
 * folded into one quiet line at the end ("3 runs left no note"), so the runs that said something are the ones read.
 */
export function didOf(lines: readonly SessionLine[], runs: readonly Pick<FactRun, 'seq' | 'at'>[], today: string, most = 4): Did[] {
  const dayOf = (seq: number): string => {
    const run = runs.find((r) => r.seq === seq);
    const day = run ? day10(run.at) : null;
    return day ? daySaid(day, today) : '';
  };
  const one = (s: SessionLine): Did => {
    const title = s.title.replace(/[.]$/u, '');
    /* THE TITLE LEADS ITS LINE AS A SENTENCE: "Shipped the store." and never "Shipped the…." */
    return { seq: s.seq, day: dayOf(s.seq), title, lead: /[.!?…]$/u.test(title) ? title : `${title}.`, said: s.said, ended: s.ended, open: s.open, folded: 0 };
  };
  const quiet = lines.filter((s) => s.said === null && !s.open);
  if (quiet.length < 2) return lines.slice(0, most).map(one);
  const told = lines.filter((s) => s.said !== null || s.open).slice(0, most - 1).map(one);
  const first = quiet[0]!;
  return [...told, { seq: first.seq, day: dayOf(first.seq), title: '', lead: '', said: null, ended: `${quiet.length} runs left no note`, open: false, folded: quiet.length }];
}

/** What was decided on it, newest first, each on its day. */
export function decidedOf(decided: readonly FactDecided[], today: string, most = 5): { day: string; question: string; answer: string }[] {
  return [...decided]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, most)
    .map((d) => {
      const day = day10(d.at);
      return { day: day ? daySaid(day, today) : '', question: idless(d.question), answer: idless(d.answer) };
    });
}

/* ── its money ────────────────────────────────────────────────────────── */

export type MoneyRow = { title: string; sub: string | null; amount: string; tone: 'good' | 'plain' };

/** A cycle in words after an amount: "a month", "a year". */
export function everySaid(every: string): string {
  const e = every.trim().toLowerCase();
  const said: Readonly<Record<string, string>> = { daily: 'a day', weekly: 'a week', monthly: 'a month', quarterly: 'a quarter', yearly: 'a year', annually: 'a year', annual: 'a year' };
  return said[e] ?? e.replace(/_/gu, ' ');
}

const live = (s: Pick<FactService, 'state'>): boolean => !/cancel|ended|gone/u.test(s.state);

/**
 * ITS MONEY, ONE LINE A SOURCE: what came in, went out and is owed this month, what repeats into it or out of it, and
 * what it runs on that costs or renews. Five at most.
 */
export function moneyRowsOf(
  f: Pick<FactsIn, 'today' | 'format'> & { recurring: readonly FactRecurring[]; services: readonly FactService[] },
  month: readonly { key: 'in' | 'out' | 'owed'; value: number; currency: string }[],
  most = 5,
): MoneyRow[] {
  const said = { in: 'Came in this month', out: 'Went out this month', owed: 'Still to come in' } as const;
  const rows: MoneyRow[] = month.map((m) => ({ title: said[m.key], sub: null, amount: `${m.key === 'in' ? '+' : m.key === 'out' ? '−' : ''}${f.format(m.value, m.currency)}`, tone: m.key === 'in' ? 'good' : 'plain' }));
  for (const r of f.recurring) {
    if (r.state === 'ended') continue;
    const inward = r.direction === 'in';
    const next = r.nextDue ? day10(r.nextDue) : null;
    rows.push({
      title: idless(r.what),
      sub: r.state === 'paused' ? 'Paused' : next ? `next ${daySaid(next, f.today)}` : null,
      amount: `${inward ? '+' : '−'}${f.format(r.amount.minor, r.amount.currency)} ${everySaid(r.every)}`,
      tone: inward ? 'good' : 'plain',
    });
  }
  const named = f.recurring.map((r) => r.what.toLowerCase());
  for (const s of f.services) {
    if (!live(s) || (!s.renews && !(s.cost && s.cost.minor > 0))) continue;
    /* A SERVICE A REPEATING LINE ALREADY NAMES ("Domain example.com" for example.com) is said once, by that line. */
    if (named.some((w) => w.includes(s.name.toLowerCase()))) continue;
    const renews = s.renews ? day10(s.renews) : null;
    rows.push({
      title: s.name,
      sub: renews ? `renews ${daySaid(renews, f.today)}` : s.provider || null,
      amount: s.cost && s.cost.minor > 0 ? `−${f.format(s.cost.minor, s.cost.currency)} ${everySaid(s.cycle)}`.trim() : '',
      tone: 'plain',
    });
  }
  return rows.slice(0, most);
}

/* ── its files and feeds ──────────────────────────────────────────────── */

export type FileLine = { icon: 'file' | 'plug' | 'server' | 'key' | 'skill'; name: string; href: string | null; right: string; dot: 'good' | 'warn' | null };

/** A page of the project's, as `docPages` answers it. */
export type DocLine = { slug: string; title: string; written: string | null };
/** Something it runs on, as the shape reads it: a key, a tool or a skill. */
export type UsedLine = { title: string; kind?: string | undefined; href: string | null };

/**
 * ITS FILES AND FEEDS, ONE LIST: its pages, newest first; where its numbers come from, with how long since each was heard
 * and a dot that says whether it is quiet; what it runs on that its money does not say; then its keys, tools and skills.
 */
export function filesOf(
  docs: readonly DocLine[],
  feeds: readonly Feed[],
  services: readonly FactService[],
  used: readonly UsedLine[],
  at: { now: number; today: string },
): FileLine[] {
  const pages: FileLine[] = [...docs]
    .sort((a, b) => (b.written ?? '').localeCompare(a.written ?? ''))
    .map((d) => ({ icon: 'file', name: d.title, href: `/p/${d.slug}`, right: d.written && day10(d.written) ? daySaid(day10(d.written)!, at.today) : '', dot: null }));
  const heard: FileLine[] = feeds.map((x) => ({ icon: 'plug', name: x.every ? `${x.label}, ${x.every}` : x.label, href: null, right: heardSaid(x.at, at.now, at.today), dot: x.quiet ? 'warn' : 'good' }));
  const runs: FileLine[] = services
    .filter((s) => live(s) && !s.renews && !(s.cost && s.cost.minor > 0))
    .map((s) => ({ icon: 'server', name: s.name, href: s.href || null, right: s.provider && s.provider.toLowerCase() !== s.name.toLowerCase() ? s.provider : '', dot: null }));
  const kindOf = (k: string | undefined): FileLine['icon'] => (/key/iu.test(k ?? '') ? 'key' : /skill/iu.test(k ?? '') ? 'skill' : 'plug');
  const seen = new Set<string>();
  const own: FileLine[] = used
    .filter((u) => !/service/iu.test(u.kind ?? ''))
    .filter((u) => {
      const k = `${(u.kind ?? '').toLowerCase()}|${u.title.trim().toLowerCase()}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((u) => ({ icon: kindOf(u.kind), name: u.title, href: u.href, right: (u.kind ?? '').replace(/s$/u, ''), dot: null }));
  return [...pages, ...heard, ...runs, ...own];
}

/* ── its tasks ────────────────────────────────────────────────────────── */

/** A task's day at the end of its row: "due 1 Dec", red once it has gone by; "by 10 Jan" for one put further off. */
export function dueSaid(due: string, today: string, later: boolean): { said: string; late: boolean } {
  if (due === '') return { said: '', late: false };
  const n = daysBetween(today, due);
  if (n < 0) return { said: `due ${daySaid(due, today)}`, late: true };
  if (n === 0) return { said: 'due today', late: false };
  if (n === 1) return { said: 'due tomorrow', late: false };
  return { said: `${later ? 'by' : 'due'} ${daySaid(due, today)}`, late: false };
}

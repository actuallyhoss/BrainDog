/**
 * WHAT IS OPEN BETWEEN THE READER AND ONE PERSON, BOTH WAYS (the People board of 2 Dec, decision 25): Work's own whose-move
 * sorting (`work/whose.ts`) read for one person. A task they hold, or one waiting on them, is theirs to answer ("From them");
 * a task the reader holds whose title names them is the reader's ("From you"). Each in the section Work draws it in, so
 * a person's page and Work never disagree about whose move it is.
 *
 * PURE: Work's read, handed on, is loaded only when called. `lib/folk/board.test.ts` holds each rule.
 */

/* WORK'S OWN SORTING, THROUGH THE ONE HELD FILE THE PAGE REACHES WORK BY (`page/page-writes.ts`), so People names none of it. */
import {
  dateSaid,
  dayIn,
  dueOf,
  heldByOther,
  ownerOf,
  refNo,
  SECTIONS,
  sectionOf,
  shortOf,
  waitingOnOf,
  whenSaid,
  type Section,
  type Shape,
  type TaskRow,
  type WhoseContext,
} from '../page/page-writes.ts';

export { readWork, type WorkRead } from '../page/page-writes.ts';
export { dateSaid, refNo, shortOf };

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const PLAIN_NAME = /\s*\([^)]*\)\s*/gu;

/** A name with what is in brackets set aside: "Jo (Joanna)" is "Jo". */
const plainName = (name: string): string => name.replace(PLAIN_NAME, ' ').replace(/\s+/gu, ' ').trim() || name.trim();

/** One task between you and them: whose move it is, its short title, when, and the section Work draws it in. */
export type Between = { seq: number; from: 'you' | 'them'; title: string; when: string; section: Section; late: boolean; since: string; due: string };

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

/**
 * FIRST NAMES THAT ARE ALSO EVERYDAY WORDS, so a task that says "will", "may" or "mark" is not taken to name Will, May
 * or Mark: their whole name still does. Lower case, compared without case.
 */
const COMMON_WORDS: ReadonlySet<string> = new Set(
  (
    'will may mark bill art grace hope joy faith june april august rose dawn jack frank rich ray gene carol wade dean drew ' +
    'chase hunter miles penny ruby amber iris ivy lily holly summer autumn guy don ken max sky pat sue rob bob page lane ' +
    'grant cash price stone reed glen jay kit eve sandy rusty sterling basil clay olive pearl ginger hazel heather sage ' +
    'violet willow duke earl prince royal major star storm sunny crystal honey candy destiny harmony melody patience ' +
    'liberty justice ocean rain cliff dale brook bay heath moss forest robin wren lark dove jade opal coral marina river ' +
    'skip chip buck rod nick hank victor lance mason gray grey brown green white black young king hall bell'
  ).split(' '),
);

/**
 * The words a task names a person by: their name, and their first name where it is long enough to be theirs and is not
 * an everyday word too (`COMMON_WORDS`).
 */
export function namesFor(p: { name: string }, aliases: readonly string[] = []): string[] {
  const whole = plainName(p.name);
  const first = whole.split(' ')[0] ?? '';
  const out = new Set<string>([whole]);
  if (first.length >= 3 && !COMMON_WORDS.has(first.toLowerCase())) out.add(first);
  for (const a of aliases) if (!a.includes('@') && a.trim().length >= 3) out.add(plainName(a));
  return [...out].filter((n) => n.length >= 2);
}

/** Whether a title names any of these, as a whole word. */
export function names(title: string, said: readonly string[]): boolean {
  return said.some((n) => new RegExp(`(?:^|[^\\p{L}\\p{N}])${escape(n)}(?:$|[^\\p{L}\\p{N}])`, 'iu').test(title));
}

/**
 * EVERYTHING OPEN BETWEEN YOU, BOTH WAYS: what they hold or what waits on them is theirs ("From them"); what you hold
 * that names them is yours ("From you"). In Work's order: what needs you, today, this week, with an agent, waiting, later;
 * inside each the soonest due first, then what has waited longest, as Work chases it.
 */
export function betweenOf(tasks: readonly TaskRow[], s: Shape, ctx: WhoseContext, person: number, said: readonly string[]): Between[] {
  const out: Between[] = [];
  for (const t of tasks) {
    const section = sectionOf(t, s, ctx);
    if (section === null) continue;
    const theirs = ownerOf(t, s) === person || waitingOnOf(t, s) === person;
    const title = text(t.fields[s.title]);
    const yours = !theirs && !heldByOther(t, s, ctx.me) && names(title, said);
    if (!theirs && !yours) continue;
    const due = dueOf(t, s);
    const since = dayIn(t.created ?? '');
    out.push({
      seq: t.seq,
      from: theirs ? 'them' : 'you',
      title: shortOf(title || `#${t.seq}`, 80).short,
      when: theirs ? (since ? `since ${dateSaid(since, ctx.today)}` : '') : due ? whenSaid(due, ctx.today) : '',
      section,
      late: !theirs && due !== '' && due < ctx.today,
      since,
      due,
    });
  }
  const rank = (b: Between): number => SECTIONS.indexOf(b.section);
  const byDue = (a: { due: string }, b: { due: string }): number => (a.due === b.due ? 0 : a.due === '' ? 1 : b.due === '' ? -1 : a.due < b.due ? -1 : 1);
  out.sort((a, b) => rank(a) - rank(b) || byDue(a, b) || a.since.localeCompare(b.since) || a.seq - b.seq);
  return out;
}

/**
 * WHAT COMES NEXT BETWEEN YOU: the open task due soonest from today on, either way, with its day ("Send the deck,
 * tomorrow"). `null` when nothing between you is dated ahead: a late task is late, not next.
 */
export function nextOf(between: readonly Between[], today: string): { seq: number; title: string; when: string } | null {
  const ahead = between.filter((b) => b.due !== '' && b.due >= today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  const b = ahead[0];
  return b ? { seq: b.seq, title: b.title, when: whenSaid(b.due, today) } : null;
}

/** Whether a task is due by the end of the week, by the section Work draws it in. */
const soon = (b: Between): boolean => b.section === 'needs' || b.section === 'today' || b.section === 'week';

/**
 * WHERE THINGS STAND, IN ONE LINE (Attio's line above the timeline, said both ways): "You owe them 3, 2 this week. They
 * owe you 2, the oldest since 14 Nov." Nothing open is said as that.
 */
export function standSaid(between: readonly Between[]): string {
  const yours = between.filter((b) => b.from === 'you');
  const theirs = between.filter((b) => b.from === 'them');
  if (yours.length === 0 && theirs.length === 0) return 'Nothing is open between you.';
  const parts: string[] = [];
  if (yours.length > 0) {
    const week = yours.filter(soon).length;
    parts.push(`You owe them ${yours.length}${week > 0 && week < yours.length ? `, ${week} this week` : week === yours.length ? ` this week` : ''}.`);
  } else parts.push('You owe them nothing.');
  if (theirs.length > 0) {
    const oldest = theirs.filter((b) => b.since !== '').sort((a, b) => a.since.localeCompare(b.since))[0];
    parts.push(`They owe you ${theirs.length}${oldest ? `, the oldest ${oldest.when}` : ''}.`);
  } else parts.push('They owe you nothing.');
  return parts.join(' ');
}

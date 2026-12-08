/**
 * PEOPLE, AS THE PEOPLE BOARD READS THEM (the rewrite of 2 Dec): the list with what each person is to you and the
 * project they are on, one person with where things stand between you both ways, what an agent reads about them and
 * the lines that say where you met, and the companies the people are with.
 *
 * BY THE ROLE A LIST DECLARES, NEVER BY ITS NAME (`record/folk.ts`): the people are the list that says `meets:`, the
 * companies the list its `org` part points at, a task's holder and project are what `work/board.ts` reads off the
 * tasks list. A field a person's card shows that no role names (their titles, what they are to you, where they live)
 * is found by its own label, as Work finds a project field.
 *
 * WHAT IS OPEN BETWEEN YOU IS WORK'S OWN SORTING (`work/whose.ts`): a task they hold or one waiting on them is theirs
 * to answer; a task you hold that names them is yours. Each in the section Work draws it in, so a person's page and Work
 * never disagree about whose move it is.
 *
 * PURE, so `people.test.ts` holds each rule.
 */

import { lastDayOf, meetsOf, mergedAway, orgRoleOf, roleFieldOf, type Meets } from '../record/folk.ts';
import type { Names } from '../record/remote.ts';
import type { Entry, FieldDecl, Fields, RegisterDecl } from '../record/schema.ts';
import { betweenOf, dateSaid, names, namesFor, nextOf, readWork, refNo, shortOf, standSaid, type Between, type WorkRead } from './between.ts';

export { betweenOf, dateSaid, names, namesFor, nextOf, readWork, standSaid };
export type { Between, WorkRead };

/* ── the fields a card reads ─────────────────────────────────────────────── */

/** The fields of the people list the board reads, each by its role or its label, `null` where the list has none. */
export type Folk = {
  list: string;
  decl: RegisterDecl;
  meets: Meets;
  /** What a person is to the work ("Contractor"): the list's own card field after the name. */
  role: string | null;
  /** Their titles ("CPO at Ashgrove"), a list of words. */
  titles: string | null;
  /** What they are to you ("Wife", "Mentor"). */
  relation: string | null;
  /** What an agent reads about them, in their words: the page's "who they are" column, else a field called that. */
  note: string | null;
  city: string | null;
  country: string | null;
  /** The list a person's projects point at. */
  projectsTo: string | null;
  /** The list a person's organisation points at. */
  orgTo: string | null;
};

const live = (f: FieldDecl): boolean => f.retired !== true;
const said = (f: FieldDecl): string => `${f.label ?? ''} ${f.id.replace(/_/gu, ' ')}`;
const labelled = (decl: RegisterDecl, re: RegExp, ok: (f: FieldDecl) => boolean): string | null =>
  decl.fields.find((f) => live(f) && ok(f) && re.test(said(f)))?.id ?? null;
const words = (f: FieldDecl): boolean => f.type === 'text' || (f.type === 'list' && (f.of === undefined || f.of === 'text'));

/** The board's reading of a people list, or `null` for a list that is not the people `meet` writes. */
export function folkOf(decl: RegisterDecl | undefined, noteField: string | null = null): Folk | null {
  const meets = meetsOf(decl);
  if (!decl || !meets) return null;
  const has = (id: string | null | undefined): string | null => (id && decl.fields.some((f) => f.id === id && live(f)) ? id : null);
  const refTo = (id: string | undefined): string | null => {
    const f = id ? decl.fields.find((x) => x.id === id && live(x)) : undefined;
    return f?.to ?? null;
  };
  return {
    list: decl.id,
    decl,
    meets,
    role: roleFieldOf(decl),
    titles: labelled(decl, /\b(?:roles?|titles?)\b/iu, (f) => f.type === 'list' && f.id !== meets.handles && f.id !== meets.keys && f.id !== meets.aliases),
    relation: labelled(decl, /\bto you\b|\brelation/iu, (f) => f.type === 'enum'),
    note: has(noteField) ?? labelled(decl, /\bwho they are\b|^\s*(?:about|note)\b/iu, (f) => f.type === 'text'),
    city: labelled(decl, /\bcity\b/iu, words),
    country: labelled(decl, /\bcountry\b/iu, words),
    projectsTo: refTo(meets.projects),
    orgTo: refTo(meets.org),
  };
}

/* ── small readers ──────────────────────────────────────────────────────── */

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : []);
const refs = (v: unknown): number[] => (Array.isArray(v) ? v : v === null || v === undefined ? [] : [v]).map(refNo).filter((n): n is number => n !== null);
const capital = (s: string): string => (s === '' ? s : s.charAt(0).toUpperCase() + s.slice(1));

/** An enum value as the list words it: its label where it gives one, else the value with spaces. */
export function valueSaid(decl: RegisterDecl, field: string | null, v: unknown): string | null {
  const value = text(v);
  if (!field || value === '') return null;
  const f = decl.fields.find((x) => x.id === field);
  return f?.labels?.[value] ?? capital(value.replace(/_/gu, ' '));
}

/** A value that says nothing about a person: "other", or nothing at all. */
const blank = (v: unknown): boolean => {
  const t = text(v).toLowerCase();
  return t === '' || t === 'other' || t === 'unknown' || t === 'none';
};

/** A note's first sentence, when it is one: three words or more, and not a heading such as "Log". */
export function firstSentence(note: string, most = 64): string | null {
  const line = note.split(/\n/u).map((l) => l.trim()).find((l) => l !== '') ?? '';
  const stop = /[.!?](?:\s|$)/u.exec(line);
  const first = (stop ? line.slice(0, stop.index + 1) : line).trim();
  if (first.split(/\s+/u).length < 3) return null;
  return shortOf(first, most).short;
}

/* ── one person ─────────────────────────────────────────────────────────── */

/** A project a person is on, as the list's names and marks say it. */
export type ProjectOn = { id: string; seq: number; name: string; mark: string | null; hue: number | null };

/** A person as the board draws them. */
export type Person = {
  seq: number;
  name: string;
  /** Their first name, for a sentence and a draft. */
  first: string;
  /** One line under the name: their titles, else what their note says first, else what they do and where. */
  line: string;
  picture: string | null;
  self: boolean;
  org: { seq: number; name: string } | null;
  roleWord: string | null;
  relationWord: string | null;
  place: string | null;
  projects: ProjectOn[];
  day: string | null;
  note: string | null;
  met: string[];
  email: string | null;
};

const PLAIN_NAME = /\s*\([^)]*\)\s*/gu;

/** A name with what is in brackets set aside: "Jo (Joanna)" is "Jo". */
export const plainName = (name: string): string => name.replace(PLAIN_NAME, ' ').replace(/\s+/gu, ' ').trim() || name.trim();

/** The projects a person is on, by the names and marks the read carried. */
export function projectsOf(fields: Fields, folk: Folk, names: Names): ProjectOn[] {
  if (!folk.meets.projects || !folk.projectsTo) return [];
  const to = folk.projectsTo;
  return refs(fields[folk.meets.projects]).flatMap((seq) => {
    const key = `${to}#${seq}`;
    const name = names.get(key);
    if (!name) return [];
    const m = names.marks?.get(key);
    return [{ id: key, seq, name, mark: m?.mark ?? null, hue: m?.hue ?? null }];
  });
}

/** A person, read off their row. */
export function personOf(e: Entry, folk: Folk, names: Names): Person {
  const f = e.fields;
  const m = folk.meets;
  const name = text(f[m.name]) || folk.decl.one;
  const orgSeq = m.org ? refNo(f[m.org]) : null;
  const orgName = orgSeq !== null && folk.orgTo ? (names.get(`${folk.orgTo}#${orgSeq}`) ?? null) : null;
  const titles = folk.titles ? texts(f[folk.titles]) : [];
  const roleWord = folk.role && !blank(f[folk.role]) ? valueSaid(folk.decl, folk.role, f[folk.role]) : null;
  const relationWord = folk.relation && !blank(f[folk.relation]) ? valueSaid(folk.decl, folk.relation, f[folk.relation]) : null;
  const place = [folk.city ? text(f[folk.city]) : '', folk.country ? text(f[folk.country]) : ''].filter(Boolean).join(', ') || null;
  const projects = projectsOf(f, folk, names);
  const note = folk.note ? text(f[folk.note]) || null : null;
  const org = orgSeq !== null && orgName ? { seq: orgSeq, name: orgName } : null;
  const line = lineOf({ titles, org, roleWord, note, projects });
  const pictureField = folk.decl.identity?.picture;
  return {
    seq: e.seq,
    name,
    first: plainName(name).split(' ')[0] ?? name,
    line,
    picture: pictureField ? text(f[pictureField]) || null : null,
    self: m.self ? f[m.self] === true : false,
    org,
    roleWord,
    relationWord,
    place,
    projects,
    day: lastDayOf(f, m),
    note,
    met: m.met ? texts(f[m.met]) : [],
    email: m.email ? text(f[m.email]) || null : null,
  };
}

/**
 * THE LINE UNDER A NAME: their titles, with where they work when the titles do not say it ("QA lead, Brightwell");
 * else the first sentence of what an agent reads about them; else what they are and where ("Contractor at Brightwell");
 * else the projects they are on. Empty when the row says none of it.
 */
export function lineOf(p: { titles: readonly string[]; org: { name: string } | null; roleWord: string | null; note: string | null; projects: readonly { name: string }[] }): string {
  if (p.titles.length > 0) {
    const t = p.titles.join(', ');
    return p.org && !t.toLowerCase().includes(p.org.name.toLowerCase()) ? `${t}, ${p.org.name}` : t;
  }
  const first = p.note ? firstSentence(p.note) : null;
  if (first) return first;
  if (p.roleWord && p.org) return `${p.roleWord} at ${p.org.name}`;
  const lead = p.roleWord ?? p.org?.name ?? null;
  /* A project named as the company is ("Kiln" at Kiln) is said once. */
  const on = p.projects.map((x) => x.name).filter((n) => n.toLowerCase() !== (p.org?.name ?? '').toLowerCase());
  return [lead, on.length > 0 ? on.join(', ') : null].filter((x): x is string => Boolean(x)).join(', ');
}

/** The head's line on a person: their line, what they are to you, and where they live, each once. */
export function headLine(p: Pick<Person, 'line' | 'relationWord' | 'place'>): string {
  return [p.line, p.relationWord, p.place].filter((x): x is string => Boolean(x)).join(' · ');
}

/** The people the board lists: not the reader, not one folded into another, the most recently in touch first. */
export function peopleOf(entries: readonly Entry[], folk: Folk, names: Names): Person[] {
  return entries
    .filter((e) => !mergedAway(e.fields, folk.decl))
    .map((e) => personOf(e, folk, names))
    .filter((p) => !p.self)
    .sort((a, b) => (a.day === b.day ? b.seq - a.seq : a.day === null ? 1 : b.day === null ? -1 : a.day < b.day ? 1 : -1));
}

/**
 * WHO THE BOARD SHOWS: the one the address asks for; else, where somebody is always shown (`always`, a laptop), the one
 * shown last while they are still listed, so a re-read that sorts the list again never switches who is shown under
 * him; else the first.
 */
export function shownOf<T extends { seq: number }>(list: readonly T[], asked: number | null, last: number | null, always: boolean): T | null {
  const named = asked === null ? undefined : list.find((x) => x.seq === asked);
  if (named !== undefined) return named;
  if (!always) return null;
  return (last === null ? undefined : list.find((x) => x.seq === last)) ?? list[0] ?? null;
}

/**
 * A DRAFT HE SENDS HIMSELF (BrainDog never sends as him): a greeting, what is his to give them, and what he is waiting on
 * from them, each by its title. He edits it before it goes anywhere.
 */
export function draftOf(first: string, between: readonly Between[]): string {
  const yours = between.filter((b) => b.from === 'you').slice(0, 4);
  const theirs = between.filter((b) => b.from === 'them').slice(0, 4);
  const lines = [`Hi ${first},`, ''];
  if (yours.length > 0) lines.push('An update on what I owe you:', ...yours.map((b) => `- ${b.title}`), '');
  if (theirs.length > 0) lines.push('And where are we on:', ...theirs.map((b) => `- ${b.title}`), '');
  if (yours.length === 0 && theirs.length === 0) lines.push('');
  return lines.join('\n');
}

/* ── where you met ──────────────────────────────────────────────────────── */

/** One dated line of where you met, newest first. */
export type Met = { day: string | null; text: string };

const MET = /^(\d{4}-\d{2}-\d{2})\s*·\s*(.*)$/u;
/* AN ID IS NOT A WORD (`folk.ts`): a commit's hash, a ULID, a spoken row id and an address are taken out of the words. */
const IDS = [/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/giu, /\b[0-9A-HJKMNP-TV-Z]{26}\b/gu, /\b[a-z][a-z0-9_]*#\d+\b/giu, /<?[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+>?/giu];

/** The `met` lines as dated lines, newest first, each in words with no ids. */
export function metOf(lines: readonly string[]): Met[] {
  const out: Met[] = [];
  for (const line of lines) {
    const m = MET.exec(line.trim());
    /* AN ID OR ADDRESS TAKEN OUT TAKES THE WORD THAT POINTED AT IT ("mail from jo@… about" is "mail about"), so no
       "from" is left pointing at nothing. */
    const said = IDS.reduce((t, re) => t.replace(re, '\u0000'), m ? m[2]! : line.trim())
      .replace(/\b(?:from|to|by|with|cc)\s+\u0000/giu, '')
      .replace(/\u0000/gu, '')
      .replace(/\(\s*\)/gu, '')
      .replace(/\s{2,}/gu, ' ')
      /* AN ADDRESS TAKEN OUT LEAVES NO SPACE BEFORE ITS COMMA: "Arrived in mail , 2 Dec" read as a slip. */
      .replace(/\s+([,.;:])/gu, '$1')
      .replace(/^[,.;:]\s*/u, '')
      .trim();
    if (said === '') continue;
    out.push({ day: m ? m[1]! : null, text: capital(said) });
  }
  return out.sort((a, b) => (a.day === b.day ? 0 : a.day === null ? 1 : b.day === null ? -1 : a.day < b.day ? 1 : -1));
}

/* ── companies ──────────────────────────────────────────────────────────── */

/** A company as the board lists it: its kind, how many of the people are with it, and its projects. */
export type Company = { seq: number; name: string; kind: string | null; people: number; projects: ProjectOn[]; line: string };

/**
 * THE COMPANIES: the organisations a person on the list is with, or that hold a project. The rest are shops and payees
 * a bank text named, which live in Money (the cut of 2 Dec: "most of the organisations are card merchants"), and the
 * ones folded into another or retired. Counted beside it, so the line under the list says how many went where.
 */
export function companiesOf(entries: readonly Entry[], decl: RegisterDecl | undefined, people: readonly Person[], names: Names): { companies: Company[]; payees: number } {
  const role = orgRoleOf(decl);
  if (!role || !decl) return { companies: [], payees: 0 };
  const filled = (v: unknown): boolean => v !== null && v !== undefined && v !== '' && v !== false;
  const projectsTo = role.projects ? (decl.fields.find((f) => f.id === role.projects)?.to ?? null) : null;
  const count = new Map<number, number>();
  for (const p of people) if (p.org) count.set(p.org.seq, (count.get(p.org.seq) ?? 0) + 1);
  const companies: Company[] = [];
  let payees = 0;
  for (const e of entries) {
    const f = e.fields;
    if ((role.merged_into && filled(f[role.merged_into])) || (role.retired && filled(f[role.retired]))) continue;
    const projects =
      role.projects && projectsTo
        ? refs(f[role.projects]).flatMap((seq) => {
            const key = `${projectsTo}#${seq}`;
            const name = names.get(key);
            const m = names.marks?.get(key);
            return name ? [{ id: key, seq, name, mark: m?.mark ?? null, hue: m?.hue ?? null }] : [];
          })
        : [];
    const n = count.get(e.seq) ?? 0;
    if (n === 0 && projects.length === 0) {
      payees += 1;
      continue;
    }
    const kind = role.kind && !blank(f[role.kind]) ? valueSaid(decl, role.kind, f[role.kind]) : null;
    const line = [kind, n > 0 ? (n === 1 ? '1 person' : `${n} people`) : null, projects.length > 0 ? projects.map((p) => p.name).join(', ') : null]
      .filter((x): x is string => Boolean(x))
      .join(' · ');
    companies.push({ seq: e.seq, name: text(f[role.name]) || text(f[decl.title]) || decl.one, kind, people: n, projects, line });
  }
  companies.sort((a, b) => b.people - a.people || b.projects.length - a.projects.length || a.name.localeCompare(b.name));
  return { companies, payees };
}

/** The head's count: "31 people · 9 companies". */
export function countSaid(people: number, companies: number): string {
  return `${people === 1 ? '1 person' : `${people.toLocaleString('en-US')} people`}${companies > 0 ? ` · ${companies === 1 ? '1 company' : `${companies} companies`}` : ''}`;
}

/** "Last in touch" as a fact: the day, and where, from the newest line that says it. */
export function touchSaid(day: string | null, met: readonly Met[], today: string): string | null {
  if (day === null) return null;
  const line = met.find((m) => m.day === day);
  const when = day === today ? 'Today' : dateSaid(day, today);
  /* A DOT, NOT A COMMA: the line keeps its own capital ("Today · Arrived in mail"), where after a comma it read as a slip. */
  return line ? `${when} · ${shortOf(line.text, 56).short}` : when;
}

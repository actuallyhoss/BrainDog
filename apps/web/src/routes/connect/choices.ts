/**
 * What the consent screen says about each reach it offers, as a card a person picks, and the lines it adds when the app
 * asking is Claude Duet.
 *
 * THE NAME IS THE CONNECTION'S OWN (`client_name` on the held request), never guessed: the screen says "Claude Duet
 * wants to use your BrainDog" only when the app called itself so, and every other app keeps its own heading. Nobody knows
 * yet which name Duet signs in with, so any name with the word Duet in it is Duet.
 *
 * EACH CARD SAYS WHAT THE REACH MEANS IN PRACTICE, for any app: what it sees, what waits for a yes, what it changes on its
 * own. Duet's cards say one thing more each, because Duet reads email and the web: on Read it would never hear what it is
 * told, Suggest is the one to pick, and Write is not for an agent that reads email.
 *
 * PURE, SO `node --test` CAN IMPORT IT.
 */

import type { Scope } from './consent.ts';

/** Whether the app asking is Claude Duet, by the name it gave. */
export const isDuet = (name: string): boolean => /\bduet\b/iu.test(name);

/** One reach as a card: its word, its line, and for Duet a warning or a tag. */
export type ScopeCard = { scope: Scope; title: string; line: string; warn: string | null; tag: string | null };

const CARDS: Readonly<Record<Scope, { title: string; line: string }>> = {
  read: { title: 'Read', line: 'See your record and change nothing.' },
  propose: { title: 'Suggest', line: 'Read, suggest changes and answer what you tell it. Every change waits for your yes.' },
  write: { title: 'Write', line: 'Change things on its own, each change signed and undoable. Money, keys and deletes still wait for you.' },
};

/** The lines Duet's cards say in place of, or beside, the plain ones. */
const DUET_CARDS: Readonly<Record<Scope, Partial<Pick<ScopeCard, 'line' | 'warn' | 'tag'>>>> = {
  read: { line: 'See your record.', warn: 'It can’t hear what you tell it, so Duet would never get your instructions.' },
  propose: { tag: 'Recommended for Duet' },
  write: { line: 'Change things on its own, each change signed and undoable. Not for an agent that reads email.' },
};

/** The cards for the reaches on offer, in the ladder's order. */
export function scopeCards(offers: readonly Scope[], duet: boolean): ScopeCard[] {
  return offers.map((scope) => {
    const own = duet ? DUET_CARDS[scope] : {};
    return { scope, title: CARDS[scope].title, line: own.line ?? CARDS[scope].line, warn: own.warn ?? null, tag: own.tag ?? null };
  });
}

export const choiceWords = {
  /** The heading when Duet asks, with the name it gave. */
  wants: (app: string) => `${app} wants to use your BrainDog`,
  /** Where it asked from and who is signed in here, when the door checked the app. */
  askedFrom: (host: string, who: string | null) => (who ? `Asked from ${host}, signed in as ${who}` : `Asked from ${host}`),
  verified: 'Verified',
  /** The one line about outside text, under Duet's cards. */
  outside: 'Duet reads your email and the web, so BrainDog treats everything it changes as a question, until you say otherwise in Settings.',
  lasts: 'Lasts 90 days. You can pause or disconnect it any time in Settings › Agents.',
} as const;

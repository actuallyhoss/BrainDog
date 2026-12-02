/**
 * ONE PROJECT AS A ROW (the rewrite of 2 Dec): how it is doing in one word, the status that ages beside it, what it
 * needs, and the last work on it, each read off what `projects-board.ts` worked out and nothing more.
 *
 * THE WORD IS WORKED OUT FROM ITS NUMBERS, ITS TASKS AND ITS SESSIONS, then checked against its written status, which
 * wins: a project said to be at risk is at risk whatever its numbers do. Then work past its day, a feed gone quiet, a
 * question for him, and only then which way its number moved, and whether anything happened this week.
 *
 * PURE, AND NO SVELTE, so `node --test` reads it (`projects-rows.test.ts`).
 */

import type { BoardRow, WorkCell } from './projects-board.ts';

export type RowTone = 'good' | 'bad' | 'warn' | 'info' | 'mute';

/** How a project is doing, in one word and its tone. */
export type Health = { word: string; tone: RowTone };

const QUESTION = /\b(question|decision)s?\b/iu;

/** The one word a project's row says of how it is going. */
export function healthOf(r: Pick<BoardRow, 'health' | 'chip' | 'number' | 'moving' | 'needs'>): Health {
  if (r.health === 'off_track') return { word: 'Off track', tone: 'bad' };
  if (r.health === 'at_risk') return { word: 'At risk', tone: 'bad' };
  if (r.chip?.tone === 'late') return { word: 'Late', tone: 'bad' };
  if ((r.number.kind === 'kpi' && r.number.stale) || (r.chip?.tone === 'warn' && /^numbers /u.test(r.chip.text))) return { word: 'Feed down', tone: 'warn' };
  if (r.chip?.tone === 'plain' && QUESTION.test(r.chip.text)) return { word: 'Waits on you', tone: 'bad' };
  if (r.number.kind === 'kpi' && /^up\b/iu.test(r.number.sub)) return { word: 'Growing', tone: 'good' };
  if (r.number.kind === 'kpi' && /^down\b/iu.test(r.number.sub)) return { word: 'Dipping', tone: 'warn' };
  if (r.chip?.tone === 'plain') return { word: 'Due soon', tone: 'info' };
  if (r.moving) return { word: 'Busy', tone: 'info' };
  return { word: 'Quiet', tone: 'mute' };
}

/** The status that ages, under the word: "numbers 65 days old", "2 late · 5 open", "Due Thu 5 Nov"; else nothing. */
export function ageOf(r: Pick<BoardRow, 'chip' | 'due'>): { said: string; tone: 'late' | 'warn' | 'plain' } | null {
  if (!r.chip) return null;
  return { said: r.due ? `Due ${r.chip.text}` : r.chip.text, tone: r.chip.tone };
}

const sentence = (s: string): string => {
  const t = s.trim();
  return t === '' || /[.!?…]$/u.test(t) ? t : `${t}.`;
};

/** What the row says it needs: its number and how it moved, then its next step. "$3,138, up 1.4% since 1 Dec. Ship the fix." */
export function whyOf(r: Pick<BoardRow, 'number' | 'next'>): string {
  const parts: string[] = [];
  if (r.number.kind === 'kpi') {
    const sub = r.number.sub.trim();
    const moved = /^(up|down)\b/iu.test(sub) || /\bdays old$/u.test(sub);
    parts.push(sentence(moved ? `${r.number.figure}, ${sub.charAt(0).toLowerCase()}${sub.slice(1)}` : `${r.number.figure} ${sub}`));
  }
  if (r.next.trim() !== '') parts.push(sentence(r.next));
  return parts.join(' ');
}

/** The last work on it, one quiet line: "1h ago · 3 sessions this week", "Tasks changed 2d ago"; nothing when there is none. */
export const workLine = (r: { work: WorkCell }): string | null => (r.work.none ? null : [r.work.said, r.work.sub].filter(Boolean).join(' · '));

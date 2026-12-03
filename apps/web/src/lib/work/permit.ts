/**
 * A tool permission a session waits on, as Needs you draws it (`PermitRow.svelte`; the record's half is
 * `packages/record/src/methods/permits.ts`).
 *
 * ITS OWN KIND, NEVER A DECISION. Claude Code asks before a tool runs that its settings do not allow, and the session's
 * hook hands the ask here and waits a while for the answer before its terminal asks instead. Four answers: allow once,
 * always in this project, no with what to do instead (typed, handed back to the session as the reason), and no.
 *
 * THE SAME ASK FROM SEVERAL SESSIONS IS ONE CARD, and one answer goes to each. `askOfPermit` is pure and
 * `permit.test.ts` holds it; the read and the answer are `record/permits-live.ts`.
 */

import type { PermitOpen } from '../record/permits-live.ts';

import type { AskItem } from './ask.ts';

export type { PermitOpen } from '../record/permits-live.ts';
export { answerPermit, readPermits } from '../record/permits-live.ts';

export const PERMIT_ANSWER_KEYS = ['once', 'always', 'say', 'deny'] as const;

/** The names of up to three sessions, then how many more: "Fix the login and Tidy notes". */
function namesOf(runs: PermitOpen['runs']): string {
  const names = runs.map((r) => r.name);
  if (names.length <= 2) return names.join(' and ');
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names.slice(0, 2).join(', ')} and ${String(names.length - 2)} more`;
}

/** The card: what it would do, who asks, and the four answers, allow once first. */
export function askOfPermit(p: PermitOpen, project: number | null): AskItem {
  const one = p.runs.length === 1 ? p.runs[0]! : null;
  return {
    kind: 'permit',
    q: p.label,
    effect:
      one === null
        ? `${namesOf(p.runs)} each ask this. One answer goes to all of them.`
        : 'It waits for you here for a short while, then asks in its terminal instead.',
    from: one === null ? { name: `${String(p.runs.length)} sessions`, run: null } : { name: one.name, run: one.run },
    at: p.at,
    you: 'Tool permission',
    held: null,
    project,
    answers: [
      { key: 'once', label: 'Allow once', primary: true, said: 'Allowed once.' },
      ...(p.always ? [{ key: 'always', label: 'Always in this project', said: 'Allowed in this project from now on.' }] : []),
      { key: 'say', label: 'Tell it what to do', typed: true },
      { key: 'deny', label: 'Deny', said: 'Denied.' },
    ],
    /* WHY THERE IS NO ALWAYS, as the record says it: Claude Code offered no rule to keep for this ask. */
    note: p.always ? null : (p.why ?? null),
  };
}

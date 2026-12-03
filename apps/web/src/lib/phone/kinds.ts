/**
 * The kinds of push, as the phone says them and Settings > Notifications switches them: the kernel's `PUSH_KINDS`.
 *
 * A PUSH CARRIES WHERE IT OPENS AND ITS KIND, NEVER A WORD OF WHAT (`09 §3`): the line on the lock screen is one of these
 * fixed sentences, chosen by the kind, so "An agent needs your answer" and never the question. A push from a record
 * older than the kinds names none, and says the one line every push said before.
 *
 * PLAIN NODE CAN LOAD THIS FILE, because the service worker imports it and `push.test.ts` runs the worker.
 */

/** The kernel's `PUSH_KINDS`, in the order Settings draws them. */
export const PUSH_KINDS = ['needs', 'people', 'agents', 'money', 'summary'] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

/** A kind as it came, or `null`. */
export const kindIn = (v: unknown): PushKind | null => ((PUSH_KINDS as readonly unknown[]).includes(v) ? (v as PushKind) : null);

/** The person's `push.off` as kinds, dropping anything that is not one. */
export const kindsOff = (v: unknown): PushKind[] => (Array.isArray(v) ? v.map(kindIn).filter((k): k is PushKind => k !== null) : []);

/** Why an agent's push rings, as the Worker reads it off the push's cause (`apps/worker/src/apns.ts` `whyOf`). */
export type PushWhy = 'asks' | 'done' | 'permit';
export const whyIn = (v: unknown): PushWhy | null => (v === 'asks' || v === 'done' || v === 'permit' ? v : null);

/**
 * The line a push says, from its kind, where it opens and, for an agent's push, why it rings: every session's push opens
 * its conversation (`/agents/S12`), so the path no longer tells "needs your answer" from "finished".
 */
export function pushLine(kind: PushKind | null, path: string | null, why: PushWhy | null = null): string {
  const at = path ?? '';
  if (kind === 'summary' || at.includes('/agents/summary/')) return 'Your BrainDog summary is ready';
  if (kind === 'agents') {
    if (why === 'permit') return 'A session is waiting on your OK';
    if (why === 'asks') return 'An agent needs your answer';
    if (why === 'done') return 'An agent finished what you gave it';
    return at.includes('/decide') ? 'An agent needs your answer' : 'An agent finished what you gave it';
  }
  if (kind === 'money') return 'Something in your money is coming due';
  /* A COLLEAGUE'S DOING (collab pass 2): handed you a row (opens its question), named you on a row (opens the row) or
     under a question (opens its thread), or joined from your invitation (opens People). Told apart by where it opens, never by anything it says. */
  if (kind === 'people') {
    /* A NAME UNDER A QUESTION opens its thread (`/decide/<id>/thread`), so it is told from a hand-over by that path. */
    if (/^\/decide\/[^/]+\/thread$/u.test(at) || /^\/r\/[^/]+\/[^/]+$/u.test(at)) return 'Someone mentioned you in a comment';
    if (at.startsWith('/decide/')) return 'Someone handed you something';
    return 'Someone you invited joined';
  }
  return 'Something in your BrainDog needs you';
}

/**
 * Settings > Notifications' words for the switches: what each kind rings for now (3 Dec). A session's push says which of
 * three it is (`PushWhy`), and the phone answers two of them from the notification: Reply to a question, Allow or Deny a
 * tool. The questions' own row names what it rings for, not the tab it used to open.
 */
export const KINDS = {
  title: 'What rings your phone',
  how: 'Each is for every phone you turned notifications on. Quiet hours still hold them all.',
  rows: [
    { kind: 'needs', icon: 'decide', title: 'Questions', line: 'A question waiting on you, or something urgent' },
    { kind: 'people', icon: 'people', title: 'People', line: 'Someone hands you something, mentions you, or joins from your invitation' },
    { kind: 'agents', icon: 'message-circle', title: 'Agents', line: 'A session asks you something, wants your OK for a tool, or is done' },
    { kind: 'money', icon: 'receipt-text', title: 'Bills due', line: 'A bill or an instalment coming due' },
    { kind: 'summary', icon: 'sun', title: 'Summaries', line: 'The morning and evening summary' },
  ] as const satisfies readonly { kind: PushKind; icon: string; title: string; line: string }[],
} as const;

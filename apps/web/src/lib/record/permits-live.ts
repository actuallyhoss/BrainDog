/**
 * The tool permissions his sessions wait on, as the app reads and answers them (`permitsOpen`, `permitDecide`; the
 * record's half is `packages/record/src/methods/permits.ts`). Needs you on Work and on Today draws each one as a card
 * (`work/PermitRow.svelte`, `work/permit.ts`).
 *
 * HIS ALONE, IN A BROWSER: a guest, a member or a host older than permission asks is refused, and reads as none.
 */

import { createClient } from '@braindog/client';

/** One card, as `permitsOpen` answers it: one ask, however many sessions ask it. */
export type PermitOpen = {
  key: string;
  tool: string;
  label: string;
  always: boolean;
  /** Why "always" is not offered, in the record's words, when it is not; a host older than it says nothing. */
  why?: string | null;
  at: string;
  runs: { run: string; name: string; project: string | null }[];
};

/** The asks open now; none when the read is refused. */
export async function readPermits(base: string): Promise<PermitOpen[]> {
  const out = await createClient({ base })
    .call<{ open?: unknown }>('permitsOpen', {})
    .catch(() => null);
  if (!out?.ok || !Array.isArray(out.value.open)) return [];
  return out.value.open as PermitOpen[];
}

/** His answer to one card. */
export async function answerPermit(base: string, key: string, answer: string, text?: string): Promise<{ ok: true; value: unknown } | { ok: false; fix: string }> {
  const out = await createClient({ base })
    .call<{ answered: number }>('permitDecide', { key, answer, ...(text === undefined ? {} : { text }) })
    .catch(() => null);
  if (out === null) return { ok: false, fix: 'BrainDog could not be reached, so the session still waits.' };
  if (out.ok) return { ok: true, value: out.value };
  return { ok: false, fix: 'refusal' in out ? out.refusal.fix : 'Somebody answered it first.' };
}

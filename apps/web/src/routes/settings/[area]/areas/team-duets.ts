/**
 * EACH PERSON'S CLAUDE DUET, shaped from three reads (`TeamDuets.svelte`): the runs said to be Duet, the keys they used,
 * and today's presence. Pure.
 *
 * WHOSE A DUET IS, IS WHOSE ITS KEY IS: a run carries the key it signed in with (`token_id`), and the owner's
 * `listTokens` names the person each key belongs to. A run whose key is not listed belongs to nobody this can name, and
 * is left out rather than guessed. One Duet a person: their newest run.
 *
 * WHEN IT LAST CHECKED IN is `presence`'s `last_check_at` for that run when today's presence has it; otherwise the run's
 * own `last_seen`, said as "last heard", since that is the last call and not the start of a check.
 */

export type TeamDuet = {
  person: string;
  name: string;
  first: string;
  you: boolean;
  run: string | null;
  /** The moment it shows: the last check when known, else when it was last heard. */
  at: string;
  checked: boolean;
  did: string | null;
};

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

export function teamDuetsOf(input: {
  runs: readonly unknown[];
  tokens: readonly unknown[];
  presence: readonly unknown[];
  names: ReadonlyMap<string, string>;
  me: string | null;
}): TeamDuet[] {
  const owner = new Map<string, { person: string; name: string | null }>();
  for (const t of input.tokens) {
    const o = obj(t);
    const id = text(o.id);
    const person = text(o.person_id);
    if (id !== null && person !== null) owner.set(id, { person, name: text(o.person_name) });
  }
  const today = new Map<string, { at: string | null; did: string | null }>();
  for (const p of input.presence) {
    const o = obj(p);
    const run = text(o.run);
    if (run !== null && (o.agent === 'duet' || o.reach === 'next_check')) today.set(run, { at: text(o.last_check_at), did: text(o.doing) });
  }
  const out = new Map<string, TeamDuet>();
  for (const r of input.runs) {
    const row = obj(r);
    const f = obj(row.fields);
    if (f.agent !== 'duet') continue;
    const key = text(f.token_id);
    const who = key === null ? undefined : owner.get(key);
    if (who === undefined || out.has(who.person)) continue;
    const seen = text(f.last_seen) ?? text(row.updated_at);
    if (seen === null) continue;
    const run = typeof row.seq === 'number' ? `S${String(row.seq)}` : null;
    const t = run === null ? undefined : today.get(run);
    const name = input.names.get(who.person) ?? who.name ?? 'Someone';
    const you = input.me !== null && who.person === input.me;
    out.set(who.person, {
      person: who.person,
      name,
      first: name.split(/\s+/u)[0] ?? name,
      you,
      run,
      at: t?.at ?? seen,
      checked: t?.at != null,
      did: t?.did ?? text(f.doing),
    });
  }
  /* YOU FIRST, then the others by their name. */
  return [...out.values()].sort((a, b) => Number(b.you) - Number(a.you) || a.name.localeCompare(b.name));
}

export const teamWords = {
  title: 'Claude Duets',
  hint: 'Each person’s Claude Duet works from this one BrainDog. Each change shows whose Duet made it.',
  youName: 'You',
  theirs: (first: string, you: boolean): string => (you ? 'Your Duet' : `${first}’s Duet`),
  lastCheck: (at: string): string => `last check ${at}`,
  lastHeard: (at: string): string => `last heard ${at}`,
};

/**
 * The recaps the record writes itself (`packages/record/src/methods/recaps.ts`), as the app reads them: his switch for
 * all of them, the projects whose weekly recap stopped after two went unread, and the words both are said in.
 */

/** His switch: absent or `true`, the record writes each project's recap; `false`, none. */
export const WRITE_RECAPS_PREF = 'agents.write_recaps';
/** The projects whose weekly recap stopped, by handle, each to when and its name. */
export const RECAPS_OFF_PREF = 'agents.recaps_off';

export type RecapsOff = Record<string, { at: string; name: string }>;

/** The stopped projects his prefs hold, each read field by field: a record on another build is read, never trusted. */
export function offOf(prefs: Record<string, unknown> | null | undefined): RecapsOff {
  const v = prefs?.[RECAPS_OFF_PREF];
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: RecapsOff = {};
  for (const [ref, o] of Object.entries(v as Record<string, unknown>))
    if (o !== null && typeof o === 'object' && typeof (o as { at?: unknown }).at === 'string' && typeof (o as { name?: unknown }).name === 'string')
      out[ref] = { at: (o as { at: string }).at, name: (o as { name: string }).name };
  return out;
}

export const recapWords = {
  title: 'Write recaps',
  on: 'Every Monday morning BrainDog writes each project’s recap from the record, and again when a session ends that shipped something or left you a question. They wait under New to read and never notify you. A project’s weekly recap stops after two go unread.',
  off: 'Not written. A session can still write its own recap.',
  stoppedLabel: 'Recaps that stopped',
  stopped: (name: string): string => `${name}: stopped after two went unread.`,
  /** The quiet line on the project's own page. */
  quiet: 'Weekly recaps stopped after two went unread.',
  turnBackOn: 'Turn back on',
} as const;

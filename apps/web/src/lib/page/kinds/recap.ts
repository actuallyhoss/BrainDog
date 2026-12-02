/**
 * THE KINDS A RECAP, A PLAN OR A REPORT IS WRITTEN IN (`lede`, `numbers`, `prose`, `asks`, `shipped`, `compare`,
 * `shots`, `next`, `dates`, `provenance`), drawn from the record's answer by `braindog-render`'s `Recap.svelte`.
 *
 * NOT A FENCE. Each is sent as data through the one checked page write (`packages/record/src/methods/page-write.ts`)
 * and checked by the kernel (`kinds/recap.ts`), which answers the block as it was sent and, for a block that names
 * tasks or questions, what each one is now for this reader (`resolved`). The segment is built here with no rows, and
 * the block rides on it as `recap`, as a form's spec rides as `form_spec`.
 *
 * NARROWED HERE TO WHAT IS DRAWN, the keys the kernel takes for these kinds and nothing the read added beside them,
 * and narrowed again by the drawer (`recap.ts` in the renderer), because the answer may come from a record on another
 * build. A block with nothing to draw is drawn as every kind draws nothing, `opts.nothing()`.
 */

import { RECAP_DRAWN, type Block } from 'braindog-render';

import type { KindDrawer } from './index.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * What every one of these kinds may carry, besides its own keys: its handle, heading, line under it and icon, what the
 * record read of its refs, and what the page frame gives it (`doc.ts` `laidOut`): its place to jump to, on a shipped
 * area its number, and on a plan's decisions the reader's answers (`plan.ts` `withAnswers`).
 */
const SHARED = ['kind', 'key', 'heading', 'body', 'icon', 'resolved', 'anchor', 'n', 'replies'] as const;

/** Each kind's own keys, as the kernel takes them (`KIND_KEYS` in `kinds/keys.ts`; `recap.test.ts` holds the two equal). */
export const OWN_KEYS: Readonly<Record<(typeof RECAP_DRAWN)[number], readonly string[]>> = {
  lede: [],
  numbers: ['parts'],
  prose: ['parts'],
  asks: ['parts'],
  shipped: ['state', 'since', 'at', 'refs', 'lines', 'shots', 'shots_note', 'compare', 'chart', 'proof', 'asks', 'side', 'like', 'shape'],
  compare: ['parts', 'shape', 'like'],
  shots: ['parts', 'shape', 'show'],
  next: ['parts'],
  dates: ['parts'],
  provenance: ['read', 'unchecked', 'read_at', 'read_from', 'next_at'],
  decisions: ['parts', 'show'],
  stages: ['parts'],
  costs: ['parts', 'whole', 'basis', 'currency'],
  risks: ['parts', 'show'],
  leftout: ['parts'],
  unknowns: ['parts'],
  carried: ['parts', 'also'],
};

/** The block as the answer carried it, cut to what its kind draws, or null where it carries nothing to draw. */
export function recapOfAnswer(kind: (typeof RECAP_DRAWN)[number], result: unknown): Record<string, unknown> | null {
  if (!isRecord(result)) return null;
  const keep = [...SHARED, ...OWN_KEYS[kind]];
  const out = Object.fromEntries(keep.flatMap((k) => (Object.hasOwn(result, k) && result[k] !== undefined ? [[k, result[k]]] : [])));
  out.kind = kind;
  const says = OWN_KEYS[kind].some((k) => out[k] !== undefined) || (kind === 'lede' && typeof out.body === 'string' && out.body.trim() !== '');
  return says ? out : null;
}

const drawerFor = (kind: (typeof RECAP_DRAWN)[number]): KindDrawer => ({
  draw(result, opts) {
    const recap = recapOfAnswer(kind, result);
    if (!recap) return { segments: [], refusal: opts.nothing() };
    /* THE RAW IS THE HEADING AND THE KIND, which is all a degraded sibling or a held change compares; nothing in it is
       ever parsed back. */
    const raw = ['```' + kind + (typeof recap.heading === 'string' ? ` | ${recap.heading}` : ''), '```'].join('\n');
    const segment: Block & { recap: Record<string, unknown> } = {
      type: 'block',
      kind,
      ...(typeof recap.heading === 'string' ? { heading: recap.heading } : {}),
      rows: [],
      raw,
      start: 0,
      end: raw.length,
      recap,
    };
    return { segments: [segment], refusal: null };
  },
});

/** One drawer a kind, registered by name in `index.ts`. */
export const RECAP_DRAWERS: Readonly<Record<string, KindDrawer>> = Object.fromEntries(RECAP_DRAWN.map((k) => [k, drawerFor(k)]));

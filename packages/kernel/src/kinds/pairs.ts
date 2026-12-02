/**
 * TWO VERSIONS OF A PAGE, BLOCK BY BLOCK: what each block is called across versions, and every block of the two paired
 * by it, in the newer version's order with the dropped ones where they stood. `plan.ts` says what changed from it, and
 * the app lays two versions side by side with it (`@braindog/kernel/page-pairs`), so both read the one pairing.
 *
 * NOTHING HERE READS THE RECORD: it is two lists of blocks in and their pairs out, which is why the app may import it.
 */

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => v !== null && typeof v === 'object' && !Array.isArray(v);
const isList = (v: unknown): v is unknown[] => Array.isArray(v);

/** What a block is called across versions: its key, else its kind and heading, else its kind and place among its kind. */
export function blockIdentity(blocks: readonly unknown[]): string[] {
  const seen = new Map<string, number>();
  return blocks.map((b) => {
    if (!isObject(b)) return '';
    if (typeof b.key === 'string' && b.key !== '') return `key:${b.key}`;
    const base = `${String(b.kind)}:${typeof b.heading === 'string' ? b.heading.trim().toLowerCase() : ''}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}#${n}`;
  });
}

/** One block of each version under the same name, in the newer version's order with dropped ones where they stood. */
export type BlockPair = { id: string; before: Raw | null; after: Raw | null; same: boolean };

/** Every block of two versions, paired by what each is called (`blockIdentity`). */
export function pairBlocks(before: readonly unknown[], after: readonly unknown[]): BlockPair[] {
  const a = blockIdentity(before);
  const b = blockIdentity(after);
  const old = new Map(a.map((id, i) => [id, before[i] as Raw]));
  const out: BlockPair[] = [];
  const used = new Set<string>();
  let k = 0;
  const flushTo = (stop: number): void => {
    for (; k < stop; k++) {
      const id = a[k]!;
      if (!b.includes(id) && !used.has(id)) {
        used.add(id);
        out.push({ id, before: before[k] as Raw, after: null, same: false });
      }
    }
  };
  b.forEach((id, i) => {
    const at = a.indexOf(id);
    /* A NEW BLOCK TAKES THE PLACE OF A DROPPED ONE right where it stood, so the dropped one is said first. */
    flushTo(at >= 0 ? at : Math.min(a.length, k + 1));
    if (at >= 0) k = Math.max(k, at + 1);
    const was = old.get(id) ?? null;
    used.add(id);
    out.push({ id, before: was, after: after[i] as Raw, same: was !== null && same(was, after[i]) });
  });
  flushTo(a.length);
  return out;
}

/** Whether two blocks say the same, whatever order their keys were written in. */
export function same(x: unknown, y: unknown): boolean {
  if (x === y) return true;
  if (isList(x) && isList(y)) return x.length === y.length && x.every((v, i) => same(v, y[i]));
  if (isObject(x) && isObject(y)) {
    const kx = Object.keys(x).filter((k) => x[k] !== undefined);
    const ky = Object.keys(y).filter((k) => y[k] !== undefined);
    return kx.length === ky.length && kx.every((k) => same(x[k], y[k]));
  }
  return false;
}


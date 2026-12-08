/**
 * A PULSE THE RECORD LET WAIT FOR NEWS WRITES NO `bearer-time` LINE (8 Dec). An agent's bridge asks its pulse to wait up
 * to 45 seconds (`wait`, `pulse` in the record), and the record answers it the moment something for the run moves, with
 * `held` in the answer saying how it ended. Slow by design, as a held claim is, so it is not a slow call; a pulse that
 * did not wait is timed as every call is. The answer is read only for a pulse slow enough to be written, and only
 * through a copy, so the caller still gets the whole of it.
 */
export async function heldPulse(pathname: string, out: Response, ms: number, slowMs: number): Promise<boolean> {
  if (ms <= slowMs || out.status !== 200 || !/\/api\/+pulse\/*$/.test(pathname)) return false;
  const said = (await out
    .clone()
    .json()
    .catch(() => null)) as { value?: { held?: unknown } } | null;
  return typeof said?.value?.held === 'string';
}

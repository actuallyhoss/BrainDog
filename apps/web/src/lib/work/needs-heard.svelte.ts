/**
 * WHAT NEEDS YOU, AS WORK COUNTS IT (`needs.ts` `needsTotal`), held for the shell: the sidebar's Work badge, the phone's
 * tab and the dock say this number, so they never say 1 while Needs you lists 7. Today's tile and Work tell it as they
 * draw; on any other screen the shell counts it once the page is quiet (`needs-count.ts`). `null` until one is counted,
 * and the badge says what `boot` counted until then.
 */
const heard = $state<{ n: number | null; drawing: number }>({ n: null, drawing: 0 });

/** The count Work last worked out, or `null` before one. */
export const needsHeard = (): number | null => heard.n;

/** Told by whoever worked it out last. */
export function heardNeeds(n: number): void {
  heard.n = n;
}

/** Whether a screen that counts it itself is drawn now, so the shell does not read Work twice. */
export const needsDrawn = (): boolean => heard.drawing > 0;

/** Today's tile and Work hold this while drawn: `$effect(() => drawingNeeds())`. */
export function drawingNeeds(): () => void {
  heard.drawing += 1;
  return () => {
    heard.drawing -= 1;
  };
}

/**
 * A MONTH'S NAME AND ITS ONE LINE, for the screens that list the boards without drawing one (Pages), so they carry
 * none of the board's own code (`month.ts`).
 */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A month by its name, with its year where it is not this one: `December`, `November 2025`. */
export function monthSaid(month: string, today: string): string {
  const name = MONTHS[Number(month.slice(5, 7)) - 1] ?? month;
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`;
}

/** What a project's month comes to in a line: `3 shipped, 2 to check, 4 ship days`. */
export function monthLine(live: number, check: number, ships: number): string {
  return [`${live} shipped`, ...(check > 0 ? [`${check} to check`] : []), ...(ships > 0 ? [ships === 1 ? '1 ship day' : `${ships} ship days`] : [])].join(', ');
}

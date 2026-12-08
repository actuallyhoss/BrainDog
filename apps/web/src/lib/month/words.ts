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

/** What a project's month comes to in a line, its first three parts that are something: `3 shipped, 2 to check, 4 ship days`. */
export function monthLine(c: { live: number; check: number; building: number; planned: number }, ships: number): string {
  return [
    c.live > 0 ? `${c.live} shipped` : '',
    c.check > 0 ? `${c.check} to check` : '',
    c.building > 0 ? `${c.building} building` : '',
    ships > 0 ? (ships === 1 ? '1 ship day' : `${ships} ship days`) : '',
    c.planned > 0 ? `${c.planned} planned` : '',
  ]
    .filter((x) => x !== '')
    .slice(0, 3)
    .join(', ');
}

/** The open work a month leaves out of its counts, in one quiet line. */
export const undatedSaid = (n: number): string => `${n.toLocaleString('en-GB')} more with no day this month`;

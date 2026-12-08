/**
 * WHERE A MONTH BOARD IS: under its project's page, `/p/things%233/month`, or under Projects for every project,
 * `/p/projects/month`; `?m=2026-11` for a month gone. Its own file, so a page that only links to a board carries nothing
 * else of it.
 */

/** The address of every project's board, under the Projects page. */
export const EVERY_PROJECT = 'projects';

/** A project's month board, or every project's (`ref` null), for a month or this one. */
export const boardPath = (ref: string | null, month: string | null = null): string =>
  `/p/${ref === null ? EVERY_PROJECT : encodeURIComponent(ref)}/month${month === null ? '' : `?m=${month}`}`;

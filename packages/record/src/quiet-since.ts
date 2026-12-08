/**
 * Whether every line of the log written since a tab's version is a script's quiet run (`Version.quiet`).
 *
 * A QUIET RUN IS THE METER LINE A SCRIPT THAT WROTE, ASKED AND STOPPED NOTHING LEAVES ON ITS SCRIPT (`quiet: 1`,
 * `bookkeeping` in the kernel): the line `QUIET_RUN` in `index.ts` names, read the same way. The scheduled drain writes a
 * few every fifteen seconds, and each moved the version every open tab polls, so every tab asked its whole screen again
 * for a line no screen draws. `moved` already says `[]` for one, as it says for a question; this tells the two apart, so
 * a tab keeps every read it holds across the first and tells no screen.
 *
 * Asked only when `moved` is `[]`, so the lines above `since` are already known to be few (`MOVED_LINES_MOST`). False
 * when there are none: a version that did not move is not a quiet one.
 */

import type { Sql } from '@braindog/ports';

const QUIET = `COALESCE(e.kind = 'pull' AND substr(e.target, 1, 19) = 'declaration:script.' AND json_valid(e.to_v) AND json_type(e.to_v) = 'object'
  AND json_type(e.to_v, '$.quiet') IN ('integer', 'real') AND json_extract(e.to_v, '$.quiet') = 1, 0)`;

export function quietSince(sql: Sql, since: number): boolean {
  const said = sql.one<{ n: number; loud: number | null }>(`SELECT count(*) AS n, sum(CASE WHEN ${QUIET} THEN 0 ELSE 1 END) AS loud FROM event e WHERE e.rowid > ?`, since);
  return Number(said?.n ?? 0) > 0 && Number(said?.loud ?? 0) === 0;
}

/**
 * The kernel schema, migration 50: Claude Duet, the agent that checks in on its own (Duet build of 12 Dec).
 *
 * TWO THINGS, BOTH ADDITIVE, AND NO TABLE:
 *
 *   1. The next version of `register.session`, with `duet` among the `agent` values, after `windsurf`: an agent with no
 *      hooks that comes back to the record on its own every few hours, said "Claude Duet". No value is taken away, so
 *      every run is kept as it stands.
 *   2. The next version of `register.instructions`, with one more transition: `working` back to `seen`. An instruction a
 *      check-in agent took and did not answer before its lease ran out goes back to waiting (`releaseLeases` in
 *      `instruction.ts`), with a line on it saying who let it go. Every other transition is as it was.
 *
 * Its checks, its "since" mark and the lease itself are prefs and stamped fields, so they need no table.
 *
 * THE BODIES ARE SPLICED FROM MIGRATION 44'S BYTES, for 44's own reason: the two can never disagree about a field they
 * share, and 44's file is locked (`LOCK.json`). The seat is keyed on the checksums, so it can run twice, and an import
 * runs this seat after every file (`brainl.ts`).
 */

import { INSTRUCTIONS_BODY as INSTRUCTIONS_44, SESSION_BODY as SESSION_44 } from './0044_seat.ts';

/** The run's `agent` values as migration 44 left them, and with `duet` after the last named agent. */
const AGENTS_44 = '"values":["claude","codex","cursor","gemini","copilot","windsurf","other"]';
const AGENTS_50 = '"values":["claude","codex","cursor","gemini","copilot","windsurf","duet","other"]';

/** Where an instruction at work may go, as migration 44 left it, and with `seen` for a lease run out. */
const WORKING_44 = '"working":{"to":["done","needs_you","declined"]}';
const WORKING_50 = '"working":{"to":["done","needs_you","declined","seen"]}';

/** The runs list's next version: migration 44's body with `duet` among the agents. */
export const SESSION_BODY = SESSION_44.replace(AGENTS_44, AGENTS_50);

/** SHA-256 of `SESSION_BODY`, which is the `declaration.checksum` of any declaration with this body. */
const SESSION_CHECKSUM = 'b795ec9502e2c67e6092aef6228e5d6fc5f4f850ba329d610fb9b60ec1fdeac0';

/** The instructions list's next version: migration 44's body with `working` able to go back to `seen`. */
export const INSTRUCTIONS_BODY = INSTRUCTIONS_44.replace(WORKING_44, WORKING_50);

/** SHA-256 of `INSTRUCTIONS_BODY`. */
const INSTRUCTIONS_CHECKSUM = '39e3bd3f7a6b2198a36349630020b7e257ed10d3b033372ca2116d29c2df9fb7';

/** A fixed instant, because a migration's text cannot read the record's clock. */
const DECLARED = '2026-12-12T00:00:00.000Z';

/**
 * Makes this migration's bodies the active `register.session` and `register.instructions`, unless they already are, and
 * gives every run that has no `started` its own: migration 44's seat, carried forward.
 *
 * WHAT AN IMPORT RUNS AFTER EVERY FILE (`brainl.ts`), in place of migration 44's: a file written before this migration
 * carries 44's lists or older ones, and the file's declarations replace the table. Keyed on the checksums, so it
 * changes nothing the second time.
 */
export const SEAT_KERNEL_REGISTERS = `
UPDATE declaration SET superseded_at = '${DECLARED}' WHERE id = 'register.session' AND superseded_at IS NULL AND checksum <> '${SESSION_CHECKSUM}';
INSERT INTO declaration (id, version, kind, pack_id, body, checksum, retired, superseded_at, created_at)
  SELECT 'register.session', coalesce((SELECT max(version) FROM declaration WHERE id = 'register.session'), 0) + 1, 'register', 'kernel', '${SESSION_BODY}', '${SESSION_CHECKSUM}', 0, NULL, '${DECLARED}'
  WHERE NOT EXISTS (SELECT 1 FROM declaration WHERE id = 'register.session' AND superseded_at IS NULL);
UPDATE declaration SET superseded_at = '${DECLARED}' WHERE id = 'register.instructions' AND superseded_at IS NULL AND checksum <> '${INSTRUCTIONS_CHECKSUM}';
INSERT INTO declaration (id, version, kind, pack_id, body, checksum, retired, superseded_at, created_at)
  SELECT 'register.instructions', coalesce((SELECT max(version) FROM declaration WHERE id = 'register.instructions'), 0) + 1, 'register', 'kernel', '${INSTRUCTIONS_BODY}', '${INSTRUCTIONS_CHECKSUM}', 0, NULL, '${DECLARED}'
  WHERE NOT EXISTS (SELECT 1 FROM declaration WHERE id = 'register.instructions' AND superseded_at IS NULL);
UPDATE entry SET fields = json_set(fields, '$.started', created_at) WHERE register = 'session' AND json_extract(fields, '$.started') IS NULL;
`;

export default SEAT_KERNEL_REGISTERS;

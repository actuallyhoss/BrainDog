/**
 * The kernel schema, migration 49: `convo_line`, a Claude Code session kept as a conversation, and
 * `instruction_delivered`, when a run's bridge received what he told it (agents rewrite, 2 Dec 2026).
 *
 * `convo_line` IS ONE LINE A MOMENT OF ONE SESSION, written from what Claude Code handed the session's hooks and never
 * from its transcript file (`conversation.ts`): his ask, a step as a tool and a short label, a builder, the context
 * summarised, the answer. `run` is the session's row in the kernel's runs list; `lid` is the hook's own id for the line,
 * so a line sent twice is kept once; `seq` orders two lines of one instant. The kinds are a closed list, held here by
 * `CHECK` as every closed list is. `body` is JSON, already cut of keys, addresses and phone numbers by both sides.
 *
 * `data`, SO HIS EXPORT CARRIES HIS CONVERSATIONS, and a shape copy scrambles every text in them as it does every column
 * of his (`shape.ts`). Read by the owner in a browser alone; forgotten one conversation at a time.
 *
 * `instruction_delivered` IS `instruction_seen`'S EARLIER SIBLING (migration 42): one row per run whose bridge took an
 * instruction on a pulse, the first time, so a message reads Sent, Delivered, Read, Answered. `local`, as
 * `instruction_seen` is: a fact of this installation's sessions, which no file carries.
 *
 * ADDITIVE ONLY, `IF NOT EXISTS` and `OR IGNORE`, so it can run twice. The format is still 1: an older reader skips a
 * `data` table it has no shape for, as it skipped `sealed_file` (migration 45).
 */
export default `
CREATE TABLE IF NOT EXISTS convo_line (
  seq INTEGER PRIMARY KEY,
  run TEXT NOT NULL,
  lid TEXT NOT NULL,
  at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('start', 'ask', 'step', 'doing', 'plan', 'bstart', 'bend', 'answer', 'fail', 'compact', 'notice', 'permit', 'end', 'gap', 'model')),
  body TEXT NOT NULL CHECK (json_valid(body)),
  UNIQUE (run, lid)
);
CREATE INDEX IF NOT EXISTS convo_line_run_at ON convo_line (run, at, seq);
CREATE INDEX IF NOT EXISTS convo_line_at ON convo_line (at);
CREATE TABLE IF NOT EXISTS instruction_delivered (
  instruction TEXT NOT NULL,
  run TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY (instruction, run)
) WITHOUT ROWID;
INSERT OR IGNORE INTO dog_section (table_name, section) VALUES ('convo_line', 'data'), ('instruction_delivered', 'local');
`;

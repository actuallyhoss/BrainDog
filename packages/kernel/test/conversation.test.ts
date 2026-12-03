/**
 * A Claude Code session kept as a conversation (migration 49): lines read field by field, cut of keys, addresses and
 * phone numbers whatever sent them, kept once by their id, read in order and forgotten whole. Every text here is made up.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { applyMigrations } from '../src/migrate.ts';
import { clipText, cutText } from '../src/conversation-clean.ts';
import { CONVO_KEPT_DAYS, CONVO_PRUNE_MOST, convoLineOf, convoOf, convoRuns, forgetConvo, hasConvo, keepConvo, pruneConvo } from '../src/conversation.ts';
import { deliveredInstructions } from '../src/instruction.ts';
import { fixedClock, openSqlite } from './sqlite.ts';

const NOW = Date.UTC(2026, 11, 2, 10);
const at = (min: number) => new Date(NOW + min * 60_000).toISOString();

test('A KEY, A SECRET, AN ADDRESS AND A PHONE NUMBER ARE CUT, AND THE REST OF THE LINE STAYS', () => {
  assert.equal(cutText('deploy with STRIPE=sk_live_abcdefghijklmnop1234 now'), 'deploy with STRIPE=[hidden] now');
  assert.equal(cutText('PGPASSWORD=hunter2 psql'), 'PGPASSWORD=[hidden] psql');
  assert.equal(cutText('mysql --password=s3cret! -u root'), 'mysql --password=[hidden] -u root');
  assert.equal(cutText('curl -H "Authorization: Bearer abcDEF1234567890abcdefXYZ"'), 'curl -H "Authorization: Bearer [hidden]"');
  assert.equal(cutText('see https://bob:pa55@git.example.com/x'), 'see https://[hidden]@git.example.com/x');
  assert.equal(cutText('mail ana@example.org, clone git@github.com:acme/app.git'), 'mail [email], clone git@github.com:acme/app.git');
  assert.equal(cutText('ring +1 415 555 0134 or 0100 123 4567'), 'ring [phone] or [phone]');
  assert.equal(cutText('key AbC3dEf9GhI2jKl5MnO8pQr1StU4 here'), 'key [hidden] here');
});

test('WHAT ONLY LOOKS LIKE ONE STAYS: dates, times, versions, hashes, ids, prose about tokens', () => {
  for (const said of [
    'on 2026-12-02 at 10:30, build 1764700000, lines 1200-1450, version 1.2.3.4',
    'token: expired today, Basic settings and a Bearer token',
    'sha 0fcf93967285aa11bb and uuid 123e4567-e89b-12d3-a456-426614174000',
    'pnpm --filter @braindog/web test && git commit -m "Count each rule"',
  ])
    assert.equal(cutText(said), said);
});

test('A LONG TEXT IS HELD TO ITS MOST, ENDING ON A WORD', () => {
  const { text, cut } = clipText('word '.repeat(50), 40);
  assert.equal(cut, true);
  assert.ok(text.endsWith('word…') && [...text].length <= 40, text);
});

test('A LINE KEEPS ONLY THE FIELDS ITS KIND NAMES, EACH CUT AGAIN', () => {
  const line = convoLineOf(
    { id: 'l_abc123', t: at(1), k: 'step', tool: 'Bash', label: 'curl -u ana@example.org', g: 'run', ok: false, ms: 1200, size: 4096, output: 'the whole answer', err: 'token=Zx9fK2mQ8wLp4Rt7 refused' },
    NOW,
  );
  assert.deepEqual(line, {
    id: 'l_abc123',
    at: at(1),
    kind: 'step',
    body: { tool: 'Bash', label: 'curl -u [email]', g: 'run', ok: false, ms: 1200, size: 4096, err: 'token=[hidden] refused' },
  });
  assert.equal(convoLineOf({ id: 'l_abc124', t: at(1), k: 'transcript', text: 'x' }, NOW), null, 'an unknown kind is no line');
  assert.equal(convoLineOf({ t: at(1), k: 'ask', text: 'x' }, NOW), null, 'a line with no id is no line');
  assert.equal(convoLineOf({ id: 'l_abc125', t: at(60), k: 'ask', text: 'later' }, NOW)?.at, new Date(NOW).toISOString(), 'a time ahead of the clock is now');
});

test('LINES ARE KEPT ONCE BY THEIR ID, READ IN ORDER, AND FORGOTTEN WHOLE', async () => {
  const sql = openSqlite();
  await applyMigrations(sql, fixedClock(NOW));
  const lines = [
    { id: 'l_000001', t: at(0), k: 'start', src: 'startup', model: 'claude-test-1' },
    { id: 'l_000002', t: at(1), k: 'ask', text: 'Tidy the readme' },
    { id: 'l_000003', t: at(2), k: 'step', tool: 'Read', label: 'Read README.md', g: 'read', ok: true, size: 900 },
    { id: 'l_000004', t: at(3), k: 'answer', text: 'Done: the readme is shorter.' },
  ].map((l) => convoLineOf(l, NOW)!);
  assert.equal(keepConvo(sql, 'run_a', lines), 4);
  assert.equal(keepConvo(sql, 'run_a', lines.slice(2)), 0, 'a line sent again is kept once');
  assert.deepEqual(
    convoOf(sql, 'run_a').map((l) => l.kind),
    ['start', 'ask', 'step', 'answer'],
  );
  assert.deepEqual(convoOf(sql, 'run_a', { most: 2 }).map((l) => l.kind), ['step', 'answer'], 'the latest are kept when the read is held');
  assert.deepEqual(convoRuns(sql, at(-10)).map((r) => ({ ...r })), [{ run: 'run_a', n: 4, first: at(0), last: at(3) }]);
  assert.equal(hasConvo(sql, 'run_a'), true);
  assert.throws(() => sql.exec("INSERT INTO convo_line (run, lid, at, kind, body) VALUES ('run_a', 'l_x', ?, 'transcript', '{}')", at(4)), 'the kinds are a closed list');
  assert.equal(forgetConvo(sql, 'run_a'), 4);
  assert.equal(hasConvo(sql, 'run_a'), false);
  const section = sql.one<{ section: string }>("SELECT section FROM dog_section WHERE table_name = 'convo_line'");
  assert.equal(section?.section, 'data', 'his export carries his conversations');
  sql.close();
});

test('A BRIDGE TAKING AN INSTRUCTION ON A PULSE IS KEPT ONCE A RUN', async () => {
  const sql = openSqlite();
  await applyMigrations(sql, fixedClock(NOW));
  assert.equal(deliveredInstructions(sql, ['row_1', 'row_2'], 'S7', NOW), 2);
  assert.equal(deliveredInstructions(sql, ['row_1'], 'S7', NOW + 60_000), 0);
  assert.equal(sql.one<{ at: string }>("SELECT at FROM instruction_delivered WHERE instruction = 'row_1'")?.at, new Date(NOW).toISOString());
  sql.close();
});

test('A LINE IS KEPT NINETY DAYS: an hourly sweep lets the older go, the oldest first and a few thousand at a time', async () => {
  const sql = openSqlite();
  await applyMigrations(sql, fixedClock(NOW));
  const day = 86_400_000;
  const old = NOW - (CONVO_KEPT_DAYS + 1) * day;
  for (let i = 0; i < CONVO_PRUNE_MOST + 3; i++)
    sql.exec("INSERT INTO convo_line (run, lid, at, kind, body) VALUES ('run_old', ?, ?, 'step', '{}')", `l_${String(i).padStart(6, '0')}`, new Date(old + i).toISOString());
  sql.exec("INSERT INTO convo_line (run, lid, at, kind, body) VALUES ('run_new', 'l_000001', ?, 'ask', '{}')", new Date(NOW - (CONVO_KEPT_DAYS - 1) * day).toISOString());
  assert.equal(pruneConvo(sql, NOW), CONVO_PRUNE_MOST, 'no more than its most in one sweep');
  assert.equal(pruneConvo(sql, NOW), 3, 'the next sweep takes the rest');
  assert.equal(pruneConvo(sql, NOW), 0);
  assert.equal(hasConvo(sql, 'run_old'), false);
  assert.deepEqual(convoOf(sql, 'run_new').map((l) => l.kind), ['ask'], 'a line inside the ninety days stays');
  sql.close();
});

test('AN ASK IS HIS WORDS ALONE: a turn the client wrote is no line, and its notes come out of one he typed', () => {
  const now = Date.parse('2026-12-03T08:00:00Z');
  assert.equal(convoLineOf({ id: 'ask-0001', t: '2026-12-03T07:49:00Z', k: 'ask', text: '<task-notification>\n<status>completed</status>\n</task-notification>' }, now), null);
  assert.equal(convoLineOf({ id: 'ask-0002', t: '2026-12-03T07:49:00Z', k: 'ask', text: '<system-reminder>a note</system-reminder> Ship it' }, now)?.body.text, 'Ship it');
  assert.equal(convoLineOf({ id: 'ask-0003', t: '2026-12-03T07:49:00Z', k: 'ask', text: 'Look at <b>this</b>' }, now)?.body.text, 'Look at <b>this</b>');
});

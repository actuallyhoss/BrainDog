/**
 * A session kept as a conversation (`convo.ts`, `convo-send.ts`): each hook event made into one small line from what
 * the event hands the hook, cut of keys, addresses and phone numbers before it is written, a tool's answer kept as its
 * size, and sent from the spool with every line once. The transcript is never read: here its path names a folder, which
 * any read would throw on, and a file of words the lines must never hold.
 *
 * Every event here is made up in the shape Claude Code 2.1.334 sends (measured 2 Dec 2026, `docs/48-SPEC-CLI.md`).
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// @ts-expect-error The gate is plain JavaScript with no declarations.
import { transcriptReads } from '../../../tools/gates/no-transcript.mjs';
import { bridgePath, commandWords, linesOf, nowPath, offPath, say, sentPath, spool, spoolPath, startedPath, stepOf, SPOOL_MOST, urgentLine, wherePath } from '../src/convo.ts';
import { batchesOf, claimConvo, CONVO_KEEP_MS, flushConvo, INFLIGHT_MS, inflightPath, pruneConvo, SEND_BYTES, SEND_MOST, sendBy, settleConvo, slotOf, slotsOut, STALE_MS, type Sent } from '../src/convo-send.ts';
import { hookFlush, sessionPath, writeSession } from '../src/hooks.ts';
import { keyPrint } from '../src/http.ts';
import { fileId, pruneInboxes, sessionsDir } from '../src/inbox-file.ts';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(APP, '..', '..');
const scratch = mkdtempSync(join(tmpdir(), 'braindog-convo-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const folder = (name: string) => {
  const dir = join(scratch, `${name}${String(n++)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};

const ID = '6f1c2d3e-0000-4000-8000-00000000abcd';
const CWD = '/work/portage';
/* THE TRANSCRIPT: a folder, so a read throws, holding a file of words no line may carry. */
const TRANSCRIPT = folder('transcript');
writeFileSync(join(TRANSCRIPT, 'words.txt'), 'never-in-a-line');
const base = (name: string, more: Record<string, unknown> = {}) => ({ session_id: ID, transcript_path: TRANSCRIPT, cwd: CWD, permission_mode: 'default', hook_event_name: name, ...more });

const HOST = 'https://record.example/made-up';
const DAY = 24 * 60 * 60_000;
/** A machine signed in to the made-up host, a login good for `days`, with session `id`'s file as the start hook writes it. */
function signedIn(env: { XDG_CONFIG_HOME: string }, days = 30, id: string | null = ID, cwd = CWD) {
  mkdirSync(join(env.XDG_CONFIG_HOME, 'braindog'), { recursive: true });
  const expires = new Date(Date.now() + days * DAY).toISOString();
  writeFileSync(join(env.XDG_CONFIG_HOME, 'braindog', 'hosts.json'), JSON.stringify({ default: HOST, hosts: { [HOST]: { token: { value: 'rec_made-up-never-sent', expires, label: 'test' } } } }));
  if (id !== null) writeSession(sessionPath(env, cwd, id), { host: HOST, spoken: 'S7', client_id: id, head_at_start: null, at: new Date().toISOString() });
}

test('each event is one small line, from its own fields alone', () => {
  assert.deepEqual(linesOf(base('SessionStart', { source: 'startup', model: 'claude-test-1' })), [{ k: 'start', src: 'startup', model: 'claude-test-1' }]);
  assert.deepEqual(linesOf(base('UserPromptSubmit', { prompt: 'Look at [Image #1] and fix the header' })), [{ k: 'ask', text: 'Look at [Image #1] and fix the header', pics: 1 }]);
  assert.deepEqual(linesOf(base('UserPromptSubmit', { prompt: '/review the branch' }))[0]!.cmd, true);
  /* A TURN THE CLIENT WROTE IS NO ASK; one with his words keeps only them. */
  assert.deepEqual(linesOf(base('UserPromptSubmit', { prompt: '<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n</task-notification>' })), []);
  assert.deepEqual(linesOf(base('UserPromptSubmit', { prompt: '<system-reminder>a note</system-reminder>\nShip it' })), [{ k: 'ask', text: 'Ship it' }]);
  const read = linesOf(base('PostToolUse', { tool_name: 'Read', tool_input: { file_path: `${CWD}/src/app.ts` }, tool_response: { type: 'text', file: { content: 'x'.repeat(500) } }, duration_ms: 12 }));
  assert.deepEqual(read, [{ k: 'step', tool: 'Read', g: 'read', label: 'Read app.ts', file: 'src/app.ts', ok: true, ms: 12, size: JSON.stringify({ type: 'text', file: { content: 'x'.repeat(500) } }).length }]);
  assert.deepEqual(linesOf(base('PostToolUseFailure', { tool_name: 'Bash', tool_input: { command: 'pnpm test' }, error: 'Exit code 1\nmore', is_interrupt: false, duration_ms: 900 }))[0], {
    k: 'step',
    tool: 'Bash',
    g: 'run',
    label: 'pnpm test',
    ok: false,
    ms: 900,
    size: 'Exit code 1\nmore'.length,
    err: 'Exit code 1',
  });
  assert.deepEqual(linesOf(base('SubagentStart', { agent_id: 'a1', agent_type: 'Explore' })), [{ k: 'bstart', a: 'a1', name: 'Explore' }]);
  assert.deepEqual(linesOf(base('SubagentStop', { agent_id: 'a1', agent_type: 'Explore', last_assistant_message: 'Found two callers.', stop_hook_active: false })), [
    { k: 'bend', a: 'a1', name: 'Explore', report: 'Found two callers.' },
  ]);
  assert.deepEqual(linesOf(base('SubagentStop', { agent_id: 'a2', agent_type: '', last_assistant_message: 'summary' })), [], "a compaction's summariser is no builder");
  assert.deepEqual(linesOf(base('Stop', { last_assistant_message: 'Done: the header is fixed.', stop_hook_active: false })), [{ k: 'answer', text: 'Done: the header is fixed.' }]);
  assert.deepEqual(linesOf(base('Stop', { agent_id: 'a1', last_assistant_message: 'x' })), [], "a builder's stop is not the session's answer");
  assert.deepEqual(linesOf(base('PreCompact', { trigger: 'auto', custom_instructions: '' })), [{ k: 'compact', phase: 'pre', trigger: 'auto' }]);
  assert.deepEqual(linesOf(base('PostCompact', { trigger: 'manual', compact_summary: 'abcd' })), [{ k: 'compact', phase: 'post', trigger: 'manual', size: 4 }]);
  assert.deepEqual(linesOf(base('Notification', { notification_type: 'permission_prompt', message: 'Claude needs your permission to use Bash' })), [
    { k: 'notice', type: 'permission_prompt', text: 'Claude needs your permission to use Bash' },
  ]);
  assert.deepEqual(linesOf(base('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue or green?', options: [{ label: 'Blue' }, { label: 'Green' }] }] } })), [
    { k: 'doing', tool: 'AskUserQuestion', label: 'Asking you', q: 'Blue or green?', opts: ['Blue', 'Green'] },
  ]);
  assert.deepEqual(linesOf(base('PreToolUse', { tool_name: 'Read', tool_input: {} })), [], 'before a tool, only what says what it is doing');
  assert.deepEqual(linesOf(base('StopFailure', { error: 'rate_limit', error_details: 'Too many requests.' })), [{ k: 'fail', text: 'Too many requests.', why: 'rate_limit' }]);
  assert.deepEqual(linesOf(base('PostModelSwitch', { from_model: 'model-a', to_model: 'model-b' })), [{ k: 'model', from: 'model-a', to: 'model-b' }]);
  assert.deepEqual(linesOf(base('SessionEnd', { reason: 'other' })), [], 'the end hook says the end itself');
});

test('a step says what it was, and the card it left', () => {
  assert.deepEqual(stepOf('Bash', { command: 'cd site && npx wrangler deploy --env prod', description: 'Deploy the site' }, undefined, CWD), {
    g: 'dep',
    label: 'npx wrangler deploy',
    d: 'Deploy the site',
    card: { kind: 'deploy', what: 'Deploy the site' },
  });
  /* A PROJECT'S OWN DEPLOY SCRIPT AND A PUSH TO A RELEASE BRANCH ARE DEPLOYS; A DRY RUN, A TEST AND AN ORDINARY PUSH ARE NOT. */
  for (const command of [
    'node tools/ship/deploy.mjs',
    'cd app && node ./scripts/deploy-site.mjs --env prod',
    'bun run scripts/deploy.ts',
    'deno run -A tools/release.ts',
    './deploy.sh',
    './scripts/web-deploy',
    'bash scripts/deploy.sh',
    'sh -e release.sh',
    'git push origin main:production',
    'git push origin production',
    'git push --force-with-lease origin HEAD:refs/heads/prod',
    'git fetch && git push origin +main:live',
    'git push origin release',
  ])
    assert.equal(stepOf('Bash', { command }, undefined, CWD).g, 'dep', command);
  for (const command of [
    'node tools/ship/deploy.mjs --dry-run',
    'npx wrangler deploy --dry',
    './deploy.sh --dry-run',
    'git push -n origin main:production',
    'git push origin main',
    'git push live main',
    'git push origin prod-hotfix',
    'node --test test/deploy.test.ts',
    'node scripts/pre-deploy-check.mjs',
    'pnpm build && node scripts/release-notes.py',
    'cat deploy.sh',
    'node deploy.py',
  ])
    assert.equal(stepOf('Bash', { command }, undefined, CWD).g, 'run', command);
  assert.equal(stepOf('Read', { file_path: '/tmp/shot.png' }, undefined, CWD).card?.kind, 'shot');
  assert.deepEqual(stepOf('mcp__plugin_slack_slack__slack_send_message_draft', { channel: 'general' }, undefined, CWD).card, { kind: 'draft', where: 'Slack', to: 'general' });
  assert.deepEqual(stepOf('mcp__braindog__propose', { question: 'Ship on Friday?' }, undefined, CWD).card, { kind: 'asks', q: 'Ship on Friday?' });
  const builder = stepOf('Agent', { description: 'Find the slow call', subagent_type: 'Explore', prompt: 'never kept' }, { agentId: 'a9', totalToolUseCount: 7, totalTokens: 1234, totalDurationMs: 61000, content: [{ type: 'text', text: 'never kept' }] }, CWD);
  assert.deepEqual(builder, { g: 'build', label: 'Builder: Find the slow call', bname: 'Find the slow call', ba: 'a9', bsteps: 7, btok: 1234, bms: 61000 });
  assert.equal(commandWords('FOO=bar pnpm --filter web test'), 'pnpm');
  assert.equal(commandWords('git commit -m "Fix it"'), 'git commit');
  assert.equal(commandWords('export TOKEN=abc && node scripts/run.mjs --fast'), 'node run.mjs');
  /* THE LINE BEFORE A COMMAND IS CUT like every other: a bare key as its second or third word never reaches the spool. */
  for (const key of ['sk_live_abcdefghijklmnop1234', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789', 'AKIAABCDEFGHIJKLMNOP']) {
    const [line] = linesOf({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: `made-up-cli login ${key}` } });
    assert.equal(String(line!.label).includes(key), false, String(line!.label));
    assert.match(String(line!.label), /^Running made-up-cli login /u);
  }
  assert.equal(linesOf({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: '"$(cat x)"' } })[0]!.label, 'Running a command');
});

test('a hook writes its line cut, never the answer, never the transcript', () => {
  const dir = folder('sessions');
  const env = { XDG_CONFIG_HOME: dir };
  signedIn(env);
  const where = sessionsDir(env);
  const said = (event: Record<string, unknown>) => say(JSON.stringify(event), env, where, fileId, undefined);
  assert.equal(said(base('UserPromptSubmit', { prompt: 'Deploy with STRIPE=sk_live_abcdefghijklmnop1234 and mail ana@example.org or ring +1 415 555 0134' })), 1);
  assert.equal(said(base('PostToolUse', { tool_name: 'Bash', tool_input: { command: 'cat .env' }, tool_response: { stdout: 'API_KEY=zx9fK2mQ8wLp4Rt7Yb', stderr: '' } })), 1);
  const text = readFileSync(spoolPath(where, fileId(ID)), 'utf8');
  const lines = text.trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);
  assert.equal(lines[0]!.text, 'Deploy with STRIPE=[hidden] and mail [email] or ring [phone]');
  for (const word of ['sk_live', 'ana@example.org', '555 0134', 'zx9fK2mQ8wLp4Rt7Yb', 'never-in-a-line', TRANSCRIPT]) assert.equal(text.includes(word), false, `the spool holds ${word}`);
  assert.ok(lines.every((l) => typeof l.id === 'string' && typeof l.t === 'string'));

  /* HIS SWITCH OFF HERE, or the environment's: nothing is written. */
  writeFileSync(offPath(where), new Date().toISOString());
  assert.equal(said(base('UserPromptSubmit', { prompt: 'One more' })), 0);
  rmSync(offPath(where));
  assert.equal(say(JSON.stringify(base('UserPromptSubmit', { prompt: 'One more' })), { ...env, BRAINDOG_CONVERSATIONS: 'off' }, where, fileId, undefined), 0);
  assert.equal(said({ hook_event_name: 'Stop' }), 0, 'an event naming no session writes nothing');
  assert.equal(say('not json', env, where, fileId, undefined), 0);
});

test('NOTHING IS WRITTEN THAT CANNOT BE SENT: not signed in, signed out, or no session file for it', () => {
  const env = { XDG_CONFIG_HOME: folder('unsent') };
  const where = sessionsDir(env);
  const ask = JSON.stringify(base('UserPromptSubmit', { prompt: 'Rename the button' }));
  const files = () => (existsSync(where) ? readdirSync(where).filter((f) => f.includes('.convo.')) : []);
  assert.equal(say(ask, env, where, fileId, undefined), 0, 'never signed in');
  /* A SESSION FILE AND NO SIGN-IN, then a login that expired: signed out, either way. */
  writeSession(sessionPath(env, CWD, ID), { host: HOST, spoken: 'S7', client_id: ID, head_at_start: null, at: new Date().toISOString() });
  assert.equal(say(ask, env, where, fileId, undefined), 0, 'no hosts file');
  signedIn(env, -1);
  assert.equal(say(ask, env, where, fileId, undefined), 0, 'a login that expired');
  assert.deepEqual(files(), []);
  /* SIGNED IN, BUT ANOTHER SESSION: the start hook wrote no file for this one. */
  signedIn(env, 30, null);
  assert.equal(say(JSON.stringify({ ...base('UserPromptSubmit', { prompt: 'Hi' }), session_id: 'another-made-up-session' }), env, where, fileId, undefined), 0);
  assert.deepEqual(files(), []);
  /* ITS OWN FILE: written, and still when its shell moved to another folder. */
  assert.equal(say(ask, env, where, fileId, undefined), 1);
  assert.equal(say(JSON.stringify(base('UserPromptSubmit', { prompt: 'And the header', cwd: `${CWD}/apps/web` })), env, where, fileId, undefined), 1);
  assert.deepEqual(files().sort(), [`${fileId(ID)}.convo.jsonl`, `${fileId(ID)}.convo.where`]);
});

test('A START WAITS FOR THE START HOOK to write the session file, and writes its line then', async () => {
  const env = { XDG_CONFIG_HOME: folder('start') };
  signedIn(env, 30, null);
  const where = sessionsDir(env);
  const file = sessionPath(env, CWD, ID);
  mkdirSync(dirname(file), { recursive: true });
  /* THE START HOOK, in a process of its own, as Claude Code runs it beside this one, writing the file 600 ms on. */
  const body = JSON.stringify({ host: HOST, spoken: 'S7', client_id: ID, head_at_start: null, at: new Date().toISOString() });
  const hook = spawn(process.execPath, ['-e', `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(body)}), 600)`], { stdio: 'ignore' });
  const closed = new Promise((done) => hook.on('close', done));
  const began = Date.now();
  assert.equal(say(JSON.stringify(base('SessionStart', { source: 'startup' })), env, where, fileId, undefined), 1);
  assert.ok(Date.now() - began >= 500, 'it did not wait');
  await closed;
});

test('A RUN ANOTHER KEY OWNS IS NOT TAKEN AS SENT: the lines stay, aging, then go as a gap said once', async () => {
  const theirs = sendBy(async () => ({ ok: true, value: { run: null, kept: 0, dropped: 2, off: false } }));
  assert.deepEqual(await theirs([]), { ok: false, retry: true });
  const dir = folder('their-run');
  const fid = fileId(ID);
  const now = Date.now();
  spool(dir, fid, [{ k: 'ask', text: 'One' }, { k: 'answer', text: 'Two' }], now);
  assert.deepEqual(await flushConvo(dir, fid, theirs, now), { sent: 0, left: 2, off: false });
  assert.equal(existsSync(sentPath(dir, fid)), false, 'said sent');
  /* NOT REWRITTEN WHEN NOTHING WENT, so its time is how long the lines have waited. */
  const claimed = join(dir, `${fid}.convo.claimed`);
  const day = new Date(now - DAY);
  utimesSync(claimed, day, day);
  await flushConvo(dir, fid, theirs, now);
  assert.equal(Math.round(statSync(claimed).mtimeMs / 1000), Math.round(day.getTime() / 1000));
  /* PAST STALE_MS THEY GO AS ONE GAP; a gap no one takes either is not said again, and nothing is left waiting. */
  const sent: Record<string, unknown>[][] = [];
  const still: Parameters<typeof flushConvo>[2] = async (lines) => (sent.push(lines), theirs(lines));
  const old = new Date(now - STALE_MS - 1000);
  utimesSync(claimed, old, old);
  await flushConvo(dir, fid, still, now);
  assert.deepEqual(sent[0]!.map((l) => [l.k, l.n]), [['gap', 2]]);
  utimesSync(claimed, old, old);
  assert.deepEqual(await flushConvo(dir, fid, still, now), { sent: 0, left: 0, off: false });
  assert.equal(sent.length, 1);
  assert.equal(existsSync(claimed), false);
});

test('THE CONVERSATION FILES NEVER PILE UP: three days quiet, or past the cap, the quietest first', () => {
  const env = { XDG_CONFIG_HOME: folder('prune') };
  const dir = sessionsDir(env);
  mkdirSync(dir, { recursive: true });
  const now = Date.now();
  const make = (fid: string, ago: number, bytes = 10) => {
    for (const end of ['convo.jsonl', 'convo.where', 'convo.claimed']) {
      const f = join(dir, `${fid}.${end}`);
      writeFileSync(f, 'x'.repeat(bytes));
      utimesSync(f, new Date(now - ago), new Date(now - ago));
    }
  };
  make('quiet', CONVO_KEEP_MS + 60_000);
  make('busy', 60_000);
  /* ONE FILE TOUCHED LATELY KEEPS THE SESSION'S FILES. */
  make('resumed', CONVO_KEEP_MS + 60_000);
  writeFileSync(spoolPath(dir, 'resumed'), 'x');
  writeFileSync(join(dir, 'abc.json'), '{}');
  pruneInboxes(env, now);
  const left = () => readdirSync(dir).sort();
  assert.deepEqual(left(), ['abc.json', 'busy.convo.claimed', 'busy.convo.jsonl', 'busy.convo.where', 'resumed.convo.claimed', 'resumed.convo.jsonl', 'resumed.convo.where']);
  /* PAST THE CAP: whole sessions, the one quiet longest first, until the rest fit. */
  make('big', 120_000, 400);
  pruneConvo(dir, now, 100);
  assert.deepEqual(left(), ['abc.json', 'busy.convo.claimed', 'busy.convo.jsonl', 'busy.convo.where', 'resumed.convo.claimed', 'resumed.convo.jsonl', 'resumed.convo.where']);
  pruneConvo(dir, now, 40);
  assert.deepEqual(left(), ['abc.json', 'resumed.convo.claimed', 'resumed.convo.jsonl', 'resumed.convo.where']);
});

test('EACH SESSION IS SENT WITH ITS OWN KEY: another key\'s is left waiting, and no run keeps the lines', async (t) => {
  const seen: { texts: string[]; session: string | undefined }[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => (body += c));
    req.on('end', () => {
      const lines = ((JSON.parse(body || '{}') as { lines?: { text?: string }[] }).lines ?? []).map((l) => l.text ?? '');
      seen.push({ texts: lines, session: req.headers['x-braindog-session'] as string | undefined });
      const run = req.headers['x-braindog-session'] === 'S9' ? null : 'S7';
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, value: { run, kept: run === null ? 0 : lines.length, dropped: run === null ? lines.length : 0, off: false } }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise<void>((done) => (server.closeAllConnections(), server.close(() => done()))));
  const base_ = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  const env = { XDG_CONFIG_HOME: folder('keys'), BRAINDOG_HOST: base_, BRAINDOG_TOKEN: 'rec_made-up-this-profile' };
  const dir = sessionsDir(env);
  const work = folder('work');
  const sessions = [
    { id: 'mine-made-up', spoken: 'S7', key: keyPrint('rec_made-up-this-profile'), text: 'Mine' },
    { id: 'theirs-made-up', spoken: 'S8', key: keyPrint('rec_made-up-other-profile'), text: 'Theirs' },
    { id: 'gone-made-up', spoken: 'S9', key: keyPrint('rec_made-up-this-profile'), text: 'Gone' },
  ];
  for (const s of sessions) {
    writeSession(sessionPath(env, work, s.id), { host: base_, spoken: s.spoken, client_id: s.id, head_at_start: null, at: new Date().toISOString(), key: s.key });
    spool(dir, fileId(s.id), [{ k: 'ask', text: s.text }], Date.now());
    writeFileSync(wherePath(dir, fileId(s.id)), JSON.stringify({ id: s.id, cwd: work }));
  }
  assert.equal(await hookFlush(env, 10_000), 1);
  assert.deepEqual(seen.map((c) => [c.session, c.texts]).sort(), [['S7', ['Mine']], ['S9', ['Gone']]], 'another key\'s lines were sent with this one');
  const waits = (id: string) => existsSync(spoolPath(dir, fileId(id))) || existsSync(join(dir, `${fileId(id)}.convo.claimed`));
  assert.deepEqual(sessions.map((s) => [s.text, waits(s.id), existsSync(sentPath(dir, fileId(s.id)))]), [
    ['Mine', false, true],
    ['Theirs', true, false],
    ['Gone', true, false],
  ]);
});

test('a send takes every line once; a host away keeps them; his switch off empties the spool and stops the hooks', async () => {
  const dir = folder('send');
  const fid = fileId(ID);
  const now = Date.now();
  spool(dir, fid, [{ k: 'ask', text: 'One' }, { k: 'answer', text: 'Two' }], now);
  const got: Record<string, unknown>[][] = [];
  let answer: Sent = { ok: false, retry: true };
  const send = async (lines: Record<string, unknown>[]): Promise<Sent> => {
    got.push(lines);
    return answer;
  };
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 0, left: 2, off: false });
  spool(dir, fid, [{ k: 'ask', text: 'Three' }], now);
  answer = { ok: true, off: false };
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 2, left: 0, off: false }, 'the claimed lines go first');
  assert.deepEqual(got[1]!.map((l) => l.text), ['One', 'Two']);
  assert.equal(got[0]![0]!.id, got[1]![0]!.id, 'a line sent again keeps its id');
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 1, left: 0, off: false });
  assert.ok(existsSync(sentPath(dir, fid)));
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 0, left: 0, off: false }, 'nothing waiting sends nothing');
  assert.equal(got.length, 3);

  spool(dir, fid, [{ k: 'ask', text: 'Four' }], now);
  answer = { ok: true, off: true };
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 0, left: 0, off: true });
  assert.equal(existsSync(spoolPath(dir, fid)), false);
  assert.ok(existsSync(offPath(dir)));
});

test('lines a full spool could not take are said as a gap, never fetched', async () => {
  const dir = folder('gap');
  const fid = fileId(ID);
  const now = Date.now();
  writeFileSync(spoolPath(dir, fid), `${'x'.repeat(SPOOL_MOST)}\n`);
  assert.equal(spool(dir, fid, [{ k: 'ask', text: 'Lost' }, { k: 'answer', text: 'Lost too' }], now), 0);
  writeFileSync(spoolPath(dir, fid), '');
  spool(dir, fid, [{ k: 'ask', text: 'Kept' }], now);
  const got: Record<string, unknown>[][] = [];
  await flushConvo(dir, fid, async (lines) => (got.push(lines), { ok: true, off: false }), now);
  assert.deepEqual(got[0]!.map((l) => [l.k, l.n ?? l.text]), [['gap', 2], ['ask', 'Kept']]);
});

test('a call carries at most 500 lines and half the host\'s body ceiling', () => {
  const small = Array.from({ length: 1200 }, (_, i) => ({ id: `l${String(i)}`, k: 'step' }));
  assert.deepEqual(batchesOf(small).map((b) => b.length), [SEND_MOST, SEND_MOST, 200]);
  const big = Array.from({ length: 40 }, (_, i) => ({ id: `a${String(i)}`, k: 'answer', text: 'y'.repeat(32_000) }));
  const calls = batchesOf(big);
  assert.ok(calls.length > 1 && calls.every((b) => Buffer.byteLength(JSON.stringify(b)) <= SEND_BYTES + b.length), calls.map((b) => b.length).join(','));
  assert.equal(calls.flat().length, 40);
});

test('a refusal for good stops the sending, and one that passes keeps the lines', async () => {
  const gone = sendBy(async () => ({ ok: false, refusal: { code: 'ROUTE_UNKNOWN' } }));
  assert.deepEqual(await gone([]), { ok: false, retry: false });
  const away = sendBy(async () => ({ ok: false, refusal: { code: 'UNREACHABLE' } }));
  assert.deepEqual(await away([]), { ok: false, retry: true });
  const off = sendBy(async () => ({ ok: true, value: { run: 'S1', kept: 0, dropped: 1, off: true } }));
  assert.deepEqual(await off([]), { ok: true, off: true });
  const kept = sendBy(async () => ({ ok: true, value: { run: 'S1', kept: 1, dropped: 0, off: false } }));
  assert.deepEqual(await kept([]), { ok: true, off: false });
});

test('EVERY PROCESS THE COMMAND STARTS IN THE BACKGROUND HIDES ITS WINDOW on Windows', () => {
  const src = join(APP, 'src');
  let detached = 0;
  for (const name of readdirSync(src).filter((n) => n.endsWith('.ts'))) {
    const code = readFileSync(join(src, name), 'utf8');
    for (const m of code.matchAll(/spawn\(([^;]*?)\}\)/gsu)) {
      if (!/detached:\s*true/u.test(m[1]!)) continue;
      detached++;
      assert.match(m[1]!, /windowsHide:\s*true/u, `a detached start in ${name} shows a console window`);
    }
  }
  assert.ok(detached >= 4, `only ${String(detached)} detached starts found`);
});

test('the hook script writes the line through the hook entry alone, and no file of the conversation names the transcript', () => {
  const dir = folder('script');
  const env = { PATH: process.env.PATH ?? '', HOME: dir, XDG_CONFIG_HOME: dir };
  signedIn(env);
  const where = sessionsDir({ XDG_CONFIG_HOME: dir });
  mkdirSync(where, { recursive: true });
  /* SENT JUST NOW, so the hook starts no send of its own. */
  writeFileSync(sentPath(where, fileId(ID)), new Date().toISOString());
  const ran = spawnSync('sh', [join(APP, 'hooks', 'braindog-hook.sh'), 'say'], { input: JSON.stringify(base('UserPromptSubmit', { prompt: 'Rename the button' })), env, encoding: 'utf8' });
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(ran.stdout, '', 'the hook said nothing to the session');
  const kept = readFileSync(spoolPath(where, fileId(ID)), 'utf8');
  assert.equal((JSON.parse(kept.trim()) as { text: string }).text, 'Rename the button');
  for (const rel of ['apps/cli/src/convo.ts', 'apps/cli/src/convo-send.ts', 'apps/cli/src/inbox-file.ts', 'packages/kernel/src/conversation-clean.ts'])
    assert.deepEqual((transcriptReads as (t: string, r: string) => unknown[])(readFileSync(join(ROOT, rel), 'utf8'), rel), [], rel);
});

/* 8 December: the bridge's pulse carries the session's lines to a record that takes them, and a line he is waiting on
   goes at once; the rest ride the next pulse, and no hook starts a send of its own while a bridge carries them. */
test('A PULSE CARRIES THE LINES: claimed into an in-flight file of its own, gone once taken, sent again when not, and never in the way of another sender', async () => {
  const dir = folder('carry');
  const fid = fileId(ID);
  const now = Date.now();
  const [p1, p2, p3, p4, p5, p6] = [1, 2, 3, 4, 5, 6].map((n) => slotOf(n));
  spool(dir, fid, [{ k: 'ask', text: 'One' }, { k: 'step', tool: 'Read', label: 'Read a.ts' }], now);
  const first = claimConvo(dir, fid, p1!, new Set([p1!]), now);
  assert.deepEqual(first.map((l) => l.k), ['ask', 'step']);
  assert.ok(existsSync(inflightPath(dir, fid, p1!)));
  assert.equal(existsSync(spoolPath(dir, fid)), false);

  /* WHILE THE PULSE IS OUT, the end hook's send takes what was spooled since, and leaves the pulse's lines alone. */
  spool(dir, fid, [{ k: 'answer', text: 'Done' }], now);
  const got: Record<string, unknown>[][] = [];
  const send = async (lines: Record<string, unknown>[]): Promise<Sent> => {
    got.push(lines);
    return { ok: true, off: false };
  };
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 1, left: 0, off: false });
  assert.deepEqual(got[0]!.map((l) => l.text), ['Done']);
  assert.ok(existsSync(inflightPath(dir, fid, p1!)), 'another sender took the lines of a pulse still out');

  /* A NEWER PULSE BESIDE IT, while it waits: only what came since, in a file of its own. */
  spool(dir, fid, [{ k: 'doing', tool: 'AskUserQuestion', label: 'Asking you', q: 'Blue?' }], now);
  assert.deepEqual(claimConvo(dir, fid, p2!, new Set([p1!, p2!]), now).map((l) => l.k), ['doing']);
  settleConvo(dir, fid, p1!, { ok: true, off: false }, now);
  settleConvo(dir, fid, p2!, { ok: true, off: false }, now);
  assert.deepEqual(slotsOut(dir, fid), []);

  /* NOT TAKEN (the host away): this bridge's next pulse carries them again first, the same ids, and what was spooled
     since behind them. */
  spool(dir, fid, [{ k: 'ask', text: 'Two' }], now);
  const two = claimConvo(dir, fid, p3!, new Set([p3!]), now);
  settleConvo(dir, fid, p3!, { ok: false, retry: true }, now);
  spool(dir, fid, [{ k: 'ask', text: 'Three' }], now);
  const again = claimConvo(dir, fid, p4!, new Set([p4!]), now);
  assert.deepEqual(again.map((l) => l.text), ['Two', 'Three']);
  assert.equal(again[0]!.id, two[0]!.id);

  /* TAKEN: the in-flight file goes, the send is marked, and nothing is left to carry. */
  settleConvo(dir, fid, p4!, { ok: true, off: false }, now);
  assert.deepEqual(slotsOut(dir, fid), []);
  assert.ok(existsSync(sentPath(dir, fid)));
  assert.deepEqual(claimConvo(dir, fid, p5!, new Set([p5!]), now), [], 'nothing waiting carries nothing');

  /* A BRIDGE THAT DIED WITH ITS LINES OUT: any sender takes them once they are INFLIGHT_MS old, and not before. */
  spool(dir, fid, [{ k: 'ask', text: 'Four' }], now);
  const gone = slotOf(1, 999_999);
  claimConvo(dir, fid, gone, new Set([gone]), now);
  got.length = 0;
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 0, left: 0, off: false });
  const old = (now - INFLIGHT_MS - 1_000) / 1000;
  utimesSync(inflightPath(dir, fid, gone), old, old);
  assert.deepEqual(await flushConvo(dir, fid, send, now), { sent: 1, left: 0, off: false });
  assert.deepEqual(got[0]!.map((l) => l.text), ['Four']);

  /* HIS SWITCH OFF: the spool empties and every hook here stops writing, as a send of their own says it. */
  spool(dir, fid, [{ k: 'ask', text: 'Five' }], now);
  claimConvo(dir, fid, p6!, new Set([p6!]), now);
  spool(dir, fid, [{ k: 'ask', text: 'Six' }], now);
  settleConvo(dir, fid, p6!, { ok: true, off: true }, now);
  assert.deepEqual([slotsOut(dir, fid).length, existsSync(spoolPath(dir, fid)), existsSync(offPath(dir))], [0, false, true]);
});

test('WHAT HE IS WAITING ON IS MARKED TO GO AT ONCE, and no hook starts a send while a bridge carries the lines', () => {
  assert.deepEqual(
    [
      { k: 'doing', tool: 'AskUserQuestion', q: 'Blue or green?' },
      { k: 'permit', tool: 'Bash' },
      { k: 'notice', type: 'permission_prompt' },
      { k: 'answer', text: 'Done.' },
      { k: 'fail', text: 'Overloaded' },
      { k: 'step', tool: 'Read' },
      { k: 'ask', text: 'Fix it' },
      { k: 'doing', tool: 'Bash', label: 'Running pnpm test' },
    ].map(urgentLine),
    [true, true, true, true, true, false, false, false],
  );
  const dir = folder('urgent');
  const env = { XDG_CONFIG_HOME: dir };
  signedIn(env);
  const where = sessionsDir(env);
  const fid = fileId(ID);
  /* A MAIN THAT IS NO COMMAND, so a send started here would start nothing: whether one was started is the mark it leaves. */
  const main = join(dir, 'no-such-command.mjs');
  writeFileSync(bridgePath(where, fid), String(Date.now()));
  assert.equal(say(JSON.stringify(base('PostToolUse', { tool_name: 'Read', tool_input: { file_path: `${CWD}/a.ts` }, tool_response: {} })), env, where, fileId, main), 1);
  assert.equal(existsSync(nowPath(where, fid)), false, 'a step was marked to go at once');
  assert.equal(say(JSON.stringify(base('PreToolUse', { tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Blue or green?' }] } })), env, where, fileId, main), 1);
  assert.ok(existsSync(nowPath(where, fid)), 'a question was not marked to go at once');
  assert.equal(existsSync(startedPath(where)), false, 'a hook started a send while the bridge carries the lines');

  /* NO BRIDGE CARRIES THEM (a record that does not take them): the hooks send as they always did, the answer too, so a
     newer command makes no more calls than the one before it. */
  rmSync(bridgePath(where, fid));
  const sent = new Date().toISOString();
  writeFileSync(sentPath(where, fid), sent);
  assert.equal(say(JSON.stringify(base('Stop', { last_assistant_message: 'Done.' })), env, where, fileId, main), 1);
  assert.equal(existsSync(startedPath(where)), false, 'a hook started a send the one before it would not have');
  const old = (Date.now() - 60_000) / 1000;
  utimesSync(sentPath(where, fid), old, old);
  assert.equal(say(JSON.stringify(base('Stop', { last_assistant_message: 'Done again.' })), env, where, fileId, main), 1);
  assert.ok(existsSync(startedPath(where)), 'lines that had not gone for a minute waited for another send');
});

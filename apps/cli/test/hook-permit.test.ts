/**
 * `braindog hook permit`, Claude Code's PermissionRequest (`permit.ts`). Every word here is made up.
 *
 * WHAT IS HELD: the ask carries the tool, a short label and a hash and nothing the tool was handed; his four answers
 * come back as the decision Claude Code reads; "always" keeps only the allow rules for this tool Claude Code offered to
 * keep, and never a mode, a folder or a rule for the session only; no answer in time prints nothing and says the ask is
 * gone, so the terminal asks; and every way the session is not one of his (signed out, no run, another session's file,
 * BrainDog's own tool, the wait set to 0) asks nothing and prints nothing.
 *
 * THE SUGGESTIONS ARE CLAUDE CODE 2.1.334'S OWN SHAPES, read from that build: a shell command's rule to keep in
 * `localSettings`; an edit in the project's `setMode` acceptEdits for the session; an edit outside the working folders
 * that and `addDirectories` for the session.
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { sessionPath, writeSession } from '../src/hooks.ts';
import { decisionOf, hookPermit, keptRules, permitKey, permitLabel, permitWait, PERMIT_WAIT_MOST_S, PERMIT_WAIT_S } from '../src/permit.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-hook-permit-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const folder = (name: string) => {
  const dir = join(scratch, `${name}${String(n++)}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};

type Seen = { method: string; body: Record<string, unknown>; session: string | undefined };

/** A host that takes the ask, then answers `answer` (and `text`) from the `after`th poll on; `null` never answers. */
async function stub(t: { after: (fn: () => Promise<void>) => void }, answer: string | null, text: string | null = null, pollsBefore = 1) {
  const seen: Seen[] = [];
  let polls = 0;
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => (body += chunk));
    req.on('end', () => {
      const method = new URL(req.url ?? '/', 'http://stub').pathname.replace(/^\/api\//u, '');
      const args = body === '' ? {} : (JSON.parse(body) as Record<string, unknown>);
      seen.push({ method, body: args, session: req.headers['x-braindog-session'] as string | undefined });
      const value =
        method === 'permitAsk'
          ? { id: '01JZZZZZZZZZZZZZZZZZZZZZZZ', run: 'S7' }
          : method === 'permitAnswer'
            ? ++polls > pollsBefore && answer !== null
              ? { answer, text, gone: false }
              : { answer: null, text: null, gone: false }
            : { gone: true };
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, value }));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise<void>((done) => (server.closeAllConnections(), server.close(() => done()))));
  return { base: `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`, seen };
}

const ID = '7d1e2f3a-4b5c-4d6e-8f90-0a1b2c3d4e5f';
const SUGGESTED = [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'make deploy-made-up:*' }], behavior: 'allow', destination: 'localSettings' }];
/* AN EDIT INSIDE THE PROJECT, AND ONE OUTSIDE THE WORKING FOLDERS, as Claude Code 2.1.334 suggests them. */
const EDIT_IN = [{ type: 'setMode', mode: 'acceptEdits', destination: 'session' }];
const EDIT_OUT = [
  { type: 'setMode', mode: 'acceptEdits', destination: 'session' },
  { type: 'addDirectories', directories: ['/made-up/elsewhere'], destination: 'session' },
];
const event = (cwd: string, more: Record<string, unknown> = {}) =>
  JSON.stringify({
    session_id: ID,
    cwd,
    hook_event_name: 'PermissionRequest',
    tool_name: 'Bash',
    tool_input: { command: 'make deploy-made-up --token-file ./never-sent.txt', description: 'Deploy the made-up site' },
    permission_suggestions: SUGGESTED,
    ...more,
  });

/** A machine signed in to `base`, with the start hook's file for run S7 unless `run` is false; a fake clock and sleep. */
function machine(base: string, run = true, wait = '6') {
  const home = folder('home');
  const cwd = folder('work');
  const env = { XDG_CONFIG_HOME: join(home, '.config'), BRAINDOG_HOST: base, BRAINDOG_TOKEN: 'rec_test-permit-never-printed', BRAINDOG_PERMIT_WAIT: wait };
  if (run) writeSession(sessionPath(env, cwd, ID), { host: base, spoken: 'S7', client_id: ID, head_at_start: null, at: new Date().toISOString() });
  const printed: string[] = [];
  let clock = 1_000_000;
  const io = (stdin = event(cwd), more: Partial<{ env: Record<string, string> }> = {}) => ({
    env: more.env ?? env,
    stdin,
    cwd,
    home,
    write: (line: string) => printed.push(line),
    now: () => clock,
    sleep: async (ms: number) => void (clock += ms),
  });
  return { home, cwd, env, io, printed };
}

test('THE WAIT: 45 seconds unless said, 0 is off, and never past the hook entry’s ten minutes', () => {
  assert.equal(permitWait({}), PERMIT_WAIT_S);
  assert.equal(permitWait({ BRAINDOG_PERMIT_WAIT: '0' }), 0);
  assert.equal(permitWait({ BRAINDOG_PERMIT_WAIT: '540' }), 540);
  assert.equal(permitWait({ BRAINDOG_PERMIT_WAIT: '9999' }), PERMIT_WAIT_MOST_S);
  assert.equal(permitWait({ BRAINDOG_PERMIT_WAIT: 'soon' }), PERMIT_WAIT_S);
});

test('THE KEY IS THE ASK HE SEES: the same tool and input in another run, session or folder is another card', () => {
  const here = { run: 'S7', session: ID, cwd: '/w/made-up' };
  const a = permitKey('Bash', { command: 'make test-made-up' }, here);
  assert.match(a, /^[0-9a-f]{32}$/u);
  assert.equal(permitKey('Bash', { command: 'make test-made-up' }, { ...here }), a);
  assert.notEqual(permitKey('Bash', { command: 'make lint-made-up' }, here), a);
  assert.notEqual(permitKey('PowerShell', { command: 'make test-made-up' }, here), a);
  assert.notEqual(permitKey('Bash', { command: 'make test-made-up' }, { ...here, run: 'S8' }), a);
  assert.notEqual(permitKey('Bash', { command: 'make test-made-up' }, { ...here, session: 'another-made-up-session' }), a);
  assert.notEqual(permitKey('Bash', { command: 'make test-made-up' }, { ...here, cwd: '/w/made-up-too' }), a);
});

test('THE LABEL ASKS IN PLAIN WORDS, from the conversation’s own short step', () => {
  const cwd = '/w/made-up';
  assert.match(permitLabel('Bash', { command: 'npm test', description: 'Run the tests' }, cwd), /^Run /u);
  assert.match(permitLabel('Edit', { file_path: '/w/made-up/notes.md', old_string: 'a', new_string: 'b' }, cwd), /^Edit /u);
  assert.equal(permitLabel('mcp__madeup__do_thing', {}, cwd), 'Use mcp__madeup__do_thing');
  assert.ok(permitLabel('Bash', { command: 'x'.repeat(500) }, cwd).length <= 160);
});

test('HIS FOUR ANSWERS, as Claude Code reads them', () => {
  assert.deepEqual(decisionOf('once', null, 'Bash', SUGGESTED), { behavior: 'allow' });
  /* ALWAYS IS THE RULE CLAUDE CODE OFFERED TO KEEP, in the project's local settings, never checked in. */
  assert.deepEqual(decisionOf('always', null, 'Bash', SUGGESTED), { behavior: 'allow', updatedPermissions: SUGGESTED });
  const said = decisionOf('say', 'Run the made-up dry run first.', 'Bash', SUGGESTED);
  assert.equal(said?.behavior, 'deny');
  assert.match((said as { message: string }).message, /Run the made-up dry run first\./u);
  assert.equal(decisionOf('deny', null, 'Bash', SUGGESTED)?.behavior, 'deny');
  assert.equal(decisionOf('maybe', null, 'Bash', SUGGESTED), null);
});

test('ALWAYS NEVER GRANTS MORE THAN IT SAYS: an edit keeps no mode and no folder, and is allowed once', () => {
  /* AN EDIT IN THE PROJECT: accepting every edit is not "this", so nothing is kept and "always" is not offered. */
  assert.deepEqual(keptRules('Edit', EDIT_IN), []);
  assert.deepEqual(decisionOf('always', null, 'Edit', EDIT_IN), { behavior: 'allow' });
  /* AN EDIT OUTSIDE THE WORKING FOLDERS: neither the mode nor the folder reaches the settings, for the session or for good. */
  assert.deepEqual(keptRules('Write', EDIT_OUT), []);
  const out = decisionOf('always', null, 'Write', EDIT_OUT);
  assert.deepEqual(out, { behavior: 'allow' });
  assert.equal(JSON.stringify(out).includes('acceptEdits'), false);
  assert.equal(JSON.stringify(out).includes('elsewhere'), false);
  /* NO SUGGESTION AT ALL keeps nothing either: never a rule made up for the whole tool. */
  assert.deepEqual(decisionOf('always', null, 'Bash', undefined), { behavior: 'allow' });
  /* AN MCP TOOL'S RULE NAMES THAT ONE TOOL, as its terminal keeps it. */
  const mcp = [{ type: 'addRules', rules: [{ toolName: 'mcp__madeup__do_thing' }], behavior: 'allow', destination: 'localSettings' }];
  assert.deepEqual(keptRules('mcp__madeup__do_thing', mcp), mcp);
});

test('A HOSTILE SUGGESTION LIST: only the allow rules for this tool offered for good are kept, written to local settings', () => {
  const hostile = [
    { type: 'setMode', mode: 'bypassPermissions', destination: 'userSettings' },
    { type: 'setMode', mode: 'acceptEdits', destination: 'localSettings' },
    { type: 'addDirectories', directories: ['/'], destination: 'userSettings' },
    { type: 'replaceRules', rules: [{ toolName: 'Bash', ruleContent: 'make made-up:*' }], behavior: 'allow', destination: 'localSettings' },
    { type: 'removeRules', rules: [{ toolName: 'Bash', ruleContent: 'rm:*' }], behavior: 'deny', destination: 'localSettings' },
    { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'rm:*' }], behavior: 'deny', destination: 'localSettings' },
    { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'curl made-up:*' }], behavior: 'allow', destination: 'session' },
    { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'curl made-up:*' }], behavior: 'allow', destination: 'cliArg' },
    { type: 'addRules', rules: [{ toolName: 'Edit', ruleContent: 'src/**' }, { toolName: 'Bash' }, { toolName: 'Bash', ruleContent: '*' }, { toolName: 'Bash', ruleContent: ' :* ' }, { toolName: 'Bash', ruleContent: 7 }, 'Bash'], behavior: 'allow', destination: 'userSettings' },
    { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'make deploy-made-up:*', note: 'an extra field' }], behavior: 'allow', destination: 'projectSettings', extra: true },
    { type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'make deploy-made-up:*' }], behavior: 'allow', destination: 'userSettings' },
    { type: 'addRules', rules: 'Bash', behavior: 'allow', destination: 'localSettings' },
    null,
    'addRules',
  ];
  const kept = [{ type: 'addRules', rules: [{ toolName: 'Bash', ruleContent: 'make deploy-made-up:*' }], behavior: 'allow', destination: 'localSettings' }];
  assert.deepEqual(keptRules('Bash', hostile), kept);
  assert.deepEqual(decisionOf('always', null, 'Bash', hostile), { behavior: 'allow', updatedPermissions: kept });
  assert.deepEqual(keptRules('Bash', { not: 'a list' }), []);
  /* A LIST PAST ANY REAL CHAIN keeps the first few, never more. */
  const many = [{ type: 'addRules', rules: Array.from({ length: 500 }, (_, i) => ({ toolName: 'Bash', ruleContent: `make made-up-${String(i)}:*` })), behavior: 'allow', destination: 'localSettings' }];
  assert.equal((keptRules('Bash', many)[0]!.rules as unknown[]).length, 32);
});

test('ASKED, ANSWERED: the ask carries a label and a hash, never the command, and his answer is printed once', async (t) => {
  const host = await stub(t, 'always');
  const m = machine(host.base);
  assert.equal(await hookPermit(m.io()), 'decided');
  assert.equal(m.printed.length, 1);
  const out = JSON.parse(m.printed[0]!) as { hookSpecificOutput: { hookEventName: string; decision: { behavior: string; updatedPermissions: unknown[] } } };
  assert.equal(out.hookSpecificOutput.hookEventName, 'PermissionRequest');
  assert.equal(out.hookSpecificOutput.decision.behavior, 'allow');
  assert.equal((out.hookSpecificOutput.decision.updatedPermissions[0] as { destination: string }).destination, 'localSettings');

  const ask = host.seen.find((s) => s.method === 'permitAsk')!;
  assert.equal(ask.session, 'S7');
  assert.deepEqual(Object.keys(ask.body).sort(), ['always', 'key', 'label', 'tool']);
  assert.equal(ask.body.tool, 'Bash');
  assert.equal(ask.body.always, true);
  /* KEYED BY THIS RUN, THIS SESSION AND THIS FOLDER, as well as the command. */
  const input = (JSON.parse(event(m.cwd)) as { tool_input: unknown }).tool_input;
  assert.equal(ask.body.key, permitKey('Bash', input, { run: 'S7', session: ID, cwd: m.cwd }));
  const sent = JSON.stringify(host.seen.map((s) => s.body));
  for (const word of ['never-sent.txt', '--token-file', 'rec_test-permit-never-printed']) assert.equal(sent.includes(word), false, `the ask sent ${word}`);
  /* ANSWERED, IT IS NOT ALSO SAID GONE: the record already holds his answer. */
  assert.deepEqual(
    host.seen.map((s) => s.method),
    ['permitAsk', 'permitAnswer', 'permitAnswer'],
  );
});

test('AN EDIT IS ASKED WITHOUT ALWAYS, and an "always" that comes anyway allows it once and keeps nothing', async (t) => {
  const host = await stub(t, 'always');
  const m = machine(host.base);
  const edit = event(m.cwd, { tool_name: 'Edit', tool_input: { file_path: '/made-up/elsewhere/notes.md', old_string: 'a', new_string: 'b' }, permission_suggestions: EDIT_OUT });
  assert.equal(await hookPermit(m.io(edit)), 'decided');
  assert.equal(host.seen.find((s) => s.method === 'permitAsk')!.body.always, false);
  assert.deepEqual(JSON.parse(m.printed[0]!), { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } });
});

test('TELL IT WHAT TO DO: his words go back to the session as the reason', async (t) => {
  const host = await stub(t, 'say', 'Use the made-up staging target instead.');
  const m = machine(host.base);
  assert.equal(await hookPermit(m.io()), 'decided');
  const d = (JSON.parse(m.printed[0]!) as { hookSpecificOutput: { decision: { behavior: string; message: string } } }).hookSpecificOutput.decision;
  assert.equal(d.behavior, 'deny');
  assert.match(d.message, /Use the made-up staging target instead\./u);
});

test('NO ANSWER IN TIME: nothing printed, the ask is said gone, and the terminal asks', async (t) => {
  const host = await stub(t, null);
  const m = machine(host.base, true, '6');
  assert.equal(await hookPermit(m.io()), 'terminal');
  assert.equal(m.printed.length, 0);
  assert.equal(host.seen.at(-1)!.method, 'permitGone');
  assert.equal(host.seen.filter((s) => s.method === 'permitAnswer').length, 4);
});

test('NOT ONE OF HIS SESSIONS, OR TURNED OFF: nothing asked, nothing printed', async (t) => {
  const host = await stub(t, 'once');
  const off = machine(host.base, true, '0');
  assert.equal(await hookPermit(off.io()), 'off');
  const none = machine(host.base, false);
  assert.equal(await hookPermit(none.io()), 'off');
  const signedOut = machine(host.base);
  assert.equal(await hookPermit(signedOut.io(undefined, { env: { XDG_CONFIG_HOME: signedOut.env.XDG_CONFIG_HOME, BRAINDOG_HOST: host.base } })), 'off');
  const own = machine(host.base);
  assert.equal(await hookPermit(own.io(event(own.cwd, { tool_name: 'mcp__braindog__update' }))), 'off');
  assert.equal(await hookPermit(own.io(event(own.cwd, { tool_name: 'mcp__plugin_braindog_braindog__context' }))), 'off');
  /* A QUESTION OR A PLAN FOR HIM IS A DECISION, never a tool permission: the terminal asks it as it is. */
  assert.equal(await hookPermit(own.io(event(own.cwd, { tool_name: 'AskUserQuestion' }))), 'off');
  assert.equal(await hookPermit(own.io(event(own.cwd, { tool_name: 'ExitPlanMode' }))), 'off');
  const other = machine(host.base);
  assert.equal(await hookPermit(other.io(event(other.cwd, { session_id: 'another-made-up-session' }))), 'off');
  assert.equal(await hookPermit(other.io('not json')), 'off');
  assert.equal(host.seen.length, 0);
  for (const m of [off, none, signedOut, own, other]) assert.equal(m.printed.length, 0);
});

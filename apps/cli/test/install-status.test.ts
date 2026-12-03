/**
 * and AGT-C03's beat: the start and end entries say they are working, every BrainDog hook entry ends
 * inside ten seconds, the beat after each tool call says nothing, and an older entry of BrainDog's own is rewritten
 * where it stands rather than joined by a second.
 *
 * MEASURED BEFORE THIS EXISTED: the entry was a command and a timeout of twenty seconds for the start and fifteen for
 * the end, so a start with the network cut sat silent for as long as the attach took, and an install over an older
 * entry with another timeout added a second hook beside it, so every session ran the start hook twice.
 */

import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { claudeBuild, gitShell, HOOK_END_STATUS, HOOK_STATUS, HOOKS_HELD, hookCommand, installAt, SAY_BEFORE, SAY_EVENTS, sayHere, staleProfiles } from '../src/install.ts';

const scratch = mkdtempSync(join(tmpdir(), 'braindog-install-status-'));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const settingsIn = (body?: unknown): string => {
  const dir = join(scratch, `p${String(n++)}`);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'settings.json');
  if (body !== undefined) writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`);
  return file;
};
const SCRIPTS = join(scratch, 'checkout', 'hooks');
const options = (apply: boolean) => ({ apply, scripts: SCRIPTS, platform: 'darwin', home: scratch });
const hook = (which: 'start' | 'end' | 'beat' | 'prompt' | 'tool' | 'stop') => ({
  type: 'command',
  command: hookCommand(which, SCRIPTS, 'darwin'),
  timeout: which === 'start' || which === 'end' || which === 'beat' ? 10 : 5,
  ...(which === 'start' ? { statusMessage: HOOK_STATUS } : which === 'end' ? { statusMessage: HOOK_END_STATUS } : {}),
});

/** The three that read the inbox file (inbox-file.ts), each its own event, added by every fresh install. */
const INBOX = [['UserPromptSubmit', 'prompt'], ['PreToolUse', 'tool'], ['Stop', 'stop']] as const;
/** The six, by event. */
const SIX = ['SessionStart', 'SessionEnd', 'PostToolUse', 'UserPromptSubmit', 'PreToolUse', 'Stop'];

/**
 * THE CONVERSATION'S OWN ENTRY ON AN EVENT (`convo.ts`): `say`, run in the background (`async`), in a group of its own,
 * and before a tool only for the tools that say what the session is doing.
 */
const sayGroup = (event: string) => ({
  ...(event === 'PreToolUse' ? { matcher: SAY_BEFORE } : {}),
  hooks: [{ type: 'command', command: hookCommand('say', SCRIPTS, 'darwin'), timeout: 10, async: true }],
});
const isSay = (group: { hooks: Record<string, unknown>[] }): boolean => group.hooks.some((h) => typeof h.command === 'string' && h.command.endsWith(' say'));
const SAYS = (SAY_EVENTS as readonly string[]).map((event) => `  + hooks.${event}: ${JSON.stringify(sayGroup(event))}`);

type Settings = { hooks: Record<string, { matcher?: string; hooks: Record<string, unknown>[] }[]> };
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Settings;

test('a fresh install adds six hooks ending inside ten seconds, the start and end saying "Connecting to BrainDog...", and the conversation\'s', () => {
  const file = settingsIn({ model: 'opus' });
  const dry = installAt(file, options(false));
  for (const [event, which] of [['SessionStart', 'start'], ['SessionEnd', 'end'], ['PostToolUse', 'beat'], ...INBOX] as const)
    assert.ok(dry.includes(`  + hooks.${event}: ${JSON.stringify({ hooks: [hook(which)] })}`), `${event}:\n${dry.join('\n')}`);
  for (const line of SAYS) assert.ok(dry.includes(line), `${line}\n${dry.join('\n')}`);
  assert.equal(HOOK_STATUS, 'Connecting to BrainDog...');
  assert.deepEqual(read(file), { model: 'opus' }, 'the dry run wrote');

  installAt(file, options(true));
  const now = read(file);
  assert.deepEqual(Object.keys(now.hooks), [...SIX, ...(SAY_EVENTS as readonly string[]).filter((e) => !SIX.includes(e))]);
  for (const [event, all] of Object.entries(now.hooks)) {
    /* THE CONVERSATION'S ENTRY, in a group of its own on every event it is kept from, and nowhere else. */
    assert.deepEqual(all.filter(isSay), (SAY_EVENTS as readonly string[]).includes(event) ? [sayGroup(event)] : [], event);
    const groups = all.filter((g) => !isSay(g));
    assert.equal(groups.length, SIX.includes(event) ? 1 : 0, event);
    if (groups.length === 0) continue;
    assert.ok(groups[0]!.hooks[0]!.timeout! as number <= 10, event);
    /* NO MATCHER: a PreToolUse group without one is every tool, which a stop has to reach. */
    assert.equal(groups[0]!.matcher, undefined, event);
    /* The beat and the inbox hooks run on every call and prompt, so a status line there would flash under the agent's own work. */
    assert.equal(groups[0]!.hooks[0]!.statusMessage, event === 'SessionStart' ? 'Connecting to BrainDog...' : event === 'SessionEnd' ? 'Saving this session to BrainDog...' : undefined, event);
  }
  assert.equal(now.hooks.PostToolUse![0]!.hooks[0]!.command, `sh "${join(SCRIPTS, 'braindog-hook.sh')}" beat`);

  const again = installAt(file, options(true));
  assert.ok(again[0]!.startsWith(`${file} ${HOOKS_HELD}. Nothing to change.`), again.join('\n'));
});

test('THE CONVERSATION\'S EVENTS GO ONLY TO A CLAUDE CODE THAT PASSES OVER ONE IT DOES NOT KNOW: 2.1.101 on, or one that cannot be told', () => {
  assert.equal(claudeBuild({ AI_AGENT: 'claude-code_2-1-334_agent' }), '2.1.334');
  for (const [build, ok] of [['2.1.100', false], ['2.0.76', false], ['1.9.999', false], ['2.1.101', true], ['2.1.334', true], ['2.2.0', true], ['3.0.0', true], [null, true]] as const)
    assert.equal(sayHere(build), ok, String(build));
  /* A BUILD BEFORE 2.1.101 would skip the whole file over one event it did not know, his permission rules with it. */
  const rules = { allow: ['Bash(make test-made-up:*)'], deny: ['Read(./made-up.env)'] };
  const file = settingsIn({ permissions: rules });
  installAt(file, { ...options(true), claude: '2.1.100' });
  const old = JSON.parse(readFileSync(file, 'utf8')) as Settings & { permissions: unknown };
  assert.deepEqual(old.permissions, rules);
  for (const event of SIX) assert.ok(old.hooks[event]?.some((g) => !isSay(g)), event);
  assert.equal(Object.values(old.hooks).flat().some(isSay), false, 'an older build was given the conversation\'s events');
  /* AND THE UPKEEP AT ITS START, which reads the build the same way, finds nothing to add; a newer build, the events. */
  const was = process.env.AI_AGENT;
  try {
    if (process.platform !== 'win32') {
      process.env.AI_AGENT = 'claude-code_2-1-100_agent';
      assert.deepEqual(staleProfiles([join(file, '..')], SCRIPTS).filter((p) => p.hooks), []);
      process.env.AI_AGENT = 'claude-code_2-1-334_agent';
      assert.equal(staleProfiles([join(file, '..')], SCRIPTS).filter((p) => p.hooks).length, 1);
    }
  } finally {
    if (was === undefined) delete process.env.AI_AGENT;
    else process.env.AI_AGENT = was;
  }
  installAt(file, { ...options(true), claude: '2.1.334' });
  for (const event of SAY_EVENTS) assert.ok(read(file).hooks[event]!.some(isSay), event);
});

test('an older BrainDog entry is rewritten where it stands, as one ~ line, with a copy of the file kept', () => {
  const other = { type: 'command', command: 'echo other' };
  const before = {
    hooks: {
      SessionStart: [{ matcher: 'startup', hooks: [other, { type: 'command', command: hookCommand('start', SCRIPTS, 'darwin'), timeout: 20 }] }],
      /* From before the checkout moved: the same script by name, somewhere else. */
      SessionEnd: [{ hooks: [{ type: 'command', command: 'sh "/Users/old/braindog/apps/cli/hooks/braindog-hook.sh" end', timeout: 15 }] }],
    },
  };
  const file = settingsIn(before);
  const dry = installAt(file, options(false));
  assert.deepEqual(
    dry.filter((l) => /^ {2}[~+] hooks\./u.test(l)),
    [
      `  ~ hooks.SessionStart: ${JSON.stringify(hook('start'))}`,
      `  ~ hooks.SessionEnd: ${JSON.stringify(hook('end'))}`,
      `  + hooks.PostToolUse: ${JSON.stringify({ hooks: [hook('beat')] })}`,
      ...INBOX.map(([event, which]) => `  + hooks.${event}: ${JSON.stringify({ hooks: [hook(which)] })}`),
      ...SAYS,
    ],
    dry.join('\n'),
  );

  installAt(file, options(true));
  assert.deepEqual(JSON.parse(readFileSync(`${file}.pre-braindog`, 'utf8')), before, 'no copy of the file as it was');
  const now = read(file);
  assert.deepEqual(now.hooks.SessionStart, [{ matcher: 'startup', hooks: [other, hook('start')] }, sayGroup('SessionStart')], 'not in place, or another hook lost');
  assert.deepEqual(now.hooks.SessionEnd, [{ hooks: [hook('end')] }]);
  assert.ok(installAt(file, options(false))[0]!.includes(HOOKS_HELD));
});

test('a hook entry of somebody else that only mentions the word is not taken for BrainDog\'s', () => {
  const theirs = { type: 'command', command: 'sh my-hook.sh start', timeout: 30 };
  const file = settingsIn({ hooks: { SessionStart: [{ hooks: [theirs] }] } });
  installAt(file, options(true));
  assert.deepEqual(read(file).hooks.SessionStart, [{ hooks: [theirs] }, { hooks: [hook('start')] }, sayGroup('SessionStart')]);
});

test('a beat entry from an earlier install that showed a status line is rewritten without it', () => {
  const file = settingsIn({ hooks: { PostToolUse: [{ hooks: [{ ...hook('beat'), statusMessage: HOOK_STATUS }] }] } });
  assert.ok(installAt(file, options(false)).includes(`  ~ hooks.PostToolUse: ${JSON.stringify(hook('beat'))}`));
  installAt(file, options(true));
  assert.deepEqual(read(file).hooks.PostToolUse, [{ hooks: [hook('beat')] }, sayGroup('PostToolUse')]);
});

test('on Windows without Git the beat runs the PowerShell script with the word beat', () => {
  const command = hookCommand('beat', 'C:\\braindog\\apps\\cli\\hooks', 'win32', null);
  assert.match(command, /^powershell -NoProfile -ExecutionPolicy Bypass -File ".*braindog-hook\.ps1" beat$/u);
});

test("on Windows with Git the beat runs Git's sh on the POSIX script, with forward slashes", () => {
  const command = hookCommand('beat', 'C:\\braindog\\apps\\cli\\hooks', 'win32', 'C:\\Program Files\\Git\\usr\\bin\\sh.exe');
  assert.equal(command, '"C:\\Program Files\\Git\\usr\\bin\\sh.exe" "C:/braindog/apps/cli/hooks/braindog-hook.sh" beat');
});

test("Git's sh is found from Claude Code's Git Bash path, else under Program Files", () => {
  const has = (want: string) => (p: string) => p === want;
  const sh = 'C:\\Git\\usr\\bin\\sh.exe';
  assert.equal(gitShell({ CLAUDE_CODE_GIT_BASH_PATH: 'C:\\Git\\bin\\bash.exe' }, has(sh)), sh);
  const pf = 'C:\\Program Files\\Git\\usr\\bin\\sh.exe';
  assert.equal(gitShell({ ProgramFiles: 'C:\\Program Files' }, has(pf)), pf);
  assert.equal(gitShell({}, () => false), null);
});

test('the watcher that wakes an idle session is written when rewake asks (the command asks unless --no-rewake), as an async Stop hook beside the stop hook', () => {
  const plain = settingsIn({});
  installAt(plain, options(true));
  assert.deepEqual(read(plain).hooks.Stop, [{ hooks: [hook('stop')] }, sayGroup('Stop')], 'a plain install wrote the watcher');

  const file = settingsIn({});
  installAt(file, { ...options(true), rewake: true });
  const stop = read(file).hooks.Stop!;
  assert.deepEqual(stop[0], { hooks: [hook('stop')] });
  assert.deepEqual(stop[1], sayGroup('Stop'));
  assert.deepEqual(stop[2], { hooks: [{ type: 'command', command: hookCommand('watch', SCRIPTS, 'darwin'), timeout: 3600, asyncRewake: true }] });
  assert.ok(installAt(file, { ...options(false), rewake: true })[0]!.includes(HOOKS_HELD));
});

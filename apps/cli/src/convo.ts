/**
 * A Claude Code session kept as a conversation: what each hook was handed, made into one small line, cut, and spooled
 * on his machine until it is sent (`braindog hook say`, agents rewrite 2 Dec 2026).
 *
 * EVERYTHING COMES FROM THE HOOK'S STANDARD INPUT. Claude Code hands each hook the event as JSON, and this reads it by
 * field name and nothing else: the session's transcript file is never opened, listed or read (the `no-transcript` gate),
 * and neither is anything the event only names. Measured on Claude Code 2.1.334 with `claude -p` in a scratch profile
 * (2 Dec 2026), every event carries `session_id`, `cwd` and `hook_event_name`, and an event inside a subagent
 * `agent_id` and `agent_type`; what each adds is read below where it is used:
 *   - SessionStart: `source` (startup, resume, clear, compact) and, on a compact or an interactive start, `model`.
 *   - UserPromptSubmit: `prompt`, his words only. A picture he pasted is not in the event at all (an image sent with a
 *     prompt reached the hook as the prompt's text alone), so a turn counts the `[Image #N]` marks the words carry.
 *   - PreToolUse: `tool_name`, `tool_input`, `tool_use_id`. PostToolUse adds `tool_response` and `duration_ms`;
 *     PostToolUseFailure `error`, `is_interrupt` and `duration_ms`. The answer is measured (its size) and never kept.
 *   - SubagentStart: `agent_id`, `agent_type`. SubagentStop: `agent_id`, `agent_type`, `last_assistant_message`; the
 *     summariser a compaction runs stops with `agent_type` empty and no start, and is not a builder.
 *   - Stop: `last_assistant_message`, `stop_hook_active`. StopFailure (from the hooks reference): `error`.
 *   - PreCompact: `trigger`; PostCompact: `trigger`, `compact_summary` (kept as its size).
 *   - Notification (from the reference): `notification_type`, `message`. PermissionRequest: `tool_name`, `tool_input`.
 *   - TaskCreated, TaskCompleted (from the reference): `task_id`, `task_subject`. PostModelSwitch: `to_model`.
 *   No event carries the session's own token count; a builder's comes with the Agent tool's answer (`totalTokens`).
 *
 * CUT BEFORE IT IS WRITTEN. Every text goes through `cutText` (keys, secret values, addresses, phone numbers) and is held
 * to a length before the line touches the disk, and the record cuts it again before it keeps it.
 *
 * NODE'S OWN MODULES AND THE CUT ALONE, so the hook's own entry (`inbox-file.ts`) carries this without the command. The
 * hook runs in the background (`async`), so a session never waits on it.
 */

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';

import { clipText, hisWords } from '@braindog/kernel/conversation-clean';

type Env = Record<string, string | undefined>;
type Obj = Record<string, unknown>;

/** One line as it is spooled and sent: the hook's own id for it, when, what kind, and its fields. */
export type Line = { id: string; t: string; k: string } & Obj;

/** The longest a spool grows before lines are dropped and counted, and said as a gap. */
export const SPOOL_MOST = 4 * 1024 * 1024;
/** How long his "keep none" holds on this machine before a line is tried again, so turning it back on is heard. */
export const OFF_HOLDS_MS = 60 * 60_000;
/** How long since this session's lines were last sent before a hook starts a send itself: the bridge sends every pulse. */
export const SEND_AFTER_MS = 30_000;

const isObject = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);
const text = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null);
const said = (x: unknown, most: number): string | null => {
  const t = text(x);
  if (t === null) return null;
  const c = clipText(t, most).text;
  return c === '' ? null : c;
};

/* ── where the files are ───────────────────────────────────────────────── */

/** The session's spool, beside its inbox file: `<sessions>/<file id>.convo.jsonl`. */
export const spoolPath = (dir: string, fid: string): string => join(dir, `${fid}.convo.jsonl`);
/** Where the session was, so a send started from any session can say whose lines it sends. */
export const wherePath = (dir: string, fid: string): string => join(dir, `${fid}.convo.where`);
/** Touched each time this session's lines were sent. */
export const sentPath = (dir: string, fid: string): string => join(dir, `${fid}.convo.sent`);
/** How many lines were dropped since the last send, which the next send says as a gap. */
export const droppedPath = (dir: string, fid: string): string => join(dir, `${fid}.convo.dropped`);
/** His "keep none", heard from the record, for every session on this machine. */
export const offPath = (dir: string): string => join(dir, 'convo.off');
/** Touched when a hook last started a send, so a burst of events starts one. */
export const startedPath = (dir: string): string => join(dir, 'convo.send');
/**
 * Touched by a hook that spooled a line he is waiting on (`urgentLine`), so the session's bridge sends it within its
 * two-second look rather than with its next pulse; the bridge removes it as it takes the spool.
 */
export const nowPath = (dir: string, fid: string): string => join(dir, `${fid}.convo.now`);
/**
 * Touched by the session's bridge each time a pulse of its carries the session's lines (`bridge.ts`), so a hook does not
 * start a send of its own while one is: the lines go with the next pulse, or at once when they are urgent.
 */
export const bridgePath = (dir: string, fid: string): string => join(dir, `${fid}.convo.bridge`);

/**
 * How recently the bridge must have carried the lines for a hook to leave them to it: two of its longest waits, so a
 * bridge that is gone is noticed within a minute and a half, and its hooks send as before.
 */
export const BRIDGE_FRESH_MS = 90_000;

/** How soon after one started a hook starts another send for a line he is waiting on, when no bridge carries the lines. */
export const URGENT_SEND_GAP_MS = 2_000;

/**
 * WHAT HE IS WAITING ON GOES AT ONCE, everything else with the next pulse or the turn's end: a question for him or a plan
 * to approve, a permission asked, a notice (Claude Code waiting on him), the turn's answer, or its error. A step, his
 * own prompt, a builder or a compaction rides the next pulse, at most `PULSE_WAIT_MS` on.
 */
export const urgentLine = (l: Obj): boolean =>
  l.k === 'answer' || l.k === 'fail' || l.k === 'permit' || l.k === 'notice' || (l.k === 'doing' && typeof l.q === 'string');

const hash12 = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 12);

/**
 * The name of a session file the start hook writes beside these (`sessionPath` in `hooks.ts`, which takes it from
 * here): the folder's with no `id`, else that session's own in that folder.
 */
export function sessionName(cwd: string, id: string | null, platform: string = process.platform): string {
  const folder = resolve(cwd);
  /* Windows paths ignore case, and Claude Code and a shell do not always agree on a drive letter's. */
  const key = platform === 'win32' ? folder.toLowerCase() : folder;
  return id === null ? `${hash12(key)}.json` : `${hash12(key)}-${hash12(id)}.json`;
}

/**
 * The session file the start hook wrote for session `id` in the folder `dir`: its own in `cwd`, else its own in any
 * folder, the newest, since a session's `cwd` moves with its shell; `null` when this machine holds none.
 */
export function ownSessionFile(dir: string, id: string, cwd: string): string | null {
  const here = join(dir, sessionName(cwd, id));
  if (existsSync(here)) return here;
  const tail = `-${hash12(id)}.json`;
  try {
    const found = readdirSync(dir)
      .filter((n) => n.endsWith(tail))
      .map((n) => ({ file: join(dir, n), at: statSync(join(dir, n)).mtimeMs }));
    return found.sort((a, b) => b.at - a.at)[0]?.file ?? null;
  } catch {
    return null;
  }
}

/**
 * Whether session `id`'s lines can be sent from this machine: the start hook wrote its session file, for a host this
 * machine is still signed in to. Lines that cannot be sent are never written, so no spool waits on a send that will
 * never come. SIGNED IN is read as `target` would find a bearer (`http.ts`) without loading it into every hook: a
 * `BRAINDOG_TOKEN`, or a login or an agent token in the hosts file beside this folder that has not expired. A host
 * the file holds under another spelling than the session file's still counts, so no line is lost to a spelling; the
 * flush, which reads the host as `target` does, skips the rest, and `pruneConvo` clears them.
 */
export function sendable(env: Env, dir: string, id: string, cwd: string, now: number): boolean {
  const file = ownSessionFile(dir, id, cwd);
  if (file === null) return false;
  let held: unknown;
  let hosts: unknown;
  try {
    held = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/u, ''));
  } catch {
    return false;
  }
  if (!isObject(held) || typeof held.host !== 'string' || (held.client_id !== undefined && held.client_id !== id)) return false;
  if (text(env.BRAINDOG_TOKEN) !== null) return true;
  try {
    hosts = JSON.parse(readFileSync(join(dirname(dir), 'hosts.json'), 'utf8').replace(/^\uFEFF/u, ''));
  } catch {
    return false;
  }
  const live = (h: unknown): boolean => isObject(h) && text(h.value) !== null && Date.parse(String(h.expires)) > now;
  const entries = isObject(hosts) && isObject(hosts.hosts) ? Object.values(hosts.hosts) : [];
  return entries.some((e) => isObject(e) && (live(e.token) || (isObject(e.agents) && live(e.agents.claude))));
}

/** How long a session's start line waits for the start hook to write its session file, inside the hook's ten seconds. */
export const START_WAIT_MS = 9_000;

const ageOf = (file: string, now: number): number => {
  try {
    return now - statSync(file).mtimeMs;
  } catch {
    return Infinity;
  }
};

/** A line's id: when, which process, and a few random characters, so two hooks of one instant never share one. */
export const lineId = (now: number, pid: number = process.pid): string =>
  `${now.toString(36)}${pid.toString(36)}${Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, '0')}`;

/* ── what a step was ───────────────────────────────────────────────────── */

export type Step = { g: string; label: string; file?: string; card?: Obj; d?: string; ba?: string; bname?: string; bsteps?: number; btok?: number; bms?: number };

const PICTURE = /\.(?:png|jpe?g|gif|webp|heic)$/iu;

/** A path as a line says it: inside the session's folder, from there; inside his home, from `~`; else as it is. */
export function pathSaid(path: string, cwd: string, home: string = homedir()): string {
  const p = path.replaceAll('\\', '/');
  const c = cwd.replaceAll('\\', '/').replace(/\/$/u, '');
  const h = home.replaceAll('\\', '/').replace(/\/$/u, '');
  if (c !== '' && p.startsWith(`${c}/`)) return p.slice(c.length + 1);
  if (h !== '' && (p === h || p.startsWith(`${h}/`))) return `~${p.slice(h.length)}`;
  return p;
}

const baseOf = (path: string): string => path.replaceAll('\\', '/').split('/').filter(Boolean).pop() ?? path;

/**
 * A command's first words, as a step names it: the program and up to two words after it that are words, paths said by
 * their last part, stopping at a flag, a quote, an assignment or an operator. `cd x &&` and `FOO=bar` before it are
 * passed over, so neither a folder nor a value is said. `git commit -m "..."` is `git commit`.
 */
export function commandWords(command: string): string {
  const first = command.split('\n')[0] ?? '';
  const parts = first.split(/\s*(?:&&|\|\||;|\|)\s*/u).map((p) => p.trim()).filter((p) => p !== '');
  const run = parts.find((p) => !/^(?:cd|export|set|source|\.)\s/u.test(p) && !/^[A-Za-z_][A-Za-z0-9_]*=\S*$/u.test(p)) ?? parts[0] ?? '';
  const words = run.split(/\s+/u).filter((w) => w !== '');
  while (words.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/u.test(words[0]!)) words.shift();
  const out: string[] = [];
  for (const w of words) {
    if (out.length > 0 && (/^[-"'$`(<>]/u.test(w) || w.includes('=') || out.length >= 3)) break;
    const plain = w.replace(/^["']|["']$/gu, '');
    if (!/^[A-Za-z0-9_./@:+~-]+$/u.test(plain)) break;
    out.push(plain.includes('/') ? baseOf(plain) : plain);
  }
  return out.join(' ');
}

/** A deploy, said as one: a command that ships somewhere rather than one that builds or tests. */
/** Claude Code's tool that asks him a question and waits, by its name's start (`SAY_BEFORE` in install.ts matches it so). */
const ASKS_YOU = /^AskUser/u;

const DEPLOY =
  /\b(?:wrangler\s+(?:pages\s+)?deploy|vercel(?:\s+deploy|\s+--prod)|netlify\s+deploy|fly(?:ctl)?\s+deploy|firebase\s+deploy|gcloud\s+(?:app|run)\s+deploy|eas\s+(?:update|submit)|(?:npm|pnpm|yarn|bun)\s+publish|cdk\s+deploy|(?:serverless|sls)\s+deploy|kubectl\s+apply|helm\s+(?:upgrade|install)|docker\s+push|terraform\s+apply|pulumi\s+up|railway\s+up|(?:npm|pnpm|yarn|bun)(?:\s+run)?\s+deploy\S*|gh\s+workflow\s+run\s+\S*deploy)/iu;

/**
 * A PROJECT'S OWN DEPLOY SCRIPT: node, bun, deno or a shell running a file named `deploy`, `deploy-*`, `*-deploy` or
 * `release`, with `.mjs`, `.cjs`, `.js`, `.ts`, `.sh` or no extension, or the file run as `./`. Without it a week of
 * `node tools/ship/deploy.mjs` read as nothing shipped.
 */
const SCRIPT_DEPLOY =
  /(?:^|[\s;&|(])(?:(?:node|bun|deno|bash|sh|zsh)\s+(?:(?:run|-[A-Za-z][\w-]*(?:=\S+)?)\s+)*|\.\/)(?:[^\s;&|]*\/)?(?:deploy(?:-[\w-]+)?|[\w-]+-deploy|release)(?:\.(?:mjs|cjs|js|ts|sh))?(?=$|[\s;&|)])/iu;

/** The branches a push to is a release: `git push origin main:production`, `git push origin live`. */
const RELEASE_BRANCH = /^(?:production|prod|release|live)$/iu;

/** A dry run deploys nothing: `--dry`, `--dry-run`. */
const DRY = /(?:^|\s)--dry(?:-run)?(?=[\s=]|$)/u;

/** Whether a `git push` in the command sends a refspec to a release branch, by its destination after any `:`. */
function pushesRelease(command: string): boolean {
  for (const part of command.split(/\s*(?:\n|&&|\|\||;|\|)\s*/u)) {
    const words = part.trim().split(/\s+/u);
    const at = words.findIndex((w, i) => w === 'git' && words[i + 1] === 'push');
    if (at < 0) continue;
    const args = words.slice(at + 2);
    /* `-n` IS GIT'S OWN DRY RUN. */
    if (args.includes('-n')) continue;
    const plain = args.filter((w) => !w.startsWith('-'));
    for (const spec of plain.slice(1)) {
      const to = (spec.split(':').at(-1) ?? '').replace(/^\+/u, '').replace(/^refs\/heads\//u, '');
      if (RELEASE_BRANCH.test(to)) return true;
    }
  }
  return false;
}

/** Whether a command ships somewhere: a known deploy tool, a project's own deploy script, or a push to a release branch. */
export function isDeploy(command: string): boolean {
  if (DRY.test(command)) return false;
  return DEPLOY.test(command) || SCRIPT_DEPLOY.test(command) || pushesRelease(command);
}

/** The MCP server a tool is on, by its name `mcp__<server>__<tool>`, lower case, and the tool. */
function mcpOf(tool: string): { server: string; name: string } | null {
  const m = /^mcp__(.+?)__(.+)$/u.exec(tool);
  return m ? { server: m[1]!.toLowerCase(), name: m[2]! } : null;
}

/** The number in an MCP answer's first text that says a page's version, if it says one. */
function versionIn(response: unknown): number | undefined {
  const texts: string[] = [];
  if (isObject(response) && Array.isArray(response.content))
    for (const c of response.content) if (isObject(c) && typeof c.text === 'string') texts.push(c.text);
  if (typeof response === 'string') texts.push(response);
  for (const t of texts) {
    const m = /"version"\s*:\s*(\d{1,9})/u.exec(t);
    if (m) return Number(m[1]);
  }
  return undefined;
}

/**
 * What one tool call was, in a group and a short label, and the card it leaves, from its name, what it was given and,
 * after it ran, its answer (read for a builder's counts and a page's version, never kept).
 */
export function stepOf(tool: string, input: Obj, response: unknown, cwd: string): Step {
  const file = text(input.file_path) ?? text(input.notebook_path) ?? text(input.path);
  const where = file === null ? undefined : pathSaid(file, cwd);
  if (ASKS_YOU.test(tool)) return { g: 'msg', label: 'Asked you' };
  switch (tool) {
    case 'Read':
      return { g: 'read', label: `Read ${file === null ? 'a file' : baseOf(file)}`, ...(where ? { file: where } : {}), ...(file && PICTURE.test(file) ? { card: { kind: 'shot', caption: baseOf(file) } } : {}) };
    case 'Write':
      return { g: 'edit', label: `Wrote ${file === null ? 'a file' : baseOf(file)}`, ...(where ? { file: where } : {}), ...(file && PICTURE.test(file) ? { card: { kind: 'shot', caption: baseOf(file) } } : {}) };
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { g: 'edit', label: `Edited ${file === null ? 'a file' : baseOf(file)}`, ...(where ? { file: where } : {}) };
    case 'Glob':
      return { g: 'search', label: `Looked for ${String(said(input.pattern, 60) ?? 'files')}` };
    case 'Grep':
      return { g: 'search', label: `Searched for ${String(said(input.pattern, 60) ?? 'text')}` };
    case 'LS':
      return { g: 'search', label: `Listed ${file === null ? 'a folder' : baseOf(file)}` };
    case 'WebFetch': {
      let host = 'a page';
      try {
        host = new URL(String(input.url)).host;
      } catch {
        /* A link that does not read is said as a page. */
      }
      return { g: 'web', label: `Read ${host}` };
    }
    case 'WebSearch':
      return { g: 'web', label: `Searched the web for ${String(said(input.query, 60) ?? 'something')}` };
    case 'Bash':
    case 'PowerShell': {
      const command = typeof input.command === 'string' ? input.command : '';
      const words = said(commandWords(command), 80) ?? 'a command';
      const d = said(input.description, 120);
      if (isDeploy(command)) return { g: 'dep', label: words, ...(d ? { d } : {}), card: { kind: 'deploy', what: d ?? words } };
      return { g: 'run', label: words, ...(d ? { d } : {}) };
    }
    case 'Agent':
    case 'Task': {
      const r = isObject(response) ? response : {};
      const name = said(input.subagent_type, 60) ?? said(r.agentType, 60) ?? 'Builder';
      const desc = said(input.description, 100);
      const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : undefined);
      const out: Step = { g: 'build', label: `Builder: ${desc ?? name}`, bname: desc ?? name };
      const ba = typeof r.agentId === 'string' && /^[A-Za-z0-9_-]{1,64}$/u.test(r.agentId) ? r.agentId : undefined;
      if (ba) out.ba = ba;
      const bsteps = n(r.totalToolUseCount);
      const btok = n(r.totalTokens);
      const bms = n(r.totalDurationMs);
      if (bsteps !== undefined) out.bsteps = bsteps;
      if (btok !== undefined) out.btok = btok;
      if (bms !== undefined) out.bms = bms;
      return out;
    }
    case 'TodoWrite':
      return { g: 'other', label: 'Updated the plan' };
    case 'ExitPlanMode':
      return { g: 'msg', label: 'Showed you the plan' };
    case 'Skill':
      return { g: 'other', label: `Used the ${String(said(input.skill, 40) ?? 'a')} skill` };
    case 'ToolSearch':
      return { g: 'other', label: 'Looked up tools' };
    default:
      break;
  }
  const mcp = mcpOf(tool);
  if (mcp === null) return { g: 'other', label: said(tool, 60) ?? 'A tool' };
  const { server, name } = mcp;
  const lname = name.toLowerCase();
  if (server.includes('braindog')) {
    if (lname === 'page' || lname.startsWith('page_') || lname.endsWith('_page')) {
      const title = said(input.title, 100) ?? said(input.name, 100) ?? 'a page';
      const version = versionIn(response);
      return {
        g: 'page',
        label: `Page: ${title}`,
        card: { kind: 'page', title, ...(text(input.slug) ? { slug: text(input.slug) } : {}), ...(text(input.kind) ?? text(input.type) ? { type: text(input.kind) ?? text(input.type) } : {}), ...(version !== undefined ? { version } : {}) },
      };
    }
    if (lname === 'handoff' || lname === 'log') return { g: 'rep', label: lname === 'handoff' ? 'Left a handoff' : 'Logged progress' };
    if (lname === 'propose' && text(input.question) !== null) return { g: 'record', label: 'Asked a question', card: { kind: 'asks', q: said(input.question, 300) } };
    return { g: 'record', label: `Record: ${lname}` };
  }
  if (server.includes('slack')) {
    const to = said(input.channel_name, 60) ?? said(input.channel, 60);
    if (lname.includes('draft')) return { g: 'slack', label: 'Drafted a Slack message', card: { kind: 'draft', where: 'Slack', ...(to ? { to } : {}) } };
    return { g: 'slack', label: `Slack: ${lname.replace(/^slack_/u, '').replaceAll('_', ' ')}` };
  }
  if (/mail|gmail|outlook|m365/u.test(server)) {
    if (lname.includes('draft')) return { g: 'msg', label: 'Drafted an email', card: { kind: 'draft', where: 'Mail' } };
    return { g: 'msg', label: `Mail: ${lname.replaceAll(/[-_]/gu, ' ')}` };
  }
  if (/chrome|browser|playwright|devtools|puppeteer|computer/u.test(server)) {
    const shot = lname.includes('screenshot') || input.action === 'screenshot';
    return { g: 'browser', label: `Browser: ${lname.replaceAll(/[-_]/gu, ' ')}`, ...(shot ? { card: { kind: 'shot', caption: 'Screenshot' } } : {}) };
  }
  return { g: 'other', label: `${said(name, 40) ?? 'tool'} (${said(server, 30) ?? 'a server'})` };
}

/* ── the lines an event becomes ────────────────────────────────────────── */

/** The bytes of a tool's answer, as JSON, which is all a line keeps of it. */
const sizeOf = (x: unknown): number => {
  try {
    return Buffer.byteLength(typeof x === 'string' ? x : JSON.stringify(x ?? ''), 'utf8');
  } catch {
    return 0;
  }
};

const ms = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x) : undefined);

/**
 * The lines one hook event becomes, each without its id and time (`say` adds them): none for an event this does not keep.
 */
export function linesOf(event: Obj): Obj[] {
  const name = typeof event.hook_event_name === 'string' ? event.hook_event_name : '';
  const cwd = typeof event.cwd === 'string' ? event.cwd : '';
  const agent = typeof event.agent_id === 'string' && /^[A-Za-z0-9_-]{1,64}$/u.test(event.agent_id) ? event.agent_id : undefined;
  const a = agent === undefined ? {} : { a: agent };
  const tool = typeof event.tool_name === 'string' ? event.tool_name : '';
  const input = isObject(event.tool_input) ? event.tool_input : {};
  switch (name) {
    case 'SessionStart':
      return [{ k: 'start', ...(text(event.source) ? { src: event.source } : {}), ...(text(event.model) ? { model: event.model } : {}) }];
    case 'UserPromptSubmit': {
      /* A TURN THE CLIENT WROTE (a background task's notice) IS NOT AN ASK: only what he typed is kept. */
      const prompt = hisWords(typeof event.prompt === 'string' ? event.prompt : '');
      if (prompt === '') return [];
      const { text: t, cut } = clipText(prompt, 4000);
      const pics = (prompt.match(/\[Image #\d+\]/gu) ?? []).length;
      return [{ k: 'ask', text: t, ...(pics > 0 ? { pics } : {}), ...(cut ? { cut } : {}), ...(prompt.trimStart().startsWith('/') ? { cmd: true } : {}) }];
    }
    case 'PreToolUse': {
      if (ASKS_YOU.test(tool)) {
        const first = Array.isArray(input.questions) && isObject(input.questions[0]) ? input.questions[0] : {};
        const opts = Array.isArray(first.options) ? first.options.flatMap((o) => (isObject(o) && text(o.label) ? [said(o.label, 60)!] : [])).slice(0, 6) : [];
        return [{ k: 'doing', tool, label: 'Asking you', q: said(first.question, 300) ?? 'A question for you', ...(opts.length > 0 ? { opts } : {}), ...a }];
      }
      if (tool === 'ExitPlanMode') return [{ k: 'doing', tool, label: 'Showing you the plan', q: 'Approve the plan?', ...a }];
      /* CUT LIKE EVERY OTHER LINE: a key can be a command's second or third word. */
      if (tool === 'Bash' || tool === 'PowerShell') return [{ k: 'doing', tool, label: `Running ${said(commandWords(String(input.command ?? '')), 80) ?? 'a command'}`, ...a }];
      return [];
    }
    case 'PostToolUse':
    case 'PostToolUseFailure': {
      const failed = name === 'PostToolUseFailure';
      const step = stepOf(tool, input, failed ? undefined : event.tool_response, cwd);
      const err = failed ? said(String(event.error ?? '').split('\n').find((l) => l.trim() !== '') ?? '', 200) : null;
      const out: Obj[] = [
        {
          k: 'step',
          tool: said(tool, 120) ?? 'tool',
          ...step,
          ok: !failed,
          ...(ms(event.duration_ms) !== undefined ? { ms: ms(event.duration_ms) } : {}),
          size: failed ? sizeOf(event.error) : sizeOf(event.tool_response),
          ...(err ? { err } : {}),
          ...a,
        },
      ];
      if (tool === 'TodoWrite' && Array.isArray(input.todos))
        out.push({
          k: 'plan',
          items: input.todos.slice(0, 40).flatMap((t) => (isObject(t) && text(t.content) ? [{ text: said(t.content, 200), done: t.status === 'completed' }] : [])),
        });
      return out;
    }
    case 'PermissionDenied':
      return [{ k: 'step', tool: said(tool, 120) ?? 'tool', ...stepOf(tool, input, undefined, cwd), ok: false, err: 'Not allowed.', ...a }];
    case 'PermissionRequest':
      return [{ k: 'permit', tool: said(tool, 120) ?? 'tool', label: stepOf(tool, input, undefined, cwd).label }];
    case 'SubagentStart':
      return agent === undefined ? [] : [{ k: 'bstart', a: agent, name: said(event.agent_type, 60) ?? 'Builder' }];
    case 'SubagentStop': {
      /* THE SUMMARISER A COMPACTION RUNS stops with no type and was never started: it is not a builder. */
      if (agent === undefined || !text(event.agent_type)) return [];
      return [{ k: 'bend', a: agent, name: said(event.agent_type, 60) ?? 'Builder', report: said(event.last_assistant_message, 600) }];
    }
    case 'Stop': {
      if (agent !== undefined) return [];
      const { text: t, cut } = clipText(typeof event.last_assistant_message === 'string' ? event.last_assistant_message : '', 8000);
      return [{ k: 'answer', text: t, ...(cut ? { cut } : {}) }];
    }
    case 'StopFailure':
      return [{ k: 'fail', text: said(event.error_details, 300) ?? said(event.error, 300) ?? 'The turn stopped on an error.', ...(text(event.error) && /^[a-z_]{1,40}$/u.test(String(event.error)) ? { why: event.error } : {}) }];
    case 'PreCompact':
      return [{ k: 'compact', phase: 'pre', ...(text(event.trigger) ? { trigger: event.trigger } : {}) }];
    case 'PostCompact':
      return [{ k: 'compact', phase: 'post', ...(text(event.trigger) ? { trigger: event.trigger } : {}), size: sizeOf(event.compact_summary ?? '') }];
    case 'Notification':
      return [{ k: 'notice', ...(text(event.notification_type) ? { type: event.notification_type } : {}), text: said(event.message, 300) }];
    case 'TaskCreated':
      return text(event.task_subject) ? [{ k: 'plan', op: 'add', ...(text(event.task_id) ? { id: String(event.task_id).slice(0, 64) } : {}), text: said(event.task_subject, 200) }] : [];
    case 'TaskCompleted':
      return text(event.task_id) ? [{ k: 'plan', op: 'done', id: String(event.task_id).slice(0, 64) }] : [];
    case 'PostModelSwitch':
      return text(event.to_model) ? [{ k: 'model', ...(text(event.from_model) ? { from: event.from_model } : {}), to: event.to_model }] : [];
    default:
      return [];
  }
}

/* ── the spool ─────────────────────────────────────────────────────────── */

/** Whether his "keep none" holds on this machine now. */
export const keptNone = (dir: string, now: number): boolean => ageOf(offPath(dir), now) < OFF_HOLDS_MS;

/**
 * Lines added to the session's spool, each with its id and time, one write each. A spool past `SPOOL_MOST` takes no
 * more: each line it would have taken is counted, and the next send says the count as a gap.
 */
export function spool(dir: string, fid: string, lines: readonly Obj[], now: number): number {
  if (lines.length === 0) return 0;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = spoolPath(dir, fid);
  let size = 0;
  try {
    size = statSync(file).size;
  } catch {
    /* No spool yet. */
  }
  let added = 0;
  for (const l of lines) {
    const line = JSON.stringify({ id: lineId(now), t: new Date(now).toISOString(), ...l });
    if (size + line.length > SPOOL_MOST) {
      const was = Number(readQuiet(droppedPath(dir, fid)) ?? '0') || 0;
      writeFileSync(droppedPath(dir, fid), String(was + 1), { mode: 0o600 });
      continue;
    }
    appendFileSync(file, `${line}\n`, { mode: 0o600 });
    size += line.length + 1;
    added++;
  }
  return added;
}

const readQuiet = (file: string): string | null => {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
};

/**
 * `braindog hook say`: one hook event, read from standard input, spooled as its lines; and, when this session's lines
 * have not been sent for a while (no bridge pulsing), a send started in the background with `main`, the command's own
 * entry. Never throws and prints nothing: a hook that cannot write loses the line, and the next send says nothing of
 * it.
 */
export function say(stdin: string, env: Env, dir: string, fileIdOf: (id: string) => string, main: string | undefined, now: number = Date.now()): number {
  let event: unknown;
  try {
    event = JSON.parse(stdin);
  } catch {
    return 0;
  }
  if (!isObject(event) || typeof event.session_id !== 'string' || event.session_id === '') return 0;
  if (env.BRAINDOG_CONVERSATIONS === 'off' || keptNone(dir, now)) return 0;
  /* NOTHING WRITTEN THAT CANNOT BE SENT (`sendable`). The start hook writes the session file once its attach answers,
     while this hook writes the start line beside it, so a start waits for it a while; any other event comes after. */
  const cwd = typeof event.cwd === 'string' ? event.cwd : '';
  const until = Date.now() + (event.hook_event_name === 'SessionStart' ? START_WAIT_MS : 0);
  while (!sendable(env, dir, event.session_id, cwd, now)) {
    if (Date.now() >= until) return 0;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  }
  const fid = fileIdOf(event.session_id);
  const lines = linesOf(event);
  let added = 0;
  try {
    added = spool(dir, fid, lines, now);
    if (added > 0 && !existsSync(wherePath(dir, fid)))
      writeFileSync(wherePath(dir, fid), JSON.stringify({ id: event.session_id, cwd }), { mode: 0o600 });
  } catch {
    return 0;
  }
  const urgent = added > 0 && lines.some(urgentLine);
  if (urgent)
    try {
      writeFileSync(nowPath(dir, fid), String(now), { mode: 0o600 });
    } catch {
      /* The line goes with the next pulse instead. */
    }
  /* A BRIDGE CARRIES THIS SESSION'S LINES (`bridgePath`): it sends them, and an urgent one within two seconds. */
  if (ageOf(bridgePath(dir, fid), now) < BRIDGE_FRESH_MS) return added;
  const due = urgent ? ageOf(startedPath(dir), now) > URGENT_SEND_GAP_MS : ageOf(sentPath(dir, fid), now) > SEND_AFTER_MS && ageOf(startedPath(dir), now) > SEND_AFTER_MS / 2;
  if (added > 0 && main !== undefined && main !== '' && due) {
    try {
      writeFileSync(startedPath(dir), String(now), { mode: 0o600 });
      /* NO WINDOW ON WINDOWS, where a detached Node gets a console of its own every fifteen seconds otherwise. */
      const child = spawn(process.execPath, [main, 'hook', 'flush'], { detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, ...env } as NodeJS.ProcessEnv });
      child.unref();
    } catch {
      /* No send now; the bridge's next pulse, or the next hook, sends it. */
    }
  }
  return added;
}

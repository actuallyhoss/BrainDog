/**
 * `braindog hook permit`: Claude Code's `PermissionRequest` hook. A tool the session's settings do not allow is asked of
 * him in BrainDog, where Needs you draws it with four answers, and the hook waits a bounded time for his word before
 * Claude Code asks in the terminal as it always did (the record's half is `packages/record/src/methods/permits.ts`).
 *
 * WHAT CLAUDE CODE HANDS IT AND READS BACK (Claude Code 2.1.334, its hooks reference, tried 2 Dec 2026): the event names
 * `tool_name`, `tool_input` and `permission_suggestions`, the rules "always" would add. Printed on standard output,
 * `{ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior, updatedPermissions?, message? } } }`
 * decides it; printing nothing, or a hook past its timeout, decides nothing and the terminal asks. Under `-p` an ask
 * nobody decides is refused, which is why a job waits longer (`BRAINDOG_PERMIT_WAIT`, set by the runner).
 *
 * THE FOUR ANSWERS: allow once; always in this project, the session's own suggested rules written to the project's local
 * settings (`.claude/settings.local.json`, which is never checked in); no, with what to do instead, his words handed back
 * as the reason; and no.
 *
 * NOTHING IS SENT BUT THE TOOL'S NAME, A SHORT LABEL AND A HASH. The label is the conversation's own (`stepOf`, already
 * cut of keys, addresses and phone numbers); what the tool was handed goes only as the hash that makes the same ask from
 * two sessions one card.
 */

import { createHash } from 'node:crypto';
import { hostname } from 'node:os';

import { stepOf } from './convo.ts';
import { eventOf, readSession, sessionPath, type Io } from './hooks.ts';
import { clientFor, hostsPath, target } from './http.ts';
import { sessionHeaders, type Position } from './position.ts';

/** How long the hook waits for his answer by default, in seconds, before the terminal asks. */
export const PERMIT_WAIT_S = 45;
/** The most any wait may be: inside the hook entry's ten minutes, with time to say the ask is gone. */
export const PERMIT_WAIT_MOST_S = 570;
/**
 * THE TOOLS THAT ARE NOT A PERMISSION: BrainDog's own, and a question or a plan for him (`AskUserQuestion`,
 * `ExitPlanMode`), which are real decisions the conversation already carries as asks, and which Claude Code allows from
 * a hook only with the answer itself (`updatedInput`). Each is left to the terminal at once.
 */
export const ASKED_ELSEWHERE = /^(?:mcp__braindog__|mcp__plugin_[^_]+(?:_[^_]+)*_braindog__|AskUser|ExitPlanMode$)/u;
/** How often it asks the record for his answer. */
export const PERMIT_POLL_MS = 1_500;
/** Each call's own budget. */
const CALL_MS = 5_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The wait, from `BRAINDOG_PERMIT_WAIT` in seconds: 0 asks in the terminal at once. */
export function permitWait(env: Readonly<Record<string, string | undefined>>): number {
  const raw = env.BRAINDOG_PERMIT_WAIT;
  const n = raw === undefined || raw.trim() === '' ? PERMIT_WAIT_S : Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, PERMIT_WAIT_MOST_S) : PERMIT_WAIT_S;
}

/** The same tool handed the same thing has the same key, from any session. */
export function permitKey(tool: string, input: unknown): string {
  return createHash('sha256')
    .update(`${tool}\n${JSON.stringify(input ?? null)}`)
    .digest('hex')
    .slice(0, 32);
}

/** What the ask says, as a request: "Run npm test", "Edit notes.md", "Use Fetch". */
export function permitLabel(tool: string, input: Obj, cwd: string): string {
  const step = stepOf(tool, input, undefined, cwd);
  const asked = (() => {
    if (tool === 'Bash' || tool === 'PowerShell') return `Run ${step.label}`;
    const swapped = step.label.replace(/^(Wrote|Edited|Looked for|Searched for|Searched the web for|Listed|Updated)\b/u, (w) =>
      ({ Wrote: 'Write', Edited: 'Edit', 'Looked for': 'Look for', 'Searched for': 'Search for', 'Searched the web for': 'Search the web for', Listed: 'List', Updated: 'Update' })[w] ?? w,
    );
    return /^(Read|Write|Edit|Look|Search|List|Update|Builder)\b/u.test(swapped) ? swapped : `Use ${tool}`;
  })();
  const d = 'd' in step && typeof step.d === 'string' ? step.d : null;
  return (d === null ? asked : `${asked}: ${d}`).slice(0, 160);
}

export type PermitDecision = { behavior: 'allow'; updatedPermissions?: Obj[] } | { behavior: 'deny'; message: string };

/**
 * His answer as Claude Code reads it. "Always" writes the session's own suggestions to the project's local settings, or,
 * when it suggested none, one rule for this tool (and this command, for a shell).
 */
export function decisionOf(answer: string, said: string | null, tool: string, input: Obj, suggestions: unknown): PermitDecision | null {
  if (answer === 'once') return { behavior: 'allow' };
  if (answer === 'deny') return { behavior: 'deny', message: 'The person said no to this in BrainDog. Do not try it another way; carry on without it, or ask them.' };
  if (answer === 'say') return { behavior: 'deny', message: `The person said no to this in BrainDog, and said what to do instead: "${said ?? ''}"` };
  if (answer !== 'always') return null;
  const given = Array.isArray(suggestions) ? suggestions.filter(isObj) : [];
  const rules =
    given.length > 0
      ? given.map((s) => ({ ...s, destination: 'localSettings' }))
      : [
          {
            type: 'addRules',
            rules: [typeof input.command === 'string' && (tool === 'Bash' || tool === 'PowerShell') ? { toolName: tool, ruleContent: input.command } : { toolName: tool }],
            behavior: 'allow',
            destination: 'localSettings',
          },
        ];
  return { behavior: 'allow', updatedPermissions: rules };
}

export const printedOf = (d: PermitDecision): string => JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: d } });

export type PermitIo = Io & { home?: string; sleep?: (ms: number) => Promise<void>; now?: () => number };

/**
 * The hook. Says one JSON line when he answered in time, and nothing otherwise, so the terminal asks. Never throws.
 */
export async function hookPermit(io: PermitIo): Promise<'decided' | 'terminal' | 'off'> {
  const wait = permitWait(io.env);
  if (wait === 0) return 'off';
  let raw: Obj;
  try {
    const parsed: unknown = JSON.parse(io.stdin);
    if (!isObj(parsed)) return 'off';
    raw = parsed;
  } catch {
    return 'off';
  }
  /* A BUILDER'S ASK IS ITS SESSION'S TOO, but the card names the session, which is the one that asks him. */
  const tool = typeof raw.tool_name === 'string' ? raw.tool_name : '';
  if (tool === '' || ASKED_ELSEWHERE.test(tool)) return 'off';
  const input = isObj(raw.tool_input) ? raw.tool_input : {};
  const event = eventOf(io.stdin, io.cwd);

  let to;
  try {
    to = target(undefined, io.env, hostsPath(io.env));
  } catch {
    return 'off';
  }
  if (!to.token) return 'off';
  const id = event.client_id ?? null;
  const held = readSession(sessionPath(io.env, event.cwd, id)) ?? readSession(sessionPath(io.env, event.cwd));
  if (!held || held.host !== to.key) return 'off';
  if (event.client_id !== undefined && held.client_id !== undefined && event.client_id !== held.client_id) return 'off';

  const at: Position = { cwd: event.cwd, repo: held.repo ?? null, remote: held.remote ?? null, host: hostname(), branch: null, head: null };
  const run = { spoken: held.spoken, client_id: event.client_id ?? held.client_id };
  const call = (method: string, args: Obj) => clientFor(to, async () => sessionHeaders(at, 'claude', run, { env: io.env }), AbortSignal.timeout(CALL_MS)).call(method, args);

  const suggestions = raw.permission_suggestions;
  const asked = await call('permitAsk', {
    tool,
    label: permitLabel(tool, input, event.cwd),
    key: permitKey(tool, input),
    always: true,
  }).catch(() => null);
  const ask = asked !== null && asked.ok && isObj(asked.value) && typeof asked.value.id === 'string' ? asked.value.id : null;
  if (ask === null) return 'off';

  /* GONE WHEN IT STOPS WAITING, however it stops: the card leaves Needs you, so he is never asked about a closed door. */
  let left = false;
  const leave = async () => {
    if (left) return;
    left = true;
    await call('permitGone', { id: ask }).catch(() => null);
  };
  const onSignal = () => void leave().finally(() => process.exit(0));
  for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.once(s, onSignal);

  const now = io.now ?? Date.now;
  const sleep = io.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const until = now() + wait * 1_000;
  try {
    while (now() < until) {
      await sleep(PERMIT_POLL_MS);
      const heard = await call('permitAnswer', { id: ask }).catch(() => null);
      if (heard === null || !heard.ok) continue;
      const v = isObj(heard.value) ? heard.value : {};
      if (v.gone === true) return 'terminal';
      if (typeof v.answer !== 'string') continue;
      const decision = decisionOf(v.answer, typeof v.text === 'string' ? v.text : null, tool, input, suggestions);
      if (decision === null) continue;
      left = true;
      io.write(printedOf(decision));
      return 'decided';
    }
    await leave();
    return 'terminal';
  } finally {
    for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.removeListener(s, onSignal);
  }
}

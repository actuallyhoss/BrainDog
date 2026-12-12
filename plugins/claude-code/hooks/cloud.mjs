// The plugin's own two hooks for a session with no BrainDog command line: a Claude Code session in the cloud, which
// reaches BrainDog only through the claude.ai connector. `run.sh` starts this only where neither the command nor its
// hook script is on the machine; where they are, the command's own stop hook does this job from its inbox file.
//
//   node cloud.mjs took   after a BrainDog `instructions` or `act` call: notes a take, a reply or a pass-on
//   node cloud.mjs stop   at the end of a turn: blocks once while an instruction it took has no reply
//
// WHAT IS KNOWN IS WHAT THE SESSION'S OWN CALLS SAID. Each `took` reads the tool's name, the arguments the session
// sent and the answer it got, from the event on standard input, and keeps one small file per session under the
// temporary folder: each handle and whether it was taken, answered or passed on. Nothing is sent anywhere, no token is
// held, and the conversation's own file is never opened.
//
// BLOCKS ONCE PER HANDLE. A turn that ends while it holds IN4 without a reply is sent back once, with the call that
// answers it; a second stop with the same handle still open is let through, so a session is never held in a loop.
//
// A hook must never stop a session: every path ends in exit 0, and a block is a line of JSON on standard output.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const which = process.argv[2] ?? '';

/** The whole event, or null when it does not read. */
function eventOf() {
  try {
    const raw = readFileSync(0, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** An instruction's handle as BrainDog writes it, `IN4`, or null. */
const handleOf = (x) => (typeof x === 'string' && /^\s*in\d{1,9}\s*$/iu.test(x) ? x.trim().toUpperCase() : null);

/** The session's file, named from its id with nothing but letters, digits, `-` and `_`. */
function fileOf(session) {
  const id = typeof session === 'string' ? session.replace(/[^A-Za-z0-9_-]/gu, '_').slice(0, 100) : '';
  if (id === '') return null;
  return join(process.env.TMPDIR || tmpdir(), 'braindog-plugin', `${id}.json`);
}

function read(file) {
  try {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    return { held: isObject(kept.held) ? kept.held : {}, asked: Array.isArray(kept.asked) ? kept.asked : [] };
  } catch {
    return { held: {}, asked: [] };
  }
}

function write(file, state) {
  mkdirSync(join(file, '..'), { recursive: true });
  const tmp = `${file}.${String(process.pid)}.tmp`;
  writeFileSync(tmp, JSON.stringify(state));
  renameSync(tmp, file);
}

/**
 * Whether BrainDog refused the call: an answer marked as an error, or one of the refusals a take or a reply meets when
 * another session holds the instruction. A refused take holds nothing, and a refused reply answers nothing.
 */
function refused(response) {
  let text = '';
  try {
    text = typeof response === 'string' ? response : JSON.stringify(response ?? '');
  } catch {
    return false;
  }
  return /"isError"\s*:\s*true|\b(?:TRANSITION_ILLEGAL|FORBIDDEN|NOT_FOUND|TOOL_OFF)\b|\bhas it, since\b|\bso only it answers\b/u.test(text);
}

/** BrainDog's tool by its last part, whatever the connector or the plugin named its server, or null for another's. */
function toolOf(name) {
  if (typeof name !== 'string') return null;
  const m = /^mcp__(.+)__(instructions|act)$/u.exec(name);
  if (m === null || !/brain[_-]?dog/iu.test(m[1])) return null;
  return m[2];
}

function took(event) {
  const tool = toolOf(event.tool_name);
  const file = fileOf(event.session_id);
  if (tool === null || file === null) return;
  const sent = isObject(event.tool_input) ? event.tool_input : {};
  if (refused(event.tool_response)) return;
  let id = null;
  let step = null;
  if (tool === 'instructions') {
    if (handleOf(sent.reply) !== null) [id, step] = [handleOf(sent.reply), 'answered'];
    else if (handleOf(sent.take) !== null) [id, step] = [handleOf(sent.take), 'taken'];
  } else if (sent.call === 'pass') {
    const args = isObject(sent.args) ? sent.args : sent;
    const named = handleOf(args.instruction) ?? handleOf(args.id) ?? handleOf(args.handle);
    if (named !== null) [id, step] = [named, 'passed'];
  }
  if (id === null) return;
  const state = read(file);
  /* A TAKE NEVER UNDOES AN ANSWER: a session that takes again what it already answered owes nothing more. */
  if (step === 'taken' && (state.held[id] === 'answered' || state.held[id] === 'passed')) return;
  state.held[id] = step;
  write(file, state);
}

/** The handles as a sentence says them: `IN4`, `IN4 and IN7`, `IN4, IN7 and IN9`. */
const listOf = (ids) => (ids.length < 2 ? ids[0] : `${ids.slice(0, -1).join(', ')} and ${ids.at(-1)}`);

function stop(event) {
  const file = fileOf(event.session_id);
  if (file === null) return;
  const state = read(file);
  const owed = Object.entries(state.held)
    .filter(([id, step]) => step === 'taken' && !state.asked.includes(id))
    .map(([id]) => id);
  if (owed.length === 0) return;
  state.asked.push(...owed);
  write(file, state);
  const one = owed.length === 1;
  const reason = [
    `You took ${listOf(owed)} from BrainDog and ${one ? 'have not answered it' : 'have not answered them'}.`,
    `Before you stop, answer ${one ? 'it' : 'each one'} through the BrainDog connector: instructions {reply:"${owed[0]}", said:"<what you did, one line>", state:"done"}.`,
    'Use needs_you or declined, with why, when it is not done.',
  ].join(' ');
  process.stdout.write(`${JSON.stringify({ decision: 'block', reason })}\n`);
}

try {
  const event = eventOf();
  if (event !== null) {
    if (which === 'took') took(event);
    else if (which === 'stop') stop(event);
  }
} catch {
  /* Nothing here may stop a session. */
}
process.exitCode = 0;

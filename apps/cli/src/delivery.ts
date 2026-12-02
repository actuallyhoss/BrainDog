/**
 * What `braindog doctor` says about the ways his messages reach a session on this machine, and what each one needs.
 *
 * FIVE WAYS, EACH WITH WHAT IT TAKES. Sent now is read between two steps (the tool and prompt hooks); held for the next
 * stop is read when a turn ends (the stop hook); an idle session wakes to read one (the watch hook, which Claude Code
 * runs in the background and which wakes it); a tool a session asks for is asked under Needs you (the permission hook);
 * and a session that has closed is started again by this machine's runner (enrolled, running, and allowed to resume).
 * Without any of them a message still waits on the record and is read at the session's next BrainDog call.
 *
 * READ ONLY, AND FIXED WORDS. Each line is made here from fixed words and a profile's name; nothing a file holds is
 * copied in, as for every line `doctor` prints.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type Env = Record<string, string | undefined>;

/** One way a message reaches a session, the profiles it works in and those it does not, and what to run for the rest. */
export type Delivery = { way: string; ready: string[]; missing: string[]; needs: string | null };

/** What the runner on this machine has: an enrolment, a service that runs it, and the resume allowed. */
export type RunnerHere = { enrolled: boolean; service: boolean; resume: boolean };

/** Each way a hook carries, by the words `install` ends the hook's command with. */
const HOOKED: readonly { way: string; words: readonly string[]; needs: string }[] = [
  { way: 'Sent now, read between two steps', words: ['tool', 'prompt'], needs: 'the tool and prompt hooks' },
  { way: 'Held for the next stop, read as a turn ends', words: ['stop'], needs: 'the stop hook' },
  { way: 'An idle session wakes to read it', words: ['watch'], needs: 'the watch hook' },
  { way: 'Tool permissions asked under Needs you', words: ['permit'], needs: 'the permission hook' },
];

/**
 * The ways, for profiles by name each with the words of BrainDog's hooks its settings hold (`profiles`), and the runner
 * as this machine has it. Profiles without the start hook are left out: BrainDog is not installed there at all, which
 * `doctor` already says.
 */
export function deliveryOf(profiles: readonly { name: string; hooks: readonly string[] }[], runner: RunnerHere): Delivery[] {
  const out: Delivery[] = HOOKED.map((h) => {
    const ready = profiles.filter((p) => h.words.every((w) => p.hooks.includes(w))).map((p) => p.name);
    const missing = profiles.filter((p) => !h.words.every((w) => p.hooks.includes(w))).map((p) => p.name);
    return { way: h.way, ready, missing, needs: missing.length === 0 ? null : `${h.needs}: run braindog install` };
  });
  const runs = runner.enrolled && runner.service && runner.resume;
  const step = !runner.enrolled
    ? 'braindog runner enrol <your BrainDog>, then braindog runner service install, then braindog runner allow resume after the first one is held'
    : !runner.service
      ? 'braindog runner service install, so the runner runs while you are away'
      : 'braindog runner allow resume, once, after the first one is held';
  out.push({ way: 'A closed session started again with your message', ready: runs ? profiles.map((p) => p.name) : [], missing: runs ? [] : profiles.map((p) => p.name), needs: runs ? null : step });
  return out;
}

/** The lines `doctor` prints under its heading, one a way. */
export function deliveryLines(ways: readonly Delivery[]): string[] {
  if (ways.length === 0) return [];
  const lines = ['How your messages reach a session here (without these, one waits for its next BrainDog call):'];
  for (const w of ways) {
    if (w.needs === null) lines.push(`  ${w.way}: ready${w.ready.length > 0 ? ` in ${w.ready.join(', ')}` : ''}.`);
    else if (w.ready.length > 0) lines.push(`  ${w.way}: ready in ${w.ready.join(', ')}; ${w.missing.join(', ')} need ${w.needs}.`);
    else lines.push(`  ${w.way}: needs ${w.needs}.`);
  }
  return lines;
}

/**
 * The runner as this machine has it: enrolled on a host in the hosts file (`hosts`), a service file where `runner
 * service install` writes one, and `resume` among the kinds `~/.braindog/runner.json` allows.
 */
export function runnerHere(home: string, hosts: string, platform: string = process.platform): RunnerHere {
  const json = (file: string): unknown => {
    try {
      return JSON.parse(readFileSync(file, 'utf8')) as unknown;
    } catch {
      return null;
    }
  };
  const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  const h = json(hosts);
  const enrolled = isObject(h) && isObject(h.hosts) && Object.values(h.hosts).some((e) => isObject(e) && isObject(e.runner));
  const unit =
    platform === 'darwin'
      ? join(home, 'Library', 'LaunchAgents', 'dog.brain.runner.plist')
      : platform === 'linux'
        ? join(home, '.config', 'systemd', 'user', 'braindog-runner.service')
        : null;
  const r = json(join(home, '.braindog', 'runner.json'));
  const resume = isObject(r) && isObject(r.allowed) && Object.values(r.allowed).some((v) => isObject(v) && v.kind === 'resume');
  return { enrolled, service: unit !== null && existsSync(unit), resume };
}

export type { Env };

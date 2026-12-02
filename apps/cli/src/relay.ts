/**
 * `braindog relay <session> <words>`: one of his sessions tells another something, through BrainDog (the record's
 * `relay`, `packages/record/src/methods/relay.ts`).
 *
 * RUN FROM THE SESSION'S OWN SHELL, so the call carries the run this folder is in (`headers`), and the record signs the
 * message with it. It reaches the other session as his words do (at its next tool call while it works, at once when
 * idle) and shows in both conversations, labelled as this session's and never his. After five between the same two
 * with no word from him, they pause and he is asked on Needs you; the command says so and sends nothing.
 */

import { parseArgs } from 'node:util';

import { budgetOf, clientFor, hostsPath, target, type Target } from './http.ts';
import type { AgentIo } from './skills.ts';

const USAGE = 'braindog relay takes the session to tell, by its run (S12), and what to tell it, as in braindog relay S12 "The schema moved to v2", and --host <host>.';

export async function relayCommand(args: string[], io: AgentIo): Promise<number> {
  let values: { host?: string | undefined };
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({ args, strict: true, allowPositionals: true, options: { host: { type: 'string' } } }));
  } catch {
    io.say(USAGE);
    return 1;
  }
  const [to, ...words] = positionals;
  const text = words.join(' ').trim();
  if (to === undefined || !/^S[1-9][0-9]*$/u.test(to) || text === '') {
    io.say(USAGE);
    return 1;
  }
  let host: Target;
  try {
    host = target(values.host, io.env, hostsPath(io.env));
  } catch (e) {
    io.say(e instanceof Error ? e.message : 'No BrainDog host could be read.');
    return 1;
  }
  const client = clientFor(host, () => io.headers(host.key), AbortSignal.timeout(budgetOf(io.env)));
  const out = await client.call('relay', { to_run: to, text });
  if (!out.ok) {
    io.say('refusal' in out ? out.refusal.fix : 'BrainDog did not take it; try again.');
    return 1;
  }
  io.answer?.({ value: out.value });
  const v = out.value as { paused?: boolean };
  if (v.paused === true) {
    io.out(`Not sent: you and ${to} have sent each other five messages without the person. They are asked on Needs you whether you carry on.`);
    return 2;
  }
  io.out(`Sent to ${to}. It reads it at its next step, labelled as yours and not the person's.`);
  return 0;
}

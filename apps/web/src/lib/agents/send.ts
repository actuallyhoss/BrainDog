/**
 * SENDING FROM THE AGENTS SCREENS (the rewrite of 2 Dec): a message to a session open now, sent now or held for its next
 * stop; a message that starts a new session on a project, through what the record offers to start one (`sendTargets`,
 * then `sendTo`); and a held one sent now instead. Every one is an instruction, so it moves Sent, Delivered, Read and
 * Answered as any instruction does, and the screens read those steps off it (`sent.svelte.ts`).
 */

import { createClient } from '@braindog/client';

import type { Fetch } from '../record/boot-live.ts';
import { control, told } from '../record/instruct.ts';
import { shellTold } from '../shell.ts';
import type { Restart, Session } from './convo-shape.ts';
import { nowInstead } from './now-instead.ts';
import { sentMessages, type SentMessage } from './sent.svelte.ts';

export type Sending = { ok: true; message: SentMessage } | { ok: false; fix: string };

/** Tell a session something: now, or held for its next stop (`when: 'next'`, the record's own word for it). */
export async function tellSession(base: string, s: Pick<Session, 'run' | 'name' | 'state' | 'where'>, text: string, queued: boolean, from: SentMessage['from'], io?: Fetch): Promise<Sending> {
  const busy = s.state === 'working';
  const out = await control(base, io).send({ said: text, kind: 'tell', to: 'run', to_run: s.run, when: queued && busy ? 'next' : 'now' });
  if (!out.ok) return out;
  const restart = (out.value as { restart?: Restart }).restart ?? null;
  const message: SentMessage = { id: out.value.id, run: s.run, to: s.name, text, at: out.value.at, queued: queued && busy, fresh: false, busy, host: s.where.host, from, restart };
  sentMessages.add(message);
  told.say();
  /* AND ON THE IPHONE, its steps on the Lock Screen until it is answered: handles, the name and the time, never the words. */
  shellTold({ run: s.run, id: message.id, name: s.name, at: message.at });
  return { ok: true, message };
}

/** Where a new session on a project would start: on a machine he runs Claude on, else whoever opens there next. */
export type Start = { kind: 'mac' | 'next'; target: string; host: string | null } | null;

type Target = { id: string; kind: string; live: boolean; machine?: string; project?: string };

/** Ask the record where a new session on this project can start. `null` when it offers nowhere. */
export async function startOf(base: string, project: string | null, io?: Fetch): Promise<Start> {
  const out = await createClient({ base, ...(io ? { fetch: io } : {}) })
    .sendTargets(project ? { project } : {})
    .catch(() => null);
  if (!out?.ok) return null;
  const targets = ((out.value as { targets?: Target[] }).targets ?? []).filter((t) => typeof t.id === 'string');
  const mac = targets.find((t) => t.kind === 'mac' && t.live);
  if (mac) return { kind: 'mac', target: mac.id, host: mac.machine ?? null };
  const next = targets.find((t) => t.kind === 'next');
  return next ? { kind: 'next', target: next.id, host: null } : null;
}

/** Start a new session on a project with his first message, where `startOf` said it can. */
export async function tellNew(base: string, project: { key: string; name: string } | null, start: Start, text: string, io?: Fetch): Promise<Sending> {
  const c = createClient({ base, ...(io ? { fetch: io } : {}) });
  let id: string | null = null;
  let at = new Date().toISOString();
  if (start) {
    const out = await c.sendTo({ target: start.target, note: text, ...(project ? { project: project.key } : {}) }).catch(() => null);
    if (!out?.ok) return { ok: false, fix: (out && 'refusal' in out ? out.refusal.fix : null) ?? 'That could not be sent.' };
    const v = out.value as { id?: string; route?: string };
    if (typeof v.id !== 'string') return { ok: false, fix: 'That went to Slash, which answers in its own box.' };
    id = v.id;
  } else {
    const out = await control(base, io).send({ said: text, kind: 'tell', to: 'anyone', when: 'next', ...(project ? { project: project.key } : {}) });
    if (!out.ok) return out;
    id = out.value.id;
    at = out.value.at;
  }
  const message: SentMessage = { id, run: null, to: project?.name ?? 'a new session', text, at, queued: false, fresh: true, busy: false, host: start?.host ?? null, from: 'board' };
  sentMessages.add(message);
  told.say();
  return { ok: true, message };
}

/**
 * A message held for the next stop, sent now instead (`now-instead.ts`): sent again first, to be read between two
 * steps, and the held one taken back once that landed, so a failed send loses nothing. `null` while a press is out.
 */
export async function sendNowInstead(base: string, m: SentMessage, io?: Fetch): Promise<Sending | null> {
  const run = m.run;
  if (run === null) return { ok: false, fix: 'Only a message to an open session is held for its next stop.' };
  return nowInstead(m.id, sentMessages.going, {
    send: () => tellSession(base, { run, name: m.to, state: 'working', where: { host: m.host, cwd: null } }, m.text, false, m.from, io),
    takeBack: () => control(base, io).takeBack(m.id),
    drop: () => sentMessages.drop(m.id),
  });
}

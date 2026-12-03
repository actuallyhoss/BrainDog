/**
 * WHAT HE SENT FROM THE AGENTS SCREENS IN THIS TAB (the rewrite of 2 Dec), so the board's Tell box and a conversation's
 * footer both show each message with where it is, Sent, Delivered, Read, Answered, wherever he goes next. Each is an
 * instruction in the record (`IN12`), and its steps are read off the instruction, never kept here: this holds only
 * which ones he sent, to whom and how.
 */

import type { Thread } from '../record/instruct.ts';
import { threadTrack } from '../record/conversation-live.ts';
import type { Track } from './board.ts';
import type { Restart } from './convo-shape.ts';

export type SentMessage = {
  /** The instruction it is, `IN12`. */
  id: string;
  /** The session it went to, or `null` for a new one. */
  run: string | null;
  /** Who it went to, as the screen said it: a session's name, or the project a new one starts on. */
  to: string;
  text: string;
  at: string;
  /** Held for the session's next stop rather than sent now. */
  queued: boolean;
  /** It started a new session. */
  fresh: boolean;
  /** The session was working when it went, so it is read between two steps. */
  busy: boolean;
  host: string | null;
  /** Sent from the board's Tell box, or from a conversation's own footer. */
  from: 'board' | 'conversation';
  /** To a session that was not there: started again, or held until its machine wakes, as the record answered. */
  restart?: Restart | null;
};

/** An instruction in one of these is over: it is not followed any more, answered or not. */
const OVER: ReadonlySet<string> = new Set(['done', 'declined', 'expired', 'withdrawn']);

let list = $state<SentMessage[]>([]);
/* THE HELD ONES BEING SENT NOW INSTEAD, so a second press waits for the first and the button says it is busy. */
let going = $state.raw<ReadonlySet<string>>(new Set());
/* THE INSTRUCTIONS AS LAST READ, by id, so a message's steps move as the record moves them. */
let heard = $state.raw<ReadonlyMap<string, Thread>>(new Map());

export const sentMessages = {
  get all(): readonly SentMessage[] {
    return list;
  },
  add(m: SentMessage): void {
    list = [...list, m];
  },
  drop(id: string): void {
    list = list.filter((m) => m.id !== id);
  },
  /** The held messages being sent now instead, by id (`now-instead.ts`). */
  going: {
    has: (id: string): boolean => going.has(id),
    add: (id: string): void => void (going = new Set([...going, id])),
    delete: (id: string): void => void (going = new Set([...going].filter((x) => x !== id))),
  },
  /**
   * Hear a read of what he told agents: each sent message's instruction, where it is in it. Answers whether any of his
   * messages moved a step, so the screen asks again soon after a move and less often while nothing moves.
   */
  hear(rows: readonly Thread[]): boolean {
    const mine = new Set(list.map((m) => m.id));
    const next = new Map(heard);
    let moved = false;
    for (const t of rows) {
      if (!mine.has(t.id)) continue;
      const was = heard.get(t.id);
      if (was === undefined || was.state !== t.state || JSON.stringify(threadTrack(was)) !== JSON.stringify(threadTrack(t))) moved = true;
      next.set(t.id, t);
    }
    heard = next;
    return moved;
  },
  /** Where a message is now: the instruction as last heard, else sent only. */
  track(m: SentMessage): Track {
    const t = heard.get(m.id);
    return t ? threadTrack(t as Thread & { delivered_at?: string | null }) : { sent: m.at, delivered: null, read: null, answered: null };
  },
  /** Whether any message is still on its way to an answer, so the screen keeps asking: one answered, or over, is not. */
  get moving(): boolean {
    return list.some((m) => !OVER.has(heard.get(m.id)?.state ?? '') && this.track(m).answered === null);
  },
};

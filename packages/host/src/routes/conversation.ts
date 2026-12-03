/**
 * The route rows for Claude Code sessions kept as conversations (`packages/record/src/methods/conversation.ts`).
 *
 * `conversationAdd` IS DATA, `pulse`'s sibling: a token's call from the session's own command line, keeping the lines its
 * hooks wrote for its own run. `agentsBoard`, `conversation`, `conversationForget` and `conversationCheck` ARE ADMIN:
 * the owner's, in a browser, and no token's, since no agent and no other member is ever handed a line of his
 * conversations.
 */

import type { Route } from '../index.ts';

export const ROUTES: readonly Route[] = [
  { name: 'conversationAdd', group: 'DATA', writes: true, what: 'Keep the lines this agent’s hooks wrote since its last call: what he asked, the steps, the answer. An agent only, for its own session.',
    takes: { lines: 'json' } },
  { name: 'agentsBoard', group: 'ADMIN', writes: false, what: 'Every session open now or heard from today: its state in one word, what it is doing, its lane on the day, and the messages between them.' },
  { name: 'conversation', group: 'ADMIN', writes: false, what: 'One session as a conversation: each ask, the work it led to in a few groups, the builders, the cards it left and the answer.',
    takes: { run: 'text', from: 'integer', to: 'integer' } },
  { name: 'conversationForget', group: 'ADMIN', writes: true, what: 'Forget one session’s conversation, every line of it, for good.',
    takes: { run: 'text' } },
  { name: 'conversationCheck', group: 'ADMIN', writes: true, what: 'Mark what one session’s last turn left to check (a deploy, a draft, a page) as checked, so it reads Ready until it leaves something new; or undo that.',
    takes: { run: 'text', undo: 'json' } },
];

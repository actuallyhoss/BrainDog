/**
 * The route rows for what sessions ask of him (`packages/record/src/methods/permits.ts`).
 *
 * `permitAsk`, `permitAnswer` AND `permitGone` ARE DATA: a token's calls from a session's own hook, for its own run. `permitsOpen` AND `permitDecide` ARE ADMIN: his, in a browser, and never an agent's, since only he
 * answers a tool permission.
 */

import type { Route } from '../index.ts';

export const ROUTES: readonly Route[] = [
  { name: 'permitAsk', group: 'DATA', writes: true, what: 'Ask him in BrainDog for a tool this session’s settings do not allow: the tool, what it would do, and its key.',
    takes: { tool: 'text', label: 'text', key: 'text', always: 'json' } },
  { name: 'permitAnswer', group: 'DATA', writes: false, what: 'His answer to this session’s own ask, once he gave one.',
    takes: { id: 'text' } },
  { name: 'permitGone', group: 'DATA', writes: true, what: 'This session stopped waiting for his answer and asks in its terminal instead.',
    takes: { id: 'text' } },
  { name: 'permitsOpen', group: 'ADMIN', writes: false, what: 'The tool permissions his sessions wait on now, one card for each ask however many sessions ask it.' },
  { name: 'permitDecide', group: 'ADMIN', writes: true, what: 'His answer to one ask: allow once, always in this project, no with what to do instead, or no.',
    takes: { key: 'text', answer: 'text', text: 'text' } },
];

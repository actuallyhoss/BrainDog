/**
 * THE BOARD'S WORKING SESSIONS, as the rail and the projects' dots are told them (`home/board-working.ts`): the very
 * group the Agents page draws under Working and counts in its line (`grouped`), so the two can never say two numbers.
 */

import { grouped } from './board.ts';
import type { Session } from './convo-shape.ts';
import { seqOfRun, type BoardWorking } from '../home/board-working.ts';

export function boardWorking(sessions: readonly Session[]): BoardWorking[] {
  return grouped(sessions).working.map((s) => ({ seq: seqOfRun(s.run), project: s.project?.name ?? null, doing: s.now.trim() === '' ? null : s.now }));
}

/**
 * `month`: each project's month as the record works it out (`methods/month-board.ts`), for a page or an agent. Its rows
 * are the projects with something this month, one a project with what went live, what waits to be checked, what is being
 * built and planned, and how many days it went out; a month block reads the whole board through `board`.
 *
 * IT READS ACROSS THE WHOLE RECORD (`whole`), the work, the runs and what they said, so a page that draws it is held from
 * a reader who does not read all of it.
 */

import type { Schema } from '@braindog/where';

import { monthBoard } from '../methods/month-board.ts';
import { answerRows, sourceRow, type SourceMaker } from './index.ts';

/** The rows' fields: the project, its name, and its month counted. */
const SCHEMA: Schema = {
  register: 'month',
  fields: {
    project: { type: 'text', label: 'Project' },
    name: { type: 'text', label: 'Name' },
    live: { type: 'int', label: 'Live' },
    check: { type: 'int', label: 'To check' },
    building: { type: 'int', label: 'Building' },
    planned: { type: 'int', label: 'Planned' },
    ship_days: { type: 'int', label: 'Ship days' },
  },
};

export const month: SourceMaker = (deps) => {
  const read = deps.record === undefined ? null : monthBoard(deps.record());
  return {
    says: 'Each project’s month: what went live, what is being built and checked, and the days it went out.',
    whole: true,
    schema: SCHEMA,
    rows: (q) => {
      const board = read?.board({});
      const lines = board === undefined || typeof board === 'string' ? [] : board.projects;
      const at = board === undefined || typeof board === 'string' ? null : board.read.at;
      return answerRows(
        lines.map((p) => sourceRow('month', p.ref, { project: p.ref, name: p.name, live: p.counts.live, check: p.counts.check, building: p.counts.building, planned: p.counts.planned, ship_days: p.ships }, at)),
        SCHEMA,
        q,
      );
    },
    board: (q) => read?.board(q) ?? 'This BrainDog does not draw a month yet.',
  };
};

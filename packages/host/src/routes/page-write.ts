/**
 * The route rows for the page tool (`packages/record/src/methods/page-write.ts`): DATA to write a recap, a plan or a
 * report as typed blocks, which an agent reaches through MCP `act`; READ+ to list every one you can open.
 */

import type { Route } from '../index.ts';

export const ROUTES: readonly Route[] = [
  { name: 'writePage', group: 'DATA', writes: true, what: 'Write a recap, a plan or a report as typed blocks, a lede first and provenance last, pictures by the sha256 the file door answered. Every fault is named at once; the page is the next version of your own, or asked of the owner when he publishes them himself.', takes: { page: 'text', title: 'text', doc: 'json', blocks: 'json' } },
  { name: 'docPages', group: 'READ+', writes: false, what: 'Every recap, plan and report you can open, newest first, or one project\'s alone: its title, kind, project, who wrote it, its version, its lede and the questions on it still waiting. A long list ends with next; send it back as cursor for the rest.', takes: { project: 'text', cursor: 'text' } },
];

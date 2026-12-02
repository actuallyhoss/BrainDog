/**
 * WORK AS ONE PROJECT'S PAGE READS IT (`page/ProjectSheet.svelte`): the same read, kept under the same name, the same
 * sections by whose move, the same asks and the same words, so the page says of its own work what Work and Today say.
 * One door, so the page names this folder once.
 */

export { default as AskRow } from './AskRow.svelte';
export { dayOf } from './board.ts';
export { TASKS } from './list.ts';
export { WORK_KEPT, needsOf } from './needs.ts';
export { readWork, type WorkRead } from './read.ts';
export { projectOfTask, shortOf, waitSaid } from './view.ts';
export { SECTIONS, agentOf, dueOf, ownerOf, sessionOf, sortWork, waitingOnOf, type Section, type TaskRow, type WhoseContext } from './whose.ts';

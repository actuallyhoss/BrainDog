<!--
  A tool permission a session waits on, answered where it stands: Work's Needs you and Today's draw it (`permit.ts`).

  THE SAME ROW AS EVERY OTHER THING THAT WAITS ON HIM (`AskRow`), so it reads and answers alike: what the session would
  do, which session asks and when, "Tool permission" where a decision says "Hard to undo", and Allow once, Always in this
  project, Tell it what to do, Deny. Its own kind all the same: it is never a question in Decide, and its answer goes to
  the session's hook (`permitDecide`), nowhere else.
-->
<script lang="ts">
  import type { Identity } from '$lib/record/api.ts';
  import AskRow from './AskRow.svelte';
  import { askOfPermit, type PermitOpen } from './permit.ts';

  let {
    permit,
    projectNo = null,
    project = null,
    onanswered,
  }: {
    permit: PermitOpen;
    /** Its project, by number, where the session names one this record knows. */
    projectNo?: number | null;
    /** Its project's name and mark. */
    project?: { name: string; identity: Identity | null } | null | undefined;
    onanswered?: ((key: string | null) => void) | undefined;
  } = $props();

  const item = $derived(askOfPermit(permit, projectNo));
</script>

<AskRow id={permit.key} {item} {project} {onanswered} />

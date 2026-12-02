<!--
  ONE SESSION'S CONVERSATION (the rewrite of 2 Dec): drawn whole by `lib/agents/Conversation.svelte`, which reads it
  through `conversation-live.ts`. The way back is the Agents place, wherever the record holds it (`agentsPlace`).
-->
<script lang="ts">
  import { page } from '$app/state';
  import Conversation from '$lib/agents/Conversation.svelte';
  import { agentsPlace } from '$lib/nav/rail.ts';
  import { titleOf } from '$lib/title.ts';

  const words = { title: 'Conversation' } as const;

  const run = $derived((page.data as { run?: string }).run ?? '');
  const home = $derived(agentsPlace((page.data as { pages?: readonly string[] }).pages));
</script>

<svelte:head><title>{titleOf(words.title)}</title></svelte:head>

{#key run}<Conversation {run} {home} />{/key}

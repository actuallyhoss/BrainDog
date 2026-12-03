<!--
  THE PROJECT A SESSION WORKS ON, AS A SMALL SQUARE (the Agents board of 2 Dec): every screen's project mark
  (`ProjectPic`), its icon where the project names one and else its letter, at the four sizes the board and a
  conversation draw it (36 on a row, 28 in a conversation's head, 20 on a phone's bar and Up next, 16 in a chip). A
  session with no project draws a neutral square with the session glyph.

  DECORATION: the name is always written beside it.
-->
<script lang="ts">
  import ProjectPic from '../ui/ProjectPic.svelte';
  import type { ProjectRef } from './convo-shape.ts';

  let { project, size = 36 }: { project: ProjectRef | null; size?: 16 | 20 | 28 | 36 } = $props();
</script>

<ProjectPic {project} {size} />

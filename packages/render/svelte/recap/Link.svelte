<!--
  @component
  A link a block gives (an area's address, its pull requests, a proof line's, a provenance line's), as `linkHTML` in
  `src/recap.ts` writes it: only where `blockLink` kept it, `rel` where it leaves the record, and the host it goes to
  after its words where they do not say it. `words` draws them with their inline marks, as a sentence is.
-->
<script lang="ts">
  import { inline, type BlockLink } from '../../src/inline.ts';
  import type { RenderOptions } from '../../src/html.ts';
  import { linkHref } from '../../src/recap.ts';
  import Text from '../Text.svelte';

  let { link, opts = {}, words = false }: { link: BlockLink; opts?: RenderOptions; words?: boolean } = $props();
</script>

<a href={linkHref(opts, link.href)} rel={link.away ? 'noreferrer' : undefined}>{#if words}<Text nodes={inline(link.words, opts)} {opts} />{:else}{link.words}{/if}</a>{#if link.host}{` (${link.host})`}{/if}

<!--
  One thing that waits on the reader's word, answered where it stands: Work's Needs you draws it, a task's panel draws it,
  and any page can, by handing it an id and the item (`ask.ts`).

  THE QUESTION, WHO ASKED AND WHEN, WHAT ANSWERING DOES, AND THE ANSWERS. The question at 14.5/600; under it the project,
  who asked (a session as a link to it), when, and why it needs the reader ("Hard to undo"); then what the answer it would
  take does, in a line or two; then the answers, the one it would take first and filled, one red per row.

  EACH KIND ANSWERS THROUGH THE WRITE IT ALREADY HAS. A question or decision through `decide` (`answerQuestion`), whose
  Undo the record keeps by its decision; a message an agent sent through a reply (`control().reply`), which is sent and so
  has no Undo; a task to check through the row's own update, put back by writing what it held. Each goes through `run`
  (`optimistic.svelte.ts`), so it is drawn answered at once, put back with the record's one sentence if refused, and
  said in a toast with its Undo.

  `id` IS THE RECORD'S: the question's id, the instruction's id, or `tasks#12`.
-->
<script lang="ts">
  import { since } from 'braindog-render';
  import { apiBase, at as inApp } from '$lib/at.ts';
  import { run } from '$lib/data/optimistic.svelte.ts';
  import type { Identity } from '$lib/record/api.ts';
  import { answerQuestion, type Written } from '$lib/record/decide-write.ts';
  import { control } from '$lib/record/instruct.ts';
  import { rowWriter } from '$lib/record/rows-write.ts';
  import type { Entry } from '$lib/record/schema.ts';
  import { undoDecision } from '$lib/record/undo-write.ts';
  import Button from '$lib/ui/Button.svelte';
  import Icon from '$lib/ui/Icon.svelte';
  import type { AskAnswer, AskItem } from './ask.ts';
  import { TASKS } from './list.ts';
  import { answerPermit } from './permit.ts';
  import Proj from './Proj.svelte';

  let {
    id,
    item,
    project = null,
    headless = false,
    onanswered,
  }: {
    id: string;
    item: AskItem;
    /** Drawn under a heading that already asks it (a task's panel): the question line is left out. */
    headless?: boolean;
    /** Its project's name and mark, where it has one. */
    project?: { name: string; identity: Identity | null } | null | undefined;
    /** It was answered, and the answer landed; `null` when the answer was put back. */
    onanswered?: ((key: string | null, entry?: Entry) => void) | undefined;
  } = $props();

  /** The answer drawn as given, before and after it lands; `null` while it is open. */
  let given = $state<AskAnswer | null>(null);
  /** The reply line, open for an answer that takes words. */
  let typing = $state(false);
  let words = $state('');
  /** The record wants a sentence for this answer. */
  let reason = $state<AskAnswer | null>(null);

  const primary = $derived(item.answers.find((a) => a.primary) ?? null);
  /** The session's own place on Agents. */
  const sessionPath = (r: string): string => `/p/agents?run=${encodeURIComponent(r)}`;

  type Out = { ok: true; value: unknown } | { ok: false; fix: string };

  function writtenOf(w: Written): Out {
    if (w.from === 'written') return { ok: true, value: w };
    if (w.from === 'refused' && w.wants === 'reason') return { ok: false, fix: w.fix };
    return { ok: false, fix: w.fix };
  }

  function answerQuestionWith(a: AskAnswer, said?: string) {
    void run<unknown>({
      apply: () => (given = a),
      revert: () => (given = null),
      send: async () => {
        const w = await answerQuestion(apiBase(), id, a.key, said);
        if (w.from === 'refused' && w.wants === 'reason') reason = a;
        return writtenOf(w);
      },
      settle: () => onanswered?.(a.key),
      said: `You said ${a.label}.`,
      undo: (value) => {
        const decision = (value as Written & { from: 'written' }).decision;
        if (!decision) return null;
        return () =>
          void undoDecision(apiBase(), decision).then((u) => {
            if (u.from !== 'refused') {
              given = null;
              onanswered?.(null);
            }
          });
      },
    });
  }

  function reply(a: AskAnswer, note: string) {
    void run<unknown>({
      apply: () => (given = a),
      revert: () => (given = null),
      send: async () => {
        const out = await control(apiBase()).reply(id, note);
        return out.ok ? { ok: true, value: out.value } : { ok: false, fix: out.fix };
      },
      settle: () => {
        typing = false;
        words = '';
        onanswered?.(a.key);
      },
      said: item.from ? `Sent to ${item.from.name}.` : 'Sent.',
    });
  }

  function moveTask(a: AskAnswer) {
    const t = item.task;
    if (!t || !a.patch) return;
    const writer = rowWriter(apiBase());
    const back = (version: number) => ({
      apply: () => (given = null),
      revert: () => (given = a),
      send: async () => {
        const w = await writer.update(TASKS, t.seq, t.was, version);
        return w.ok ? { ok: true as const, value: w.entry } : { ok: false as const, fix: w.fix };
      },
      /* THE ROW AS PUT BACK, handed to the screen, so it is drawn to answer again at its own version. */
      settle: (value: unknown) => onanswered?.(null, value as Entry),
    });
    void run<Entry>({
      apply: () => (given = a),
      revert: () => (given = null),
      send: async () => {
        const w = await writer.update(TASKS, t.seq, a.patch!, t.version);
        return w.ok ? { ok: true, value: w.entry } : { ok: false, fix: w.fix };
      },
      settle: (entry) => onanswered?.(a.key, entry),
      said: a.said ?? `${a.label}.`,
      undo: (entry) => back(entry.version),
    });
  }

  /* A TOOL PERMISSION: his answer goes to the session's hook (`permitDecide`), and from there to Claude Code. No Undo,
     since the session acts on it at once. */
  function permit(a: AskAnswer, note?: string) {
    void run<unknown>({
      apply: () => (given = a),
      revert: () => (given = null),
      send: () => answerPermit(apiBase(), id, a.key, note),
      settle: () => {
        typing = false;
        words = '';
        onanswered?.(a.key);
      },
      said: a.said ?? (item.from ? `Sent to ${item.from.name}.` : 'Sent.'),
    });
  }

  function press(a: AskAnswer) {
    if (a.typed) {
      typing = true;
      return;
    }
    if (item.kind === 'asked') answerQuestionWith(a);
    else if (item.kind === 'told') reply(a, a.label);
    else if (item.kind === 'permit') permit(a);
    else moveTask(a);
  }

  function send(e: SubmitEvent) {
    e.preventDefault();
    const note = words.trim();
    if (note === '') return;
    if (reason) {
      const a = reason;
      reason = null;
      answerQuestionWith(a, note);
      words = '';
      return;
    }
    const a = item.answers.find((x) => x.typed) ?? { key: 'reply', label: 'Reply' };
    if (item.kind === 'permit') permit(a, note);
    else reply(a, note);
  }
</script>

{#snippet sep()}<span class="sep" aria-hidden="true">{' · '}</span>{/snippet}

<div class="ask" data-ask={id} data-kind={item.kind} data-given={given ? '' : undefined}>
  {#if given && !reason}
    <div class="given">
      <Icon name="check" size="s" />
      <span class="given-q">{item.q}</span>
      <span class="given-a">{item.kind === 'told' && given.typed ? 'Replied' : item.kind === 'permit' && given.typed ? 'Told it' : given.label}</span>
    </div>
  {:else}
    {#if !headless}<div class="q">{item.q}</div>{/if}
    <!-- EACH DOT TRAVELS WITH THE WORDS AFTER IT (`.mi`), so a line that wraps never ends on a dot and none leads the line. -->
    <div class="meta">
      {#if project}<Proj name={project.name} identity={project.identity} />{/if}
      {#if item.from}
        <span class="mi">{#if project}{@render sep()}{/if}{#if item.from.run}<a class="lnk" href={inApp(sessionPath(item.from.run))}>{item.from.name}</a>{:else}<span>{item.from.name}</span>{/if}</span>
      {/if}
      {#if item.at}<span class="mi">{#if project || item.from}{@render sep()}{/if}<span>asked {since(item.at)}</span></span>{/if}
      {#if item.held}<span class="mi">{#if project || item.from || item.at}{@render sep()}{/if}<span>{item.held}</span></span>{/if}
      {#if item.you}<span class="mi">{#if project || item.from || item.at || item.held}{@render sep()}{/if}<span>{item.you}</span></span>{/if}
    </div>
    {#if item.effect}<div class="effect">{item.effect}</div>{/if}
    {#if typing || reason}
      <form class="reply" onsubmit={send}>
        <textarea bind:value={words} rows="2" aria-label={reason ? 'Why' : item.kind === 'permit' ? 'What it should do instead' : 'Your reply'} placeholder={reason ? 'Say why, in a line' : item.kind === 'permit' ? 'What it should do instead' : 'Your reply'}></textarea>
        <div class="answers">
          <Button weight="primary" size="sm" type="submit" disabled={words.trim() === ''}>Send</Button>
          <Button size="sm" onclick={() => ((typing = false), (reason = null))}>Cancel</Button>
        </div>
      </form>
    {:else}
      <div class="answers">
        {#each item.answers as a (a.key)}
          <Button weight={a === primary ? 'primary' : 'quiet'} size="sm" data-answer="" onclick={() => press(a)}>{a.label}</Button>
        {/each}
      </div>
      {#if item.note}<p class="note">{item.note}</p>{/if}
    {/if}
  {/if}
</div>

<style>
  .ask {
    display: flex;
    flex-direction: column;
    min-inline-size: 0;
  }

  .q {
    font-size: var(--fs-body);
    font-weight: 600;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    margin-block-start: 5px;
    font-size: var(--fs-meta);
    color: var(--ink-3);
  }

  .sep {
    color: var(--ink-3);
  }

  .mi {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-inline-size: 0;
  }

  .lnk {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: var(--rule-strong);
    text-underline-offset: 3px;
  }

  .lnk:hover {
    text-decoration-color: var(--ink-3);
  }

  .effect {
    margin-block-start: 6px;
    font-size: var(--fs-ctl);
    line-height: 1.5;
    color: var(--ink-2);
  }

  .answers {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-block-start: auto;
    padding-block-start: 10px;
  }

  .reply {
    display: flex;
    flex-direction: column;
    margin-block-start: 10px;
  }

  /* WHY AN ANSWER IS NOT OFFERED, quiet under the buttons. */
  .note {
    margin: 6px 0 0;
    font-size: var(--fs-meta);
    line-height: 1.45;
    color: var(--ink-3);
  }

  .reply textarea {
    inline-size: 100%;
    min-block-size: 56px;
    padding: 8px 10px;
    border: 1px solid var(--rule-strong);
    border-radius: var(--r-field, 10px);
    background: var(--tile);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-body);
    resize: vertical;
  }

  .given {
    display: flex;
    align-items: center;
    gap: 8px;
    min-inline-size: 0;
    font-size: var(--fs-ctl);
    color: var(--ink-3);
  }

  .given :global(.icon) {
    flex: none;
    color: var(--good);
  }

  .given-q {
    min-inline-size: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .given-a {
    flex: none;
    color: var(--ink-2);
    font-weight: 500;
  }
</style>

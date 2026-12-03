<!--
  A QUESTION A SESSION ASKED HIM, ANSWERED WHERE IT IS SHOWN (the Agents board of 2 Dec): on its row, in the
  conversation under the turn that asked it, and in the sheet's Waits on you. "It asks you" in the red, the question,
  what each answer does, and the answers as buttons; a question with no answers to pick gets a line to type one in.

  WHERE THE ANSWER GOES IS THE QUESTION'S OWN: a question asked inside something he told an agent (`IN4`) is answered as
  the thread's next word (`sendReply`), which the session hears at its next step; a question in Decide (`SG2`) is
  answered there (`answerQuestion`), or opened there when it offers no answers to press; one the session asked in its
  own window has no id, and is answered by telling the session. Answered, it says so in one line; an answer sent as a
  message can be taken back until the session reads it.
-->
<script lang="ts">
  import { apiBase } from '$lib/at.ts';
  import { heardTold, toldNow } from '$lib/home/told-now.svelte.ts';
  import { at as inApp } from '$lib/at.ts';
  import { control, told } from '$lib/record/instruct.ts';
  import Icon from '../ui/Icon.svelte';
  import type { Asking, Session } from './convo-shape.ts';
  import { tellSession } from './send.ts';

  let {
    asking,
    session = null,
    at = '',
    reason = '',
    bare = false,
    onanswered,
  }: {
    asking: Asking;
    /** The session that asked, which a question with no id of its own is answered by telling. */
    session?: Pick<Session, 'run' | 'name' | 'state' | 'where'> | null;
    at?: string;
    reason?: string;
    /** Drawn under the question it answers (the sheet's Waits on you): what a yes does and the answers, no card. */
    bare?: boolean;
    onanswered?: (() => void) | undefined;
  } = $props();

  const words = {
    asks: 'It asks you',
    asksAt: (when: string) => `It asks you, ${when}`,
    box: 'Answer it',
    send: 'Send',
    answered: (said: string) => `Answered: “${said}”. It hears this at its next step.`,
    decided: (said: string) => `Answered: “${said}”.`,
    undo: 'Undo',
    undone: 'Taken back. The question waits for you again.',
    told: (said: string) => `Sent to the session: “${said}”.`,
    inDecide: 'Answer it in Decide',
  } as const;

  const uid = $props.id();
  const isThread = $derived(/^IN[1-9][0-9]*$/u.test(asking.id));
  /* ASKED IN ITS OWN WINDOW, with no thread and no question in Decide: the answer is a message to the session. */
  const isTold = $derived(asking.id === '' && session !== null);
  /* A QUESTION IN DECIDE WITH NO ANSWERS TO PRESS is answered on its own page, where its answers are. */
  const inDecide = $derived(!isThread && !isTold && asking.id !== '' && asking.options.length === 0);
  let said = $state('');
  let busy = $state(false);
  let fault = $state<string | null>(null);
  let done = $state<{ said: string; reply: string | null } | null>(null);

  async function answer(value: string, label: string): Promise<void> {
    const text = value.trim();
    if (text === '' || busy) return;
    busy = true;
    fault = null;
    try {
      if (isThread) {
        const before = toldNow();
        heardTold({ ...before, needs: before.needs.filter((t) => t.id !== asking.id && t.thread !== asking.id) });
        const out = await control(apiBase()).reply(asking.id, text);
        if (!out.ok) {
          heardTold(before);
          fault = out.fix;
          return;
        }
        done = { said: label, reply: out.value.id };
      } else if (isTold && session) {
        const out = await tellSession(apiBase(), session, text, false, 'conversation');
        if (!out.ok) {
          fault = out.fix;
          return;
        }
        done = { said: label, reply: out.message.id };
      } else {
        const { answerQuestion } = await import('$lib/record/decide-write.ts');
        const out = await answerQuestion(apiBase(), asking.id, text);
        if (out.from !== 'written') {
          fault = out.fix;
          return;
        }
        done = { said: label, reply: null };
      }
      said = '';
      told.say();
      onanswered?.();
    } finally {
      busy = false;
    }
  }

  async function undo(): Promise<void> {
    if (!done?.reply || busy) return;
    busy = true;
    try {
      const out = await control(apiBase()).takeBack(done.reply);
      if (!out.ok) fault = out.fix;
      else {
        done = null;
        fault = words.undone;
        told.say();
      }
    } finally {
      busy = false;
    }
  }
</script>

{#if done}
  <div class="done-line" role="status">
    <Icon name="check" />
    <span>{isThread ? words.answered(done.said) : isTold ? words.told(done.said) : words.decided(done.said)}</span>
    {#if done.reply}<button type="button" class="undo" disabled={busy} onclick={() => void undo()}>{words.undo}</button>{/if}
  </div>
{:else}
  <div class="call" data-bare={bare ? '' : undefined} aria-busy={busy ? 'true' : undefined}>
    {#if !bare}
      <div class="callk"><Icon name="ask" /><span>{at ? words.asksAt(at) : words.asks}</span>{#if reason}<span class="cally">{reason}</span>{/if}</div>
      <p class="callq" dir="auto">{asking.q}</p>
    {/if}
    {#if asking.effect}<p class="calle" dir="auto">{asking.effect}</p>{/if}
    {#if asking.options.length > 0}
      <div class="callb">
        {#each asking.options as o, i (o.value)}
          <button type="button" class="cap" data-weight={i === 0 ? 'primary' : undefined} disabled={busy} onclick={() => void answer(o.value, o.label)}>{o.label}</button>
        {/each}
      </div>
    {:else if inDecide}
      <div class="callb"><a class="cap" data-weight="primary" href={inApp(`/decide/${encodeURIComponent(asking.id)}`)}>{words.inDecide}</a></div>
    {:else if isThread || isTold}
      <form class="callb" onsubmit={(e) => (e.preventDefault(), void answer(said, said.trim()))}>
        <label class="sr" for="{uid}-said">{words.box}</label>
        <input id="{uid}-said" class="field" type="text" bind:value={said} placeholder="{words.box}…" maxlength="2000" autocomplete="off" enterkeyhint="send" dir="auto" />
        <button type="submit" class="cap" data-weight="primary" disabled={busy}>{words.send}</button>
      </form>
    {/if}
    {#if fault}<p class="fault" role="alert">{fault}</p>{/if}
  </div>
{/if}

<style>
  .call {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px;
    border-radius: 14px;
    background: var(--tile-2);
    border: 1px solid var(--sep);
  }

  .call[data-bare] {
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
  }

  .callk {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-meta);
    font-weight: var(--fw-semi);
    color: var(--red);
  }

  .cally {
    margin-inline-start: auto;
    font-weight: var(--fw-medium);
    color: var(--ink-3);
  }

  .callq {
    margin: 0;
    font: var(--fw-semi) var(--fs-row) / 21px var(--font-ui);
    color: var(--ink);
    overflow-wrap: anywhere;
  }

  .calle {
    margin: 0;
    font-size: var(--fs-ctl);
    line-height: 1.5;
    color: var(--ink-2);
  }

  .callb {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .cap {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    block-size: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--soft-fill);
    color: var(--ink);
    font: var(--fw-medium) var(--fs-ctl) / 1 var(--font-ui);
    text-decoration: none;
    white-space: nowrap;
  }

  .cap:hover {
    background: var(--soft-fill-hover);
  }

  .cap[data-weight='primary'] {
    background: var(--red-fill);
    color: var(--on-red);
  }

  .cap[data-weight='primary']:hover {
    background: var(--red-fill-hover);
  }

  .field {
    flex: 1 1 200px;
    min-inline-size: 0;
    block-size: 30px;
    padding: 0 12px;
    border: 1px solid var(--rule-strong);
    border-radius: var(--r-pill);
    background: var(--tile);
    font: var(--fw-regular) var(--fs-body) / 1 var(--font-ui);
    color: var(--ink);
  }

  .fault {
    margin: 0;
    font-size: var(--fs-meta);
    color: var(--red);
  }

  .done-line {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px;
    border-radius: var(--r-field);
    background: var(--good-tint);
    font-size: var(--fs-ctl);
    color: var(--ink-2);
  }

  .done-line > :global(.icon) {
    flex: none;
    color: var(--good);
  }

  .undo {
    margin-inline-start: auto;
    flex: none;
    border: 0;
    background: none;
    padding: 2px 4px;
    color: var(--link);
    font: var(--fw-semi) var(--fs-ctl) / 1 var(--font-ui);
  }

  .sr {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  @media (width < 900px) {
    .cap,
    .field {
      block-size: 40px;
      padding: 0 14px;
    }

    .undo {
      min-block-size: 40px;
      min-inline-size: 44px;
    }
  }
</style>

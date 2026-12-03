<!--
  THE LINE HE TYPES TO AN AGENT IN (the Agents board and a conversation, 2 Dec): one rounded field with the red send
  button at its end. Enter sends; an empty line sends nothing and keeps the focus where it is. Under a thumb the field
  and the button are 44 (13 §7), the button's red 40 of it, so the pill is 48 as it was.
-->
<script lang="ts">
  import Icon from '../ui/Icon.svelte';

  let {
    value = $bindable(''),
    placeholder,
    busy = false,
    onsend,
    input = $bindable(null),
  }: {
    value?: string;
    placeholder: string;
    busy?: boolean;
    onsend: (text: string) => void;
    input?: HTMLInputElement | null;
  } = $props();

  const words = { send: 'Send' } as const;

  function send(): void {
    const text = value.trim();
    if (text === '' || busy) {
      input?.focus();
      return;
    }
    onsend(text);
  }
</script>

<form class="composer" onsubmit={(e) => (e.preventDefault(), send())}>
  <input bind:this={input} bind:value {placeholder} aria-label={placeholder} autocomplete="off" enterkeyhint="send" maxlength="4000" dir="auto" />
  <button class="send" type="submit" aria-label={words.send} disabled={busy} aria-busy={busy ? 'true' : undefined}><Icon name="send" /></button>
</form>

<style>
  .composer {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 5px 5px 5px 14px;
    border-radius: var(--r-pill);
    background: var(--tile);
    outline: 1px solid var(--rule-strong);
    outline-offset: -1px;
  }

  /* THE BOX, NOT THE FIELD IN IT, SHOWS WHERE THE KEYS GO: the box is never focused itself, so this is no focus ring lost. */
  .composer:focus-within {
    outline: 1.5px solid var(--focus);
    outline-offset: -1.5px;
  }

  input {
    flex: 1;
    min-inline-size: 0;
    block-size: 30px;
    border: 0;
    background: transparent;
    font: var(--fw-regular) var(--fs-body) / var(--lead-ui) var(--font-ui);
    color: var(--ink);
    /* focus-ok: the field's own ring is the composer's, drawn round the whole pill on focus-within. */
    outline: none;
  }

  input::placeholder {
    color: var(--ink-3);
  }

  .send {
    display: grid;
    place-items: center;
    flex: none;
    inline-size: 30px;
    block-size: 30px;
    border: 0;
    border-radius: var(--r-pill);
    background: var(--red-fill);
    color: var(--on-red);
    transition: background-color var(--d-state) ease;
  }

  .send:hover {
    background: var(--red-fill-hover);
  }

  .send:disabled {
    background: var(--tile-2);
    color: var(--ink-3);
  }

  @media (width < 900px) {
    .composer {
      padding: 2px 2px 2px 16px;
    }

    input {
      block-size: 44px;
      font-size: var(--fs-row);
    }

    .send {
      inline-size: 44px;
      block-size: 44px;
      padding: 2px;
      background-clip: content-box;
    }
  }
</style>

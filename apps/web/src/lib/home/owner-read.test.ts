/**
 * Agents now's read waits for the owner (`owner-read.svelte.ts`): a cold open draws the shell from the kept copy, which
 * never says owner, and the live `boot` says it a moment later. Held here from an effect in Svelte's own client runtime,
 * as Today's top holds it, the read is asked once the owner is known, once only, and read again on a move.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';

/** The address of a made screen, held in a value so the type checker does not look for it. */
const HELD = 'held:';

/** A screen that holds the read as Today's top does, with the shell's owner and the code's landing as state it moves. */
const SCREEN = `import { flushSync } from 'svelte';
import { ownerRead } from './owner-read.svelte.ts';
export function mount(answer) {
  const shell = $state({ owner: false, ready: false });
  const asked = [];
  let read;
  const stop = $effect.root(() => {
    read = ownerRead({
      ready: () => shell.ready,
      owner: () => shell.owner,
      read: () => {
        asked.push(shell.owner);
        return Promise.resolve(answer());
      },
    });
  });
  flushSync();
  return {
    set(next) {
      Object.assign(shell, next);
      flushSync();
    },
    asked,
    get value() {
      return read.value;
    },
    get done() {
      return read.asked;
    },
    again: () => read.again(),
    stop,
  };
}`;

registerHooks({
  resolve(specifier, context, next) {
    /* THE CLIENT RUNTIME, which runs effects, where Node's own conditions would hand the server's. */
    if (specifier === 'svelte' || specifier.startsWith('svelte/')) return next(specifier, { ...context, conditions: ['browser', ...context.conditions] });
    if (specifier === 'held:screen') return { url: new URL('./held-owner-read.svelte.ts', import.meta.url).href, shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    const made = url.endsWith('/held-owner-read.svelte.ts');
    if (made || url.endsWith('.svelte.ts')) {
      const filename = fileURLToPath(url);
      const source = made ? SCREEN : readFileSync(filename, 'utf8');
      const { js } = compileModule(stripTypeScriptTypes(source), { generate: 'client', filename });
      return { format: 'module', source: js.code, shortCircuit: true };
    }
    return next(url, context);
  },
});

type Screen = {
  set(next: { owner?: boolean; ready?: boolean }): void;
  asked: boolean[];
  readonly value: unknown;
  readonly done: boolean;
  again(): Promise<void>;
  stop(): void;
};
const { mount } = (await import(HELD + 'screen')) as { mount: (answer: () => unknown) => Screen };
const settle = () => new Promise((done) => setTimeout(done, 0));

test('a cold open asks once the shell learns the owner, after the code has landed', async () => {
  const s = mount(() => ({ ok: true, value: ['a session'] }));
  s.set({ ready: true });
  await settle();
  assert.deepEqual(s.asked, [], 'nothing is asked while the copy says nobody is the owner');
  assert.equal(s.done, false, 'and the tile still waits');
  s.set({ owner: true });
  await settle();
  assert.deepEqual(s.asked, [true], 'asked as the live shell says owner');
  assert.deepEqual(s.value, ['a session']);
  assert.equal(s.done, true);
  s.set({ owner: false });
  s.set({ owner: true });
  await settle();
  assert.equal(s.asked.length, 1, 'asked once, however often the shell is drawn again');
  s.stop();
});

test('a client-side open, owner known first, asks once the code has landed', async () => {
  const s = mount(() => ({ ok: true, value: [] }));
  s.set({ owner: true });
  await settle();
  assert.deepEqual(s.asked, [], 'not before the code lands, so it goes with Needs you in one request');
  s.set({ ready: true });
  await settle();
  assert.deepEqual(s.asked, [true]);
  assert.equal(s.done, true);
  s.stop();
});

test('a move reads again for the owner, and for nobody else', async () => {
  let n = 0;
  const s = mount(() => ({ ok: true, value: (n += 1) }));
  await s.again();
  assert.deepEqual(s.asked, [], 'not the owner: nothing is read');
  s.set({ owner: true, ready: true });
  await settle();
  await s.again();
  assert.equal(s.value, 2);
  s.stop();
});

test('a read that fails is asked, holds no value, and leaves no bars for ever', async () => {
  const s = mount(() => ({ ok: false }));
  s.set({ owner: true, ready: true });
  await settle();
  assert.equal(s.done, true);
  assert.equal(s.value, null);
  const t = mount(() => {
    throw new Error('offline');
  });
  t.set({ owner: true, ready: true });
  await settle();
  assert.equal(t.done, true, 'a read that throws is asked too');
  s.stop();
  t.stop();
});

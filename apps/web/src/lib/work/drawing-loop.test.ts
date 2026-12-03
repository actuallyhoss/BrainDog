/**
 * Holding the count while drawn never runs its own effect again (`drawingNeeds`, `drew`): both were called from effects
 * and read the count they wrote, so Today, Work and an empty Pages ran an effect without end
 * (`effect_update_depth_exceeded`). Here each is held from an effect in Svelte's own client runtime, as a screen does.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileModule } from 'svelte/compiler';

/** The address of a made screen, held in a value so the type checker does not look for it. */
const HELD = 'held:';

/** A screen that holds `call` from an effect, as Today's tile, Work and Pages do: a module made here, beside this file. */
const SCREENS: Record<string, string> = {
  drawingNeeds: `import { flushSync } from 'svelte';
import { drawingNeeds } from './needs-heard.svelte.ts';
export function mount() {
  let runs = 0;
  const stop = $effect.root(() => {
    $effect(() => {
      runs += 1;
      return drawingNeeds();
    });
  });
  flushSync();
  stop();
  return runs;
}`,
  drew: `import { flushSync } from 'svelte';
import { drew } from '../ui/screen.svelte.ts';
export function mount() {
  let runs = 0;
  const stop = $effect.root(() => {
    $effect(() => {
      runs += 1;
      drew('empty');
    });
  });
  flushSync();
  stop();
  return runs;
}`,
};

registerHooks({
  resolve(specifier, context, next) {
    /* THE CLIENT RUNTIME, which runs effects, where Node's own conditions would hand the server's. */
    if (specifier === 'svelte' || specifier.startsWith('svelte/')) return next(specifier, { ...context, conditions: ['browser', ...context.conditions] });
    const made = /^held:(\w+)$/u.exec(specifier);
    if (made) return { url: new URL(`./held-${made[1]}.svelte.ts`, import.meta.url).href, shortCircuit: true };
    return next(specifier, context);
  },
  load(url, context, next) {
    const made = /\/held-(\w+)\.svelte\.ts$/u.exec(url);
    if (made || url.endsWith('.svelte.ts')) {
      const filename = fileURLToPath(url);
      const source = made ? SCREENS[made[1]!]! : readFileSync(filename, 'utf8');
      const { js } = compileModule(stripTypeScriptTypes(source), { generate: 'client', filename });
      return { format: 'module', source: js.code, shortCircuit: true };
    }
    return next(url, context);
  },
});

test("Work and Today's tile hold the count from an effect that runs once", async () => {
  const { mount } = (await import(HELD + 'drawingNeeds')) as { mount: () => number };
  assert.equal(mount(), 1);
});

test('an empty screen says so from an effect that runs once', async () => {
  const { mount } = (await import(HELD + 'drew')) as { mount: () => number };
  assert.equal(mount(), 1);
});

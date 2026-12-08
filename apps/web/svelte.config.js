import { createHash } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

import adapter from '@sveltejs/adapter-static';

const OUT = process.env.BRAINDOG_ENV ? `build-${process.env.BRAINDOG_ENV}` : 'build';

/* THE TEMPLATE'S OWN INLINE SCRIPT AND STYLE ARE HASHED HERE, because `kit.csp` hashes only what SvelteKit writes
   itself: the boot script is added for us, and the preference reader and the first-paint style in `src/app.html` are
   not. They are read from the file and not copied as literals, so an edit to either one moves its hash with it
   instead of blanking the app. Comments go first, because a comment that spelled a tag would be hashed as one.
   `apps/web/test/csp.test.ts` reads the built shell and fails on any inline script or style this list missed.
   AND THE STYLESHEET OF `src/error.html`, the page a failed start draws: SvelteKit moves it into the document under
   this same policy, which refused it unhashed. */
/** @param {string} file */
const markup = (file) => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const TEMPLATE = markup('./src/app.html');
const FAILED_START = markup('./src/error.html');
/** @param {'script' | 'style'} tag @param {string} [text] */
const inlineHashes = (tag, text = TEMPLATE) =>
  [...text.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map(
    (m) => /** @type {`sha256-${string}`} */ (`sha256-${createHash('sha256').update(m[1] ?? '').digest('base64')}`),
  );

/* EVERY FRAME A PAGE MAY HOLD, AND A FRAME MAY BE NAVIGATED TO ANY OF THEM, so nothing here is a place a drawn component
   could use to send a row. `'self'` IS FOR THE HOSTS' OWN FRAME DOCUMENTS (`@braindog/host/drawn-frame`), served under
   sandboxing policies of their own; every other page of this origin sends `frame-ancestors 'none'`, so naming it frames
   nothing else. A provider's player and an attached PDF stand inside the holding frame, whose own `frame-src` names them
   (`HOLD_FRAME_POLICY`), and never here. Not `srcdoc`: a `srcdoc` frame takes this page's policy, which runs no inline
   script, so a component written into one would never run.
   Turnstile's origin is here for its script and its frame, and the hosts take it out of every page but `/signup` and
   `/signin` (`asPage` in `apps/worker/src/route.ts`), which hold no drawn frame; the self-host has no sign-up, so it takes
   it out everywhere. */
const TURNSTILE = 'https://challenges.cloudflare.com';

/* THE APP LIVES AT THE ROOT OF `app.brain.dog`, AND ITS FILES AT THE ROOT OF `build/`. It was built under `/app` while
   it shared `brain.dog` with the marketing site, and the site is its own Worker on its own name now, so nothing else
   lives beside it. `lib/at.ts` holds the same base as `BASE`, and a test holds the two equal. */
const BASE = '';

/**
 * `adapter-static`, writing the pages and the files to one folder.
 *
 * THE ROOT IS EMPTIED FIRST. The adapter empties only the folder it writes, and a tree built while the app was under
 * `/app` kept `build/app/` beside the new build, with an `index.html` of its own that nothing serves.
 */
const shipped = adapter({
  pages: OUT,
  assets: OUT,
  fallback: 'index.html',
  precompress: false,
  strict: false,
});
/* THE FRAME'S CODE AND THE SCREEN'S, NAMED IN THE SHELL, SO A COLD OPEN ASKS FOR THEM IN THE FIRST WAVE. Kit's shell
   preloads its entry and the root layout; the app frame was asked for only once the layout's load ran, the screen's node
   only once the router did, and what that node imports only once it had arrived: three waves, about a second apart on a
   phone network. Each list is a chunk and everything it imports, less what the shell preloads already and, for a screen,
   less the frame's, so nothing is asked for that the first paint does not wait on. They ride `<meta>`s read by the
   shell's early script (`src/app.html`): the frame's on every screen of a record, Today's on Today and a page's on a page,
   none on a light screen, on a device that has never read this record, or under a worker, which answers them from its
   copy. Plain names in an attribute: no script, so the policy's hashes are untouched. */
function firstWave(html) {
  const client = '.svelte-kit/output/client';
  const manifest = JSON.parse(readFileSync(`${client}/.vite/manifest.json`, 'utf8'));
  const app = Object.values(manifest).find((n) => /^_app\/immutable\/entry\/app\.[\w-]+\.js$/.test(n.file ?? ''));
  const at = /<link\b[^>]*\bhref="([^"]*?)_app\/[^"]+\.js"[^>]*\brel="modulepreload"/.exec(html)?.[1];
  if (app === undefined || at === undefined) return html;
  const table = readFileSync(`${client}/${app.file}`, 'utf8');
  const nodeOf = (route) => {
    const n = new RegExp(`"${route.replace(/[[\]]/g, '\\$&')}":\\[~?(\\d+)`).exec(table)?.[1];
    return n === undefined ? undefined : Object.keys(manifest).find((k) => /^_app\/immutable\/nodes\/(\d+)\.[\w-]+\.js$/.exec(manifest[k].file ?? '')?.[1] === n);
  };
  const frame = Object.keys(manifest).find((k) => /(?:^|\/)src\/lib\/shell\/AppFrame\.svelte$/.test(k));
  const shown = new Set([...html.matchAll(/<link\b[^>]*\bhref="[^"]*?(_app\/[^"]+\.js)"[^>]*\brel="modulepreload"/g)].map((m) => m[1]));
  const walk = (key, into = new Set()) => {
    const n = manifest[key];
    if (n === undefined || into.has(n.file)) return into;
    into.add(n.file);
    for (const next of n.imports ?? []) walk(next, into);
    return into;
  };
  const frameFiles = frame === undefined ? [] : [...walk(frame)].filter((f) => f.endsWith('.js') && !shown.has(f));
  const screen = (route) => {
    const key = nodeOf(route);
    return key === undefined ? [] : [...walk(key)].filter((f) => f.endsWith('.js') && !shown.has(f) && !frameFiles.includes(f));
  };
  const lists = { frame: frameFiles, today: screen('/'), page: screen('/p/[slug]') };
  const metas = Object.entries(lists).map(([name, files]) => `<meta name="braindog-${name}" content="${files.map((f) => at + f).join(' ')}" />`);
  return html.replace(/<head>\s*/, (head) => `${head}${metas.join('\n    ')}\n    `);
}

const atBase = {
  name: shipped.name,
  /** @param {import('@sveltejs/kit').Builder} builder */
  async adapt(builder) {
    rmSync(OUT, { recursive: true, force: true });
    await shipped.adapt(builder);
    /* THE SHELL'S NOTES STAY IN `app.html` AND OUT OF THE BYTES. The template's comments were 14 KB of the 35 KB every
       cold open downloads before anything else (11.8 KB brotli, 6.7 KB without them). Only comments outside a
       `<script>` or `<style>` go, so no hashed inline body changes and the policy's hashes still match. */
    const shell = `${OUT}/index.html`;
    const html = readFileSync(shell, 'utf8');
    const lean = html
      .split(/(<(?:script|style)\b[\s\S]*?<\/(?:script|style)>)/)
      .map((part, i) => (i % 2 === 1 ? part : part.replace(/<!--(?!\[|\])[\s\S]*?-->\s*/g, '')))
      .join('');
    writeFileSync(shell, firstWave(lean));
  },
};

/**
 * A static shell. `fallback: 'index.html'` and `ssr = false` build one `build/` directory that both
 * hosts serve unchanged — the Worker's ASSETS binding and the self-host's disk root — and no request
 * is ever rendered on a server (50 §13 D1). Neither host holds a path list: `src/routes/**` is
 * the only one (19 §5).
 *
 * @type {import('@sveltejs/kit').Config}
 */
export default {
  kit: {
    /* AN ALPHA BUILD GOES SOMEWHERE ELSE. `adapter-static` writes the pages, not Vite's `outDir`, so
       `BRAINDOG_ENV=alpha` goes to `build-alpha`: `env.alpha` in the Worker's wrangler file serves that
       directory, so an alpha build can never replace production's. The record variants the browser gates
       measure were builds here too until the sample went; they are records now
       (`tools/gates/record.mjs`), served beside the one build. */
    adapter: atBase,
    paths: { base: BASE },
    alias: { $lib: 'src/lib' },
    files: { assets: 'static' },
    /* THE WORKER IS REGISTERED BY THE PRESS THAT NEEDS IT, NOT BY EVERY PAGE. At the default of `true`, the mere presence
       of `src/service-worker.ts` puts a `register` call in the shell's inline boot script, and the generated
       `internal.js` read `service_worker: true`: every visitor to every page installed a worker, whether or not they
       ever turned notifications on. `PushToggle.svelte` registers it when he turns notifications on, and `keep` in
       `lib/data/offline.ts` registers it for a record being followed, outside development, for the read copy.
       The file is still built to `service-worker.js` either way, because building it follows the file and
       not this flag. */
    serviceWorker: { register: false },
    /* A FIXED NAME, SO AN UNCHANGED FILE KEEPS ITS NAME ACROSS A DEPLOY. By default Kit names the version with the clock, and
       that lands in one chunk and renames every chunk above it: 232 of 690 files on two builds of the same source, so every
       deploy sent about 680 KB nobody had changed. Kit's own reload on a failed chunk reads this name, so the tab does
       that itself (`lib/data/chunk-fail.ts`). */
    version: { name: 'braindog', pollInterval: 0 },
    /* A CONTENT SECURITY POLICY WITH NO INLINE SCRIPT BUT THE SHELL'S OWN (12 §8). A record draws strangers' text, so
       `script-src` is the backstop behind escaping: nothing injected into a page can run. `mode: 'hash'` because the
       shell is static and a nonce would be the same for every visitor. SvelteKit writes the policy into the shell's
       `<meta>`, and both hosts copy it into the header with `frame-ancestors 'none'`, which a meta tag cannot carry.
       The one named exception is `style-src-attr 'unsafe-inline'`: the renderer's `--cells` and `--magnitude` ride
       a `style` attribute, which no content reaches unescaped (36 §13-10). Themes and the accent are constructed
       sheets and never a `<style>`, so `style-src-elem` needs only the shell's own and the failed start's
       (`error.html`). */
    csp: {
      mode: 'hash',
      directives: {
        'default-src': ['self'],
        'script-src': ['self', ...inlineHashes('script'), TURNSTILE],
        'style-src-elem': ['self', ...inlineHashes('style'), ...inlineHashes('style', FAILED_START)],
        'style-src-attr': ['unsafe-inline'],
        'frame-src': ['self', TURNSTILE],
        'object-src': ['none'],
        'base-uri': ['none'],
        /* NO FORM OF THE APP POSTS ANYWHERE: every one is sent by `fetch`. `default-src` does not cover this directive, so a form
           that markup somehow put on the page could otherwise post what it asked for to any host. */
        'form-action': ['self'],
      },
    },
  },
  compilerOptions: {
    // One stylesheet the linter can attribute every declaration to a file (22 §2).
    css: 'external',
    /* NO `window.__svelte.v` MARKER. It is a chunk of its own in the entry graph, read by nothing this
       app ships, and the entry bundle has a budget. */
    discloseVersion: false,
    /* EVERY COMPONENT IN RUNES MODE. Two components with no rune in them compiled in legacy mode, and legacy mode's
       `init` and its before- and after-update queues rode into the Svelte runtime the entry imports: about 200
       brotli bytes on the budget in `bundle.mjs` for two components that use none of it. */
    runes: true,
  },
};

/**
 * The one door to the outside (docs/55-DESKTOP-APP.md). The app asks here to open a link, notify, set the badge
 * or hear the shell; in a browser each does the web thing, and the Mac app will hook `__BRAINDOG_SHELL__` later.
 *
 * THREE SHELLS, ONE DOOR (apps plan of 2 Nov, §3.2). The Tauri desktop app puts a shell with no `kind`; the native
 * iPhone and Mac apps put one with `kind: 'ios' | 'mac'`, before the page's scripts, on the app's origin only. Every
 * member past the first five is optional and every helper below is a no-op where the shell does not have it, so a
 * browser, and the old desktop shell, behave exactly as they did.
 */

import { fromLegacy, pathOnly, split } from './at.ts';
import { pinTargets, type PinProject } from './shell/pin-match.ts';
import { slotOf } from 'braindog-render';
import { isGlyph, markNow } from './ui/icons.ts';

/**
 * What the Mac app says: `slash` opens Ask (⌥Space, ⌘J), `search` opens the search (⌘K), `goto` moves the window, and
 * `saved` / `unsaved` name a download that did or did not land in Downloads. `refresh` is the native pull to refresh:
 * the screen reads again (`reread` in `data/live.svelte.ts`). `side` is the Mac's View › Toggle Sidebar: the sidebar
 * folds to its rail or opens again, as its own button and `[` do.
 */
export type ShellEvent = 'slash' | 'search' | 'goto' | 'saved' | 'unsaved' | 'refresh' | 'action' | 'side';

/** One of the head's buttons as the native bar takes it (`handOver` in `shell/head-actions.ts`). */
export type ShellAction = { id: string; label: string; icon: string | null; primary: boolean };

/** Which shell draws the page: none, the Tauri desktop app (no `kind`), or one of the native apps. */
export type ShellKind = 'web' | 'desktop' | 'mac' | 'ios';

/** What a press is felt as on an iPhone. */
export type Haptic = 'press' | 'success' | 'warning' | 'select';

/**
 * One of the web's places as native takes it (`tabsOf` in `lib/nav.ts`): plain JSON, an address in the record (Work and
 * More are Today's with a word, `/?work`, `/?menu`), the glyph the web draws it with (`placeGlyph`), the addresses it is
 * lit on (`near`, so an address from outside opens in the tab the web would light), and what its tab wears as
 * `TabBar.svelte` draws it: what needs you on Work in the red, who is at work on Agents in the green. A pinned project
 * also says the mark the sidebar draws it with (`pinPlaces`): its glyph, its letter and its colour slot.
 */
export type ShellPlace = {
  key: string;
  href: string;
  label: string;
  icon: string;
  near?: readonly string[];
  count?: number;
  tone?: 'needs' | 'live';
  glyph?: string;
  letter?: string;
  slot?: string;
};

/** How native shows a screen the web asks for (M2): pushed, in place, as a sheet, or as a tab. */
export type VisitMode = 'push' | 'replace' | 'sheet' | 'tab';

/** What the apps put on `window`; every part is optional so a partial shell still works. */
interface Shell {
  kind?: 'mac' | 'ios';
  open?(url: string): void;
  notify?(title: string, body: string, goto?: string): void;
  badge?(n: number): void;
  /** Room for the title bar: 78 in the Mac app, 0 on an iPhone. */
  inset?: number;
  /** The iPhone's Dynamic Type as a factor, 1 at Large. Native zooms the page by it; the web may read it. */
  textScale?: number;
  on?(event: ShellEvent, fn: (arg?: string) => void): () => void;
  /** The first screen has drawn, so the launch picture can go. */
  ready?(): void;
  /** The native pull's reads have landed, so its spinner can end. */
  settled?(): void;
  haptic?(kind: Haptic): void;
  share?(what: { url: string; title?: string }): void;
  tell?(prefill?: string): void;
  ask?(prefill?: string): void;
  /** The native notification permission, in place of the web's push card. It may answer whether it was given. */
  pushAsk?(): void | boolean | Promise<boolean | void>;
  /** The session is gone: native signs in again, and the web's sign-in page is never drawn in an app. */
  signedOut?(): void;
  /** The page's name for the native nav bar. */
  title?(name: string, sub?: string): void;
  /**
   * The tabs the web would draw, More last, for the native tab bar; every place the sidebar lists, for the Mac's Go menu
   * and the iPad's sidebar; and his pinned projects, for the iPad's sidebar under them.
   */
  places?(tabs: readonly ShellPlace[], all?: readonly ShellPlace[], pins?: readonly ShellPlace[] | null): void;
  /** The head's buttons for the native bar, at most four, or none to clear. */
  actions?(list: readonly ShellAction[]): void;
  /** Native pushes a screen for this address instead of the page moving in place (the iPhone's stacks). */
  visit?(path: string, opts: { mode: VisitMode }): void;
  /** The store app's Plan sheet for a record, where the App Store sells the plans (StoreKit). Only the Apple apps have it. */
  plans?(record: string): void;
  /** A message he just sent a session, by its handles, for the iPhone's Live Activity. Never the message itself. */
  told?(m: { run: string; id: string; name: string; at: string }): void;
}

const shell = (): Shell | undefined => (globalThis as { __BRAINDOG_SHELL__?: Shell }).__BRAINDOG_SHELL__;

/** False unless an app (the desktop app, or the native iPhone or Mac app) has put its shell on the window. */
export const isApp: boolean = shell() !== undefined;

/** Which shell this page is drawn in, read once: the shell is put on the window before any script of the page runs. */
export function shellKind(): ShellKind {
  const s = shell();
  if (s === undefined) return 'web';
  return s.kind === 'ios' || s.kind === 'mac' ? s.kind : 'desktop';
}

/** In the native iPhone app, where native draws the bars, the tabs and the sign-in, and the web draws the work. */
export const inIosApp: boolean = shellKind() === 'ios';

/**
 * The Android app, which is this page in Chrome with no bar and no shell on the window. It starts at `/?shell=android`,
 * or says so through its referrer, and that is remembered for the pages after it, since neither lasts past the first load.
 */
const ANDROID_MARK = 'braindog.shell.android';
function readAndroid(): boolean {
  try {
    const here = globalThis.location;
    const said =
      new URLSearchParams(here?.search ?? '').get('shell') === 'android' ||
      (globalThis.document?.referrer ?? '').startsWith('android-app://dog.brain.app');
    if (said) globalThis.localStorage?.setItem(ANDROID_MARK, '1');
    return said || globalThis.localStorage?.getItem(ANDROID_MARK) === '1';
  } catch {
    return false;
  }
}
export const inAndroidApp: boolean = readAndroid();

/**
 * An app a store sells that takes no card of ours: the iPhone's, the Mac's or Android's, where no price of ours is shown
 * and no press leads out to a payment page (App Review 3.1.1 and 3.1.3, Google Play's payments policy). A plan is bought
 * there only through the store itself, where the app sells it (`sellsInApp`). Windows and the web take the card as usual.
 */
export const inStoreApp: boolean = shellKind() === 'ios' || shellKind() === 'mac' || inAndroidApp;

/**
 * A store app that sells the plans itself, through the App Store (the Apple apps, whose shell has `plans`). There the
 * Plan screen shows the record's plan and opens native's Plan sheet, where the App Store's own prices are shown and a
 * plan is bought with Apple; nothing names a price of ours, a payment page or the web. Android sells nothing yet.
 */
export const sellsInApp: boolean = inStoreApp && typeof shell()?.plans === 'function';

/** Open native's Plan sheet for a record. True when the app took it. */
export function openPlans(record: string): boolean {
  const s = shell();
  if (!sellsInApp || !s?.plans) return false;
  s.plans(record);
  return true;
}

/** In the native Mac app, which keeps the web's own frame under its title bar. */
export const inMacApp: boolean = shellKind() === 'mac';

/**
 * An outside link: the shell's browser in the app, a new tab with noopener in a browser. `here` leaves this tab
 * instead (a payment page opened after a wait, which a popup blocker would drop as a new tab).
 */
export function openOutside(url: string, opts: { here?: boolean } = {}): void {
  const s = shell();
  if (s?.open) return s.open(url);
  if (opts.here === true && globalThis.location) return globalThis.location.assign(url);
  globalThis.open?.(url, '_blank', 'noopener,noreferrer');
}

/** Hear things locally where there is no shell (a browser notification's click), so `goto` works in both. */
const local: Record<ShellEvent, Set<(arg?: string) => void>> = {
  slash: new Set(),
  search: new Set(),
  goto: new Set(),
  saved: new Set(),
  unsaved: new Set(),
  refresh: new Set(),
  action: new Set(),
  side: new Set(),
};

/**
 * A notification: the shell's, else a web one only if already granted (never asks here). `goto` is the app's address a
 * click takes the window to; the shell focuses the window first.
 */
export function notify(title: string, body: string, goto?: string): void {
  const s = shell();
  if (s?.notify) return s.notify(title, body, goto);
  const N = (globalThis as { Notification?: typeof Notification }).Notification;
  if (N && N.permission === 'granted') {
    const n = new N(title, { body });
    n.onclick = () => {
      globalThis.focus?.();
      if (goto) local.goto.forEach((fn) => fn(goto));
    };
  }
}

const KEY = 'braindog.macNotifications';

/**
 * The "Mac notifications" switch: on by default in the app, off in a browser, until the person sets it. NEVER IN THE
 * IPHONE APP, whose notifications are the record's pushes (`pushAsk`): a second ring from the page would say each twice.
 */
export function macNotifications(): boolean {
  if (inIosApp) return false;
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    if (v === 'on') return true;
    if (v === 'off') return false;
  } catch {
    /* Storage can be blocked; the default stands. */
  }
  return isApp;
}

export function setMacNotifications(on: boolean): void {
  try {
    globalThis.localStorage?.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* Not kept this time; the switch still reads its default. */
  }
}

/** True while this window is the one in front, where a notification would only repeat what is on screen. */
export function windowFocused(): boolean {
  const d = (globalThis as { document?: Document }).document;
  return !!d && d.visibilityState === 'visible' && d.hasFocus();
}

/** The app badge count; nothing where the browser has no badge. */
export function setBadge(n: number): void {
  const s = shell();
  if (s?.badge) return s.badge(n);
  const nav = (globalThis as { navigator?: Navigator & { setAppBadge?(n: number): Promise<void> } }).navigator;
  void nav?.setAppBadge?.(n)?.catch(() => {});
}

/** Hear the shell ("slash", "search", "goto", "refresh"); a browser never sends them, so this is a no-op there. Returns the stopper. */
export function onShell(event: ShellEvent, fn: (arg?: string) => void): () => void {
  const s = shell();
  if (s?.on) return s.on(event, fn);
  local[event].add(fn);
  return () => void local[event].delete(fn);
}

/**
 * Room for the window's title bar, read by the page head as `--shell-inset`; 0 in a browser and on an iPhone, whose bar
 * is native's. AND THE NATIVE KIND ON THE ROOT (`data-shell`), which the stylesheets read to leave out what native draws
 * itself; a browser and the desktop app get no attribute, so nothing of theirs moves.
 */
export function applyInset(): void {
  const root = (globalThis as { document?: Document }).document?.documentElement;
  if (!root) return;
  const room = isApp ? (shell()?.inset ?? (inIosApp ? 0 : 78)) : 0;
  /* THE MAC APP'S 78 IS ROOM BESIDE THE TRAFFIC LIGHTS, NOT ABOVE THEM (apps M01, 2 November): read as height it put a
     78px empty strip over the bar and the sidebar's head, 134 tall in all. In the Mac app the lights sit in the bar's
     own row, so the room is `--shell-lead`, at the start of that row, and nothing is added above it. The desktop app
     keeps its overlay title bar's room above. */
  root.style.setProperty('--shell-inset', `${inMacApp ? 0 : room}px`);
  root.style.setProperty('--shell-lead', `${inMacApp ? room : 0}px`);
  if (inIosApp || inMacApp) root.dataset.shell = shellKind();
}

/* ── the native apps' members: each a no-op where the shell does not have it ───────────────────────────────── */

let readySaid = false;

/** The first screen has drawn (`data/first-drawn.ts`): said once, so the iPhone's launch picture fades out. */
export function shellReady(): void {
  if (readySaid) return;
  readySaid = true;
  shell()?.ready?.();
  /* AND THAT THIS PAGE SAYS WHEN A PULL'S READS LAND (`shellSettled`), so the iPhone waits for it rather than a timer. */
  shell()?.settled?.();
}

/** The pull's reads have landed (`settled`): said once per pull, so native can end its spinner. */
export function shellSettled(): void {
  shell()?.settled?.();
}

/** A press the hand should feel and a refusal it should notice; one felt within `FELT_MS` of the last is the same one. */
const FELT_MS = 150;
let feltAt = Number.NEGATIVE_INFINITY;

/**
 * The iPhone's haptic, where the app has one, and nothing in a browser. Two points that answer one press (an answer and
 * the toast it pushes) are felt once: the first to ask wins, so the more particular point says it.
 */
export function haptic(kind: Haptic): void {
  const s = shell();
  if (!s?.haptic) return;
  const now = Date.now();
  if (now - feltAt < FELT_MS) return;
  feltAt = now;
  s.haptic(kind);
}

/** Whether the shell can feel a press: a browser's own way (`phone/device.ts`) stands down for it. */
export const shellFeels = (): boolean => typeof shell()?.haptic === 'function';

/**
 * A link handed to the native share sheet, else the browser's (`navigator.share`). True when one of them took it; a
 * browser without either answers false and the caller does its own thing (copying the link, say).
 */
export async function shareOut(what: { url: string; title?: string }): Promise<boolean> {
  const s = shell();
  if (s?.share) {
    s.share(what.title === undefined ? { url: what.url } : { url: what.url, title: what.title });
    return true;
  }
  const nav = (globalThis as { navigator?: Navigator }).navigator;
  if (typeof nav?.share !== 'function') return false;
  try {
    await nav.share(what.title === undefined ? { url: what.url } : { url: what.url, title: what.title });
    return true;
  } catch {
    /* Dismissed, or refused by the browser: nothing was shared. */
    return false;
  }
}

/** Whether the app asks for notifications itself, in place of the web's push subscription. */
export const pushNative = (): boolean => typeof shell()?.pushAsk === 'function';

/**
 * The native notification permission. Answers what native said when it says it (`true` given, `false` refused), `null`
 * when it does not answer or there is no shell to ask.
 */
export async function askPush(): Promise<boolean | null> {
  const s = shell();
  if (!s?.pushAsk) return null;
  try {
    const said = await s.pushAsk();
    return typeof said === 'boolean' ? said : null;
  } catch {
    return null;
  }
}

let outSaid = false;

/**
 * The session is gone. In an app that signs in itself (`signedOut`), native is told once and this answers true, so the
 * caller never sends the page to the web's sign-in; anywhere else it answers false and the caller does as it always did.
 */
export function shellSignedOut(): boolean {
  if (!(inIosApp || inMacApp)) return false;
  const s = shell();
  if (!s?.signedOut) return false;
  if (!outSaid) {
    outSaid = true;
    s.signedOut();
  }
  return true;
}

let titled = '';

/** The page's name (and a quiet second line) for the native nav bar; said again only when it changes. */
export function shellTitle(name: string, sub?: string): void {
  const s = shell();
  if (!s?.title) return;
  const said = JSON.stringify([name, sub ?? null]);
  if (said === titled) return;
  titled = said;
  if (sub === undefined) s.title(name);
  else s.title(name, sub);
}

/**
 * A LINK PRESSED IN THE IPHONE APP BECOMES A NATIVE PUSH (apps plan §3.3, Stacks): the address goes to native, which
 * shows it on a screen of its own over this one, so the swipe back is the system's and this screen stays as it was.
 * True when native took it, and the caller leaves the page where it is; false anywhere else, and the link moves the
 * page as it always did.
 */
export function shellVisit(path: string, mode: VisitMode = 'push'): boolean {
  if (!inIosApp) return false;
  const s = shell();
  if (!s?.visit) return false;
  s.visit(path, { mode });
  return true;
}

/**
 * TELL IN THE IPHONE APP IS THE NATIVE SHEET (apps plan §3.9): one composer, the same reader, whatever field it was
 * opened from. True when native took it, and the caller draws nothing of its own; false anywhere else.
 */
export function shellTell(prefill = ''): boolean {
  if (!inIosApp) return false;
  const s = shell();
  if (!s?.tell) return false;
  s.tell(prefill);
  return true;
}

/**
 * A MESSAGE HE SENT A SESSION, FOLLOWED ON THE IPHONE'S LOCK SCREEN (3 Dec): the session's handle and the message's
 * (`S12`, `IN34`), the session's name as the screen said it, and when it went. The app keeps the name on the phone and
 * shows Sent, Delivered, Read and Answered in a Live Activity; the words he sent never leave the page. Nothing anywhere
 * else, or for a message that is not to one session.
 */
export function shellTold(m: { run: string | null; id: string; name: string; at: string }): void {
  if (!inIosApp || m.run === null || !/^S[1-9][0-9]{0,8}$/u.test(m.run) || !/^IN[1-9][0-9]{0,8}$/u.test(m.id)) return;
  shell()?.told?.({ run: m.run, id: m.id, name: m.name.slice(0, 200), at: m.at });
}

let placed = '';

/** Only what native reads, so nothing else of the web's row rides along. */
const plainPlace = (p: ShellPlace): ShellPlace => ({
  key: p.key,
  href: p.href,
  label: p.label,
  icon: p.icon,
  ...(p.near === undefined ? {} : { near: p.near.filter((h) => typeof h === 'string' && h.startsWith('/')).slice(0, 64) }),
  ...(p.tone === undefined ? {} : { tone: p.tone, count: Math.max(0, Math.floor(p.count ?? 0)) }),
  ...(typeof p.glyph === 'string' && /^[A-Za-z][A-Za-z0-9-]{0,63}$/u.test(p.glyph) ? { glyph: p.glyph } : {}),
  ...(typeof p.letter === 'string' && p.letter !== '' ? { letter: [...p.letter][0] } : {}),
  ...(typeof p.slot === 'string' && /^[a-z]{1,16}$/u.test(p.slot) ? { slot: p.slot } : {}),
});

/**
 * The tabs the web would draw (`tabsOf`, then More), as plain JSON for the native tab bar, every place the sidebar lists
 * in its order, for the Mac's Go menu and the iPad's sidebar, and his pinned projects (`pinPlaces`) for the iPad's
 * sidebar under them, `null` while they are not known yet; said again only when they change, a tab's count included.
 */
export function shellPlaces(tabs: readonly ShellPlace[], all: readonly ShellPlace[] = [], pins: readonly ShellPlace[] | null = []): void {
  const s = shell();
  if (!s?.places) return;
  const places = tabs.map(plainPlace);
  const every = all.map(plainPlace);
  const pinned = pins === null ? null : pins.map(plainPlace);
  const said = JSON.stringify([places, every, pinned]);
  if (said === placed) return;
  placed = said;
  s.places(places, every, pinned);
}

/** A project as the sidebar lists it, with the mark and colour it is drawn in (`SideRow`). */
export type PinnedProject = PinProject & { mark?: string | null; hue?: number | null };

/**
 * A project's mark as `ProjectPic` draws it, for native to draw the same: the glyph its mark names (`markNow`), else its
 * letter, in its colour slot (`slotOf`). The letter rides along with a glyph too, for a glyph native does not hold.
 */
export function projectMark(p: { name: string; mark?: string | null; hue?: number | null }): { glyph?: string; letter: string; slot: string } {
  const said = markNow(p.mark ?? '', p.name);
  const glyph = said !== null && said.length > 1 && isGlyph(said) ? said : null;
  const letter = (said !== null && said.length === 1 ? said : p.name.trim().charAt(0)).toUpperCase() || '·';
  return { ...(glyph === null ? {} : { glyph }), letter, slot: slotOf(p.hue ?? null) };
}

/**
 * HIS PINNED PROJECTS AS PLACES (`nav.pins`), in the order he pinned them, each by the project it points at among the
 * sidebar's projects (`pinTargets`, the sidebar's own match): its name, the address it opens on and the mark the sidebar
 * draws it with (`projectMark`). A pin that points at no project is left out, as the sidebar leaves it.
 */
export function pinPlaces(pins: readonly string[], projects: readonly PinnedProject[]): ShellPlace[] {
  const to = pinTargets(pins, projects);
  const seen = new Set<string>();
  return to.flatMap((key) => {
    const p = key === null || seen.has(key) ? undefined : projects.find((x) => x.key === key);
    if (!p) return [];
    seen.add(p.key);
    return [{ key: `pin:${p.key}`, href: p.href, label: p.name, icon: 'projects', ...projectMark(p) }];
  });
}

/**
 * Where a shell `goto` may take the window: an address of the app and nothing else. Anything with a scheme, a host,
 * a backslash or a `..` is ignored, and so is one of the host's doors (`/api`, `/auth`, `DOORS` in `at.ts`), so a link
 * from outside cannot steer the app off itself. The app is the root now, and an address from when it was under `/app`
 * is read as the one it names (`fromLegacy`), because the Mac app's Go menu may still hold one. Null means ignore.
 */
export function appPath(arg: string | undefined): string | null {
  if (typeof arg !== 'string' || arg.length > 512 || /[\\\u0000-\u001f]|\.\./.test(arg) || !arg.startsWith('/') || arg.startsWith('//')) return null;
  const path = fromLegacy(arg);
  /* CHECKED AGAIN ONCE `/app` IS OFF (SEC4): `/app//evil.example` passed every check above as typed. */
  if (!pathOnly(path.replace(/[?#].*$/, ''))) return null;
  return split(path.replace(/[?#].*$/, '')) === null ? null : path;
}

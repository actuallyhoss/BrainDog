// Runs in the page before its own scripts, in the main frame only. Builds window.__BRAINDOG_SHELL__ exactly as
// apps/web/src/lib/shell.ts reads it (plan 3.2): one door, the same for the Mac and the iPhone, told apart by `kind`.
// Only on the app's own origin: anywhere else the page gets nothing, and the handler refuses what it is sent anyway.
(() => {
  if (location.origin !== '__ORIGIN__' || window.top !== window) return;
  const post = (m, a) => {
    try {
      window.webkit.messageHandlers.braindog.postMessage({ m, a: a === undefined ? null : a });
    } catch (_) {
      /* No handler (a page loaded outside the app): nothing to tell. */
    }
  };
  const text = (x, most = 512) => (typeof x === 'string' ? x.slice(0, most) : '');
  const subs = { slash: new Set(), search: new Set(), goto: new Set(), saved: new Set(), unsaved: new Set(), refresh: new Set(), action: new Set(), side: new Set() };
  let readied = false;
  // THE IPHONE'S PERMISSION ASK ANSWERS (M4): native emits `pushAnswer` with 'yes' or 'no', and the page's `askPush` reads
  // it. Unanswered in a minute, it answers nothing, which the page reads as "said nothing". The Mac answers nothing at once.
  const asking = [];
  const shell = {
    kind: '__KIND__',
    inset: __INSET__,
    textScale: __SCALE__,
    open: (url) => post('open', { url: text(String(url), 2048) }),
    notify: (title, body, goto) => post('notify', { title: text(title, 200), body: text(body, 1000), goto: typeof goto === 'string' ? text(goto) : null }),
    badge: (n) => post('badge', { n: Math.max(0, Math.floor(Number(n)) || 0) }),
    on(event, fn) {
      const set = subs[event];
      if (!set || typeof fn !== 'function') return () => {};
      set.add(fn);
      return () => set.delete(fn);
    },
    ready() {
      if (readied) return;
      readied = true;
      post('ready');
    },
    haptic: (kind) => post('haptic', { kind: text(kind, 16) }),
    share: (what) => post('share', { url: text(what && what.url, 2048), title: text(what && what.title, 200) }),
    tell: (prefill) => post('tell', { prefill: text(prefill, 2000) }),
    // A message he just sent a session from the page (`tellSession`): its handles, the session's name as the page said
    // it, and when it went, for the iPhone's Live Activity. Never the message itself.
    told: (m) => post('told', { run: text(m && m.run, 16), id: text(m && m.id, 16), name: text(m && m.name, 200), at: text(m && m.at, 40) }),
    ask: (prefill) => post('ask', { prefill: text(prefill, 2000) }),
    pushAsk: () => {
      post('pushAsk');
      if ('__KIND__' !== 'ios') return undefined;
      return new Promise((resolve) => {
        asking.push(resolve);
        setTimeout(() => resolve(undefined), 60000);
      });
    },
    signedOut: () => post('signedOut'),
    title: (name, sub) => post('title', { name: text(name, 200), sub: typeof sub === 'string' ? text(sub, 200) : null }),
    // The tab bar's places, More last; every place the sidebar lists, for the Mac's Go menu and the iPad's sidebar; and
    // his pinned projects, for the iPad's sidebar under them (null while the page does not know them yet).
    places: (tabs, all, pins) => {
      try {
        const list = (v) => JSON.parse(JSON.stringify(Array.isArray(v) ? v : []));
        post('places', { tabs: JSON.parse(JSON.stringify(tabs)), all: list(all), pins: Array.isArray(pins) ? list(pins) : null });
      } catch (_) {
        /* Something that is not plain data: there is nothing native could read in it. */
      }
    },
    visit: (path, opts) => post('visit', { path: text(path), mode: text(opts && opts.mode, 16) || 'push' }),
    // The reads a `refresh` started have landed: the iPhone's pull spinner goes now.
    settled: () => post('settled'),
    // The page's own buttons, drawn in the iPhone's bar; a press there comes back as `emit('action', id)`.
    actions: (list) => {
      try {
        post('actions', { list: JSON.parse(JSON.stringify(Array.isArray(list) ? list.slice(0, 4) : [])) });
      } catch (_) {
        /* Something that is not plain data: nothing native could draw from it. */
      }
    },
    // Called by the app (a menu, a key, a pull, a deep link); the web never calls it.
    emit(event, arg) {
      if (event === 'pushAnswer') {
        asking.splice(0).forEach((resolve) => resolve(arg === 'yes'));
        return;
      }
      (subs[event] || []).forEach((fn) => {
        try {
          fn(arg);
        } catch (_) {
          /* One listener that throws does not stop the others. */
        }
      });
    },
  };
  // THE PLAN SHEET, WHERE THE APP STORE SELLS THE PLANS: the Mac for now, whose products are on sale. The page draws its
  // Plan tile only where this member is there (`sellsInApp`).
  if (shell.kind === 'mac') shell.plans = (record) => post('plans', { record: text(record, 128) });
  Object.defineProperty(window, '__BRAINDOG_SHELL__', { value: Object.freeze(shell), writable: false, configurable: false });
  // THE MAC: THE BAR'S EMPTY PART IS THE TITLE BAR. The traffic lights stand in the web's own 56px bar (`--shell-lead`),
  // so a press on that row where nothing is pressable moves the window, and a double press zooms it, as a title bar does.
  // Anything a person can press, type in or drag keeps the press. Not a member of the shell: the page never calls it.
  if (shell.kind === 'mac') {
    const BAR = 56;
    const pressable =
      'a,button,input,textarea,select,label,summary,details,[role=button],[role=link],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[role=combobox],[role=slider],[contenteditable=""],[contenteditable=true],[tabindex]:not([tabindex="-1"]),[draggable=true]';
    const empty = (e) => e.button === 0 && e.clientY >= 0 && e.clientY < BAR && !(e.target && e.target.closest && e.target.closest(pressable));
    // EVERY PRESS GOES TO NATIVE, the second of a double one too: AppKit's drag takes the press's mouse-up, so the page
    // never sees a `dblclick` there, and native tells a double press by the event's own click count.
    addEventListener(
      'mousedown',
      (e) => {
        if (!empty(e)) return;
        e.preventDefault();
        post('drag');
      },
      true,
    );
  }
  // THE IPHONE'S DYNAMIC TYPE IS THE WEB VIEW'S PAGE ZOOM, and WebKit keeps the root box at the unzoomed width while the
  // window shrinks by the zoom: at 1.3 every card ran 90 points off the right of the screen. The root takes the window's.
  if (shell.kind === 'ios' && shell.textScale !== 1 && document.documentElement) {
    document.documentElement.style.inlineSize = 'calc(100% / ' + shell.textScale + ')';
    document.documentElement.style.setProperty('--shell-zoom', String(shell.textScale));
  }
  // THE IPHONE: A SHEET OF THE PAGE'S OWN IS OPEN. Native's tab bar and its Tell line go while it is, so the sheet reaches
  // the foot of the screen as a native sheet does, with no bar left floating over it.
  if (shell.kind === 'ios') {
    let modal = false;
    const check = () => {
      const open = document.querySelector('dialog:modal') !== null;
      if (open !== modal) {
        modal = open;
        post('modal', { open });
      }
    };
    new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
  }
  // Any link that leaves BrainDog opens outside, whatever the page did with it.
  addEventListener(
    'click',
    (e) => {
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || e.defaultPrevented) return;
      const u = new URL(a.href, location.href);
      if (/^(https?:|mailto:|tel:)$/.test(u.protocol) && u.origin !== location.origin) {
        e.preventDefault();
        shell.open(u.href);
      }
    },
    true,
  );
})();

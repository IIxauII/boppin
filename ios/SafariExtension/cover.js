// The files before it in the manifest leave `boppinLook` and `boppinPaste`.
(() => {
  const openedAt = Date.now();
  const address = location.href;
  /** What the boppin app adds to a music app's link that no app takes: `CaughtPage.leftAlone` in BoppinKit. */
  const PICKED_IN_BOPPIN = "#boppin";

  const STYLES = `
:host{all:initial!important;position:fixed!important;inset:0!important;box-sizing:border-box!important;width:100vw!important;height:100lvh!important;max-width:none!important;max-height:none!important;margin:0!important;border:0!important;padding:0!important;overflow:hidden!important;background:var(--bg)!important;z-index:2147483647!important;touch-action:none!important;-webkit-user-select:none!important;user-select:none!important;outline:none!important}
.disc{position:fixed;width:min(62vmin,300px);left:50vw;top:50svh;translate:-50% -50%;cursor:default}
.strip{position:fixed;left:0;width:100vw;height:12px;background:var(--bg)}
.strip.top{top:0}
.strip.bottom{bottom:0}
.close{position:fixed;top:12px;right:12px;display:grid;place-items:center;width:${boppinLook.closeButton}px;height:${boppinLook.closeButton}px;margin:0;border:0;padding:0;border-radius:50%;background:var(--share-card-close);color:var(--fg);cursor:pointer;-webkit-tap-highlight-color:transparent}
.close svg{width:${boppinLook.closeGlyph}px;height:${boppinLook.closeGlyph}px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
.close:focus-visible{outline:2px solid var(--fg);outline-offset:2px}`;

  const NOT_THE_PAGES = [
    "touchstart touchmove touchend touchcancel pointerdown pointermove pointerup pointercancel",
    "mousedown mousemove mouseup click dblclick auxclick contextmenu wheel",
    "gesturestart gesturechange gestureend keydown keypress keyup",
  ].flatMap((types) => types.split(" "));
  const USES_THE_PAGE = new Set(["touchstart", "touchmove", "mousedown", "keydown", "wheel"]);
  const MOVES_THE_PAGE = new Set(["touchmove", "wheel", "gesturestart", "gesturechange"]);

  /** Without markup: a page that enforces Trusted Types refuses `innerHTML` to content scripts too. */
  const make = (name, attributes = {}, ...children) => {
    const drawn = ["svg", "circle", "path"].includes(name);
    const element = drawn ? document.createElementNS("http://www.w3.org/2000/svg", name) : document.createElement(name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    element.append(...children);
    return element;
  };

  const record = () => {
    const { units, middle, ring, line } = boppinLook.label;
    const label = make(
      "svg",
      { class: "disc-label", viewBox: `0 0 ${units} ${units}` },
      make("circle", { class: "lbl-bg", cx: middle, cy: middle, r: middle }),
      make("circle", { class: "lbl-ring", cx: middle, cy: middle, r: ring }),
      make("path", { class: "lbl-line", d: line }),
    );
    const parts = [make("div", { class: "platter" }, label), make("div", { class: "sheen" })];
    return make("div", { class: "disc", "aria-hidden": "true" }, ...parts);
  };

  const listening = new AbortController();
  const { signal } = listening;
  let onEvent = () => {};

  const cover = () => {
    const close = make(
      "button",
      { class: "close", type: "button", "aria-label": browser.i18n.getMessage("close") },
      make("svg", { viewBox: "0 0 14 14", "aria-hidden": "true" }, make("path", { d: "M1 1l12 12M13 1L1 13" })),
    );
    const host = make("div", {
      popover: "manual",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": "boppin",
      tabindex: "-1",
    });
    const styles = new CSSStyleSheet();
    styles.replaceSync(boppinLook.styles + STYLES);
    const root = host.attachShadow({ mode: "open" });
    root.adoptedStyleSheets = [styles];
    // Safari colours its bars by what is fixed along the page's edges.
    root.append(make("div", { class: "strip top" }), record(), make("div", { class: "strip bottom" }), close);

    let timer = 0;
    const isUp = () => !listening.signal.aborted;
    const takeAway = () => {
      clearInterval(watching);
      clearTimeout(timer);
      listening.abort();
      host.remove();
    };
    const takeAwayIn = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(takeAway, ms);
    };

    const onKey = (event) => {
      if (event.type !== "keydown") return;
      if (event.key === "Escape") takeAway();
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Tab") close.focus();
      if (!event.composedPath().includes(close) || event.key === "Tab") event.preventDefault();
    };
    onEvent = (event) => {
      event.stopImmediatePropagation();
      if (MOVES_THE_PAGE.has(event.type)) event.preventDefault();
      if (event.type.startsWith("key")) onKey(event);
      if (event.type === "click" && event.composedPath().includes(close)) takeAway();
    };
    const silence = ({ target }) => {
      if (target instanceof HTMLMediaElement && !target.muted) target.pause();
    };
    for (const type of ["play", "playing", "volumechange"]) {
      document.addEventListener(type, silence, { capture: true, signal });
    }
    document.addEventListener("visibilitychange", () => document.hidden && takeAway(), { signal });
    window.addEventListener("pagehide", takeAway, { signal });

    // A dialog of the page's opens over the cover, where neither it nor ✕ takes a tap.
    const watching = setInterval(() => {
      const { left, top, width, height } = close.getBoundingClientRect();
      const onTop = document.elementFromPoint(left + width / 2, top + height / 2);
      if (onTop !== null && onTop !== host) takeAway();
    }, 250);

    document.documentElement.append(host);
    host.showPopover();
    host.focus({ preventScroll: true });
    takeAwayIn(openedAt + boppinLook.giveUp - Date.now());
    return { isUp, takeAway, takeAwayIn };
  };

  /** Safari may end the background script, and the native part with it, before the answer. */
  const ask = (message, again = () => true) =>
    browser.runtime
      .sendMessage(message)
      .catch(() => (again() ? browser.runtime.sendMessage(message).catch(() => null) : null));

  const isLocal = (url) => url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");

  const safeDestination = (goTo) => {
    if (typeof goTo !== "string" || goTo.trim() === "") return null;
    try {
      const target = new URL(goTo, location.href);
      if (target.protocol === "https:") return target.href;
      if (isLocal(target) && isLocal(location)) return target.href;
      return null;
    } catch {
      return null;
    }
  };

  const catchThePage = async () => {
    const { isUp, takeAway, takeAwayIn } = cover();
    const answer = await ask({ address, openedAt }, isUp);
    if (!isUp()) return;
    const destination = safeDestination(answer?.goTo);
    if (!destination || document.hidden) return takeAway();
    // The page it goes on to, or the music app, takes a moment to come up over the cover.
    takeAwayIn(boppinLook.giveUp);
    location.href = destination;
  };

  let isInUse = false;

  /** So the page never shows before the record, the page is blank until the extension knows whether to cover it. */
  const blank = () => {
    const styles = new CSSStyleSheet();
    styles.replaceSync("html,body{visibility:hidden!important}");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
    const show = () => {
      clearTimeout(soon);
      // Emptied too, as the page may put back a list it copied.
      styles.replaceSync("");
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== styles);
      onEvent = ({ type }) => {
        isInUse ||= USES_THE_PAGE.has(type);
      };
    };
    const soon = setTimeout(show, 1000);
    return show;
  };

  const hasStarted = () =>
    new Promise((started) => {
      if (document.documentElement !== null) return started();
      new MutationObserver((_, watching) => {
        if (document.documentElement === null) return;
        watching.disconnect();
        started();
      }).observe(document, { childList: true });
    });

  const catchUnlessOff = async () => {
    const show = blank();
    const kept = await browser.storage.local.get("catches").catch(() => ({}));
    await hasStarted();
    show();
    // Asked on every page while it is off, so switched on again it works from the first link.
    const isOn = kept.catches !== false || (await ask({ asks: "catches" }))?.catches === true;
    const isTooLate = isInUse || Date.now() >= openedAt + boppinLook.giveUp;
    if (isOn && !isTooLate) await catchThePage();
    else listening.abort();
  };

  // Safari has no "navigation" entry yet when the page has only started.
  const cameBack = performance.navigation.type !== performance.navigation.TYPE_NAVIGATE;
  const fromAnotherApp = document.referrer === "" && location.hash !== PICKED_IN_BOPPIN;
  if (cameBack || !fromAnotherApp || boppinPaste.plainlyNoSong(address)) return;

  // Before the page's own scripts run, so nothing done to the cover reaches them.
  for (const type of NOT_THE_PAGES) {
    window.addEventListener(type, (event) => onEvent(event), { capture: true, passive: false, signal });
  }
  catchUnlessOff();
})();

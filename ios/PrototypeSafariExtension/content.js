// PROTOTYPE for #387, never merged. Runs on the stand-in music app's page (the helper's /song) and does what the
// page's address asks: `send` names how the tab goes on to `to`, `at` when (at once, or once the page has loaded).
const started = performance.now();
const asked = new URL(location.href);
const send = asked.searchParams.get("send") ?? "none";
const to = asked.searchParams.get("to") ?? "";
const at = asked.searchParams.get("at") ?? "load";
const helper = "http://localhost:8788";

// #405: an address with `case` is one of the cover's cases, below.
const coverCase = asked.searchParams.get("case");

const note = (what, more = {}) => {
  const items = new URLSearchParams({ who: "content script", what, ...(coverCase ? { case: coverCase } : { send, when: at }), ms: String(Math.round(performance.now() - started)), ...more });
  try {
    fetch(`${helper}/note?${items}`, { keepalive: true, mode: "no-cors" });
  } catch (error) {
    // Nothing to tell it with.
  }
};

note("ran", { page: location.href, top: String(window.top === window), referrer: document.referrer, state: document.readyState });

const mark = (text) => {
  const show = () => {
    const banner = document.createElement("div");
    banner.textContent = text;
    banner.setAttribute("style", "position:fixed;left:0;right:0;bottom:0;padding:18px;background:#1b1035;color:#fff;font:700 17px system-ui;z-index:99999");
    document.documentElement.appendChild(banner);
  };
  if (document.body) show();
  else document.addEventListener("DOMContentLoaded", show);
};

const go = async () => {
  switch (send) {
    case "location":
    case "bounce": {
      const target = send === "bounce" ? `${helper}/bounce?to=${encodeURIComponent(to)}` : to;
      note("setting the location", { to: target });
      location.href = target;
      break;
    }
    case "tabs":
      note("asking the background script for tabs.update", { to });
      note("background answered", { answer: JSON.stringify(await browser.runtime.sendMessage({ tabs: to })) });
      break;
    case "native": {
      note("asking the background script for the Saved music app");
      const answer = await browser.runtime.sendMessage({ native: true });
      note("background answered", { answer: JSON.stringify(answer) });
      if (answer?.saved) {
        note("setting the location", { to: answer.saved });
        location.href = answer.saved;
      }
      break;
    }
    case "leave": {
      const name = asked.searchParams.get("name");
      note("asking for a note in the app group", { case: name });
      note("background answered", { case: name, answer: JSON.stringify(await browser.runtime.sendMessage({ leave: "ran", case: name })) });
      break;
    }
    default:
      note("sends nothing");
  }
};

/**
 * #405: boppin's turning record over the page from `document_start`, then, `wait` ms after the content script
 * started: `then=go` sends the tab on to `to`, `then=away` takes the cover away. Its ✕ takes it away at any time.
 * `way` is how the cover hides the page: `inset` (a fixed box as large as the viewport, in the top layer), `tall`
 * (the same, reaching past the viewport at both ends), `hide` (`inset`, and the page's body not painted at all),
 * `fit` (exactly the viewport's size, where `inset` is as tall as the viewport with Safari's bars away), `strips` (`inset`, with a thin white strip of its own along the top and the bottom edge, for Safari to colour its bars
 * by), `paint` (`inset`, with the page's own background painted white meanwhile, for the same), `none` (no cover: the
 * page as it is, to compare with). `text=1` adds a paragraph nobody sees to the cover, so Safari has something to draw
 * before the page has anything. `through=background` has the background script do the
 * waiting, on an answer the helper holds back, as it would for the Worker's.
 */
const coverThePage = () => {
  const p = asked.searchParams;
  const way = p.get("way") ?? "inset";
  const wait = Number(p.get("wait") ?? 0);
  const then = p.get("then") ?? "away";
  let host = null;
  let hidden = null;
  let timer = 0;
  let sent = false;

  const take = (why) => {
    if (!host) return;
    clearTimeout(timer);
    host.remove();
    hidden?.remove();
    host = null;
    const scroll = { scrollY: String(Math.round(scrollY)), innerHeight: String(innerHeight), scrollHeight: String(document.documentElement.scrollHeight) };
    note("the cover is gone", { why, state: document.readyState, ...scroll });
  };

  if (way !== "none") {
    host = document.createElement("div");
    const size = way === "fit" ? "inset:0;width:auto;height:auto" : way === "tall" ? "top:-300px;left:0;width:100vw;height:calc(100lvh + 600px)" : "inset:0;width:100vw;height:100lvh";
    host.setAttribute("style", `all:initial;position:fixed;${size};max-width:none;max-height:none;margin:0;border:0;padding:0;background:#fff;z-index:2147483647;touch-action:none`.replaceAll(";", "!important;") + "!important");
    host.popover = "manual";
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
.deck{position:fixed;left:calc(50vw - 130px);top:calc(50svh - 130px);width:260px;height:260px;animation:spin 2.4s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.strip{position:fixed;left:0;width:100vw;height:12px;background:#fff}
.words{position:fixed;left:0;top:calc(50svh + 180px);width:100vw;margin:0;color:#fff;font:400 16px system-ui}
button{position:fixed;top:12px;right:12px;width:64px;height:64px;border:0;border-radius:50%;background:#eee;color:#000;font:400 28px system-ui}
</style>
<svg class="deck" viewBox="6 6 52 52"><circle cx="32" cy="32" r="26" fill="#0b0b0b"/><g fill="none" stroke="#2a2a2a"><circle cx="32" cy="32" r="21"/><circle cx="32" cy="32" r="16"/></g><circle cx="32" cy="32" r="10" fill="#fff"/><path d="M32 24.5v3.5" stroke="#0b0b0b" stroke-width="1.6" stroke-linecap="round"/><circle cx="32" cy="32" r="1.8" fill="#0b0b0b"/></svg>
${way === "strips" ? '<div class="strip" style="top:0"></div><div class="strip" style="bottom:0"></div>' : ""}${p.get("text") ? `<p class="words" aria-hidden="true">${"boppin is opening the song. ".repeat(16)}</p>` : ""}
<button aria-label="Close boppin">✕</button>`;
    root.querySelector("button").addEventListener("click", () => take("closed by ✕"));
    host.addEventListener("touchmove", (event) => event.preventDefault(), { passive: false });
    document.documentElement.appendChild(host);
    let top = "yes";
    try {
      host.showPopover();
    } catch (error) {
      top = String(error);
    }
    if (way === "hide" || way === "paint") {
      hidden = document.createElement("style");
      hidden.textContent = way === "paint" ? "html,body{background:#fff!important}" : "html{background:#fff!important}body{visibility:hidden!important}";
      document.documentElement.appendChild(hidden);
    }
    note("the cover is up", { way, topLayer: top, body: String(Boolean(document.body)) });
  } else {
    note("no cover", { way });
  }

  document.addEventListener("visibilitychange", () => {
    note("the tab is " + document.visibilityState, { covered: String(Boolean(host)) });
    if (sent && document.visibilityState === "hidden") take("the tab went behind");
  });

  const go = () => {
    const to = p.get("to");
    sent = true;
    note("setting the location", { to, visible: document.visibilityState, focus: String(document.hasFocus()) });
    location.href = to;
    setTimeout(() => {
      note("2 s after setting the location", { visible: document.visibilityState, covered: String(Boolean(host)) });
      // A test asks the page nothing while the record turns.
      host?.shadowRoot.querySelector(".deck").setAttribute("style", "animation:none");
    }, 2000);
  };

  const end = () => (then === "go" ? go() : take("the time was up"));
  const left = wait - (performance.now() - started);
  if (p.get("through") === "background") {
    browser.runtime.sendMessage({ hold: Math.round(left), case: coverCase }).then(
      (answer) => {
        note("background answered", { answer: JSON.stringify(answer) });
        end();
      },
      (error) => note("background failed", { error: String(error) }),
    );
  } else if (wait > 0) {
    timer = setTimeout(end, left);
  }
};

if (!coverCase) mark(`boppin's extension ran: send=${send}`);
// Allowed on a page already loaded, the content script runs after its load event.
if (coverCase) {
  if (document.documentElement) {
    coverThePage();
  } else {
    note("no document element yet");
    new MutationObserver((_, watching) => {
      if (!document.documentElement) return;
      watching.disconnect();
      coverThePage();
    }).observe(document, { childList: true });
  }
} else if (at === "start" || document.readyState === "complete") {
  go();
} else {
  window.addEventListener("load", () => {
    note("the page has loaded");
    go();
  });
}

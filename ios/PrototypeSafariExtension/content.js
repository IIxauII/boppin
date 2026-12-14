// PROTOTYPE for #387, never merged. Runs on the stand-in music app's page (the helper's /song) and does what the
// page's address asks: `send` names how the tab goes on to `to`, `at` when (at once, or once the page has loaded).
const started = performance.now();
const asked = new URL(location.href);
const send = asked.searchParams.get("send") ?? "none";
const to = asked.searchParams.get("to") ?? "";
const at = asked.searchParams.get("at") ?? "load";
const helper = "http://localhost:8788";

const note = (what, more = {}) => {
  const items = new URLSearchParams({ who: "content script", what, send, when: at, ms: String(Math.round(performance.now() - started)), ...more });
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
    default:
      note("sends nothing");
  }
};

mark(`boppin's extension ran: send=${send}`);
// Allowed on a page already loaded, the content script runs after its load event.
if (at === "start" || document.readyState === "complete") {
  go();
} else {
  window.addEventListener("load", () => {
    note("the page has loaded");
    go();
  });
}

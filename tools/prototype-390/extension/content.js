// PROTOTYPE for #390, never merged. Runs on the stand-in sender's music app's page and sends the tab on as the page's
// address asks: "how" says where the link comes from, "by" what moves the tab, "at" when.
const api = globalThis.browser ?? globalThis.chrome;
const asked = new URL(location.href).searchParams;
const how = asked.get("how") ?? "none";
const by = asked.get("by") ?? "replace";
const c = asked.get("c") ?? "";

const note = (what, more = {}) => {
  const items = new URLSearchParams({ who: "content script", what, c, ms: String(Date.now()), ...more });
  // Firefox holds a content script's own fetch back; the page's does the same here.
  (globalThis.content?.fetch ?? fetch)(location.origin + "/note?" + items, { keepalive: true, mode: "no-cors" }).catch(() => {});
};

const link = async () => {
  if (how === "known") return asked.get("to");
  if (how === "via-boppin") return BOPPIN + "/open/" + location.href;
  const answer = await api.runtime.sendMessage({ ask: how, wait: asked.get("wait") ?? "0", pick: asked.get("pick") ?? "", c });
  note("the background script answered", { answer: JSON.stringify(answer) });
  return answer?.link;
};

const go = async () => {
  if (how === "none") return;
  const to = await link();
  if (!to) return note("no link to go to");
  note("sends the tab on", { by, to });
  if (by === "replace") location.replace(to);
  if (by === "href") location.href = to;
  if (by === "tabs") note("tabs.update answered", { answer: JSON.stringify(await api.runtime.sendMessage({ update: to, c })) });
};

note("ran", { state: document.readyState, top: String(window.top === window), history: String(history.length) });
if ((asked.get("at") ?? "start") === "start" || document.readyState === "complete") go();
else addEventListener("load", go);

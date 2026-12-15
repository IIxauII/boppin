// PROTOTYPE for #390, never merged. Does what the content script can't: the extension's own Saved music app, asking the
// stand-in for boppin.de, and tabs.update.
if (typeof BOPPIN === "undefined") importScripts("config.js");
const api = globalThis.browser ?? globalThis.chrome;

const note = (what, more = {}) => {
  const items = new URLSearchParams({ who: "background script", what, ms: String(Date.now()), ...more });
  return fetch(BOPPIN + "/note?" + items).catch(() => {});
};
note("started");

const answer = async (message, sender) => {
  if (message.update) {
    note("tabs.update", { to: message.update, c: message.c });
    const tab = await api.tabs.update(sender.tab.id, { url: message.update });
    return { updated: tab?.url ?? tab?.pendingUrl ?? "a tab" };
  }
  if (message.ask === "own") {
    if (message.pick) await api.storage.local.set({ saved: message.pick });
    const { saved = "saved" } = await api.storage.local.get("saved");
    const bop = await (await fetch(BOPPIN + "/api/bop?wait=" + message.wait + "&c=" + message.c)).json();
    return { saved, link: bop.links[saved] };
  }
  if (message.ask === "mine") {
    return (await fetch(BOPPIN + "/api/mine?wait=" + message.wait + "&c=" + message.c, { credentials: "include" })).json();
  }
};

api.runtime.onMessage.addListener((message, sender, respond) => {
  answer(message, sender).then(respond, (error) => respond({ error: String(error) }));
  return true;
});

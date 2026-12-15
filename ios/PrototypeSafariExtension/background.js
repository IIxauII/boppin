// PROTOTYPE for #387, never merged. Does for the content script what it can't do itself: tabs.update, and asking the
// native part for the Saved music app, timed.
const helper = "http://localhost:8788";

const note = (what, more = {}) => {
  const items = new URLSearchParams({ who: "background script", what, ...more });
  fetch(`${helper}/note?${items}`).catch(() => {});
};

note("started");

browser.runtime.onMessage.addListener((message, sender) => {
  if (message.tabs) {
    note("tabs.update", { to: message.tabs, tab: String(sender.tab?.id) });
    return browser.tabs.update(sender.tab.id, { url: message.tabs }).then(
      (tab) => ({ updated: tab?.url ?? "no tab" }),
      (error) => ({ error: String(error) }),
    );
  }
  if (message.hold) {
    const started = performance.now();
    note("asking for an answer held back", { ms: String(message.hold), case: message.case });
    return fetch(`${helper}/hold?ms=${message.hold}`).then(
      () => ({ ms: Math.round(performance.now() - started) }),
      (error) => ({ error: String(error) }),
    );
  }
  if (message.native) {
    const started = performance.now();
    return browser.runtime.sendNativeMessage("application.id", { ask: "savedMusicApp" }).then(
      (answer) => {
        const ms = Math.round(performance.now() - started);
        note("the native part answered", { ms: String(ms), answer: JSON.stringify(answer) });
        return { ...answer, ms };
      },
      (error) => {
        note("the native part failed", { error: String(error) });
        return { error: String(error) };
      },
    );
  }
  return undefined;
});

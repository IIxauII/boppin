// PROTOTYPE for #387, never merged. Does for the content script what it can't do itself: tabs.update, and asking the
// native part for the Saved music app, timed.
const helper = "http://localhost:8788";

const note = (what, more = {}) => {
  const items = new URLSearchParams({ who: "background script", what, ...more });
  fetch(`${helper}/note?${items}`).catch(() => {});
};

note("started");

// #406: whether the person has allowed the music app's site, as the background script can tell without running there.
const allowed = async () => {
  try {
    const all = await browser.permissions.getAll();
    const site = await browser.permissions.contains({ origins: ["http://localhost/*"] });
    return JSON.stringify({ site, origins: all.origins ?? [] });
  } catch (error) {
    return String(error);
  }
};

const leave = async (what, name) => {
  const may = await allowed();
  note("asking the native part to leave a note", { left: what, case: name, allowed: may });
  try {
    const answer = await browser.runtime.sendNativeMessage("application.id", { leave: what, case: name, allowed: may });
    note("the note is left", { left: what, case: name, answer: JSON.stringify(answer) });
    return answer;
  } catch (error) {
    note("the note failed", { left: what, case: name, error: String(error) });
    return { error: String(error) };
  }
};

leave("started", "started");
browser.runtime.onInstalled.addListener((details) => note("onInstalled", { reason: details.reason }));
browser.permissions?.onAdded?.addListener((added) => {
  note("permissions.onAdded", { added: JSON.stringify(added) });
  leave("allowed", "allowed");
});

browser.runtime.onMessage.addListener((message, sender) => {
  if (message.tabs) {
    note("tabs.update", { to: message.tabs, tab: String(sender.tab?.id) });
    return browser.tabs.update(sender.tab.id, { url: message.tabs }).then(
      (tab) => ({ updated: tab?.url ?? "no tab" }),
      (error) => ({ error: String(error) }),
    );
  }
  if (message.leave) return leave(message.leave, message.case);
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

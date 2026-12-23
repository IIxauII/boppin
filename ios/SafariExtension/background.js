// Safari hands a native message only from here, not from a content script.
const tellNativePart = async (message) => {
  const answer = await browser.runtime.sendNativeMessage("application.id", message);
  const { catches } = answer ?? {};
  if (typeof catches === "boolean") await browser.storage.local.set({ catches }).catch(() => {});
  return answer;
};

browser.runtime.onMessage.addListener((message) => tellNativePart(message));

const sitesAllowed = async () => {
  const { host_permissions: origins } = browser.runtime.getManifest();
  if (await browser.permissions.contains({ origins })) return "every";
  // Not each of the manifest's sites: one artist's own Bandcamp site is only a part of one.
  return (await browser.permissions.getAll()).origins.length > 0 ? "some" : "none";
};

// One note after the other, so an older one never comes last.
let lastNote = Promise.resolve();
const noteTheSites = () => {
  lastNote = lastNote.then(async () => tellNativePart({ sites: await sitesAllowed() })).catch(() => {});
};
browser.permissions.onAdded.addListener(noteTheSites);
browser.permissions.onRemoved.addListener(noteTheSites);
// At every start, as sites can be allowed and taken back in Settings while this isn't running.
noteTheSites();

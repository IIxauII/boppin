import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import { bopPage, FULL_BOP, RECORDING } from "./bops";
import { links, meta, says, textOf, the } from "./page";
import { PREVIEW_BOT } from "./requests";

const CHANGE = `/change?id=${RECORDING.id}`;

const GERMAN = {
  page: {
    language: "de",
    description: "Hör den Song in deiner Musik-App.",
    preview: "Hör den Song in deiner Musik-App.",
    openIn: "In Apple Music öffnen",
    searchIn: "In YouTube Music suchen",
    listenOn: "Hören auf",
    copy: { failed: "Kopieren fehlgeschlagen", copied: "Kopiert", label: "Link kopieren", title: "Link kopieren" },
    copySleeve: { failed: "Kopieren fehlgeschlagen", copied: "Kopiert", label: undefined, title: "Link kopieren" },
    share: ["Teilen", "Teilen"],
    saveOffer: [
      "Diese App merken",
      "Nächstes Mal direkt zu ? boppin-Links überspringen dann diese Seite.",
      "Ja, überspringen",
      "Jetzt nicht",
    ],
    home: "boppin, Startseite",
    footer: [
      ["", "/"],
      ["Bop teilen", "/"],
      ["Datenschutzerklärung und Nutzungsbedingungen", "/privacy"],
    ],
  },
  moreApps: "Weitere Apps",
  saved: "Erledigt. In diesem Browser führen boppin-Links jetzt direkt zu Deezer. Rückgängig",
  undo: "Rückgängig",
  stop: "Deezer nicht mehr automatisch öffnen",
  opensHere: "Links öffnen sich für dich in Deezer.",
  stopped: "Links öffnen sich nicht mehr automatisch in Deezer.",
} as const;
const ENGLISH = {
  page: {
    language: "en",
    description: "Listen on the music app you use.",
    preview: "Listen on the music app you use.",
    openIn: "Open in Apple Music",
    searchIn: "YouTube Music search",
    listenOn: "Listen on",
    copy: { failed: "Couldn't copy", copied: "Copied", label: "Copy link", title: "Copy link" },
    copySleeve: { failed: "Couldn't copy", copied: "Copied", label: undefined, title: "Copy link" },
    share: ["Share", "Share"],
    saveOffer: [
      "Remember this app",
      "Go straight to next time? boppin links will skip this page.",
      "Yes, skip it",
      "Not now",
    ],
    home: "boppin, home",
    footer: [
      ["", "/"],
      ["Share a bop", "/"],
      ["Privacy policy and terms", "/privacy"],
    ],
  },
  moreApps: "More apps",
  saved: "Done. In this browser, boppin links now go straight to Deezer. Undo",
  undo: "Undo",
  stop: "Stop auto-opening Deezer",
  opensHere: "Links open in Deezer for you.",
  stopped: "Links won't open in Deezer automatically any more.",
} as const;
const LANGUAGES = [
  ["de", GERMAN],
  ["en", ENGLISH],
] as const;

const copyTexts = (button: HTMLElement) => ({
  failed: button.attributes["data-copy-failed"],
  copied: button.attributes["data-copied"],
  label: button.getAttribute("aria-label"),
  title: button.getAttribute("title"),
});

function saidOn(page: HTMLElement) {
  const share = the(page, "button[data-share]");
  const offer = the(page, '.save-offer[role="region"]');
  return {
    language: the(page, "html").getAttribute("lang"),
    description: meta(page, "description"),
    preview: meta(page, "og:description"),
    openIn: says(page, '[data-music-app="apple"] .name'),
    searchIn: says(page, '[data-music-app="youtube"] .name'),
    listenOn: the(page, "nav.music-apps").getAttribute("aria-label"),
    copy: copyTexts(the(page, "button[data-copy]")),
    copySleeve: copyTexts(the(page, ".cover[data-copy]")),
    share: [share.getAttribute("aria-label"), share.getAttribute("title")],
    saveOffer: [offer.getAttribute("aria-label"), says(offer, "p"), says(offer, "a"), says(offer, "button")],
    home: the(page, "footer a.wordmark").getAttribute("aria-label"),
    footer: links(the(page, "footer")),
  };
}

describe.each(LANGUAGES)("a bop page in %s", (language, expected) => {
  const visit = (query = "", headers: Readonly<Record<string, string>> = {}) =>
    bopPage(FULL_BOP, query, { headers: { "Accept-Language": language, ...headers } });
  const SAVED = { Cookie: "saved-music-app=deezer" };

  it("says everything in its language", async () => {
    const page = await visit();
    expect(saidOn(page)).toEqual(expected.page);
    expect(says(page, "details.more summary")).toContain(expected.moreApps);
    const offer = the(page, ".save-offer");
    expect(offer.hasAttribute("hidden")).toBe(true);
    expect(says(offer, "p [data-save-offer-name]")).toBe("");
  });

  it("confirms a music app just saved, with a gap before the Undo link, and offers to stop", async () => {
    const page = await visit("?show=1&saved=deezer", SAVED);
    expect(says(page, '.notice[role="status"]')).toBe(expected.saved);
    const undo = the(page, ".notice a");
    expect(textOf(undo)).toBe(expected.undo);
    expect(undo.attributes).toEqual({ href: CHANGE, rel: "nofollow" });
    expect(links(the(page, "footer"))).toContainEqual([expected.stop, CHANGE]);
  });

  it("says links open here, or that they stopped, with no link in the notice", async () => {
    const opensHere = await visit("?show=1", SAVED);
    expect(says(opensHere, '.notice[role="status"]')).toBe(expected.opensHere);
    const stopped = await visit("?stopped=deezer");
    expect(says(stopped, '.notice[role="status"]')).toBe(expected.stopped);
    for (const page of [opensHere, stopped]) expect(links(the(page, ".notice"))).toEqual([]);
  });

  it("gives a Preview bot the link preview in its language", async () => {
    expect(meta(await visit("", { "User-Agent": PREVIEW_BOT }), "og:description")).toBe(expected.page.preview);
  });
});

import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import { landingPage } from "./landing-pages";
import { bodyData, eachSays, meta, pageOf, readPage, says, textOf, the } from "./page";
import { PREVIEW_BOT } from "./requests";
import { SOURCE_MUSIC_APPS } from "./source-music-apps";

const landing = (...asked: Readonly<Parameters<typeof landingPage>>): Promise<HTMLElement> =>
  pageOf(landingPage(...asked));

// The parser keeps what a <noscript> holds as text.
const withoutScript = (page: HTMLElement): string => says(readPage(the(page, "noscript").innerHTML), ".error");

describe("the Paste box on the landing page", () => {
  it("has one field, and says inside noscript alone that it needs JavaScript", async () => {
    const page = await landing();
    const form = the(page, "form.convert");
    expect(form.querySelectorAll("input")).toHaveLength(1);
    expect(withoutScript(form)).toBe("boppin needs JavaScript to convert a song link.");
    expect(page.querySelectorAll("[data-paste], .result, [role=alert]")).toEqual([]);
    expect(textOf(the(page, "main"))).not.toMatch(/One link for every music app|No account, no tracking\./u);
  });

  it("sends nothing typed without its script: no action, and a field with no name", async () => {
    const form = the(await landing(), "form.convert");
    expect(form.hasAttribute("action")).toBe(false);
    expect(the(form, "input").hasAttribute("name")).toBe(false);
  });

  it("invites a song link or a typed song, with a phone's normal keyboard and no autocorrect", async () => {
    const page = await landing();
    expect(says(page, 'label.sr-only[for="url"]')).toBe("Song link or name");
    const box = the(page, "input#url");
    expect(box.attributes).toMatchObject({
      placeholder: "Paste a link or search",
      autocorrect: "off",
      autocapitalize: "off",
      spellcheck: "false",
    });
    expect(box.hasAttribute("inputmode")).toBe(false);
  });
});

describe("what the landing page says it takes", () => {
  it("describes the site as taking a song link from a switched-on source music app or a typed song, to search engines and link previews", async () => {
    const page = await landing();
    expect(meta(page, "description")).toBe(
      "Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app.",
    );
    expect(meta(page, "og:description")).toBe(
      "Paste a song link or search for a song, get one short link that opens in every music app.",
    );
  });

  it("names every source music app, in the entries table's order, while every one is switched on", async () => {
    expect(meta(await landing("/", {}, SOURCE_MUSIC_APPS), "description")).toBe(
      "Paste a song link from Spotify, Apple Music, Deezer, Tidal, Audiomack, QQ Music, Bandcamp or YouTube Music, or search for a song, and get one short link that opens in every music app.",
    );
  });
});

describe("the landing page's Settings button and no footer", () => {
  it("has the Settings button, a link to Settings named Settings, in every state", async () => {
    for (const page of [await landing(), await landing("/", { headers: { Cookie: "saved-music-app=deezer" } })]) {
      expect(the(page, "a.settings-button.round").attributes).toMatchObject({
        href: "/settings",
        "aria-label": "Settings",
        title: "Settings",
      });
    }
  });

  it("has no footer, no Saved music app, no notice and no link to Privacy policy and terms, whatever the address says", async () => {
    for (const path of ["/", "/?stopped=tidal", "/?switched=apple"]) {
      const page = await landing(path, { headers: { Cookie: "saved-music-app=apple" } });
      expect(page.querySelectorAll('footer, .notice, a[href^="/change"], a[href="/privacy"]'), path).toEqual([]);
      expect(eachSays(page, "span").join(), path).not.toContain("Apple Music");
      expect(textOf(the(page, "body")), path).not.toContain("Links won't open in Tidal automatically any more.");
    }
  });
});

const GERMAN = {
  language: "de",
  page: {
    description:
      "Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    home: "boppin, Startseite",
    settings: ["Einstellungen", "Einstellungen"],
  },
  preview: {
    "og:title": "boppin",
    "og:description":
      "Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
    "twitter:description":
      "Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
  },
  box: {
    label: "Songlink oder -name",
    placeholder: "Link einfügen oder suchen",
    clear: "Eingabe löschen",
    needsScript: "boppin braucht JavaScript, um einen Songlink umzuwandeln.",
  },
  script: {
    bopping: "bopping",
    "list-label": "Songs",
    "note-finding": "Songs werden gesucht",
    "note-none": "Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein.",
    "note-empty": "Füg einen Songlink ein oder such nach einem Song.",
    "link-row": "Diesen Link boppen",
    "isrc-row": "Diesen ISRC boppen",
  },
  refusals: { own: { unknownSite: "boppin kennt diese Website nicht." }, other: "boppin doesn't know that site." },
} as const;
const ENGLISH = {
  language: "en",
  page: {
    description:
      "Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app.",
    home: "boppin, home",
    settings: ["Settings", "Settings"],
  },
  preview: {
    "og:title": "boppin",
    "og:description": "Paste a song link or search for a song, get one short link that opens in every music app.",
    "twitter:description": "Paste a song link or search for a song, get one short link that opens in every music app.",
  },
  box: {
    label: "Song link or name",
    placeholder: "Paste a link or search",
    clear: "Clear",
    needsScript: "boppin needs JavaScript to convert a song link.",
  },
  script: {
    bopping: "bopping",
    "list-label": "Songs",
    "note-finding": "Finding songs",
    "note-none": "No song found. Try other words, or paste a link.",
    "note-empty": "Paste a song link, or search for a song.",
    "link-row": "Bop this link",
    "isrc-row": "Bop this ISRC",
  },
  refusals: { own: { unknownSite: "boppin doesn't know that site." }, other: "boppin kennt diese Website nicht." },
} as const;

function boxSays(page: HTMLElement) {
  return {
    label: says(page, 'label[for="url"]'),
    placeholder: the(page, "input#url").getAttribute("placeholder") ?? "",
    clear: the(page, "button[data-clear]").getAttribute("aria-label") ?? "",
    needsScript: withoutScript(page),
  };
}

const previewOf = (page: HTMLElement) => ({
  "og:title": meta(page, "og:title"),
  "og:description": meta(page, "og:description"),
  "twitter:description": meta(page, "twitter:description"),
});

describe.each([GERMAN, ENGLISH])(
  "the landing page in $language",
  ({ language, page: expected, preview, box, script, refusals }) => {
    const asked = { headers: { "Accept-Language": language } };

    it("says everything in its language, its link preview for a Preview bot too", async () => {
      const page = await landing("/", asked);
      expect(the(page, "html").getAttribute("lang")).toBe(language);
      const settings = the(page, "a.settings-button");
      expect({
        description: meta(page, "description"),
        home: the(page, "a.wordmark").getAttribute("aria-label"),
        settings: [settings.getAttribute("aria-label"), settings.getAttribute("title")],
      }).toEqual(expected);
      expect(previewOf(page)).toEqual(preview);
      expect(previewOf(await landing("/", { headers: { ...asked.headers, "User-Agent": PREVIEW_BOT } }))).toEqual(
        preview,
      );
    });

    it("gives the Paste box and its scripts their texts", async () => {
      const page = await landing("/", asked);
      expect(boxSays(page)).toEqual(box);
      expect(bodyData(page)).toMatchObject(script);
    });

    it("carries the Refusal sentences in its language only", async () => {
      const page = await landing("/", asked);
      expect(JSON.parse(bodyData(page)["refusals"]!)).toMatchObject(refusals.own);
      expect(page.toString()).not.toContain(refusals.other);
    });

    it("leaves the reader-facing texts out of the page's scripts, which read them from the page", async () => {
      const scripts = (await landing("/", asked)).querySelectorAll("script").map((one) => one.rawText);
      expect(scripts).toHaveLength(2);
      const texts = [...Object.values(GERMAN.script), ...Object.values(ENGLISH.script)].filter(
        (text) => !["bopping", "Songs"].includes(text),
      );
      for (const one of scripts) {
        expect(one).not.toBe("");
        for (const text of texts) expect(one).not.toContain(text);
        expect(one).not.toContain('aria-label="Songs"');
        expect(one).not.toContain('? "bopping"');
      }
    });
  },
);

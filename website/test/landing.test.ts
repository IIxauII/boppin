import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import type { SourceMusicAppsOnPage } from "../src/landing";
import { landingRoute, pasteFailedPage } from "../src/landing-route";
import { bodyData, eachSays, meta, pageOf, says, textOf, the } from "./page";
import { ORIGIN, PREVIEW_BOT, requestTo } from "./requests";
import { SOURCE_MUSIC_APPS } from "./source-music-apps";

type Headers = Readonly<Record<string, string>>;

const SWITCHED_ON = SOURCE_MUSIC_APPS.filter(({ id }) => id !== "tidal" && id !== "youtube");

function landing(
  path = "/",
  headers: Headers = {},
  sourceMusicApps: SourceMusicAppsOnPage = SWITCHED_ON,
): Promise<HTMLElement> {
  const request = requestTo(`${ORIGIN}${path}`, { headers });
  return pageOf(landingRoute(request, new URL(request.url), sourceMusicApps));
}

function failed(pasted: string, path = "/api/v1/paste", headers: Headers = {}): Promise<HTMLElement> {
  const request = requestTo(`${ORIGIN}${path}`, { headers });
  return pageOf(
    pasteFailedPage(request, new URL(request.url), {
      pasted,
      message: () => "boppin doesn't know that site.",
      status: 422,
      sourceMusicApps: SWITCHED_ON,
    }),
  );
}

describe("the Paste box on the landing page", () => {
  it("posts what is in its one field, with the bop button", async () => {
    const page = await landing();
    const form = the(page, "form.convert");
    expect(form.attributes).toMatchObject({ method: "post", action: "/api/v1/paste" });
    expect(the(form, "input").getAttribute("name")).toBe("url");
    expect(says(form, 'button[type="submit"].btn.primary .label')).toBe("bop");
    expect(page.querySelectorAll("[data-paste], .result, [role=alert]")).toEqual([]);
    expect(textOf(the(page, "main"))).not.toMatch(/One link for every music app|No account, no tracking\./u);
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

describe("the landing page after a refused form post", () => {
  it("says why under the box, and shows what was typed as text", async () => {
    const typed = 'https://example.com/"><script>alert(1)</script>';
    const page = await failed(typed);
    expect(says(page, 'form.convert #error[role="alert"]')).toBe("boppin doesn't know that site.");
    const box = the(page, "input#url");
    expect(box.getAttribute("value")).toBe(typed);
    expect(box.getAttribute("aria-describedby")).toBe("error");
    expect(page.querySelectorAll("script").filter((script) => script.rawText.includes("alert(1)"))).toEqual([]);
  });

  it("has no stopped notice, even when the address asks for one", async () => {
    const page = await failed("https://example.com/x", "/api/paste?stopped=tidal");
    expect(page.querySelectorAll(".notice")).toEqual([]);
  });
});

describe("the landing page's Settings button and no footer", () => {
  it("has the Settings button, a link to Settings named Settings, in every state", async () => {
    for (const page of [
      await landing(),
      await landing("/", { Cookie: "saved-music-app=deezer" }),
      await failed("not a link"),
    ]) {
      expect(the(page, "a.settings-button.round").attributes).toMatchObject({
        href: "/settings",
        "aria-label": "Settings",
        title: "Settings",
      });
    }
  });

  it("has no footer, no Saved music app, no notice and no link to Privacy policy and terms, whatever the address says", async () => {
    for (const path of ["/", "/?stopped=tidal", "/?switched=apple"]) {
      const page = await landing(path, { Cookie: "saved-music-app=apple" });
      expect(page.querySelectorAll('footer, .notice, a[href^="/change"], a[href="/privacy"]'), path).toEqual([]);
      expect(eachSays(page, "span"), path).not.toContain("Apple Music");
      expect(textOf(the(page, "body")), path).not.toContain("Links won't open in Tidal automatically any more.");
    }
    const refused = await failed("not a link");
    expect(refused.querySelectorAll('footer, a[href="/privacy"]')).toEqual([]);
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
  box: { label: "Songlink oder -name", placeholder: "Link einfügen oder suchen", clear: "Eingabe löschen", bop: "bop" },
  script: {
    bopping: "bopping",
    "list-label": "Songs",
    "note-finding": "Songs werden gesucht",
    "note-none": "Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein.",
    "note-short": "Schreib weiter: Eine Songsuche braucht mindestens 3 Buchstaben.",
    "note-empty": "Füg einen Songlink ein oder such nach einem Song.",
    "note-limit": "Nicht so schnell. Versuch es in einer Minute noch mal oder füg einen Link ein.",
    "note-down": "Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein.",
    "link-row": "Diesen Link boppen",
    "isrc-row": "Diesen ISRC boppen",
  },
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
  box: { label: "Song link or name", placeholder: "Paste a link or search", clear: "Clear", bop: "bop" },
  script: {
    bopping: "bopping",
    "list-label": "Songs",
    "note-finding": "Finding songs",
    "note-none": "No song found. Try other words, or paste a link.",
    "note-short": "Keep typing: a song search needs 3 letters.",
    "note-empty": "Paste a song link, or search for a song.",
    "note-limit": "Hold your horses. Try again in a minute, or paste a link.",
    "note-down": "Song search isn't working right now. Try again in a minute, or paste a link.",
    "link-row": "Bop this link",
    "isrc-row": "Bop this ISRC",
  },
} as const;

function boxSays(page: HTMLElement) {
  return {
    label: says(page, 'label[for="url"]'),
    placeholder: the(page, "input#url").getAttribute("placeholder") ?? "",
    clear: the(page, "button[data-clear]").getAttribute("aria-label") ?? "",
    bop: says(page, 'button[type="submit"]'),
  };
}

const previewOf = (page: HTMLElement) => ({
  "og:title": meta(page, "og:title"),
  "og:description": meta(page, "og:description"),
  "twitter:description": meta(page, "twitter:description"),
});

describe.each([GERMAN, ENGLISH])(
  "the landing page in $language",
  ({ language, page: expected, preview, box, script }) => {
    const asked = { "Accept-Language": language };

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
      expect(previewOf(await landing("/", { ...asked, "User-Agent": PREVIEW_BOT }))).toEqual(preview);
    });

    it("gives the Paste box and its scripts their texts, after a refused form post too", async () => {
      for (const page of [await landing("/", asked), await failed("https://example.com/not-a-song", "/", asked)]) {
        expect(boxSays(page)).toEqual(box);
        expect(bodyData(page)).toMatchObject(script);
      }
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

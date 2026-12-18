import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { setup, asking } from "./router-requests";

beforeEach(resetBops);

const GERMAN = {
  page: [
    '<html lang="de">',
    '<meta name="description" content="Füg einen Songlink von Spotify, Apple Music, Deezer, Audiomack, QQ Music oder Bandcamp ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
    'aria-label="boppin, Startseite"',
    '<a class="settings-button round" href="/settings" aria-label="Einstellungen" title="Einstellungen">',
  ],
  preview: [
    '<meta property="og:title" content="boppin">',
    '<meta property="og:description" content="Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
    '<meta name="twitter:description" content="Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
  ],
} as const;
const ENGLISH = {
  page: [
    '<html lang="en">',
    '<meta name="description" content="Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app.">',
    'aria-label="boppin, home"',
    '<a class="settings-button round" href="/settings" aria-label="Settings" title="Settings">',
  ],
  preview: [
    '<meta property="og:title" content="boppin">',
    '<meta property="og:description" content="Paste a song link or search for a song, get one short link that opens in every music app.">',
    '<meta name="twitter:description" content="Paste a song link or search for a song, get one short link that opens in every music app.">',
  ],
} as const;
const ASKED = [
  ["de", GERMAN],
  ["en", ENGLISH],
  ["fr", ENGLISH],
  [null, ENGLISH],
] as const;

describe("the landing page's language", () => {
  it.each(ASKED)(
    "answers Accept-Language %s with the landing page and its Settings button in its language",
    async (language, expected) => {
      const { request } = setup();
      const landing = await request("/", asking(language));
      expect(landing.status).toBe(200);
      expect(landing.headers.get("Vary")).toBe("Accept, Accept-Language");
      const page = await landing.text();
      for (const text of [...expected.page, ...expected.preview]) expect(page).toContain(text);
    },
  );

  it.each(ASKED)(
    "gives a Preview bot asking for %s the landing page's link preview in its language",
    async (language, expected) => {
      const { request } = setup();
      const page = await (await request("/", asking(language, { "User-Agent": "WhatsApp/2.23.20.0 A" }))).text();
      for (const text of expected.preview) expect(page).toContain(text);
    },
  );

  it("keeps the landing page's markdown English for a reader who asks for German", async () => {
    const { request } = setup();
    const response = await request("/", { headers: { Accept: "text/markdown", "Accept-Language": "de" } });
    expect(response.headers.get("Content-Type")).toContain("text/markdown");
    const text = await response.text();
    expect(text).toContain(
      '---\ntitle: "boppin"\ndescription: "Paste a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp, or search for a song, and get one short link that opens in every music app."\n',
    );
    expect(text).toContain(
      "# boppin\n\nPaste a song link or search for a song, get one short link that opens in every music app.",
    );
    expect(text).toContain("a song link from Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp.");
  });
});

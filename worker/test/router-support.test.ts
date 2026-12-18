import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { setup, asking, sectionIds } from "./router-requests";

beforeEach(resetBops);

describe("GET /support", () => {
  it("shows the Support page under the same security headers as every page, and lets search engines index it", async () => {
    const { request } = setup();
    const response = await request("/support");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Content-Security-Policy")).toMatch(
      /^default-src 'none'; style-src 'nonce-[^']+'; script-src 'nonce-[^']+'; img-src /u,
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const page = await response.text();
    expect(page).toContain("<title>Support · boppin</title>");
    expect(page).toContain("<h1>Support</h1>");
    expect(page).not.toContain('name="robots"');
    expect((await request("/support", { method: "HEAD" })).status).toBe(200);
  });

  it("names boppin's own address to write to and the public tracker for bugs, and no person", async () => {
    const { request } = setup();
    const page = await (await request("/support")).text();
    expect(page).toContain('<a href="mailto:boppin@boppin.de">boppin@boppin.de</a>');
    expect(page).toContain('<a href="https://github.com/IIxauII/boppin/issues">');
    expect([...page.matchAll(/mailto:([^"]+)/gu)].map((match) => match[1])).toEqual(["boppin@boppin.de"]);
    expect([...page.matchAll(/href="(https?:[^"]+)"/gu)].map((match) => match[1])).toEqual([
      "https://github.com/IIxauII/boppin/issues",
    ]);
    expect(page.toLowerCase()).not.toContain("gmail");
    expect(page).not.toMatch(/\[[A-Z ]+\]/u);
  });
});

const GERMAN = [
  '<html lang="de">',
  "<title>Hilfe · boppin</title>",
  "<h1>Hilfe</h1>",
  '<h2 id="share-sheet">boppin fehlt im Teilen-Menü</h2>',
  "dann „Links öffnen in“",
  "Im Browser geh auf boppin.de zu Einstellungen, dann „Links öffnen in“",
  '<h2 id="contact">Kontakt</h2>',
  'Schreib an <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>',
  'in <a href="https://github.com/IIxauII/boppin/issues">boppins öffentlichem Tracker auf GitHub</a> melden',
  '<a href="/">Bop teilen</a>',
  '<a href="/privacy">',
] as const;
const ENGLISH = [
  '<html lang="en">',
  "<title>Support · boppin</title>",
  "<h1>Support</h1>",
  '<h2 id="share-sheet">boppin isn&#39;t in the share sheet</h2>',
  "then “Open links in”",
  "In a browser, go to Settings on boppin.de, then “Open links in”",
  '<h2 id="contact">Get in touch</h2>',
  'Write to <a href="mailto:boppin@boppin.de">boppin@boppin.de</a>',
  'go to <a href="https://github.com/IIxauII/boppin/issues">boppin&#39;s public tracker on GitHub</a>',
  '<a href="/">Share a bop</a>',
  '<a href="/privacy">',
] as const;
const ASKED = [
  ["de", GERMAN],
  ["de-AT,en;q=0.5", GERMAN],
  ["en", ENGLISH],
  ["fr", ENGLISH],
  [null, ENGLISH],
] as const;

describe("the support page's language", () => {
  it.each(ASKED)(
    "answers Accept-Language %s in its language, with boppin's address and its tracker",
    async (language, says) => {
      const { request } = setup();
      const response = await request("/support", asking(language));
      expect(response.status).toBe(200);
      expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
      const page = await response.text();
      for (const text of says) expect(page).toContain(text);
    },
  );

  it("has the same sections in both languages", async () => {
    const { request } = setup();
    const english = await (await request("/support")).text();
    const german = await (await request("/support", asking("de"))).text();
    expect(sectionIds(english)).toEqual(["share-sheet", "wrong-song", "wrong-music-app", "contact"]);
    expect(sectionIds(german)).toEqual(sectionIds(english));
  });

  it("keeps the markdown English for a reader who asks for German", async () => {
    const { request } = setup();
    const english = await (await request("/support", { headers: { Accept: "text/markdown" } })).text();
    const asked = await (
      await request("/support", { headers: { Accept: "text/markdown", "Accept-Language": "de" } })
    ).text();
    expect(asked).toBe(english);
    expect(asked).toContain("# Support\n\n## boppin isn't in the share sheet");
    expect(asked).toContain("Write to [boppin@boppin.de](mailto:boppin@boppin.de) with any question about boppin.");
  });
});

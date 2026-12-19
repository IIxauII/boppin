import { describe, expect, it } from "vitest";
import type { HTMLElement } from "node-html-parser";
import type { Language } from "@boppin/texts/website";
import { supportPage } from "../src/support";
import { links, pageOf, says, the } from "./page";
import { askedInMarkdown } from "./requests";

const support = (language: Language = "en"): Promise<HTMLElement> => pageOf(supportPage(language));

const TRACKER = "https://github.com/IIxauII/boppin/issues";

const GERMAN = {
  language: "de",
  title: "Hilfe",
  shareSheet: "boppin fehlt im Teilen-Menü",
  contact: "Kontakt",
  sentences: [
    "Im Browser geh auf boppin.de zu Einstellungen, dann „Links öffnen in“",
    "Schreib an boppin@boppin.de",
    "in boppins öffentlichem Tracker auf GitHub melden",
  ],
  links: [
    ["", "/"],
    ["boppin@boppin.de", "mailto:boppin@boppin.de"],
    ["boppins öffentlichem Tracker auf GitHub", TRACKER],
  ],
  footer: [
    ["", "/"],
    ["Bop teilen", "/"],
    ["Datenschutzerklärung und Nutzungsbedingungen", "/privacy"],
  ],
} as const;
const ENGLISH = {
  language: "en",
  title: "Support",
  shareSheet: "boppin isn't in the share sheet",
  contact: "Get in touch",
  sentences: [
    "In a browser, go to Settings on boppin.de, then “Open links in”",
    "Write to boppin@boppin.de",
    "go to boppin's public tracker on GitHub",
  ],
  links: [
    ["", "/"],
    ["boppin@boppin.de", "mailto:boppin@boppin.de"],
    ["boppin's public tracker on GitHub", TRACKER],
  ],
  footer: [
    ["", "/"],
    ["Share a bop", "/"],
    ["Privacy policy and terms", "/privacy"],
  ],
} as const;

describe("the Support page", () => {
  it("lets search engines index it, and names no person", async () => {
    const page = await support();
    expect(page.querySelectorAll('meta[name="robots"]')).toEqual([]);
    expect(page.toString().toLowerCase()).not.toContain("gmail");
    expect(says(page, "main")).not.toMatch(/\[[A-Z ]+\]/u);
  });

  it.each([GERMAN, ENGLISH])(
    "says everything in $language, with boppin's own address to write to and the public tracker for bugs",
    async (expected) => {
      const page = await support(expected.language);
      expect(the(page, "html").getAttribute("lang")).toBe(expected.language);
      expect(says(page, "title")).toBe(`${expected.title} · boppin`);
      expect(says(page, "h1")).toBe(expected.title);
      expect(says(page, "h2#share-sheet")).toBe(expected.shareSheet);
      expect(says(page, "h2#contact")).toBe(expected.contact);
      for (const sentence of expected.sentences) expect(says(page, "main")).toContain(sentence);
      expect(links(the(page, "main"))).toEqual(expected.links);
      expect(links(the(page, "footer"))).toEqual(expected.footer);
    },
  );

  it("has the same sections in both languages", async () => {
    for (const language of ["en", "de"] as const) {
      const headings = (await support(language)).querySelectorAll("h2, h3");
      expect(headings.map((heading) => heading.getAttribute("id"))).toEqual([
        "share-sheet",
        "wrong-song",
        "wrong-music-app",
        "contact",
      ]);
    }
  });

  it("keeps its markdown English for a German reader", async () => {
    const english = await askedInMarkdown(supportPage("en"));
    expect(await askedInMarkdown(supportPage("de"))).toBe(english);
    expect(english).toContain("# Support\n\n## boppin isn't in the share sheet");
    expect(english).toContain("Write to [boppin@boppin.de](mailto:boppin@boppin.de) with any question about boppin.");
  });
});

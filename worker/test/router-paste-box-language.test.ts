import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { matched } from "./helpers";
import { setup, asking } from "./router-requests";

beforeEach(resetBops);

function bodyTag(page: string): string {
  return matched(/<body[^>]*>/u, page);
}

const GERMAN = {
  box: [
    '<label class="sr-only" for="url">Songlink oder -name</label>',
    'placeholder="Link einfügen oder suchen"',
    'aria-label="Eingabe löschen"',
    '<span class="label">bop</span>',
  ],
  scripts: [
    'data-bopping="bopping"',
    'data-list-label="Songs"',
    'data-note-finding="Songs werden gesucht"',
    'data-note-none="Kein Song gefunden. Versuch es mit anderen Wörtern oder füg einen Link ein."',
    'data-note-short="Schreib weiter: Eine Songsuche braucht mindestens 3 Buchstaben."',
    'data-note-empty="Füg einen Songlink ein oder such nach einem Song."',
    'data-note-limit="Nicht so schnell. Versuch es in einer Minute noch mal oder füg einen Link ein."',
    'data-note-down="Die Songsuche geht gerade nicht. Versuch es in einer Minute noch mal oder füg einen Link ein."',
    'data-link-row="Diesen Link boppen"',
    'data-isrc-row="Diesen ISRC boppen"',
  ],
} as const;
const ENGLISH = {
  box: [
    '<label class="sr-only" for="url">Song link or name</label>',
    'placeholder="Paste a link or search"',
    'aria-label="Clear"',
    '<span class="label">bop</span>',
  ],
  scripts: [
    'data-bopping="bopping"',
    'data-list-label="Songs"',
    'data-note-finding="Finding songs"',
    'data-note-none="No song found. Try other words, or paste a link."',
    'data-note-short="Keep typing: a song search needs 3 letters."',
    'data-note-empty="Paste a song link, or search for a song."',
    'data-note-limit="Hold your horses. Try again in a minute, or paste a link."',
    'data-note-down="Song search isn&#39;t working right now. Try again in a minute, or paste a link."',
    'data-link-row="Bop this link"',
    'data-isrc-row="Bop this ISRC"',
  ],
} as const;
const ASKED = [
  ["de", GERMAN],
  ["en", ENGLISH],
  ["fr", ENGLISH],
  [null, ENGLISH],
] as const;

describe("the Paste box's language", () => {
  it.each(ASKED)(
    "gives the Paste box and its scripts their texts for Accept-Language %s",
    async (language, expected) => {
      const { request } = setup();
      const page = await (await request("/", asking(language))).text();
      for (const text of expected.box) expect(page).toContain(text);
      for (const text of expected.scripts) expect(bodyTag(page)).toContain(text);
    },
  );

  it("gives a failed form paste's Paste box its texts in the reader's language", async () => {
    const { request } = setup();
    const response = await request("/api/v1/paste", {
      method: "POST",
      body: new URLSearchParams({ url: "https://example.com/not-a-song" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept-Language": "de" },
    });
    const page = await response.text();
    for (const text of GERMAN.box) expect(page).toContain(text);
    for (const text of GERMAN.scripts) expect(bodyTag(page)).toContain(text);
  });

  it("leaves the reader-facing texts out of the page's script, which reads them from the page", async () => {
    const { request } = setup();
    for (const language of ["de", null]) {
      const page = await (await request("/", asking(language))).text();
      const script = matched(/<script[^>]*>([\s\S]*?)<\/script>/u, page);
      expect(script).not.toBe("");
      const texts = [...ENGLISH.scripts, ...GERMAN.scripts]
        .map((text) => text.replaceAll(/^[^"]*"|"$/gu, "").replaceAll("&#39;", "'"))
        .filter((text) => !["bopping", "Songs"].includes(text));
      for (const text of texts) expect(script).not.toContain(text);
      expect(script).not.toContain('aria-label="Songs"');
      expect(script).not.toContain('? "bopping"');
    }
  });
});

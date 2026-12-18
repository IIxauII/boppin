import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { storelessRouter } from "./helpers";
import { ORIGIN, setup, asking } from "./router-requests";

beforeEach(resetBops);

const GERMAN = {
  missingPage: ["<title>404 · boppin</title>", "<h1>404</h1>", "<p>Diese Seite gibt es nicht.</p>"],
  missingBop: [
    "<h1>Diesen Link gibt es nicht</h1>",
    "<p>Vielleicht ist ein Tippfehler drin. Einen neuen erstellst du in ein paar Sekunden.</p>",
  ],
  failed: [
    "<h1>Etwas ist schiefgelaufen</h1>",
    "<p>Das liegt an boppin, nicht an dir. Versuch es gleich noch mal.</p>",
  ],
  layout: [
    '<html lang="de">',
    '<meta name="description" content="Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.">',
    'aria-label="boppin, Startseite"',
    '<a class="btn primary" href="/">Songlink umwandeln</a>',
    '<a href="/privacy">Datenschutzerklärung und Nutzungsbedingungen</a>',
  ],
} as const;
const ENGLISH = {
  missingPage: ["<title>404 · boppin</title>", "<h1>404</h1>", "<p>That page doesn&#39;t exist.</p>"],
  missingBop: [
    "<h1>This link doesn&#39;t exist</h1>",
    "<p>It may have been mistyped. You can make a new one in a few seconds.</p>",
  ],
  failed: ["<h1>Something went wrong</h1>", "<p>That&#39;s on boppin, not on you. Try again in a moment.</p>"],
  layout: [
    '<html lang="en">',
    '<meta name="description" content="Paste a song link or search for a song, get one short link that opens in every music app.">',
    'aria-label="boppin, home"',
    '<a class="btn primary" href="/">Convert a song link</a>',
    '<a href="/privacy">Privacy policy and terms</a>',
  ],
} as const;
const ASKED = [
  ["de", GERMAN],
  ["en", ENGLISH],
  ["fr", ENGLISH],
  [null, ENGLISH],
] as const;

describe("the error pages' language", () => {
  it.each(ASKED)(
    "answers Accept-Language %s with the missing page, missing bop and failure pages in its language",
    async (language, expected) => {
      const { request } = setup();
      const pages = [
        [await request("/nothing-here", asking(language)), 404, expected.missingPage],
        [await request("/s/AAAAAAAA", asking(language)), 404, expected.missingBop],
        [
          await storelessRouter().fetch(new Request(`${ORIGIN}/`, asking(language)), env, createExecutionContext()),
          500,
          expected.failed,
        ],
      ] as const;
      for (const [response, status, says] of pages) {
        expect(response.status).toBe(status);
        expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
        const page = await response.text();
        for (const text of [...says, ...expected.layout]) expect(page).toContain(text);
      }
    },
  );

  it("keeps the markdown of an error page English for a reader who asks for German", async () => {
    const { request } = setup();
    const response = await request("/nothing-here", { headers: { Accept: "text/markdown", "Accept-Language": "de" } });
    expect(response.status).toBe(404);
    const text = await response.text();
    expect(text).toContain(
      'description: "Paste a song link or search for a song, get one short link that opens in every music app."',
    );
    expect(text).toContain("# 404\n\nThat page doesn't exist.");
    expect(text).toContain(`[Convert a song link](${ORIGIN}/)`);
  });
});

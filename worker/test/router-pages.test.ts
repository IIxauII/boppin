import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { pageOf, says, the } from "@boppin/website/test/page";
import { resetBops } from "./bops";
import { storelessRouter } from "./helpers";
import { asking, markdownOf, ORIGIN, seeded, setup } from "./router-setup";

beforeEach(resetBops);

describe("a page that needs no bop", () => {
  it.each([
    ["/", "boppin"],
    ["/settings", "Settings · boppin"],
    ["/privacy", "Privacy policy and terms · boppin"],
    ["/support", "Support · boppin"],
  ])("answers %s under the same security headers as every page, and HEAD like GET", async (path, title) => {
    const { request } = setup();
    const response = await request(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Content-Security-Policy")).toMatch(
      /^default-src 'none'; style-src 'nonce-[^']+'; script-src 'nonce-[^']+'; img-src /u,
    );
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(says(await pageOf(response), "title")).toBe(title);
    expect((await request(path, { method: "HEAD" })).status).toBe(200);
  });
});

const FORMATS = ["text/html", "text/markdown"];
const KEPT_FOR_AN_HOUR = "private, max-age=3600";
const NOT_KEPT = "private, no-store";

describe("the browser's own copy of a page", () => {
  it("is kept for an hour of the landing, privacy and support pages alone, as HTML and as markdown", async () => {
    const { id, request } = await seeded();
    for (const Accept of FORMATS) {
      const cacheControl = async (path: string) =>
        (await request(path, { headers: { Accept } })).headers.get("Cache-Control");
      expect(
        {
          landing: await cacheControl("/"),
          privacy: await cacheControl("/privacy"),
          support: await cacheControl("/support"),
          settings: await cacheControl("/settings"),
          bopPage: await cacheControl(`/s/${id}`),
          missingBop: await cacheControl("/s/AAAAAAAA"),
          missingPage: await cacheControl("/nothing-here"),
        },
        Accept,
      ).toEqual({
        landing: KEPT_FOR_AN_HOUR,
        privacy: KEPT_FOR_AN_HOUR,
        support: KEPT_FOR_AN_HOUR,
        settings: NOT_KEPT,
        bopPage: NOT_KEPT,
        missingBop: NOT_KEPT,
        missingPage: NOT_KEPT,
      });
    }
  });

  it.each(["/", "/privacy", "/support"])("is never the failure page at %s", async (path) => {
    for (const Accept of FORMATS) {
      const failing = new Request(`${ORIGIN}${path}`, { headers: { Accept } });
      const response = await storelessRouter().fetch(failing, env, createExecutionContext());
      expect([response.status, response.headers.get("Cache-Control")], Accept).toEqual([500, NOT_KEPT]);
    }
  });
});

const ASKED = [
  ["de", "de"],
  ["de-AT,en;q=0.5", "de"],
  ["en", "en"],
  ["fr", "en"],
  [null, "en"],
] as const;

describe("a page's language", () => {
  it.each(ASKED)("answers every page to Accept-Language %s in %s", async (asked, language) => {
    const { id, request } = await seeded();
    for (const [path, vary] of [
      ["/", "Accept, Accept-Language"],
      ["/settings", "Accept, Accept-Language, User-Agent"],
      ["/privacy", "Accept, Accept-Language"],
      ["/support", "Accept, Accept-Language"],
      [`/s/${id}`, "Accept, Accept-Language"],
    ] as const) {
      const response = await request(path, asking(asked));
      expect(response.status, path).toBe(200);
      expect(response.headers.get("Vary"), path).toBe(vary);
      expect(the(await pageOf(response), "html").getAttribute("lang"), path).toBe(language);
    }
  });

  it("keeps every page's markdown English for a reader who asks for German", async () => {
    const { id, request } = await seeded();
    for (const path of ["/", "/settings", "/privacy", "/support", `/s/${id}`, "/nothing-here", "/s/AAAAAAAA"]) {
      const markdown = async (language: string) =>
        markdownOf(await request(path, asking(language, { Accept: "text/markdown" })));
      expect(await markdown("de"), path).toBe(await markdown("en"));
    }
  });
});

const ERROR_PAGES = {
  de: {
    missingPage: ["404", "Diese Seite gibt es nicht."],
    missingBop: [
      "Diesen Link gibt es nicht",
      "Vielleicht ist ein Tippfehler drin. Einen neuen erstellst du in ein paar Sekunden.",
    ],
    failed: ["Etwas ist schiefgelaufen", "Das liegt an boppin, nicht an dir. Versuch es gleich noch mal."],
  },
  en: {
    missingPage: ["404", "That page doesn't exist."],
    missingBop: ["This link doesn't exist", "It may have been mistyped. You can make a new one in a few seconds."],
    failed: ["Something went wrong", "That's on boppin, not on you. Try again in a moment."],
  },
} as const;

describe("the error pages' language", () => {
  it.each(ASKED)(
    "answers Accept-Language %s with the missing page, missing bop and failure pages in %s",
    async (asked, language) => {
      const { request } = setup();
      const failing = new Request(`${ORIGIN}/`, asking(asked));
      const expected = ERROR_PAGES[language];
      for (const [response, status, message] of [
        [await request("/nothing-here", asking(asked)), 404, expected.missingPage],
        [await request("/s/AAAAAAAA", asking(asked)), 404, expected.missingBop],
        [await storelessRouter().fetch(failing, env, createExecutionContext()), 500, expected.failed],
      ] as const) {
        expect(response.status).toBe(status);
        expect(response.headers.get("Vary")).toBe("Accept, Accept-Language");
        const page = await pageOf(response);
        expect(the(page, "html").getAttribute("lang")).toBe(language);
        expect([says(page, "h1"), says(page, "main > p")]).toEqual(message);
      }
    },
  );
});

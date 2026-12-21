import { describe, expect, it } from "vitest";
import { ARTWORK_SOURCES } from "@boppin/catalog";
import { html } from "../src/components/html";
import { messagePage, pageResponse, type PageOptions } from "../src/components/layout";
import { MEASURES } from "../src/rules/look";
import { WORDMARK_VIEW_BOX } from "../src/components/wordmark";
import { links, meta, pageOf, says, the } from "./page";
import { askedInMarkdown, ORIGIN } from "./requests";

const OPTIONS: PageOptions = {
  language: "en",
  title: "A page",
  description: "What it is",
  bodyClass: "plain",
  body: html`<main>Hi</main>`,
  script: "void 0;",
  markdown: () => "Hi",
};

async function nonces(
  response: Response,
): Promise<{ style: string; script: string; styleTag: string; scriptTag: string }> {
  const policy = response.headers.get("Content-Security-Policy") ?? "";
  const page = await pageOf(response);
  return {
    style: /style-src 'nonce-([^']+)'/u.exec(policy)?.[1] ?? "",
    script: /script-src 'nonce-([^']+)'/u.exec(policy)?.[1] ?? "",
    styleTag: the(page, "style").getAttribute("nonce") ?? "",
    scriptTag: page.querySelector("script")?.getAttribute("nonce") ?? "",
  };
}

describe("pageResponse's nonce and policy", () => {
  it("allows exactly the nonce the page's inline style and script carry", async () => {
    const found = await nonces(pageResponse(OPTIONS));
    expect(found.style).not.toBe("");
    expect(found).toEqual({ style: found.style, script: found.style, styleTag: found.style, scriptTag: found.style });
  });

  it("makes a new nonce for every response", async () => {
    const first = await nonces(pageResponse(OPTIONS));
    const second = await nonces(pageResponse(OPTIONS));
    expect(second.style).not.toBe(first.style);
  });

  it("sends the policy that allows only what a page loads", async () => {
    const response = pageResponse(OPTIONS);
    const { style: nonce } = await nonces(response.clone());
    expect(response.headers.get("Content-Security-Policy")).toBe(
      [
        "default-src 'none'",
        `style-src 'nonce-${nonce}'`,
        `script-src 'nonce-${nonce}'`,
        ["img-src", "'self'", "data:", ...ARTWORK_SOURCES].join(" "),
        "connect-src 'self'",
        "form-action 'self'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
      ].join("; "),
    );
  });
});

describe("pageResponse", () => {
  it("loads no font file: pages use the device's own font", async () => {
    const page = await pageOf(pageResponse(OPTIONS));
    expect(the(page, "style").rawText).not.toContain("@font-face");
    expect(page.querySelectorAll('[as="font"]')).toEqual([]);
  });

  it("sends HTML that no shared cache keeps, and the status asked for", () => {
    const response = pageResponse(OPTIONS, 404);
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(pageResponse(OPTIONS).status).toBe(200);
  });

  it("opens with the doctype, which keeps browsers out of quirks mode", async () => {
    expect(await pageResponse(OPTIONS).text()).toMatch(/^<!doctype html>/iu);
  });

  it("opts a page into view transitions only without Reduce Motion, with its head script under the page's nonce, and a page that doesn't ask has none", async () => {
    const page = await pageOf(pageResponse({ ...OPTIONS, viewTransition: { script: "void 1;", awaits: "sleeve" } }));
    const style = the(page, "head style");
    const headScript = the(page, "head script");
    expect({
      optIn: style.rawText.match(/@view-transition\{[^}]*\}/gu),
      onlyWithoutReduceMotion: style.rawText.includes(
        "@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}",
      ),
      headScript: headScript.rawText,
      underThePagesNonce: headScript.getAttribute("nonce") === style.getAttribute("nonce"),
      firstFrameWaitsFor: the(page, 'head link[rel="expect"]').attributes,
      plainPage: (await pageResponse(OPTIONS).text()).includes("@view-transition"),
    }).toEqual({
      optIn: ["@view-transition{navigation:auto}"],
      onlyWithoutReduceMotion: true,
      headScript: "void 1;",
      underThePagesNonce: true,
      firstFrameWaitsFor: { rel: "expect", href: "#sleeve", blocking: "render" },
      plainPage: false,
    });
  });
});

it("gives the wordmark the room its drawing takes, 1000 units to the em", () => {
  const [, , width, height] = WORDMARK_VIEW_BOX.split(" ").map(Number);
  expect([MEASURES.wordmarkEms * 1000, MEASURES.wordmarkHeightEms * 1000]).toEqual([width, height]);
});

const missing = (language: "en" | "de") =>
  messagePage(
    language,
    (read) => ({ title: read === "de" ? "Nichts da" : "Nothing here", text: "That <page> doesn't exist." }),
    404,
  );

const MESSAGE_PAGE_LANGUAGES = [
  [
    "de",
    {
      title: "Nichts da · boppin",
      description:
        "Füg einen Songlink ein oder such nach einem Song, und du bekommst einen kurzen Link, der sich in jeder Musik-App öffnet.",
      home: "boppin, Startseite",
      leadsOn: [["Songlink umwandeln", "/"]],
      footer: [["Datenschutzerklärung und Nutzungsbedingungen", "/privacy"]],
    },
  ],
  [
    "en",
    {
      title: "Nothing here · boppin",
      description: "Paste a song link or search for a song, get one short link that opens in every music app.",
      home: "boppin, home",
      leadsOn: [["Convert a song link", "/"]],
      footer: [["Privacy policy and terms", "/privacy"]],
    },
  ],
] as const;

describe("messagePage", () => {
  it("is a page response with the message, kept out of search results", async () => {
    const response = missing("en");
    expect(response.status).toBe(404);
    const found = await nonces(response.clone());
    expect(found.styleTag).toBe(found.style);
    const page = await pageOf(response);
    expect(says(page, "title")).toBe("Nothing here · boppin");
    expect(says(page, "h1")).toBe("Nothing here");
    expect(says(page, "main > p")).toBe("That <page> doesn't exist.");
    expect(meta(page, "robots")).toBe("noindex");
  });

  it.each(MESSAGE_PAGE_LANGUAGES)(
    "says everything around the message in %s, and leads on to the landing page",
    async (language, expected) => {
      const page = await pageOf(missing(language));
      expect(the(page, "html").getAttribute("lang")).toBe(language);
      expect({
        title: says(page, "title"),
        description: meta(page, "description"),
        home: the(page, "a.wordmark").getAttribute("aria-label"),
        leadsOn: links(the(page, "main")).filter(([said]) => said !== ""),
        footer: links(the(page, "footer.foot")),
      }).toEqual(expected);
      expect(the(page, "main a.btn.primary").getAttribute("href")).toBe("/");
    },
  );

  it("keeps its markdown English for a German reader", async () => {
    const markdown = await askedInMarkdown(missing("de"));
    expect(markdown).toContain(
      'description: "Paste a song link or search for a song, get one short link that opens in every music app."',
    );
    expect(markdown).toContain(`# Nothing here\n\nThat \\<page\\> doesn't exist.\n\n[Convert a song link](${ORIGIN}/)`);
  });
});

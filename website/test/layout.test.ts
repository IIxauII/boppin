import { describe, expect, it } from "vitest";
import { ARTWORK_SOURCES } from "@boppin/catalog";
import { html } from "../src/html";
import { messagePage, pageResponse, type PageOptions } from "../src/layout";
import { MEASURES } from "../src/look";
import { WORDMARK_VIEW_BOX } from "../src/wordmark";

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
  const page = await response.text();
  return {
    style: /style-src 'nonce-([^']+)'/u.exec(policy)?.[1] ?? "",
    script: /script-src 'nonce-([^']+)'/u.exec(policy)?.[1] ?? "",
    styleTag: /<style nonce="([^"]+)">/u.exec(page)?.[1] ?? "",
    scriptTag: /<script nonce="([^"]+)">/u.exec(page)?.[1] ?? "",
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
    const page = await pageResponse(OPTIONS).text();
    expect(page).not.toContain("@font-face");
    expect(page).not.toContain('as="font"');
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

  it("opts a page into view transitions only without Reduce Motion, with its head script under the page's nonce, and a page that doesn't ask has none", async () => {
    const page = await pageResponse({ ...OPTIONS, viewTransition: { script: "void 1;", awaits: "sleeve" } }).text();
    const nonce = /<style nonce="([^"]+)">/u.exec(page)?.[1];
    const head = page.slice(0, page.indexOf("</head>"));
    expect({
      optIn: page.match(/@view-transition\{[^}]*\}/gu),
      onlyWithoutReduceMotion: head.includes(
        "@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}",
      ),
      headScript: head.includes(`<script nonce="${nonce}">void 1;</script>`),
      firstFrameWaitsFor: head.includes('<link rel="expect" href="#sleeve" blocking="render">'),
      plainPage: (await pageResponse(OPTIONS).text()).includes("@view-transition"),
    }).toEqual({
      optIn: ["@view-transition{navigation:auto}"],
      onlyWithoutReduceMotion: true,
      headScript: true,
      firstFrameWaitsFor: true,
      plainPage: false,
    });
  });
});

it("gives the wordmark the room its drawing takes, 1000 units to the em", () => {
  const [, , width, height] = WORDMARK_VIEW_BOX.split(" ").map(Number);
  expect([MEASURES.wordmarkEms * 1000, MEASURES.wordmarkHeightEms * 1000]).toEqual([width, height]);
});

describe("messagePage", () => {
  it("is a page response with the message, kept out of search results", async () => {
    const response = messagePage("en", () => ({ title: "Nothing here", text: "That <page> doesn't exist." }), 404);
    expect(response.status).toBe(404);
    const found = await nonces(response.clone());
    expect(found.styleTag).toBe(found.style);
    const page = await response.text();
    expect(page).toContain("<h1>Nothing here</h1>");
    expect(page).toContain("<p>That &lt;page&gt; doesn&#39;t exist.</p>");
    expect(page).toContain('<meta name="robots" content="noindex">');
  });
});

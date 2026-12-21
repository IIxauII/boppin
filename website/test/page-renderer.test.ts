import { describe, expect, it } from "vitest";
import { ARTWORK_SOURCES } from "@boppin/catalog";
import { raw } from "hono/html";
import type { PageOptions } from "../src/components/layout";
import { pageRenderer } from "../src/components/page-renderer";
import { MEASURES } from "../src/rules/look";
import { WORDMARK_VIEW_BOX } from "../src/components/wordmark";
import { pageOf, the } from "./page";
import { redirect, type WithoutPage } from "../src/rules/redirect";
import { answered, asked, ORIGIN } from "./requests";

const OPTIONS: PageOptions = {
  language: "en",
  title: "A page",
  description: "What it is",
  bodyClass: "plain",
  body: raw("<main>Hi</main>"),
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

describe("an answered page's nonce and policy", () => {
  it("allows exactly the nonce the page's inline style and script carry", async () => {
    const found = await nonces(answered(OPTIONS));
    expect(found.style).not.toBe("");
    expect(found).toEqual({ style: found.style, script: found.style, styleTag: found.style, scriptTag: found.style });
  });

  it("makes a new nonce for every response", async () => {
    const first = await nonces(answered(OPTIONS));
    const second = await nonces(answered(OPTIONS));
    expect(second.style).not.toBe(first.style);
  });

  it("sends the policy that allows only what a page loads", async () => {
    const response = answered(OPTIONS);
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

describe("an answered page", () => {
  it("loads no font file: pages use the device's own font", async () => {
    const page = await pageOf(answered(OPTIONS));
    expect(the(page, "style").rawText).not.toContain("@font-face");
    expect(page.querySelectorAll('[as="font"]')).toEqual([]);
  });

  it("sends HTML that no shared cache keeps, and the status asked for", () => {
    const response = answered({ ...OPTIONS, status: 404 });
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(answered(OPTIONS).status).toBe(200);
  });

  it("opens with the doctype, which keeps browsers out of quirks mode", async () => {
    expect(await answered(OPTIONS).text()).toMatch(/^<!doctype html>/iu);
  });

  it("opts a page into view transitions only without Reduce Motion, with its head script under the page's nonce, and a page that doesn't ask has none", async () => {
    const page = await pageOf(answered({ ...OPTIONS, viewTransition: { script: "void 1;", awaits: "sleeve" } }));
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
      plainPage: (await answered(OPTIONS).text()).includes("@view-transition"),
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

const BROWSER = "text/html,application/xhtml+xml,*/*;q=0.8";

describe("the format a page is answered in", () => {
  it("is Markdown for who prefers it, with the page's status, and HTML for a browser", async () => {
    const page = { ...OPTIONS, status: 404, markdown: (origin: string) => `Hi from ${origin}` };
    const markdown = answered(page, "text/markdown");
    expect([markdown.status, markdown.headers.get("Content-Type")]).toEqual([404, "text/markdown; charset=utf-8"]);
    expect(await markdown.text()).toBe(`---\ntitle: "A page"\ndescription: "What it is"\n---\n\nHi from ${ORIGIN}\n`);
    const html = answered(page, BROWSER);
    expect([html.status, html.headers.get("Content-Type")]).toEqual([404, "text/html; charset=utf-8"]);
  });

  it("is HTML when the Markdown fails, which is told", () => {
    const failure = new Error("no Markdown");
    const told: unknown[] = [];
    const render = pageRenderer({
      accept: "text/markdown",
      origin: ORIGIN,
      markdownFailed: (error) => {
        told.push(error);
      },
    });
    const response = render({
      ...OPTIONS,
      markdown: () => {
        throw failure;
      },
    });
    expect([response.status, response.headers.get("Content-Type"), told]).toEqual([
      200,
      "text/html; charset=utf-8",
      [failure],
    ]);
  });
});

const sent = (answer: WithoutPage) => {
  const { status, headers } = pageRenderer(asked("text/markdown"))(answer);
  return { status, headers: Object.fromEntries(headers) };
};

describe("an answer without a page", () => {
  it("sends the reader on, with a cookie to set, kept by no cache", () => {
    expect(sent(redirect("/settings", "a=b"))).toEqual({
      status: 302,
      headers: { location: "/settings", "set-cookie": "a=b", "cache-control": "private, no-store" },
    });
  });

  it("lets every cache keep a redirect that is the same for every reader", () => {
    expect(sent({ status: 301, redirect: "/s/Ab3dE9xZ", publicFor: 60 })).toEqual({
      status: 301,
      headers: { location: "/s/Ab3dE9xZ", "cache-control": "public, max-age=60" },
    });
  });

  it("only sets a cookie when there is nowhere to go", () => {
    expect(sent({ status: 204, cookie: "a=b" })).toEqual({
      status: 204,
      headers: { "set-cookie": "a=b", "cache-control": "private, no-store" },
    });
  });
});

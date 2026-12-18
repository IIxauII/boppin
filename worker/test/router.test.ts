import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { LinksAnswer } from "@boppin/bop";
import { resetBops, storedTables } from "./bops";
import { appleHeld, bodyData, recordedFetcher, testRouter } from "./helpers";
import { linesDrained } from "./lines";
import { expectSavedAnswer } from "./saved-answers";
import { SPOTIFY_LINK } from "./song-links";
import { ORIGIN, setup, paste } from "./router-requests";

beforeEach(resetBops);

describe("www", () => {
  it("redirects every www address to the bare domain, keeping path and query", async () => {
    const router = testRouter(recordedFetcher({}).fetch);
    const visit = (url: string, init?: RequestInit) =>
      router.fetch(new Request(url, init), env, createExecutionContext());

    const page = await visit("https://www.boppin.test/s/Ab3dE9xZ?show=1");
    expect(page.status).toBe(308);
    expect(page.headers.get("Location")).toBe("https://boppin.test/s/Ab3dE9xZ?show=1");
    expect((await visit("https://www.boppin.test/")).headers.get("Location")).toBe("https://boppin.test/");

    const post = await visit("https://www.boppin.test/api/paste", {
      method: "POST",
      body: "url=x",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
    expect(post.status).toBe(308);
    expect(post.headers.get("Location")).toBe("https://boppin.test/api/paste");
  });
});

describe("GET /robots.txt and /sitemap.xml", () => {
  it("lets search engines in, keeps them off /api/, says AI may use the pages, and points them at the sitemap on this host", async () => {
    const { request } = setup();
    const response = await request("/robots.txt");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await response.text()).toBe(
      `User-agent: *\nAllow: /\nDisallow: /api/\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\n\nSitemap: ${ORIGIN}/sitemap.xml\n`,
    );
  });

  it("lists the indexed pages, and no bop page, as a Sitemaps protocol urlset", async () => {
    const { request } = setup();
    const response = await request("/sitemap.xml");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await response.text()).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        `  <url><loc>${ORIGIN}/</loc></url>\n` +
        `  <url><loc>${ORIGIN}/privacy</loc></url>\n` +
        `  <url><loc>${ORIGIN}/support</loc></url>\n` +
        "</urlset>\n",
    );
    expect((await request("/sitemap.xml", { method: "HEAD" })).status).toBe(200);
  });
});

const FORM = { "Content-Type": "application/x-www-form-urlencoded" };

// The pages call these; the unversioned addresses, tested in the other router-*.test.ts files, keep answering for pages loaded before a deploy.
describe("the browser's posts at their versioned addresses", () => {
  it("POST /api/v1/paste answers a form post with a 303 to the bop page, and the script's post with JSON saying where to go", async () => {
    const { request, settled } = setup();
    const body = new URLSearchParams({ url: SPOTIFY_LINK }).toString();

    const form = await request("/api/v1/paste", { method: "POST", headers: FORM, body });
    expect(form.status).toBe(303);
    expect(form.headers.get("Location")).toMatch(/^\/s\/[0-9A-Za-z]{8}\?made=1$/u);
    expect(form.headers.get("Cache-Control")).toBe("private, no-store");

    const script = await request("/api/v1/paste", {
      method: "POST",
      headers: { ...FORM, Accept: "application/json" },
      body,
    });
    expect(script.status).toBe(200);
    expect(await script.json()).toEqual({ to: form.headers.get("Location") });
    expect(script.headers.get("X-Boppin-Cache")).toBe("HIT");
    await settled();
  });

  it("POST /api/v1/suggestion-rows marks a link as a paste, asking no music app, and other methods get 405", async () => {
    const fake = recordedFetcher({});
    const { request } = setup(fake.fetch);
    const response = await request("/api/v1/suggestion-rows", {
      method: "POST",
      headers: FORM,
      body: new URLSearchParams({ q: SPOTIFY_LINK }).toString(),
    });
    expect(response.status).toBe(200);
    expect(response.headers.has("X-Boppin-Paste")).toBe(true);
    expect(await response.text()).toBe("");
    expect(fake.calls).toEqual([]);

    expect((await request("/api/v1/suggestion-rows")).status).toBe(405);
  });
});

describe("a paste POST /api/v1/paste refuses", () => {
  // The page's script draws Try again under the message only where trying again can help.
  it("POST /api/v1/paste answers a refused paste with its message and whether trying again can help, and other methods with 405", async () => {
    const { request } = setup();
    const refused = await request("/api/v1/paste", {
      method: "POST",
      headers: { ...FORM, Accept: "application/json" },
      body: new URLSearchParams({ url: "https://example.com/song" }).toString(),
    });
    await expectSavedAnswer("../libs/paste/answers/saved/v1/paste/unknown-site.json", {
      request: "POST /api/v1/paste",
      response: refused,
    });

    const got = await request("/api/v1/paste");
    expect(got.status).toBe(405);
    expect(got.headers.get("Allow")).toBe("POST");
  });

  it("POST /api/v1/paste answers a paste whose music app doesn't answer with its message, and that trying again can help", async () => {
    const { request } = setup(() => Promise.resolve(new Response("down", { status: 500 })));
    const response = await request("/api/v1/paste", {
      method: "POST",
      headers: { ...FORM, Accept: "application/json" },
      body: new URLSearchParams({ url: SPOTIFY_LINK }).toString(),
    });
    await expectSavedAnswer("../libs/paste/answers/saved/v1/paste/music-app-not-answering.json", {
      request: "POST /api/v1/paste",
      response,
    });
  });
});

describe("the bop page's endpoints at their versioned addresses", () => {
  it("GET /api/v1/bop-pages/<id>/links gives the bop's real links as JSON, and a missing bop none with 404", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const response = await request(`/api/v1/bop-pages/${id}/links`);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const { links } = await response.json<LinksAnswer>();
    expect(links.map((link) => link.musicApp).toSorted()).toEqual(["apple", "deezer", "spotify"]);

    const missing = await request("/api/v1/bop-pages/AAAAAAAA/links");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ links: [] });
  });

  it("GET /api/v1/bop-pages/<id>/live opens the bop page's socket for a bop that exists, and 404s any other ID", async () => {
    const { request, settled } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    const upgrade = { headers: { Upgrade: "websocket" } };
    const response = await request(`/api/v1/bop-pages/${id}/live`, upgrade);
    expect(response.status).toBe(101);
    response.webSocket?.accept();
    response.webSocket?.close();
    expect((await request("/api/v1/bop-pages/AAAAAAAA/live", upgrade)).status).toBe(404);
    expect((await request("/api/v1/bop-pages/nope/live", upgrade)).status).toBe(404);
    expect(await storedTables("AAAAAAAA")).toEqual([]);
  });

  it("the bop page listens at the addresses its data names, and gets the paste's look's links there", async () => {
    const apple = appleHeld();
    const { request, settled } = setup(apple.fetch);
    const id = await paste(request, SPOTIFY_LINK);
    const data = bodyData(await (await request(`/s/${id}`)).text());

    const live = await request(data.live!, { headers: { Upgrade: "websocket" } });
    expect(live.status).toBe(101);
    live.webSocket?.accept();
    live.webSocket?.close();

    apple.release();
    await settled();
    await linesDrained();
    const { links } = await (await request(data.links!)).json<LinksAnswer>();
    expect(links.map((link) => link.musicApp)).toContain("apple");
  });
});

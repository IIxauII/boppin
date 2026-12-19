import { beforeEach, describe, expect, it } from "vitest";
import { pageOf, says } from "@boppin/website/test/page";
import { resetBops, testStart } from "./bops";
import { HEALTHY, recordedFetcher, trackedBody } from "./helpers";
import { linesDrained } from "./lines";
import { seeded, setup, paste } from "./router-setup";
import { SPOTIFY_LINK } from "./song-links";

beforeEach(resetBops);

const NO_SUCH_ENDPOINT = {
  refusal: { code: "noSuchEndpoint", values: {}, canRetry: false, pasteInstead: null },
};

describe("a HEAD of a bop's two reads, as a link checker sends", () => {
  it("is refused and starts no Re-check of a due bop, which a GET then does", async () => {
    let clock = testStart();
    const fake = recordedFetcher({
      ...HEALTHY,
      "https://itunes.apple.com/search": { body: JSON.stringify({ resultCount: 0, results: [] }) },
    });
    const { request, settled } = setup(fake.fetch, { now: () => clock });
    const id = await paste(request, SPOTIFY_LINK);
    await settled();
    await linesDrained();
    clock += 25 * 60 * 60 * 1000;
    const asked = fake.calls.length;

    for (const path of [`/api/v1/bops/${id}`, `/api/v1/bops/${id}/live`]) {
      const response = await request(path, { method: "HEAD", headers: { Upgrade: "websocket" } });
      expect(response.status, path).toBe(405);
      expect(response.headers.get("Allow"), path).toBe("GET");
    }
    await settled();
    await linesDrained();
    expect(fake.calls).toHaveLength(asked);

    expect((await request(`/api/v1/bops/${id}`)).status).toBe(200);
    await settled();
    await linesDrained();
    expect(fake.calls.length).toBeGreaterThan(asked);
  });
});

describe("a method an address doesn't take", () => {
  it.each([
    ["GET, HEAD", ["POST", "PUT", "DELETE", "OPTIONS"], ["/", "/settings", "/privacy", "/support", "/change"]],
    ["GET, HEAD", ["POST", "DELETE"], ["/s/AAAAAAAA", "/s/AAAAAAAA/links", "/s/AAAAAAAA/live", "/robots.txt"]],
    [
      "GET, HEAD",
      ["POST", "DELETE"],
      ["/sitemap.xml", "/nothing-here", "/api/v1/bop-pages/AAAAAAAA/links", "/api/v1/bop-pages/AAAAAAAA/live"],
    ],
    ["GET, HEAD", ["POST", "DELETE", "OPTIONS"], ["/api/v1/music-apps"]],
    ["POST", ["GET", "HEAD", "PUT", "OPTIONS"], ["/api/v1/paste", "/api/paste"]],
    ["POST", ["GET", "HEAD", "PUT", "OPTIONS"], ["/api/v1/suggestion-rows", "/api/suggest"]],
    ["POST", ["GET", "HEAD", "PUT", "OPTIONS"], ["/api/v1/bops", "/api/v1/suggestions"]],
    ["GET", ["HEAD", "POST", "DELETE", "OPTIONS"], ["/api/v1/bops/AAAAAAAA", "/api/v1/bops/AAAAAAAA/live"]],
  ] as const)("gets 405 and Allow: %s, for %j at %j", async (allow, methods, paths) => {
    const { request } = setup();
    for (const path of paths)
      for (const method of methods) {
        const response = await request(path, { method });
        expect([response.status, response.headers.get("Allow")], `${method} ${path}`).toEqual([405, allow]);
      }
  });
});

describe("a slash at the end of an address", () => {
  it("changes nothing on a bop page: the same page, links and 404 as without it", async () => {
    const { id, request } = await seeded();
    const slashed = await request(`/s/${id}/`);
    expect(slashed.status).toBe(200);
    expect(says(await pageOf(slashed), "h1")).toBe("Never Gonna Give You Up");
    expect((await request(`/s/${id}/`, { method: "HEAD" })).status).toBe(200);
    const opened = await request(`/s/${id}/`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(opened.status).toBe(302);
    expect(await (await request(`/s/${id}/links/`)).json()).toEqual(await (await request(`/s/${id}/links`)).json());

    const missing = await request("/s/AAAAAAAA/");
    expect(missing.status).toBe(404);
    expect(says(await pageOf(missing), "h1")).toBe("This link doesn't exist");
  });

  it.each([
    ["GET", "/api/v1/music-apps/"],
    ["GET", "/api/v1/bops/AAAAAAAA/"],
    ["GET", "/api/v1/bops/AAAAAAAA/live/"],
    ["GET", "/api/v1/bop-pages/AAAAAAAA/links/"],
    ["GET", "/api/v1/bop-pages/AAAAAAAA/live/"],
    ["POST", "/api/v1/bops/"],
    ["POST", "/api/v1/suggestions/"],
    ["POST", "/api/v1/paste/"],
    ["POST", "/api/paste/"],
    ["POST", "/api/v1/suggestion-rows/"],
    ["POST", "/api/suggest/"],
  ] as const)("makes an endpoint's address one no endpoint answers: %s %s", async (method, path) => {
    const { request } = setup();
    const response = await request(path, { method });
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(await response.json()).toEqual(NO_SUCH_ENDPOINT);
  });
});

const FORM = "application/x-www-form-urlencoded";
const JSON_TEXT = "application/json";

describe("a body over its cap", () => {
  it.each([
    ["/api/v1/paste", FORM, 18],
    ["/api/paste", FORM, 18],
    ["/api/v1/suggestion-rows", FORM, 18],
    ["/api/suggest", FORM, 18],
    ["/api/v1/bops", JSON_TEXT, 8],
    ["/api/v1/suggestions", JSON_TEXT, 8],
  ] as const)(
    "is read by %s, sent as %s, until it passes the cap of %i kB, and no further",
    async (path, type, cap) => {
      const { request } = setup();
      const body = trackedBody(Array.from({ length: 64 }, () => "a".repeat(1024)));
      const init = { method: "POST", headers: { "Content-Type": type }, body: body.stream, duplex: "half" };
      const response = await request(path, init);
      expect(response.status).toBe(400);
      expect(body.cancelled()).toBe(true);
      expect(body.pulls()).toBe(cap + 1);
    },
  );
});

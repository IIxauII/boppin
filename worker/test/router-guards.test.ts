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
    ["GET, HEAD", ["POST", "PUT", "DELETE", "OPTIONS"], ["/", "/settings", "/privacy", "/support"]],
    ["GET", ["HEAD", "POST", "PUT", "DELETE", "OPTIONS"], ["/change"]],
    ["GET, HEAD", ["POST", "DELETE"], ["/s/AAAAAAAA"]],
    ["GET, HEAD", ["POST", "DELETE"], ["/nothing-here"]],
    ["GET, HEAD", ["POST", "DELETE", "OPTIONS"], ["/api/v1/music-apps"]],
    ["POST", ["GET", "HEAD", "PUT", "OPTIONS"], ["/api/v1/bops", "/api/v1/suggestions"]],
    ["GET", ["HEAD", "POST", "DELETE", "OPTIONS"], ["/api/v1/bops/AAAAAAAA", "/api/v1/bops/AAAAAAAA/live"]],
  ] as const)("gets 405 and Allow: %s, for %j at %j", async (allow, methods, paths) => {
    const { request } = setup();
    for (const path of paths)
      for (const method of methods) {
        const response = await request(path, { method });
        expect([response.status, response.headers.get("Allow")], `${method} ${path}`).toEqual([405, allow]);
        expect(response.headers.get("X-Content-Type-Options"), `${method} ${path}`).toBe("nosniff");
      }
  });
});

describe("a slash at the end of an address", () => {
  it("changes nothing on a bop page: the same page and 404 as without it", async () => {
    const { id, request } = await seeded();
    const slashed = await request(`/s/${id}/`);
    expect(slashed.status).toBe(200);
    expect(says(await pageOf(slashed), "h1")).toBe("Never Gonna Give You Up");
    expect((await request(`/s/${id}/`, { method: "HEAD" })).status).toBe(200);
    const opened = await request(`/s/${id}/`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(opened.status).toBe(302);

    const missing = await request("/s/AAAAAAAA/");
    expect(missing.status).toBe(404);
    expect(says(await pageOf(missing), "h1")).toBe("This link doesn't exist");
  });

  it.each([
    ["GET", "/api/v1/music-apps/"],
    ["GET", "/api/v1/bops/AAAAAAAA/"],
    ["GET", "/api/v1/bops/AAAAAAAA/live/"],
    ["POST", "/api/v1/bops/"],
    ["POST", "/api/v1/suggestions/"],
  ] as const)("makes an endpoint's address one no endpoint answers: %s %s", async (method, path) => {
    const { request } = setup();
    const response = await request(path, { method });
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/u);
    expect(await response.json()).toEqual(NO_SUCH_ENDPOINT);
  });
});

describe("a body over its cap", () => {
  it.each([
    ["/api/v1/bops", 16],
    ["/api/v1/suggestions", 16],
  ] as const)("is read by %s until it passes the cap of %i kB, and no further", async (path, cap) => {
    const { request } = setup();
    const body = trackedBody(Array.from({ length: 64 }, () => "a".repeat(1024)));
    const init = { method: "POST", headers: { "Content-Type": "application/json" }, body: body.stream, duplex: "half" };
    const response = await request(path, init);
    expect(response.status).toBe(400);
    expect(body.cancelled()).toBe(true);
    expect(body.pulls()).toBe(cap + 1);
  });
});

describe("a POST without a JSON Content-Type", () => {
  it.each(["/api/v1/bops", "/api/v1/suggestions"] as const)(
    "refuses non-JSON media types at %s with 415 and accepts application/json with parameters",
    async (path) => {
      const { request } = setup();
      const badHeaders: readonly Readonly<Record<string, string>>[] = [
        { "Content-Type": "text/plain" },
        { "Content-Type": "application/x-www-form-urlencoded" },
        {},
      ];
      for (const headers of badHeaders) {
        const response = await request(path, { method: "POST", headers, body: '{"text":""}' });
        expect(response.status, JSON.stringify(headers)).toBe(415);
        expect(response.headers.get("Cache-Control")).toBe("private, no-store");
        expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      }

      for (const contentType of ["application/json; charset=utf-8", "APPLICATION/JSON; charset=UTF-8"]) {
        const response = await request(path, {
          method: "POST",
          headers: { "Content-Type": contentType },
          body: '{"text":""}',
        });
        expect(response.status, contentType).toBe(400);
      }
    },
  );
});

describe("an address that is read as it is written", () => {
  it("opens no page and no bop by a letter's percent-encoding", async () => {
    const { id, request } = await seeded();
    const encoded = `%${id.codePointAt(0)!.toString(16)}${id.slice(1)}`;
    for (const written of [encoded, "%zz"]) {
      const page = await request(`/s/${written}`);
      expect(page.status, written).toBe(404);
      expect(says(await pageOf(page), "h1"), written).toBe("This link doesn't exist");
      const read = await request(`/api/v1/bops/${written}`);
      expect(read.status, written).toBe(404);
      expect(await read.json(), written).toMatchObject({ refusal: { code: "noSuchBop" } });
    }
    expect((await request("/privac%79")).status).toBe(404);
  });

  it("is a page's and no endpoint's at /api, without the slash", async () => {
    const { request } = setup();
    const response = await request("/api");
    expect(response.status).toBe(404);
    expect(says(await pageOf(response), "h1")).toBe("404");
  });
});

describe("a HEAD of a page asked for as Markdown", () => {
  it("has the headers its GET has", async () => {
    const { id, request } = await seeded();
    for (const path of ["/", "/settings", "/privacy", `/s/${id}`, "/nothing-here"]) {
      const headers = { Accept: "text/markdown" };
      const head = await request(path, { method: "HEAD", headers });
      const get = await request(path, { headers });
      expect(head.headers.get("Content-Type"), path).toBe("text/markdown; charset=utf-8");
      expect([head.status, [...head.headers]], path).toEqual([get.status, [...get.headers]]);
    }
  });
});

describe("an address boppin.de's pages called before they called the boppin apps' endpoints", () => {
  it.each(["/api/paste", "/api/v1/paste", "/api/suggest", "/api/v1/suggestion-rows", "/api/resolve"])(
    "takes no post as any unknown one, and asks no music app: %s",
    async (path) => {
      const fake = recordedFetcher(HEALTHY);
      const { request } = setup(fake.fetch);
      const response = await request(path, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ url: SPOTIFY_LINK, q: "blinding lights" }).toString(),
      });
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(NO_SUCH_ENDPOINT);
      expect(fake.calls).toEqual([]);
    },
  );

  it("gives no links and opens no socket, for a bop that exists too", async () => {
    const { id, request } = await seeded();
    for (const name of ["live", "links"]) {
      const underApi = await request(`/api/v1/bop-pages/${id}/${name}`, { headers: { Upgrade: "websocket" } });
      expect(underApi.status, name).toBe(404);
      expect(await underApi.json(), name).toEqual(NO_SUCH_ENDPOINT);
      const underPage = await request(`/s/${id}/${name}`, { headers: { Upgrade: "websocket" } });
      expect(underPage.status, name).toBe(404);
      expect(says(await pageOf(underPage), "h1"), name).toBe("404");
    }
  });
});

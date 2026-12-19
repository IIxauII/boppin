import { describe, expect, it } from "vitest";
import tokenJson from "../../fixtures/tidal-token.json?raw";
import tracksJson from "../../fixtures/tidal-tracks-isrc.json?raw";
import tracksNoneJson from "../../fixtures/tidal-tracks-none.json?raw";
import { BROKEN_CACHE } from "../../helpers";
import {
  TOKEN_URL,
  TRACKS_URL,
  SONG,
  tidalLookups,
  START,
  tokens,
  bearers,
  tokenCalls,
  inTurn,
  THROTTLED,
} from "./tidal";

const HOUR = 60 * 60 * 1000;

describe("the Tidal finder", () => {
  it("takes the most popular of the ISRC's tracks, by its sharing link, with a client-credentials token", async () => {
    const { sent, find } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { body: tracksJson } });
    expect(await find()).toEqual({
      links: [{ musicApp: "tidal", trackId: "1781883", url: "https://tidal.com/browse/track/1781883", match: "isrc" }],
      details: {},
      failed: false,
      calls: 2,
    });
    const [token, tracks] = sent;
    expect(token).toMatchObject({ url: TOKEN_URL, method: "POST", body: "grant_type=client_credentials" });
    expect(token!.headers.get("Authorization")).toBe(`Basic ${btoa("client-id:client-secret")}`);
    expect(tracks!.url).toBe("https://openapi.tidal.com/v2/tracks?filter[isrc]=GBARL0600786&countryCode=DE");
    expect(tracks!.headers.get("Authorization")).toBe("Bearer REMOVED-TOKEN-1");
    expect(tracks!.headers.get("Accept")).toBe("application/vnd.api+json");
  });

  it("finds nothing, without failing, when TIDAL has no track with the ISRC", async () => {
    const { find } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { body: tracksNoneJson } });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 2 });
  });

  it("isn't asked without an ISRC: it finds by nothing else", async () => {
    const { sent, find } = tidalLookups({});
    expect(await find({ ...SONG, isrc: null })).toEqual({ links: [], details: {}, failed: false, calls: 0 });
    expect(sent).toEqual([]);
  });

  it("fails when TIDAL fails, so the look is repeated soon", async () => {
    const { find } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { status: 503 } });
    expect(await find()).toMatchObject({ links: [], failed: true });
  });
});

describe("a key TIDAL rejects", () => {
  it("finds nothing, without failing, when TIDAL refuses the client's secrets", async () => {
    const { logged, find } = tidalLookups({ [TOKEN_URL]: { status: 401 } });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 1 });
    expect(logged).toContainEqual({ event: "key_rejected", finder: "tidal", status: 401 });
  });

  it("gets a fresh token when TIDAL stops taking the one it holds, and asks again", async () => {
    const { sent, find } = tidalLookups({
      [TOKEN_URL]: tokens("first", "second"),
      [TRACKS_URL]: inTurn({ body: tracksJson }, { status: 401 }, { body: tracksJson }),
    });
    await find();
    expect(await find()).toMatchObject({ links: [{ trackId: "1781883" }], failed: false, calls: 3 });
    expect(bearers(sent)).toEqual(["Bearer first", "Bearer first", "Bearer second"]);
  });

  it("doesn't ask again when a token fetched for this look is refused", async () => {
    const { logged, find } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { status: 401 } });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 2 });
    expect(logged).toContainEqual({ event: "key_rejected", finder: "tidal", status: 401 });
  });
});

describe("TIDAL's rate limit", () => {
  it("is waited out for as long as its Retry-After says, then asked again", async () => {
    const waited: number[] = [];
    const { find } = tidalLookups(
      { [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: inTurn(THROTTLED, { body: tracksJson }) },
      { sleep: (ms) => Promise.resolve(void waited.push(ms)) },
    );
    expect(await find()).toMatchObject({ links: [{ trackId: "1781883" }], failed: false, calls: 3 });
    expect(waited).toEqual([4000]);
  });

  it("finds nothing, without failing, when it refuses again: no re-check ten minutes later", async () => {
    const { logged, find } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: THROTTLED });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 3 });
    expect(logged).toContainEqual({ event: "finder_throttled", finder: "tidal", retryAfterSeconds: 4 });
  });

  it("isn't waited for when it asks for longer than a look can wait", async () => {
    const waited: number[] = [];
    const { find } = tidalLookups(
      { [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { status: 429, headers: { "Retry-After": "30" } } },
      { sleep: (ms) => Promise.resolve(void waited.push(ms)) },
    );
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 2 });
    expect(waited).toEqual([]);
  });

  it("applies to the token call too", async () => {
    const { find } = tidalLookups({
      [TOKEN_URL]: inTurn(THROTTLED, { body: tokenJson }),
      [TRACKS_URL]: { body: tracksJson },
    });
    expect(await find()).toMatchObject({ links: [{ trackId: "1781883" }], failed: false, calls: 3 });
  });
});

describe("the TIDAL token", () => {
  it("is fetched once for the looks of four hours, and again once it is about to run out", async () => {
    let clock = START;
    const { sent, find } = tidalLookups(
      { [TOKEN_URL]: tokens("first", "second"), [TRACKS_URL]: { body: tracksJson } },
      { now: () => clock },
    );
    expect(await find()).toMatchObject({ calls: 2, failed: false });
    clock += 3 * HOUR;
    expect(await find()).toMatchObject({ calls: 1, failed: false });
    clock += 1 * HOUR - 60_000;
    expect(await find()).toMatchObject({ calls: 2, failed: false });
    expect(bearers(sent)).toEqual(["Bearer first", "Bearer first", "Bearer second"]);
  });

  it("is taken from the data centre's cache by a fresh isolate, until it is about to run out", async () => {
    const cache = await caches.open(`tidal-${crypto.randomUUID()}`);
    let clock = START;
    const routes = { [TOKEN_URL]: tokens("first", "second"), [TRACKS_URL]: { body: tracksJson } };
    const first = tidalLookups(routes, { now: () => clock, sharedCache: () => cache });
    await first.find();
    const fresh = tidalLookups(routes, { now: () => clock, sharedCache: () => cache });
    expect(await fresh.find()).toMatchObject({ calls: 1, failed: false });
    expect(bearers(fresh.sent)).toEqual(["Bearer first"]);

    clock += 4 * HOUR;
    const later = tidalLookups(routes, { now: () => clock, sharedCache: () => cache });
    await later.find();
    expect(bearers(later.sent)).toEqual(["Bearer second"]);
  });

  it("is fetched as usual when the cache can't be read or written", async () => {
    const { sent, find } = tidalLookups(
      { [TOKEN_URL]: tokens("first"), [TRACKS_URL]: { body: tracksJson } },
      { sharedCache: () => BROKEN_CACHE },
    );
    expect(await find()).toMatchObject({ calls: 2, failed: false, links: [{ trackId: "1781883" }] });
    expect(await find()).toMatchObject({ calls: 1, failed: false });
    expect(tokenCalls(sent)).toBe(1);
  });
});

import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ISRC_SOURCES } from "../../src/isrc-sources";
import type { Log } from "../../src/lib/log";
import { localLookups } from "../../src/lookups";
import { appleAccess, itunesGate } from "../../src/music-apps/apple";
import { tidalAccess } from "../../src/music-apps/tidal";
import { FINDERS } from "../../src/real-links";
import { switchedOn } from "../../src/secrets";
import { SOURCE_MUSIC_APPS } from "../../src/source-music-apps";
import type { Fetcher, SharedCache, TrackMeta } from "../../src/types";
import tokenJson from "../fixtures/tidal-token.json?raw";
import tracksJson from "../fixtures/tidal-tracks-isrc.json?raw";
import tracksNoneJson from "../fixtures/tidal-tracks-none.json?raw";
import track from "../fixtures/tidal-track.json";
import trackJson from "../fixtures/tidal-track.json?raw";
import searchAdele from "../fixtures/tidal-search-adele.json";
import searchAdeleJson from "../fixtures/tidal-search-adele.json?raw";
import searchGotyeJson from "../fixtures/tidal-search-gotye.json?raw";
import { BROKEN_CACHE, recordedFetcher, tidalSearchKeeping, type Recorded, type Routes } from "../helpers";

const SECRETS = { TIDAL_CLIENT_ID: "client-id", TIDAL_CLIENT_SECRET: "client-secret" };
const TOKEN_URL = "https://auth.tidal.com/v1/oauth2/token";
const TRACKS_URL = "https://openapi.tidal.com/v2/tracks";
const SONG: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};

interface Sent {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Pick<Headers, "get">>;
  readonly body: string | null;
}

function setup(
  routes: Routes,
  options: {
    readonly now?: () => number;
    readonly sharedCache?: () => SharedCache | null;
    readonly sleep?: (ms: number) => Promise<void>;
  } = {},
) {
  const fake = recordedFetcher(routes);
  const sent: Sent[] = [];
  const fetcher: Fetcher = (url, init) => {
    sent.push({
      url,
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : null,
    });
    return fake.fetch(url, init);
  };
  const logged: Array<Record<string, unknown>> = [];
  const log: Log = (entry) => void logged.push(entry);
  const tidal = tidalAccess({
    sharedCache: options.sharedCache ?? (() => null),
    now: options.now ?? (() => START),
    sleep: options.sleep ?? (async () => {}),
  });
  const apple = appleAccess({ gate: itunesGate(() => null), now: () => 1, log });
  const lookups = localLookups({
    fetcher,
    log,
    apple,
    tidal,
    finders: switchedOn(SECRETS, FINDERS),
    isrcSources: ISRC_SOURCES,
    sourceMusicApps: switchedOn(SECRETS, SOURCE_MUSIC_APPS),
    lines: env.LINES,
    env: SECRETS,
  });
  const read = (id = "1781883") =>
    lookups.source({
      kind: "track",
      musicApp: "tidal",
      id,
      storefront: null,
      canonical: `https://tidal.com/track/${id}`,
    });
  const search = (details: TrackMeta) =>
    lookups.findIsrcs("tidal", {
      track: {
        kind: "track",
        musicApp: "spotify",
        id: "x",
        storefront: null,
        canonical: "https://open.spotify.com/track/x",
      },
      details,
      until: Date.now() + 3000,
    });
  return { sent, logged, find: (details: TrackMeta = SONG) => lookups.findLinks("tidal", details), read, search };
}

const START = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;

/** Each token call answers the next of these. */
function tokens(...values: readonly string[]): () => Recorded {
  let next = 0;
  return () => ({
    body: JSON.stringify({
      scope: "",
      token_type: "Bearer",
      access_token: values[next++] ?? "spent",
      expires_in: 14400,
    }),
  });
}

const bearers = (sent: readonly Sent[]) =>
  sent.filter((request) => request.url.startsWith(TRACKS_URL)).map((request) => request.headers.get("Authorization"));
const tokenCalls = (sent: readonly Sent[]) => sent.filter((request) => request.url === TOKEN_URL).length;

/** Each call answers the next of these, and the last one from then on. */
function inTurn(...answers: readonly Recorded[]): () => Recorded {
  let next = 0;
  return () => answers[Math.min(next++, answers.length - 1)]!;
}

const THROTTLED: Recorded = { status: 429, headers: { "Retry-After": "4" } };

describe("the Tidal finder", () => {
  it("takes the most popular of the ISRC's tracks, by its sharing link, with a client-credentials token", async () => {
    const { sent, find } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { body: tracksJson } });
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
    const { find } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { body: tracksNoneJson } });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 2 });
  });

  it("isn't asked without an ISRC: it finds by nothing else", async () => {
    const { sent, find } = setup({});
    expect(await find({ ...SONG, isrc: null })).toEqual({ links: [], details: {}, failed: false, calls: 0 });
    expect(sent).toEqual([]);
  });

  it("fails when TIDAL fails, so the look is repeated soon", async () => {
    const { find } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { status: 503 } });
    expect(await find()).toMatchObject({ links: [], failed: true });
  });
});

describe("a key TIDAL rejects", () => {
  it("finds nothing, without failing, when TIDAL refuses the client's secrets", async () => {
    const { logged, find } = setup({ [TOKEN_URL]: { status: 401 } });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 1 });
    expect(logged).toContainEqual({ event: "key_rejected", finder: "tidal", status: 401 });
  });

  it("gets a fresh token when TIDAL stops taking the one it holds, and asks again", async () => {
    const { sent, find } = setup({
      [TOKEN_URL]: tokens("first", "second"),
      [TRACKS_URL]: inTurn({ body: tracksJson }, { status: 401 }, { body: tracksJson }),
    });
    await find();
    expect(await find()).toMatchObject({ links: [{ trackId: "1781883" }], failed: false, calls: 3 });
    expect(bearers(sent)).toEqual(["Bearer first", "Bearer first", "Bearer second"]);
  });

  it("doesn't ask again when a token fetched for this look is refused", async () => {
    const { logged, find } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { status: 401 } });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 2 });
    expect(logged).toContainEqual({ event: "key_rejected", finder: "tidal", status: 401 });
  });
});

describe("TIDAL's rate limit", () => {
  it("is waited out for as long as its Retry-After says, then asked again", async () => {
    const waited: number[] = [];
    const { find } = setup(
      { [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: inTurn(THROTTLED, { body: tracksJson }) },
      { sleep: (ms) => Promise.resolve(void waited.push(ms)) },
    );
    expect(await find()).toMatchObject({ links: [{ trackId: "1781883" }], failed: false, calls: 3 });
    expect(waited).toEqual([4000]);
  });

  it("finds nothing, without failing, when it refuses again: no re-check ten minutes later", async () => {
    const { logged, find } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: THROTTLED });
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 3 });
    expect(logged).toContainEqual({ event: "finder_throttled", finder: "tidal", retryAfterSeconds: 4 });
  });

  it("isn't waited for when it asks for longer than a look can wait", async () => {
    const waited: number[] = [];
    const { find } = setup(
      { [TOKEN_URL]: { body: tokenJson }, [TRACKS_URL]: { status: 429, headers: { "Retry-After": "30" } } },
      { sleep: (ms) => Promise.resolve(void waited.push(ms)) },
    );
    expect(await find()).toEqual({ links: [], details: {}, failed: false, calls: 2 });
    expect(waited).toEqual([]);
  });

  it("applies to the token call too", async () => {
    const { find } = setup({ [TOKEN_URL]: inTurn(THROTTLED, { body: tokenJson }), [TRACKS_URL]: { body: tracksJson } });
    expect(await find()).toMatchObject({ links: [{ trackId: "1781883" }], failed: false, calls: 3 });
  });
});

describe("the TIDAL token", () => {
  it("is fetched once for the looks of four hours, and again once it is about to run out", async () => {
    let clock = START;
    const { sent, find } = setup(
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
    const first = setup(routes, { now: () => clock, sharedCache: () => cache });
    await first.find();
    const fresh = setup(routes, { now: () => clock, sharedCache: () => cache });
    expect(await fresh.find()).toMatchObject({ calls: 1, failed: false });
    expect(bearers(fresh.sent)).toEqual(["Bearer first"]);

    clock += 4 * HOUR;
    const later = setup(routes, { now: () => clock, sharedCache: () => cache });
    await later.find();
    expect(bearers(later.sent)).toEqual(["Bearer second"]);
  });

  it("is fetched as usual when the cache can't be read or written", async () => {
    const { sent, find } = setup(
      { [TOKEN_URL]: tokens("first"), [TRACKS_URL]: { body: tracksJson } },
      { sharedCache: () => BROKEN_CACHE },
    );
    expect(await find()).toMatchObject({ calls: 2, failed: false, links: [{ trackId: "1781883" }] });
    expect(await find()).toMatchObject({ calls: 1, failed: false });
    expect(tokenCalls(sent)).toBe(1);
  });
});

const withTrack = (change: (document: TrackDocument) => TrackDocument): Recorded => ({
  body: JSON.stringify(change(track)),
});

describe("a pasted TIDAL track", () => {
  const TRACK_URL = "https://openapi.tidal.com/v2/tracks/";

  it("is read in one call, with its artists, as details to find the song by and not to keep", async () => {
    const { sent, read } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: { body: trackJson } });
    expect(await read()).toEqual({
      ok: true,
      meta: {
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        album: null,
        durationMs: 213_000,
        artworkUrl: null,
        isrc: "GBARL0600786",
        notKept: true,
      },
      link: { musicApp: "tidal", trackId: "1781883", url: "https://tidal.com/track/1781883", match: "source" },
      calls: 2,
    });
    expect(sent[1]!.url).toBe("https://openapi.tidal.com/v2/tracks/1781883?countryCode=DE&include=artists");
    expect(sent[1]!.headers.get("Authorization")).toBe("Bearer REMOVED-TOKEN-1");
  });

  it("names its artists in TIDAL's order, puts its version in the title, and reads a length of an hour or more", async () => {
    const answer = withTrack(({ data, included, ...rest }) => ({
      ...rest,
      data: {
        ...data,
        attributes: { ...data.attributes, version: "Remastered", duration: "PT1H2M3S" },
        relationships: {
          ...data.relationships,
          artists: {
            ...data.relationships.artists,
            data: [
              { id: "2", type: "artists" },
              { id: "4356", type: "artists" },
            ],
          },
        },
      },
      included: [...included, { id: "2", type: "artists", attributes: { name: "Kimbra" } }],
    }));
    const { read } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: answer });
    expect(await read()).toMatchObject({
      ok: true,
      meta: { title: "Never Gonna Give You Up (Remastered)", artist: "Kimbra, Rick Astley", durationMs: 3_723_000 },
    });
  });

  it("shares the finder's token", async () => {
    const { sent, find, read } = setup({
      [TOKEN_URL]: tokens("first"),
      "https://openapi.tidal.com/v2/tracks?": { body: tracksJson },
      [TRACK_URL]: { body: trackJson },
    });
    await find();
    expect(await read()).toMatchObject({ ok: true, calls: 1 });
    expect(tokenCalls(sent)).toBe(1);
  });

  it.each([
    ["TIDAL has no such track", { status: 404 }, { code: "musicAppHasNoSong", values: { musicApp: "Tidal" } }],
    ["TIDAL refuses twice", THROTTLED, { code: "musicAppNotAnswering", values: {} }],
    ["TIDAL fails", { status: 503 }, { code: "musicAppNotAnswering", values: {} }],
  ])(
    "fails the paste with a message for the person when %s",
    async (_, answer: Recorded, failure: Readonly<Record<string, unknown>>) => {
      const { read } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: answer });
      expect(await read()).toMatchObject({ ok: false, refused: failure });
    },
  );

  it.each([
    ["an answer for another track", withTrack(({ data, ...rest }) => ({ ...rest, data: { ...data, id: "1" } }))],
    [
      "an answer without a title",
      withTrack(({ data, ...rest }) => ({ ...rest, data: { ...data, attributes: { ...data.attributes, title: "" } } })),
    ],
  ])("takes %s as TIDAL failing, not as a message for the person", async (_, answer) => {
    const { logged, read } = setup({ [TOKEN_URL]: { body: tokenJson }, [TRACK_URL]: answer });
    expect(await read()).toMatchObject({ ok: false, refused: null });
    expect(logged).toContainEqual({ event: "lookup_failed", error: "TIDAL's answer for track 1781883 changed shape" });
  });
});

describe("TIDAL's search, as an ISRC source", () => {
  const SEARCH_URL = "https://openapi.tidal.com/v2/searchResults";
  const ADELE: TrackMeta = {
    title: "Rolling in the Deep",
    artist: "Adele",
    album: null,
    durationMs: 228_293,
    artworkUrl: null,
    isrc: null,
  };
  const GOTYE: TrackMeta = {
    title: "Somebody That I Used To Know",
    artist: "Gotye, Kimbra",
    album: null,
    durationMs: 244_973,
    artworkUrl: null,
    isrc: null,
  };

  it("searches by title and artist in one call, and gives the ISRC of the hit the fuzzy rule takes", async () => {
    const { sent, search } = setup({ [TOKEN_URL]: { body: tokenJson }, [SEARCH_URL]: { body: searchAdeleJson } });
    expect(await search(ADELE)).toEqual({ isrcs: ["GBBKS1000335"], links: [], details: {}, failed: false, calls: 2 });
    expect(sent[1]!.url).toBe(
      "https://openapi.tidal.com/v2/searchResults?filter[query]=Rolling%20in%20the%20Deep%20Adele&countryCode=DE&include=tracks,tracks.artists",
    );
    expect(sent[1]!.headers.get("Authorization")).toBe("Bearer REMOVED-TOKEN-1");
    expect(sent[1]!.headers.get("Accept")).toBe("application/vnd.api+json");
  });

  it("reads the hit's artists, both of them for a duet", async () => {
    const { search } = setup({ [TOKEN_URL]: { body: tokenJson }, [SEARCH_URL]: { body: searchGotyeJson } });
    expect(await search(GOTYE)).toMatchObject({ isrcs: ["AUZS21100040"], failed: false });
  });

  it("takes a remix named only in `version` as another recording: a miss, not the original", async () => {
    const { search } = setup({
      [TOKEN_URL]: { body: tokenJson },
      [SEARCH_URL]: tidalSearchKeeping(searchAdele, "900000012"),
    });
    expect(await search(ADELE)).toEqual({ isrcs: [], links: [], details: {}, failed: false, calls: 2 });
  });

  it("misses, without failing or waiting, when TIDAL throttles the search", async () => {
    let slept = 0;
    const { sent, logged, search } = setup(
      { [TOKEN_URL]: { body: tokenJson }, [SEARCH_URL]: THROTTLED },
      {
        sleep: () => {
          slept++;
          return Promise.resolve();
        },
      },
    );
    expect(await search(ADELE)).toEqual({ isrcs: [], links: [], details: {}, failed: false, calls: 2 });
    expect(slept).toBe(0);
    expect(sent.filter((request) => request.url.startsWith(SEARCH_URL))).toHaveLength(1);
    expect(logged).toContainEqual({ event: "source_throttled", source: "tidal", retryAfterSeconds: 4 });
  });

  it("cuts a query past TIDAL's 256 characters, keeping the title", async () => {
    const { sent, search } = setup({ [TOKEN_URL]: { body: tokenJson }, [SEARCH_URL]: { body: searchAdeleJson } });
    await search({ ...ADELE, artist: Array.from({ length: 40 }, (_, n) => `Singer Number ${n}`).join(", ") });
    const query = new URL(sent[1]!.url).searchParams.get("filter[query]")!;
    expect(query).toHaveLength(256);
    expect(query.startsWith("Rolling in the Deep Singer Number 0, ")).toBe(true);
  });

  it("isn't asked for details the fuzzy rule can't match", async () => {
    const { sent, search } = setup({});
    expect(await search({ ...ADELE, durationMs: null })).toMatchObject({ isrcs: [], failed: false, calls: 0 });
    expect(sent).toHaveLength(0);
  });

  it("shares the finder's token", async () => {
    const { sent, find, search } = setup({
      [TOKEN_URL]: tokens("first"),
      [TRACKS_URL]: { body: tracksJson },
      [SEARCH_URL]: { body: searchAdeleJson },
    });
    await find();
    expect(await search(ADELE)).toMatchObject({ isrcs: ["GBBKS1000335"], calls: 1 });
    expect(tokenCalls(sent)).toBe(1);
  });
});

interface TrackDocument {
  readonly data: {
    readonly id: string;
    readonly attributes: { readonly title: string; readonly version?: string; readonly duration: string };
    readonly relationships: {
      readonly artists: { readonly data: ReadonlyArray<{ readonly id: string; readonly type: string }> };
    };
  };
  readonly included: ReadonlyArray<{
    readonly id: string;
    readonly type: string;
    readonly attributes: { readonly name: string };
  }>;
}

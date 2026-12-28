import { describe, expect, it } from "vitest";
import type { TrackMeta } from "../../../src/lib/types";
import tokenJson from "../../fixtures/tidal-token.json?raw";
import tracksJson from "../../fixtures/tidal-tracks-isrc.json?raw";
import searchAdele from "../../fixtures/tidal-search-adele.json";
import searchAdeleJson from "../../fixtures/tidal-search-adele.json?raw";
import searchGotyeJson from "../../fixtures/tidal-search-gotye.json?raw";
import { tidalSearchKeeping } from "../../helpers";
import { TOKEN_URL, TRACKS_URL, tidalLookups, tokens, tokenCalls, THROTTLED } from "./tidal";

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

describe("TIDAL's search, as an ISRC source: the hit it takes", () => {
  it("searches by title and artist in one call, and gives the ISRC of the hit the fuzzy rule takes", async () => {
    const { sent, search } = tidalLookups({
      [TOKEN_URL]: { body: tokenJson },
      [SEARCH_URL]: { body: searchAdeleJson },
    });
    expect(await search(ADELE)).toEqual({ isrcs: ["GBBKS1000335"], links: [], details: {}, failed: false, calls: 2 });
    expect(sent[1]!.url).toBe(
      "https://openapi.tidal.com/v2/searchResults?filter[query]=Rolling%20in%20the%20Deep%20Adele&countryCode=DE&include=tracks,tracks.artists",
    );
    expect(sent[1]!.headers.get("Authorization")).toBe("Bearer REMOVED-TOKEN-1");
    expect(sent[1]!.headers.get("Accept")).toBe("application/vnd.api+json");
  });

  it("reads the hit's artists, both of them for a duet", async () => {
    const { search } = tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [SEARCH_URL]: { body: searchGotyeJson } });
    expect(await search(GOTYE)).toMatchObject({ isrcs: ["AUZS21100040"], failed: false });
  });

  it("takes a remix named only in `version` as another recording: a miss, not the original", async () => {
    const { search } = tidalLookups({
      [TOKEN_URL]: { body: tokenJson },
      [SEARCH_URL]: tidalSearchKeeping(searchAdele, "900000012"),
    });
    expect(await search(ADELE)).toEqual({ isrcs: [], links: [], details: {}, failed: false, calls: 2 });
  });

  it("normalizes a hyphenated ISRC and drops a hit with a bogus ISRC", async () => {
    const hyphenated = searchAdeleJson.replace("GBBKS1000335", "gb-bks-10-00335");
    const bogus = searchAdeleJson.replace("GBBKS1000335", "NONE");
    expect(
      await tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [SEARCH_URL]: { body: hyphenated } }).search(ADELE),
    ).toMatchObject({ isrcs: ["GBBKS1000335"], failed: false });
    expect(
      await tidalLookups({ [TOKEN_URL]: { body: tokenJson }, [SEARCH_URL]: { body: bogus } }).search(ADELE),
    ).toMatchObject({ isrcs: [], failed: false });
  });
});

describe("TIDAL's search, as an ISRC source: how it asks", () => {
  it("misses, without failing or waiting, when TIDAL throttles the search", async () => {
    let slept = 0;
    const { sent, logged, search } = tidalLookups(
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
    const { sent, search } = tidalLookups({
      [TOKEN_URL]: { body: tokenJson },
      [SEARCH_URL]: { body: searchAdeleJson },
    });
    await search({ ...ADELE, artist: Array.from({ length: 40 }, (_, n) => `Singer Number ${n}`).join(", ") });
    const query = new URL(sent[1]!.url).searchParams.get("filter[query]")!;
    expect(query).toHaveLength(256);
    expect(query.startsWith("Rolling in the Deep Singer Number 0, ")).toBe(true);
  });

  it("isn't asked for details the fuzzy rule can't match", async () => {
    const { sent, search } = tidalLookups({});
    expect(await search({ ...ADELE, durationMs: null })).toMatchObject({ isrcs: [], failed: false, calls: 0 });
    expect(sent).toHaveLength(0);
  });

  it("shares the finder's token", async () => {
    const { sent, find, search } = tidalLookups({
      [TOKEN_URL]: tokens("first"),
      [TRACKS_URL]: { body: tracksJson },
      [SEARCH_URL]: { body: searchAdeleJson },
    });
    await find();
    expect(await search(ADELE)).toMatchObject({ isrcs: ["GBBKS1000335"], calls: 1 });
    expect(tokenCalls(sent)).toBe(1);
  });
});

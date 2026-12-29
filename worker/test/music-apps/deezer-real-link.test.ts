import { describe, expect, it } from "vitest";
import { ThrottledError } from "../../src/http/errors";
import isrcJson from "../fixtures/deezer-isrc.json?raw";
import unreadableJson from "../fixtures/deezer-isrc-unreadable.json?raw";
import type { TrackMeta } from "../../src/lib/types";
import notFoundJson from "../fixtures/deezer-notfound.json?raw";
import quotaJson from "../fixtures/deezer-quota.json?raw";
import search from "../fixtures/deezer-search.json";
import searchJson from "../fixtures/deezer-search.json?raw";
import trackJson from "../fixtures/deezer-track.json?raw";
import { textLike } from "../matchers";
import { deezer, edited } from "./deezer";

const withoutGermany = (recording: string) => edited(recording, { readable: true, available_countries: ["FR", "CA"] });

const searchHits: ReadonlyArray<{ readonly id: number }> = search.data;

const searchHit = (id: number) => searchHits.find((track) => track.id === id);

const searchOf = (...hits: readonly unknown[]) => JSON.stringify({ data: hits });

const FROM_SPOTIFY: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 214_000,
  artworkUrl: null,
  isrc: null,
};

const ORIGINAL = "https://www.deezer.com/track/14408104";

const UNPLAYABLE = "https://www.deezer.com/track/15646529";

const ISRC_LOOK = "https://api.deezer.com/track/isrc:GBARL9300135";

const SEARCH = "https://api.deezer.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&limit=15";

const TWIN_LOOK = "https://api.deezer.com/track/14408104";

const ORIGINAL_ISRC_LOOK = "https://api.deezer.com/track/isrc:GBARL0600786";

describe("Deezer look: the real link by a playable ISRC hit (recorded responses)", () => {
  it("takes a playable ISRC hit without searching", async () => {
    const { fake, look } = deezer({ [ORIGINAL_ISRC_LOOK]: { body: isrcJson } });
    expect(await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL0600786" })).toEqual({
      link: { musicApp: "deezer", trackId: "14408104", url: ORIGINAL, match: "isrc" },
      details: {
        isrc: "GBARL0600786",
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        album: "Reeling In The Decades",
        durationMs: 211_000,
        artworkUrl: textLike(/^https:\/\/cdn-images\.dzcdn\.net\//u),
      },
    });
    expect(fake.calls).toEqual([ORIGINAL_ISRC_LOOK]);
  });

  it("takes an ISRC hit without a title: a missing one is a gap, not a failed look", async () => {
    const { look } = deezer({ [ORIGINAL_ISRC_LOOK]: { body: edited(isrcJson, { title: undefined }) } });
    expect(await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL0600786" })).toMatchObject({
      link: { match: "isrc" },
      details: { title: "" },
    });
  });

  it("takes an ISRC hit Deezer calls unreadable when its country list has Germany, without searching", async () => {
    const { fake, look } = deezer({ [ORIGINAL_ISRC_LOOK]: { body: edited(isrcJson, { readable: false }) } });
    const found = await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL0600786" });
    expect(found).toMatchObject({ link: { url: ORIGINAL, match: "isrc" } });
    expect(fake.calls).toEqual([ORIGINAL_ISRC_LOOK]);
  });
});

describe("Deezer look: the real link when the ISRC hit can't be played, and its twin (recorded responses)", () => {
  it("falls through to the search when the ISRC hit's country list lacks Germany, though Deezer calls it readable", async () => {
    const { fake, look } = deezer({
      [ISRC_LOOK]: { body: withoutGermany(unreadableJson) },
      "https://api.deezer.com/search": { body: searchJson },
      [TWIN_LOOK]: { body: trackJson },
    });
    const found = await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL9300135" });
    expect(found).toMatchObject({ link: { url: ORIGINAL, match: "fuzzy" }, details: { isrc: "GBARL0600786" } });
    expect(fake.calls).toEqual([ISRC_LOOK, SEARCH, TWIN_LOOK]);
  });

  it("prefers a twin found by the fuzzy rule to an ISRC hit that can't be played, once the twin's own country list has Germany", async () => {
    const { fake, look } = deezer({
      [ISRC_LOOK]: { body: unreadableJson },
      "https://api.deezer.com/search": { body: searchJson },
      [TWIN_LOOK]: { body: trackJson },
    });
    const found = await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL9300135" });
    expect(found).toMatchObject({ link: { url: ORIGINAL, match: "fuzzy" }, details: { isrc: "GBARL0600786" } });
    expect(fake.calls).toEqual([ISRC_LOOK, SEARCH, TWIN_LOOK]);
  });

  it("takes that twin even when the search calls it unreadable", async () => {
    const calledUnreadable = searchOf({ ...searchHit(14408104), readable: false });
    const { look } = deezer({
      [ISRC_LOOK]: { body: unreadableJson },
      "https://api.deezer.com/search": { body: calledUnreadable },
      [TWIN_LOOK]: { body: trackJson },
    });
    const found = await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL9300135" });
    expect(found).toMatchObject({ link: { url: ORIGINAL, match: "fuzzy" } });
  });

  it("keeps an ISRC hit that can't be played when the twin's country list lacks Germany too", async () => {
    const { look } = deezer({
      [ISRC_LOOK]: { body: unreadableJson },
      "https://api.deezer.com/search": { body: searchJson },
      [TWIN_LOOK]: { body: withoutGermany(trackJson) },
    });
    const found = await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL9300135" });
    expect(found).toMatchObject({ link: { url: UNPLAYABLE, match: "isrc" }, details: { isrc: "GBARL9300135" } });
  });
});

describe("Deezer look: the real link when the search finds the ISRC hit that can't be played (recorded responses)", () => {
  it("keeps an ISRC hit that can't be played as the exact match when the search only finds that same track", async () => {
    const { fake, look } = deezer({
      [ORIGINAL_ISRC_LOOK]: { body: withoutGermany(isrcJson) },
      "https://api.deezer.com/search": { body: searchOf(searchHit(14408104)) },
    });
    const found = await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL0600786" });
    expect(found).toMatchObject({ link: { url: ORIGINAL, match: "isrc" } });
    expect(fake.calls).toEqual([ORIGINAL_ISRC_LOOK, SEARCH]);
  });

  it("looks past that same track in the search to a twin below it", async () => {
    const original = searchHit(14408104);
    const { fake, look } = deezer({
      [ORIGINAL_ISRC_LOOK]: { body: withoutGermany(isrcJson) },
      "https://api.deezer.com/search": { body: searchOf(original, { ...original, id: 999 }) },
      "https://api.deezer.com/track/999": { body: edited(trackJson, { id: 999 }) },
    });
    const found = await look.findRealLink({ ...FROM_SPOTIFY, isrc: "GBARL0600786" });
    expect(found).toMatchObject({ link: { url: "https://www.deezer.com/track/999", match: "fuzzy" } });
    expect(fake.calls).toEqual([ORIGINAL_ISRC_LOOK, SEARCH, "https://api.deezer.com/track/999"]);
  });
});

describe("Deezer look: the real link without an ISRC hit (recorded responses)", () => {
  it("without an ISRC, searches, and the fuzzy rule picks the original over the mixes", async () => {
    const { fake, look } = deezer({ "https://api.deezer.com/search": { body: searchJson } });
    expect(await look.findRealLink(FROM_SPOTIFY)).toMatchObject({
      link: { musicApp: "deezer", trackId: "14408104", url: ORIGINAL, match: "fuzzy" },
      details: { isrc: "GBARL0600786", artist: "Rick Astley", durationMs: 211_000 },
    });
    expect(fake.calls).toEqual([
      "https://api.deezer.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&limit=15",
    ]);
  });

  it("searches without the title's version notes", async () => {
    const { fake, look } = deezer({ "https://api.deezer.com/search": { body: searchJson } });
    await look.findRealLink({ ...FROM_SPOTIFY, artist: "David Bowie", title: "Heroes - 2017 Remaster" });
    expect(fake.calls).toEqual(["https://api.deezer.com/search?q=David%20Bowie%20Heroes&limit=15"]);
  });

  it("finds nothing when neither the ISRC nor the fuzzy rule finds the song", async () => {
    const { fake, look } = deezer({
      "https://api.deezer.com/track/isrc:": { body: notFoundJson },
      "https://api.deezer.com/search": { body: searchJson },
    });
    expect(await look.findRealLink({ ...FROM_SPOTIFY, durationMs: 100_000, isrc: "XX0000000000" })).toBeNull();
    expect(fake.calls).toHaveLength(2);
  });

  it("doesn't search without an artist and a length to compare", async () => {
    const { fake, look } = deezer({ "https://api.deezer.com/track/isrc:": { body: notFoundJson } });
    expect(await look.findRealLink({ ...FROM_SPOTIFY, artist: "", isrc: "XX0000000000" })).toBeNull();
    expect(await look.findRealLink({ ...FROM_SPOTIFY, durationMs: null, isrc: "XX0000000000" })).toBeNull();
    expect(fake.calls).toHaveLength(2);
  });

  it("throws ThrottledError on a quota error instead of treating it as no result", async () => {
    const { look } = deezer({ "https://api.deezer.com/": { body: quotaJson } });
    const failure = look.findRealLink(FROM_SPOTIFY);
    await expect(failure).rejects.toBeInstanceOf(ThrottledError);
    await expect(failure).rejects.toMatchObject({ retryAfterSeconds: 60 });
  });

  it("throws ThrottledError with Retry-After on HTTP 429", async () => {
    const { look } = deezer({ "https://api.deezer.com/": { status: 429, headers: { "Retry-After": "30" } } });
    const failure = look.findRealLink(FROM_SPOTIFY);
    await expect(failure).rejects.toBeInstanceOf(ThrottledError);
    await expect(failure).rejects.toMatchObject({ retryAfterSeconds: 30 });
  });
});

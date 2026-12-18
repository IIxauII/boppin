import { describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { deezerLook } from "../../src/music-apps/deezer";
import isrcJson from "../fixtures/deezer-isrc.json?raw";
import unreadableJson from "../fixtures/deezer-isrc-unreadable.json?raw";
import type { TrackMeta } from "../../src/types";
import notFoundJson from "../fixtures/deezer-notfound.json?raw";
import quotaJson from "../fixtures/deezer-quota.json?raw";
import search from "../fixtures/deezer-search.json";
import searchJson from "../fixtures/deezer-search.json?raw";
import trackJson from "../fixtures/deezer-track.json?raw";
import { pastedSong, recordedFetcher, trackedBody, type Routes } from "../helpers";
import { textLike } from "../matchers";

function deezer(routes: Routes) {
  const fake = recordedFetcher(routes);
  return { fake, look: deezerLook(fake.fetch) };
}

const edited = (recording: string, changes: Readonly<Record<string, unknown>>) =>
  JSON.stringify({ ...JSON.parse(recording), ...changes });

const pasted = (url: string) => pastedSong("deezer", url);

describe("Deezer look: the pasted track (recorded responses)", () => {
  it("reads the pasted track with its ISRC, and links to it", async () => {
    const { fake, look } = deezer({ "https://api.deezer.com/track/14408104": { body: trackJson } });
    const { meta, link } = await look.source(pasted("https://www.deezer.com/track/14408104"));
    expect(meta).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      durationMs: 211_000,
      isrc: "GBARL0600786",
    });
    expect(meta.artworkUrl).toMatch(/^https:\/\/cdn-images\.dzcdn\.net\/images\/cover\/.+1000x1000/u);
    expect(link).toEqual({
      musicApp: "deezer",
      trackId: "14408104",
      url: "https://www.deezer.com/track/14408104",
      match: "source",
    });
    expect(fake.calls).toEqual(["https://api.deezer.com/track/14408104"]);
  });

  it("turns Deezer's 200-with-error body into a not-found message", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/": { body: notFoundJson } });
    const track = pasted("https://www.deezer.com/track/99999999999999");
    await expect(look.source(track)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Deezer" },
    });
    await expect(look.source(track)).rejects.toBeInstanceOf(Refusal);
  });

  it("fails with the network's own error, not a message for the user", async () => {
    const down = new TypeError("network down");
    const { fake, look } = deezer({
      "https://api.deezer.com/track/": () => {
        throw down;
      },
    });
    await expect(look.source(pasted("https://www.deezer.com/track/14408104"))).rejects.toBe(down);
    expect(fake.calls).toEqual(["https://api.deezer.com/track/14408104"]);
  });

  it("fails, rather than missing, when Deezer answers 200 with something that isn't JSON", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/": { body: "<html>" } });
    const failure = look.source(pasted("https://www.deezer.com/track/14408104"));
    await expect(failure).rejects.toThrow(`Unexpected token '<', "<html>" is not valid JSON`);
    await expect(failure).rejects.toBeInstanceOf(SyntaxError);
  });
});

describe("Deezer look: an answer that isn't OK", () => {
  it("cancels the body of an answer that isn't OK, and still fails with Deezer's status", async () => {
    const body = trackedBody(["<html>Internal Server Error</html>"]);
    const look = deezerLook(() => Promise.resolve(new Response(body.stream, { status: 500 })));
    const failure = look.source(pasted("https://www.deezer.com/track/14408104"));
    await expect(failure).rejects.toThrow("Deezer answered 500");
    await expect(failure).rejects.not.toBeInstanceOf(Refusal);
    expect(body.cancelled()).toBe(true);
    expect(body.pulls()).toBe(0);
  });
});

describe("Deezer look: a pasted ISRC (recorded responses)", () => {
  it("finds the track, with a ref and a link to it", async () => {
    const { fake, look } = deezer({ "https://api.deezer.com/track/isrc:GBARL0600786": { body: isrcJson } });
    const { track, meta, link } = await look.isrc("GBARL0600786");
    expect(track).toEqual({
      kind: "track",
      musicApp: "deezer",
      id: "14408104",
      storefront: null,
      canonical: "https://www.deezer.com/track/14408104",
    });
    expect(meta).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      durationMs: 211_000,
      isrc: "GBARL0600786",
    });
    expect(link).toEqual({
      musicApp: "deezer",
      trackId: "14408104",
      url: "https://www.deezer.com/track/14408104",
      match: "source",
    });
    expect(fake.calls).toEqual(["https://api.deezer.com/track/isrc:GBARL0600786"]);
  });

  it("takes an ISRC hit that can't be played: the song is still the one pasted", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/isrc:": { body: unreadableJson } });
    expect(await look.isrc("GBARL9300135")).toMatchObject({
      track: { id: "15646529" },
      meta: { isrc: "GBARL9300135" },
    });
  });

  it("says it couldn't find a song for an ISRC Deezer doesn't have", async () => {
    const { look } = deezer({ "https://api.deezer.com/track/isrc:": { body: notFoundJson } });
    const miss = look.isrc("XX0000000000");
    await expect(miss).rejects.toBeInstanceOf(Refusal);
    await expect(miss).rejects.toMatchObject({
      code: "isrcNotFound",
      values: { isrc: "XX0000000000" },
    });
  });

  it("fails, rather than missing, when Deezer answers with a malformed track ID", async () => {
    const malformed = JSON.stringify({ ...JSON.parse(isrcJson), id: "14408104/../1" });
    const { look } = deezer({ "https://api.deezer.com/track/isrc:": { body: malformed } });
    const answer = look.isrc("GBARL0600786");
    await expect(answer).rejects.toThrow('Deezer answered ISRC GBARL0600786 with track ID "14408104/../1"');
    await expect(answer).rejects.not.toBeInstanceOf(Refusal);
  });
});

const withoutGermany = (recording: string) => edited(recording, { readable: true, available_countries: ["FR", "CA"] });

const searchHits: ReadonlyArray<{ readonly id: number }> = search.data;
const searchHit = (id: number) => searchHits.find((track) => track.id === id);

const searchOf = (...hits: readonly unknown[]) => JSON.stringify({ data: hits });

describe("Deezer look: the real link (recorded responses)", () => {
  // From Spotify: a few seconds longer than Deezer's original, and no ISRC.
  const FROM_SPOTIFY: TrackMeta = {
    title: "Never Gonna Give You Up",
    artist: "Rick Astley",
    album: null,
    durationMs: 214_000,
    artworkUrl: null,
    isrc: null,
  };
  const ORIGINAL = "https://www.deezer.com/track/14408104";
  // The 1993 compilation recording: Deezer has it, but can't play it here.
  const UNPLAYABLE = "https://www.deezer.com/track/15646529";
  const ISRC_LOOK = "https://api.deezer.com/track/isrc:GBARL9300135";
  const SEARCH = "https://api.deezer.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&limit=15";
  const TWIN_LOOK = "https://api.deezer.com/track/14408104";
  const ORIGINAL_ISRC_LOOK = "https://api.deezer.com/track/isrc:GBARL0600786";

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

  it("fails loudly on a quota error instead of treating it as no result", async () => {
    const { look } = deezer({ "https://api.deezer.com/": { body: quotaJson } });
    await expect(look.findRealLink(FROM_SPOTIFY)).rejects.toThrow(/^Deezer error 4:/u);
  });
});

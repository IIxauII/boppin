import { describe, expect, it } from "vitest";
import { findQqMusicLink } from "../../src/music-apps/qqmusic";
import type { TrackMeta } from "../../src/lib/types";
import detailJson from "../fixtures/qqmusic-detail.json?raw";
import notFoundJson from "../fixtures/qqmusic-detail-notfound.json?raw";
import twoSingersJson from "../fixtures/qqmusic-detail-two-singers.json?raw";
import searchBlindingLightsJson from "../fixtures/qqmusic-search-blinding-lights.json?raw";
import searchTwoSingersJson from "../fixtures/qqmusic-search-two-singers.json?raw";
import detailRickJson from "../fixtures/qqmusic-detail-rick.json?raw";
import searchNoneJson from "../fixtures/qqmusic-search-none.json?raw";
import searchRickJson from "../fixtures/qqmusic-search-rick.json?raw";
import { networkDown, recordedFetcher, type Recorded, type Routes } from "../helpers";
import { MID, SONG_PAGE, detailCall, DETAIL, withSong } from "./qqmusic";

function finder(routes: Routes) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  return {
    fake,
    logged,
    find: (details: TrackMeta) => findQqMusicLink(fake.fetch, details, (entry) => void logged.push(entry)),
  };
}

const SEARCH = "https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg";

const searchCall = (key: string): string => `${SEARCH}?key=${encodeURIComponent(key)}&format=json`;

const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: "Whenever You Need Somebody",
  durationMs: 214_000,
  artworkUrl: null,
  isrc: "GBARL9300135",
};

const BLINDING_LIGHTS: TrackMeta = {
  title: "Blinding Lights",
  artist: "The Weeknd",
  album: "After Hours",
  durationMs: 200_040,
  artworkUrl: null,
  isrc: "USUG11904206",
};

describe("QQ Music finder: search, then the best hit's detail (recorded answers)", () => {
  it("links the hit whose detail length matches, as a fuzzy match, in one search and one detail call", async () => {
    const { fake, logged, find } = finder({
      [SEARCH]: { body: searchBlindingLightsJson },
      [DETAIL]: { body: detailJson },
    });
    expect(await find(BLINDING_LIGHTS)).toEqual({ musicApp: "qqmusic", trackId: MID, url: SONG_PAGE, match: "fuzzy" });
    expect(fake.calls).toEqual([searchCall("The Weeknd Blinding Lights"), detailCall(MID)]);
    expect(logged).toEqual([]);
  });

  it("reads the first hit with the song's title and artist, passing over the ones without", async () => {
    const { fake, find } = finder({ [SEARCH]: { body: searchRickJson }, [DETAIL]: { body: detailRickJson } });
    await find({ ...RICK, title: "Never Gonna Give You Up - Remix" });
    expect(fake.calls).toEqual([
      searchCall("Rick Astley Never Gonna Give You Up - Remix"),
      detailCall("002bciBT0yl6fl"),
    ]);
  });

  it("reads a hit with the song's own literal title before an earlier one that differs only by a version note", async () => {
    const hits = [
      { mid: "0000000000000A", name: "Blinding Lights (2020 Remaster)", singer: "The Weeknd" },
      { mid: MID, name: "Blinding Lights", singer: "The Weeknd" },
    ];
    const { fake, find } = finder({
      [SEARCH]: { body: JSON.stringify({ code: 0, data: { song: { itemlist: hits } } }) },
      [DETAIL]: { body: detailJson },
    });
    expect(await find(BLINDING_LIGHTS)).toMatchObject({ trackId: MID });
    expect(fake.calls).toEqual([searchCall("The Weeknd Blinding Lights"), detailCall(MID)]);
  });
});

describe("QQ Music finder: no hit it can take", () => {
  it("refuses the hit when its detail length is more than 3 s off, without reading another", async () => {
    const { fake, find } = finder({ [SEARCH]: { body: searchTwoSingersJson }, [DETAIL]: { body: twoSingersJson } });
    const longer: TrackMeta = {
      title: "Somebody That I Used to Know",
      artist: "Gotye, Kimbra",
      album: null,
      durationMs: 247_500,
      artworkUrl: null,
      isrc: null,
    };
    expect(await find(longer)).toBeNull();
    expect(await find({ ...longer, durationMs: 246_900 })).toEqual({
      musicApp: "qqmusic",
      trackId: "001JITda3sTVCc",
      url: "https://y.qq.com/n/ryqq_v2/songDetail/001JITda3sTVCc",
      match: "fuzzy",
    });
    expect(fake.calls).toEqual([
      searchCall("Gotye, Kimbra Somebody That I Used to Know"),
      detailCall("001JITda3sTVCc"),
      searchCall("Gotye, Kimbra Somebody That I Used to Know"),
      detailCall("001JITda3sTVCc"),
    ]);
  });

  it.each([
    ["no hit at all", searchNoneJson],
    ["no hit with the song's title", searchRickJson],
  ])("finds nothing on %s, in the one search call", async (_, body) => {
    const { fake, logged, find } = finder({ [SEARCH]: { body }, [DETAIL]: { body: detailRickJson } });
    expect(await find({ ...RICK, title: "Together Forever" })).toBeNull();
    expect(fake.calls).toHaveLength(1);
    expect(logged).toEqual([]);
  });
});

describe("QQ Music finder: an answer it can't read", () => {
  it.each([
    ["a non-zero code", { body: '{"code":-2,"subcode":-2}' }, "code -2"],
    ["no song list", { body: JSON.stringify({ code: 0, data: {} }) }, "changed shape"],
    [
      "a hit without a mid",
      {
        body: JSON.stringify({
          code: 0,
          data: { song: { itemlist: [{ name: "Blinding Lights", singer: "The Weeknd" }] } },
        }),
      },
      "changed shape",
    ],
    ["a page in place of JSON", { body: "<html>QQ音乐</html>" }, "changed shape"],
    ["a 403", { status: 403 }, "blocked (403)"],
    ["a 429", { status: 429 }, "blocked (429)"],
  ])("finds nothing when the search answers %s, and logs it", async (_, search: Recorded, reason) => {
    const { fake, logged, find } = finder({ [SEARCH]: search, [DETAIL]: { body: detailJson } });
    expect(await find(BLINDING_LIGHTS)).toBeNull();
    expect(fake.calls).toHaveLength(1);
    expect(logged).toEqual([{ event: "qqmusic_unusable_answer", call: "search", reason }]);
  });

  it.each([
    ["the song is gone", { body: notFoundJson }, "songinfo code 404"],
    ["a non-zero code", { body: JSON.stringify({ code: 500001 }) }, "code 500001"],
    ["no track_info", { body: withSong({ code: 0, data: {} }) }, "changed shape"],
    ["a 403", { status: 403 }, "blocked (403)"],
  ])("finds nothing when the hit's detail answers %s, and logs it", async (_, detail: Recorded, reason) => {
    const { fake, logged, find } = finder({ [SEARCH]: { body: searchBlindingLightsJson }, [DETAIL]: detail });
    expect(await find(BLINDING_LIGHTS)).toBeNull();
    expect(fake.calls).toHaveLength(2);
    expect(logged).toEqual([{ event: "qqmusic_unusable_answer", call: "detail", mid: MID, reason }]);
  });

  it.each([
    ["the search", { [SEARCH]: { status: 503 }, [DETAIL]: { body: detailJson } }, "QQ Music search answered 503"],
    ["the search", { [SEARCH]: networkDown, [DETAIL]: { body: detailJson } }, "network down"],
    [
      "the detail",
      { [SEARCH]: { body: searchBlindingLightsJson }, [DETAIL]: { status: 502 } },
      "QQ Music answered 502",
    ],
  ])("throws when %s gets no answer, so the line counts the call failed", async (_, routes: Routes, message) => {
    const { logged, find } = finder(routes);
    await expect(find(BLINDING_LIGHTS)).rejects.toThrow(message);
    expect(logged).toEqual([]);
  });
});

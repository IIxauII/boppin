import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../src/lib/http";
import { parseLink, type TrackRef } from "@boppin/paste";
import { findQqMusicLink, qqMusicLook, readQqMusicSong } from "../../src/music-apps/qqmusic";
import type { Fetcher, TrackMeta } from "../../src/types";
import detailJson from "../fixtures/qqmusic-detail.json?raw";
import notFoundJson from "../fixtures/qqmusic-detail-notfound.json?raw";
import twoSingersJson from "../fixtures/qqmusic-detail-two-singers.json?raw";
import searchBlindingLightsJson from "../fixtures/qqmusic-search-blinding-lights.json?raw";
import searchTwoSingersJson from "../fixtures/qqmusic-search-two-singers.json?raw";
import detailRickJson from "../fixtures/qqmusic-detail-rick.json?raw";
import searchNoneJson from "../fixtures/qqmusic-search-none.json?raw";
import searchRickJson from "../fixtures/qqmusic-search-rick.json?raw";
import { recordedFetcher, type Recorded } from "../helpers";

const MID = "000th8ka2NdnID";
const SONG_PAGE = `https://y.qq.com/n/ryqq_v2/songDetail/${MID}`;
const PASTED = parseLink(`https://i.y.qq.com/v8/playsong.html?songmid=${MID}`) as TrackRef & { musicApp: "qqmusic" };
const detailCall = (mid: string): string =>
  `https://u.y.qq.com/cgi-bin/musicu.fcg?data=${encodeURIComponent(`{"songinfo":{"module":"music.pf_song_detail_svr","method":"get_song_detail_yqq","param":{"song_mid":"${mid}"}}}`)}`;
const DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";

function qqMusic(route: Recorded | (() => Recorded)) {
  const fake = recordedFetcher({ [DETAIL]: route });
  const logged: Array<Record<string, unknown>> = [];
  return { fake, logged, look: qqMusicLook(fake.fetch, (entry) => void logged.push(entry)) };
}

const withSong = (songinfo: unknown): string => JSON.stringify({ code: 0, songinfo });
const track = JSON.parse(detailJson).songinfo.data.track_info as Record<string, unknown>;
const withTrack = (changes: Record<string, unknown>): string =>
  withSong({ code: 0, data: { track_info: { ...track, ...changes } } });

describe("QQ Music look: the pasted song (recorded detail answers)", () => {
  it("reads title, artist, album, length and cover from one detail call, sent with boppin's User-Agent", async () => {
    const sent: Array<{ url: string; userAgent: string | null }> = [];
    const fetcher: Fetcher = (url, init) => {
      sent.push({ url, userAgent: new Headers(init?.headers).get("User-Agent") });
      return Promise.resolve(new Response(detailJson));
    };
    const { meta } = await qqMusicLook(fetcher, () => {}).source(PASTED);
    expect(meta).toEqual({
      title: "Blinding Lights",
      artist: "The Weeknd",
      album: "Blinding Lights",
      durationMs: 200_000,
      artworkUrl: "https://y.gtimg.cn/music/photo_new/T002R300x300M0000036Ue1l4K8s3c.jpg",
      isrc: null,
    });
    expect(sent).toEqual([{ url: detailCall(MID), userAgent: USER_AGENT }]);
  });

  it("links to the song by its ryqq_v2 page, whichever form was pasted", async () => {
    const { look } = qqMusic({ body: detailJson });
    expect((await look.source(PASTED)).link).toEqual({
      musicApp: "qqmusic",
      trackId: MID,
      url: SONG_PAGE,
      match: "source",
    });
  });

  it("names every singer, joined as the other music apps join them", async () => {
    const { look } = qqMusic({ body: twoSingersJson });
    const pasted = parseLink("https://y.qq.com/n/ryqq/songDetail/001JITda3sTVCc") as TrackRef & { musicApp: "qqmusic" };
    expect((await look.source(pasted)).meta).toMatchObject({
      title: "Somebody That I Used to Know",
      artist: "Gotye, Kimbra",
      album: "Making Mirrors",
      durationMs: 244_000,
    });
  });

  it("says the song doesn't exist when QQ Music answers 404 for it, and logs it", async () => {
    const { look, logged } = qqMusic({ body: notFoundJson });
    await expect(look.source(PASTED)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "QQ Music" },
    });
    expect(logged).toEqual([{ event: "qqmusic_read_failed", mid: MID, reason: "songinfo code 404" }]);
  });

  it.each([
    ["a non-zero code for the whole call", JSON.stringify({ code: 500001 }), "code 500001"],
    ["a non-zero code for the song", withSong({ code: 2000, data: {} }), "songinfo code 2000"],
    ["no songinfo", JSON.stringify({ code: 0 }), "changed shape"],
    ["no track_info", withSong({ code: 0, data: {} }), "changed shape"],
    ["an empty name", withTrack({ name: "" }), "changed shape"],
    ["singers that aren't a list", withTrack({ singer: "The Weeknd" }), "changed shape"],
    ["no singer with a name", withTrack({ singer: [{ id: 32617, name: "" }] }), "changed shape"],
    ["no album", withTrack({ album: undefined }), "changed shape"],
    ["a length that isn't a number", withTrack({ interval: "200" }), "changed shape"],
    ["a page in place of JSON", "<html>QQ音乐</html>", "changed shape"],
  ])("fails the read on %s, and logs it", async (_, body, reason) => {
    const { look, logged } = qqMusic({ body });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(logged).toEqual([{ event: "qqmusic_read_failed", mid: MID, reason }]);
  });

  it.each([
    ["a 503", (): Recorded => ({ status: 503 }), "QQ Music answered 503"],
    [
      "a network error",
      (): Recorded => {
        throw new TypeError("network down");
      },
      "network down",
    ],
  ])("fails the read on %s, and logs it", async (_, route, reason) => {
    const { look, logged } = qqMusic(route);
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(logged).toEqual([{ event: "qqmusic_read_failed", mid: MID, reason }]);
  });
});

describe("QQ Music song reader, for a pasted song or a search hit", () => {
  it("gives the song as a candidate on its ryqq_v2 page", async () => {
    const fake = recordedFetcher({ [DETAIL]: { body: detailJson } });
    expect(await readQqMusicSong(fake.fetch, MID)).toEqual({
      kind: "found",
      song: {
        trackId: MID,
        url: SONG_PAGE,
        title: "Blinding Lights",
        artist: "The Weeknd",
        album: "Blinding Lights",
        durationMs: 200_000,
        artworkUrl: "https://y.gtimg.cn/music/photo_new/T002R300x300M0000036Ue1l4K8s3c.jpg",
        isrc: null,
      },
    });
    expect(fake.calls).toHaveLength(1);
  });

  it.each(["000th8ka2Nd", "000th8ka2NdnID/../x", "000th8ka2NdnID?a=1"])(
    "reads no song for the malformed mid %j, without a call",
    async (mid) => {
      const fake = recordedFetcher({ [DETAIL]: { body: detailJson } });
      expect(await readQqMusicSong(fake.fetch, mid)).toEqual({ kind: "unusable", reason: "malformed mid" });
      expect(fake.calls).toHaveLength(0);
    },
  );

  it("tells a song QQ Music doesn't have from a failed read", async () => {
    expect(await readQqMusicSong(recordedFetcher({ [DETAIL]: { body: notFoundJson } }).fetch, MID)).toEqual({
      kind: "missing",
    });
    expect(await readQqMusicSong(recordedFetcher({ [DETAIL]: { status: 502 } }).fetch, MID)).toEqual({
      kind: "failed",
      reason: "QQ Music answered 502",
    });
  });
});

describe("QQ Music finder: search, then the best hit's detail (recorded answers)", () => {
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

  function finder(routes: Record<string, Recorded | (() => Recorded)>) {
    const fake = recordedFetcher(routes);
    const logged: Array<Record<string, unknown>> = [];
    return {
      fake,
      logged,
      find: (details: TrackMeta) => findQqMusicLink(fake.fetch, details, (entry) => void logged.push(entry)),
    };
  }

  it("links the hit whose detail length matches, as a fuzzy match, in one search and one detail call", async () => {
    const { fake, logged, find } = finder({
      [SEARCH]: { body: searchBlindingLightsJson },
      [DETAIL]: { body: detailJson },
    });
    expect(await find(BLINDING_LIGHTS)).toEqual({ musicApp: "qqmusic", trackId: MID, url: SONG_PAGE, match: "fuzzy" });
    expect(fake.calls).toEqual([searchCall("The Weeknd Blinding Lights"), detailCall(MID)]);
    expect(logged).toEqual([]);
  });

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

  it.each([
    ["no hit at all", searchNoneJson],
    ["no hit with the song's title", searchRickJson],
  ])("finds nothing on %s, in the one search call", async (_, body) => {
    const { fake, logged, find } = finder({ [SEARCH]: { body }, [DETAIL]: { body: detailRickJson } });
    expect(await find({ ...RICK, title: "Together Forever" })).toBeNull();
    expect(fake.calls).toHaveLength(1);
    expect(logged).toEqual([]);
  });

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
  ])("finds nothing when the search answers %s, and logs it", async (_, search, reason) => {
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
  ])("finds nothing when the hit's detail answers %s, and logs it", async (_, detail, reason) => {
    const { fake, logged, find } = finder({ [SEARCH]: { body: searchBlindingLightsJson }, [DETAIL]: detail });
    expect(await find(BLINDING_LIGHTS)).toBeNull();
    expect(fake.calls).toHaveLength(2);
    expect(logged).toEqual([{ event: "qqmusic_unusable_answer", call: "detail", mid: MID, reason }]);
  });

  const down = (): Recorded => {
    throw new TypeError("network down");
  };

  it.each([
    ["the search", { [SEARCH]: { status: 503 }, [DETAIL]: { body: detailJson } }, "QQ Music search answered 503"],
    ["the search", { [SEARCH]: down, [DETAIL]: { body: detailJson } }, "network down"],
    [
      "the detail",
      { [SEARCH]: { body: searchBlindingLightsJson }, [DETAIL]: { status: 502 } },
      "QQ Music answered 502",
    ],
  ])("throws when %s gets no answer, so the line counts the call failed", async (_, routes, message) => {
    const { logged, find } = finder(routes);
    await expect(find(BLINDING_LIGHTS)).rejects.toThrow(message);
    expect(logged).toEqual([]);
  });
});

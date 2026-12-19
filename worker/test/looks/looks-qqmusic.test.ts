import { beforeEach, describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { resetBops, matches } from "../bops";
import deezerBlindingLightsJson from "../fixtures/deezer-search-blinding-lights.json?raw";
import qqMusicDetailJson from "../fixtures/qqmusic-detail.json?raw";
import qqMusicNotFoundJson from "../fixtures/qqmusic-detail-notfound.json?raw";
import qqMusicDetailRick from "../fixtures/qqmusic-detail-rick.json";
import qqMusicDetailRickJson from "../fixtures/qqmusic-detail-rick.json?raw";
import qqMusicSearchRickJson from "../fixtures/qqmusic-search-rick.json?raw";
import { qqMusicAnswers, qqMusicCalls } from "../qqmusic";
import { SPOTIFY_LINK } from "../song-links";
import { failureOf } from "../helpers";
import { NO_APPLE_MATCH, setup, afterLook, outcomes } from "./looks-setup";

beforeEach(resetBops);

describe("finding a QQ Music link for a song pasted from another music app (recorded QQ Music answers)", () => {
  const RICK_ON_QQ = "https://y.qq.com/n/ryqq_v2/songDetail/001jFNKT0iDQH1";

  it("stores the hit QQ Music's search finds, once its detail length matches, in two QQ Music calls", async () => {
    qqMusicAnswers({ search: { body: qqMusicSearchRickJson }, detail: { body: qqMusicDetailRickJson } });
    const { store, paste } = setup();
    const after = await afterLook(store, await paste(SPOTIFY_LINK));

    expect(after.links.find((link) => link.musicApp === "qqmusic")).toEqual({
      musicApp: "qqmusic",
      trackId: "001jFNKT0iDQH1",
      url: RICK_ON_QQ,
      match: "fuzzy",
    });
    expect(qqMusicCalls).toHaveLength(2);
  });

  it("refuses a hit whose detail length differs, and keeps the QQ Music search link", async () => {
    const detail = structuredClone(qqMusicDetailRick);
    detail.songinfo.data.track_info.interval = 230;
    qqMusicAnswers({ search: { body: qqMusicSearchRickJson }, detail: { body: JSON.stringify(detail) } });
    const { store, paste } = setup();
    const after = await afterLook(store, await paste(SPOTIFY_LINK));

    expect(after.links.find((link) => link.musicApp === "qqmusic")).toMatchObject({
      match: "search",
      url: "https://y.qq.com/n/ryqq_v2/search?w=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&t=song",
    });
    expect(qqMusicCalls).toHaveLength(2);
  });
});

const QQ_DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";
const QQ_ROUTES = {
  "https://api.deezer.com/search": { body: deezerBlindingLightsJson },
  "https://itunes.apple.com/search": { body: NO_APPLE_MATCH },
};

const qqCalls = (calls: readonly string[]) => calls.filter((url) => url.startsWith(QQ_DETAIL));

describe("pasting a QQ Music song", () => {
  it.each([
    "https://y.qq.com/n/ryqq_v2/songDetail/000th8ka2NdnID",
    "https://y.qq.com/n/ryqq/songDetail/000th8ka2NdnID",
    "https://i.y.qq.com/v8/playsong.html?songmid=000th8ka2NdnID",
  ])("makes a bop from %s, with the ryqq_v2 page as QQ Music's real link, in one QQ Music call", async (pasted) => {
    const { fake, logged, store, paste } = setup({ ...QQ_ROUTES, [QQ_DETAIL]: { body: qqMusicDetailJson } });
    const result = await paste(pasted);
    const { bop } = result;
    expect(bop.recording).toMatchObject({
      title: "Blinding Lights",
      artist: "The Weeknd",
      album: "Blinding Lights",
      durationMs: 200_000,
      artworkUrl: "https://y.gtimg.cn/music/photo_new/T002R300x300M0000036Ue1l4K8s3c.jpg",
      isrc: "USUG11904206",
    });
    expect(bop.links.find((link) => link.musicApp === "qqmusic")).toEqual({
      musicApp: "qqmusic",
      trackId: "000th8ka2NdnID",
      url: "https://y.qq.com/n/ryqq_v2/songDetail/000th8ka2NdnID",
      match: "source",
    });
    expect(matches(bop)).toMatchObject({ qqmusic: "source", deezer: "fuzzy", spotify: "search" });
    expect(result.upstreamCalls).toBe(2);
    expect(outcomes(logged)).toEqual([
      expect.objectContaining({ event: "made", source: "qqmusic", isrc: "USUG11904206" }),
    ]);

    await afterLook(store, result);
    expect(qqCalls(fake.calls)).toHaveLength(1);
  });

  it("answers the same song pasted in another form from the stored bop, without asking QQ Music again", async () => {
    const { fake, paste } = setup({ ...QQ_ROUTES, [QQ_DETAIL]: { body: qqMusicDetailJson } });
    const first = await paste("https://i.y.qq.com/v8/playsong.html?songmid=000th8ka2NdnID");
    await first.look;
    const again = await paste("https://y.qq.com/n/ryqq/songDetail/000th8ka2NdnID");
    expect(again).toMatchObject({ bop: { recording: { id: first.bop.recording.id } }, cached: true, upstreamCalls: 0 });
    expect(qqCalls(fake.calls)).toHaveLength(1);
  });
});

describe("a QQ Music song that makes no bop", () => {
  it.each([
    [
      "404",
      qqMusicNotFoundJson,
      { code: "musicAppHasNoSong", status: 404, values: { musicApp: "QQ Music" } },
      "songinfo code 404",
    ],
    [
      "misshaped",
      JSON.stringify({ code: 0, songinfo: { code: 0, data: {} } }),
      { code: "musicAppNotAnswering", status: 502, values: {} },
      "changed shape",
    ],
  ])(
    "fails the paste on a %s detail answer, logs it, and makes no bop",
    async (_, body, failure: Readonly<Record<string, unknown>>, reason) => {
      const { fake, logged, store, paste } = setup({ ...QQ_ROUTES, [QQ_DETAIL]: { body } });
      const pasted = "https://y.qq.com/n/ryqq_v2/songDetail/000th8ka2NdnID";
      const error = await failureOf(paste(pasted));
      expect(error).toBeInstanceOf(Refusal);
      expect(error).toMatchObject(failure);
      expect(logged).toContainEqual({ event: "qqmusic_read_failed", mid: "000th8ka2NdnID", reason });
      expect(fake.calls).toHaveLength(1);
      expect(await store.find({ pastedLink: pasted })).toBeNull();
    },
  );
});

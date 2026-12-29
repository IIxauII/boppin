import { describe, expect, it } from "vitest";
import { USER_AGENT } from "../../src/http/http";
import { qqMusicLook, readQqMusicSong } from "../../src/music-apps/qqmusic";
import type { Fetcher } from "../../src/lib/types";
import detailJson from "../fixtures/qqmusic-detail.json?raw";
import notFoundJson from "../fixtures/qqmusic-detail-notfound.json?raw";
import twoSingersJson from "../fixtures/qqmusic-detail-two-singers.json?raw";
import { networkDown, pastedSong, recordedFetcher, type Recorded } from "../helpers";
import { MID, SONG_PAGE, detailCall, DETAIL, withSong, withTrack } from "./qqmusic";

const PASTED = pastedSong("qqmusic", `https://i.y.qq.com/v8/playsong.html?songmid=${MID}`);

function qqMusic(route: Recorded | (() => Recorded)) {
  const fake = recordedFetcher({ [DETAIL]: route });
  const logged: Array<Record<string, unknown>> = [];
  return { fake, logged, look: qqMusicLook(fake.fetch, (entry) => void logged.push(entry)) };
}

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
    const pasted = pastedSong("qqmusic", "https://y.qq.com/n/ryqq/songDetail/001JITda3sTVCc");
    expect((await look.source(pasted)).meta).toMatchObject({
      title: "Somebody That I Used to Know",
      artist: "Gotye, Kimbra",
      album: "Making Mirrors",
      durationMs: 244_000,
    });
  });
});

describe("QQ Music look: a song that can't be read", () => {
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
    ["a network error", networkDown, "network down"],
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

describe("QQ Music song reader: malformed album mid", () => {
  it.each(["../foo", "?x=1", "0036Ue1l4K8s3c/../x"])(
    "drops the cover URL when the album mid %j is malformed",
    async (albumMid) => {
      const fake = recordedFetcher({
        [DETAIL]: { body: withTrack({ album: { mid: albumMid, name: "Blinding Lights" } }) },
      });
      expect(await readQqMusicSong(fake.fetch, MID)).toMatchObject({
        kind: "found",
        song: { trackId: MID, artworkUrl: null },
      });
    },
  );
});

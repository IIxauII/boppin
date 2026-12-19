import { describe, expect, it } from "vitest";
import { NotAnswered } from "../../../src/http/errors";
import { findInnerTubeLink } from "../../../src/music-apps/youtube/innertube";
import type { TrackMeta } from "../../../src/lib/types";
import searchNoneJson from "../../fixtures/innertube-search-none.json?raw";
import searchRickJson from "../../fixtures/innertube-search-rick.json?raw";
import { recordedFetcher, type Recorded } from "../../helpers";

const SEARCH = "https://music.youtube.com/youtubei/v1/search";

const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: "Whenever You Need Somebody",
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};

const noLog = () => {};

function innerTube(search: Recorded) {
  return recordedFetcher({ [SEARCH]: search });
}

describe("YouTube Music's InnerTube search", () => {
  it("finds the song's art track, matched on title, artist and length, as a YouTube Music link", async () => {
    const fake = innerTube({ body: searchRickJson });
    expect(await findInnerTubeLink(fake.fetch, RICK, noLog)).toEqual({
      musicApp: "youtube",
      trackId: "lYBUbBu4W08",
      url: "https://music.youtube.com/watch?v=lYBUbBu4W08",
      match: "fuzzy",
    });
    expect(fake.calls).toHaveLength(1);
  });

  it("searches songs by artist and title as YouTube Music's web client in Germany", async () => {
    const sent: { url: string; body: unknown; userAgent: string | null }[] = [];
    const fetcher = async (url: string, init?: RequestInit) => {
      const body: unknown = JSON.parse(await new Request(url, init).text());
      sent.push({ url, body, userAgent: new Headers(init?.headers).get("User-Agent") });
      return new Response(searchRickJson);
    };
    await findInnerTubeLink(fetcher, { ...RICK, title: "Never Gonna Give You Up (2022 Remaster)" }, noLog);

    expect(sent).toEqual([
      {
        url: "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
        body: {
          context: { client: { clientName: "WEB_REMIX", clientVersion: "1.20261122.17.00", hl: "en", gl: "DE" } },
          query: "Rick Astley Never Gonna Give You Up",
          params: "EgWKAQIIAWoMEA4QChADEAQQCRAF",
        },
        userAgent: "Mozilla/5.0",
      },
    ]);
  });
});

describe("YouTube Music's InnerTube search: the hit it takes", () => {
  it("takes only an art track, as the official search takes only a Topic channel's upload", async () => {
    const noArtTrack = searchRickJson.replaceAll('"MUSIC_VIDEO_TYPE_ATV"', '"MUSIC_VIDEO_TYPE_OMV"');
    const events: Record<string, unknown>[] = [];
    expect(
      await findInnerTubeLink(innerTube({ body: noArtTrack }).fetch, RICK, (entry) => void events.push(entry)),
    ).toBeNull();
    expect(events).toEqual([]);
  });

  it("finds nothing, and logs nothing, when the search has no results", async () => {
    const events: Record<string, unknown>[] = [];
    expect(
      await findInnerTubeLink(innerTube({ body: searchNoneJson }).fetch, RICK, (entry) => void events.push(entry)),
    ).toBeNull();
    expect(events).toEqual([]);
  });

  it("finds nothing when the art track's length is off by more than the fuzzy rule allows", async () => {
    expect(
      await findInnerTubeLink(innerTube({ body: searchRickJson }).fetch, { ...RICK, durationMs: 240_000 }, noLog),
    ).toBeNull();
  });

  it("matches a song credited to several artists on the first", async () => {
    expect(
      await findInnerTubeLink(
        innerTube({ body: searchRickJson }).fetch,
        { ...RICK, artist: "Rick Astley, Rickroll Choir" },
        noLog,
      ),
    ).toMatchObject({ trackId: "lYBUbBu4W08" });
  });
});

describe("YouTube Music's InnerTube search: an answer it can't use", () => {
  it.each([
    ["isn't JSON", "<html>Something went wrong</html>", "not JSON"],
    ["has no search tab", JSON.stringify({ contents: { singleColumnBrowseResultsRenderer: {} } }), "no section list"],
    [
      "has no song shelf",
      searchRickJson.replaceAll('"musicShelfRenderer"', '"musicCardShelfRenderer"'),
      "no song shelf",
    ],
    [
      "has songs in no shape it knows",
      searchRickJson.replaceAll('"playlistItemData"', '"itemData"'),
      "no readable song",
    ],
  ])("answers no call made, logged once, when the answer %s", async (_, body, reason) => {
    const events: Record<string, unknown>[] = [];
    await expect(
      findInnerTubeLink(innerTube({ body }).fetch, RICK, (entry) => void events.push(entry)),
    ).rejects.toBeInstanceOf(NotAnswered);
    expect(events).toEqual([{ event: "innertube_unusable_answer", finder: "youtube", reason }]);
  });

  it.each([403, 429])("answers no call made when InnerTube blocks the call (%i)", async (status) => {
    const events: Record<string, unknown>[] = [];
    await expect(
      findInnerTubeLink(innerTube({ status }).fetch, RICK, (entry) => void events.push(entry)),
    ).rejects.toBeInstanceOf(NotAnswered);
    expect(events).toEqual([{ event: "youtube_refused", finder: "youtube", call: "InnerTube search", status }]);
  });

  it("fails when InnerTube doesn't answer", async () => {
    await expect(findInnerTubeLink(innerTube({ status: 503 }).fetch, RICK, noLog)).rejects.toThrow(
      "InnerTube search answered 503",
    );
  });
});

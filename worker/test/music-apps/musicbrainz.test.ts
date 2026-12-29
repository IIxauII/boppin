import { describe, expect, it } from "vitest";
import { askMusicBrainz, musicBrainzFinder, searchMusicBrainz } from "../../src/music-apps/musicbrainz";
import type { TrackMeta } from "../../src/lib/types";
import isrcJson from "../fixtures/musicbrainz-isrc.json?raw";
import { recordedFetcher } from "../helpers";
import { ISRC, askAnswering } from "./musicbrainz";

const LOOKUP = `https://musicbrainz.org/ws/2/isrc/${ISRC}?inc=url-rels&fmt=json`;

describe("asking MusicBrainz by ISRC (recorded response)", () => {
  it("makes one call, the ISRC lookup with URL relationships, as boppin", async () => {
    const fake = recordedFetcher({ "https://musicbrainz.org/": { body: isrcJson } });
    let userAgent: string | null = null;
    await askMusicBrainz((url, init) => {
      userAgent = new Headers(init?.headers).get("User-Agent");
      return fake.fetch(url, init);
    }, ISRC);
    expect(fake.calls).toEqual([LOOKUP]);
    expect(userAgent).toBe("boppin/1.0 (+https://boppin.de)");
  });

  it("answers a 404 as no recordings: MusicBrainz doesn't know the ISRC", async () => {
    const { answer } = await askAnswering({ status: 404, body: '{"error":"Not Found"}' });
    expect(answer).toEqual({ kind: "answered", recordings: [] });
  });

  it("fails on a 503, a timeout or an answer that isn't an ISRC lookup", async () => {
    expect(
      (
        await askAnswering({
          status: 503,
          body: '{"error": "The MusicBrainz web server is currently busy. Please try again later."}',
        })
      ).answer.kind,
    ).toBe("failed");
    expect(
      (
        await askAnswering(() => {
          throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
        })
      ).answer.kind,
    ).toBe("failed");
    expect((await askAnswering({ body: '{"recordings": "nope"}' })).answer.kind).toBe("failed");
    expect((await askAnswering({ body: "<html>" })).answer.kind).toBe("failed");
  });
});

describe("the MusicBrainz finder", () => {
  it("is queued only for the music apps it often has a link for", () => {
    expect([...musicBrainzFinder.musicApps].toSorted()).toEqual([
      "apple",
      "audiomack",
      "deezer",
      "qobuz",
      "spotify",
      "tidal",
      "youtube",
    ]);
  });
});

describe("searching MusicBrainz by name", () => {
  it("normalizes hyphenated ISRCs and drops bogus ones", async () => {
    const body = JSON.stringify({
      recordings: [
        {
          title: "Song",
          length: 200_000,
          "artist-credit": [{ name: "Artist" }],
          isrcs: ["gb-um7-11-11004", "NONE", "GBUM71111004"],
          releases: [{}],
        },
      ],
    });
    const fake = recordedFetcher({ "https://musicbrainz.org/": { body } });
    const song: TrackMeta = {
      title: "Song",
      artist: "Artist",
      album: null,
      durationMs: 200_000,
      artworkUrl: null,
      isrc: null,
    };
    expect(await searchMusicBrainz(song, fake.fetch)).toEqual(["GBUM71111004"]);
  });

  it("clamps the lower duration bound to zero for tracks shorter than the tolerance", async () => {
    const fake = recordedFetcher({ "https://musicbrainz.org/": { body: '{"recordings":[]}' } });
    const brief: TrackMeta = {
      title: "Intro",
      artist: "Artist",
      album: null,
      durationMs: 1500,
      artworkUrl: null,
      isrc: null,
    };
    expect(await searchMusicBrainz(brief, fake.fetch)).toEqual([]);
    const query = new URL(fake.calls[0]!).searchParams.get("query");
    expect(query).toContain("dur:[0 TO 4500]");
  });
});

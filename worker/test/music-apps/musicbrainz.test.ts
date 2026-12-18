import { describe, expect, it } from "vitest";
import { parseLink } from "@boppin/paste";
import {
  askMusicBrainz,
  musicBrainzFinder,
  musicBrainzLinks,
  type MusicBrainzRecording,
} from "../../src/music-apps/musicbrainz";
import type { MusicAppLink } from "@boppin/bop";
import isrcJson from "../fixtures/musicbrainz-isrc.json?raw";
import { recordedFetcher, type Recorded } from "../helpers";
import { relation } from "../musicbrainz";

const ISRC = "GBARL0600786";
const LOOKUP = `https://musicbrainz.org/ws/2/isrc/${ISRC}?inc=url-rels&fmt=json`;

async function ask(recorded: Recorded | (() => Recorded)) {
  const fake = recordedFetcher({ "https://musicbrainz.org/": recorded });
  return { fake, answer: await askMusicBrainz(fake.fetch, ISRC) };
}

async function recordingsOf(recorded: Recorded): Promise<readonly MusicBrainzRecording[]> {
  const { answer } = await ask(recorded);
  if (answer.kind !== "answered") throw answer.error;
  return answer.recordings;
}

function recording(lengthMs: number | null, urls: readonly string[]): unknown {
  return {
    id: "x",
    title: "Song",
    length: lengthMs,
    relations: urls.map((url) => relation(url)),
  };
}

const answering = (...recordings: readonly unknown[]): Recorded => ({
  body: JSON.stringify({ isrc: ISRC, recordings }),
});

const byMusicApp = (links: readonly MusicAppLink[]) =>
  Object.fromEntries(links.map((link) => [link.musicApp, link.url]));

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

  it("gives a real link, matched by ISRC, for every music app the recording links to", async () => {
    const links = musicBrainzLinks(await recordingsOf({ body: isrcJson }), 213_573);
    expect(links).toEqual(
      expect.arrayContaining<MusicAppLink>([
        { musicApp: "tidal", trackId: "490851477", url: "https://tidal.com/track/490851477", match: "isrc" },
        {
          musicApp: "youtube",
          trackId: "Om61naQC8is",
          url: "https://music.youtube.com/watch?v=Om61naQC8is",
          match: "isrc",
        },
        {
          musicApp: "spotify",
          trackId: "1Ojc3QD0dfJ5HG8uzLsfTg",
          url: "https://open.spotify.com/track/1Ojc3QD0dfJ5HG8uzLsfTg",
          match: "isrc",
        },
        { musicApp: "deezer", trackId: "3750996072", url: "https://www.deezer.com/track/3750996072", match: "isrc" },
        { musicApp: "apple", trackId: "1624945512", url: "https://music.apple.com/gb/song/1624945512", match: "isrc" },
      ]),
    );
    expect(links).toHaveLength(5);
  });

  it("writes every YouTube and Tidal track link the same way, and a music app's first link wins", async () => {
    const recordings = await recordingsOf(
      answering(
        recording(200_000, [
          "https://youtu.be/AAAAAAAAAAA",
          "https://www.youtube.com/watch?v=BBBBBBBBBBB&t=1",
          "https://listen.tidal.com/track/42",
        ]),
      ),
    );
    expect(byMusicApp(musicBrainzLinks(recordings, 200_000))).toEqual({
      youtube: "https://music.youtube.com/watch?v=AAAAAAAAAAA",
      tidal: "https://tidal.com/track/42",
    });
  });

  it("gives SoundCloud's and Amazon Music's track links", async () => {
    const recordings = await recordingsOf(
      answering(
        recording(200_000, [
          "https://soundcloud.com/daftpunkofficialmusic/harder-better-faster",
          "https://music.amazon.com/tracks/B00FJ8BA7I",
        ]),
      ),
    );
    expect(byMusicApp(musicBrainzLinks(recordings, 200_000))).toEqual({
      soundcloud: "https://soundcloud.com/daftpunkofficialmusic/harder-better-faster",
      amazon: "https://music.amazon.com/tracks/B00FJ8BA7I",
    });
  });

  // Both as live MusicBrainz held them on 2026-11-24.
  it("gives Qobuz's and Audiomack's track links", async () => {
    const recordings = await recordingsOf(
      answering(
        recording(200_000, [
          "https://open.qobuz.com/track/200804904",
          "https://audiomack.com/oasis/song/songbird-6907985",
        ]),
      ),
    );
    expect(musicBrainzLinks(recordings, 200_000)).toEqual<MusicAppLink[]>([
      { musicApp: "qobuz", trackId: "200804904", url: "https://open.qobuz.com/track/200804904", match: "isrc" },
      {
        musicApp: "audiomack",
        trackId: "oasis/songbird-6907985",
        url: "https://audiomack.com/oasis/song/songbird-6907985",
        match: "isrc",
      },
    ]);
  });

  it("reads an Audiomack link in capitals as a paste of it is read, so both give one track", async () => {
    const link = "https://audiomack.com/Oasis/song/Songbird-6907985";
    const recordings = await recordingsOf(answering(recording(200_000, [link])));
    expect(musicBrainzLinks(recordings, 200_000)).toEqual<MusicAppLink[]>([
      {
        musicApp: "audiomack",
        trackId: "oasis/songbird-6907985",
        url: "https://audiomack.com/oasis/song/songbird-6907985",
        match: "isrc",
      },
    ]);
    expect(parseLink(link)).toMatchObject({ musicApp: "audiomack", id: "oasis/songbird-6907985" });
  });

  it("reads every source music app's links as a paste of them is read, keeping Apple Music's storefront", async () => {
    const recordings = await recordingsOf(
      answering(
        recording(200_000, [
          "https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT",
          "https://music.apple.com/de/album/never-gonna-give-you-up/1558533900?i=1558534271",
          "https://listen.tidal.com/album/77646168/track/77646169",
          "https://japanesebreakfast.bandcamp.com/track/Be-Sweet",
          "https://i.y.qq.com/v8/playsong.html?songmid=0039MnYb0qxYhV",
        ]),
      ),
    );
    expect(byMusicApp(musicBrainzLinks(recordings, 200_000))).toEqual({
      spotify: "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT",
      apple: "https://music.apple.com/de/song/1558534271",
      tidal: "https://tidal.com/track/77646169",
      bandcamp: "https://japanesebreakfast.bandcamp.com/track/be-sweet",
      qqmusic: "https://y.qq.com/n/ryqq_v2/songDetail/0039MnYb0qxYhV",
    });
  });

  it("drops an Apple Music song without a storefront, which its ID alone doesn't say", async () => {
    const recordings = await recordingsOf(answering(recording(200_000, ["https://music.apple.com/song/1558534271"])));
    expect(musicBrainzLinks(recordings, 200_000)).toEqual([]);
  });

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

  it("ignores Qobuz and Audiomack pages that aren't the track", async () => {
    const recordings = await recordingsOf(
      answering(
        recording(200_000, [
          "https://open.qobuz.com/album/0886449666430",
          "https://www.qobuz.com/de-de/album/flowers-miley-cyrus/ezc4lvzlbfdkb",
          "https://open.qobuz.com/track/200804904/extra",
          "https://open.qobuz.com/track/abc",
          "https://audiomack.com/oasis",
          "https://audiomack.com/artist/2hat",
          "https://audiomack.com/migos/album/audiomacklive-presents-migos-trap-symphony",
          "https://audiomack.com/oasis/song",
          "https://audiomack.com/oasis/song/songbird-6907985/extra",
          "http://audiomack.com/1hunnidbeats/song/2223",
        ]),
      ),
    );
    expect(musicBrainzLinks(recordings, 200_000)).toEqual([]);
  });

  it("ignores release, artist and other pages that aren't the track", async () => {
    const recordings = await recordingsOf(
      answering(
        recording(200_000, [
          "https://tidal.com/album/1550547",
          "https://tidal.com/artist/8847",
          "https://open.spotify.com/album/2noRn2Aes5aoNVsU6iWThc",
          "https://open.spotify.com/artist/4tZwfgrHOc3mvqYlEYSvVi",
          "https://music.apple.com/gb/album/discovery/697194953",
          "https://www.deezer.com/album/302127",
          "https://www.youtube.com/channel/UC_kRDKYrUlrbtrSiyu5Tflg",
          "https://soundcloud.com/daftpunkofficialmusic",
          "https://soundcloud.com/daftpunkofficialmusic/sets/discovery",
          "https://soundcloud.com/daftpunkofficialmusic/likes",
          "https://soundcloud.com/daftpunkofficialmusic/tracks",
          "https://www.amazon.com/dp/B00FJ8BA7I",
          "http://tidal.com/track/1",
          "https://example.com/track/1",
        ]),
      ),
    );
    expect(musicBrainzLinks(recordings, 200_000)).toEqual([]);
  });

  it("takes the links of the recording closest to the bop's length", async () => {
    const recordings = await recordingsOf(
      answering(
        recording(240_000, ["https://tidal.com/track/1"]),
        recording(201_000, ["https://tidal.com/track/2"]),
        recording(198_500, ["https://tidal.com/track/3"]),
      ),
    );
    expect(byMusicApp(musicBrainzLinks(recordings, 200_000))).toEqual({ tidal: "https://tidal.com/track/2" });
  });

  it("gives no links when the closest recording is outside the length tolerance", async () => {
    const recordings = await recordingsOf(
      answering(recording(204_000, ["https://tidal.com/track/1"]), recording(250_000, ["https://tidal.com/track/2"])),
    );
    expect(musicBrainzLinks(recordings, 200_000)).toEqual([]);
    expect(musicBrainzLinks(recordings.slice(0, 1), 200_000)).toEqual([]);
  });

  it("without the bop's length, takes links only from a lone recording", async () => {
    const one = await recordingsOf(answering(recording(204_000, ["https://tidal.com/track/1"])));
    expect(byMusicApp(musicBrainzLinks(one, null))).toEqual({ tidal: "https://tidal.com/track/1" });
    const two = await recordingsOf(
      answering(recording(200_000, ["https://tidal.com/track/1"]), recording(200_000, ["https://tidal.com/track/2"])),
    );
    expect(musicBrainzLinks(two, null)).toEqual([]);
  });

  it("takes a lone recording of unknown length", async () => {
    const one = await recordingsOf(answering(recording(null, ["https://tidal.com/track/1"])));
    expect(byMusicApp(musicBrainzLinks(one, 200_000))).toEqual({ tidal: "https://tidal.com/track/1" });
  });

  it("answers a 404 as no recordings: MusicBrainz doesn't know the ISRC", async () => {
    const { answer } = await ask({ status: 404, body: '{"error":"Not Found"}' });
    expect(answer).toEqual({ kind: "answered", recordings: [] });
  });

  it("fails on a 503, a timeout or an answer that isn't an ISRC lookup", async () => {
    expect(
      (
        await ask({
          status: 503,
          body: '{"error": "The MusicBrainz web server is currently busy. Please try again later."}',
        })
      ).answer.kind,
    ).toBe("failed");
    expect(
      (
        await ask(() => {
          throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
        })
      ).answer.kind,
    ).toBe("failed");
    expect((await ask({ body: '{"recordings": "nope"}' })).answer.kind).toBe("failed");
    expect((await ask({ body: "<html>" })).answer.kind).toBe("failed");
  });
});

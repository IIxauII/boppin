import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import type { TrackRef } from "@boppin/paste";
import { ISRC_SOURCES } from "../../src/isrc-sources/isrc-sources";
import type { Log } from "../../src/lib/log";
import { localLookups } from "../../src/look-steps/lookups";
import { appleAccess } from "../../src/music-apps/apple/apple";
import { parseSongPage, type ApplePages } from "../../src/music-apps/apple/apple-pages";
import { itunesGate } from "../../src/music-apps/apple/itunes";
import { tidalAccess } from "../../src/music-apps/tidal/tidal";
import { FINDERS } from "../../src/finders/real-links";
import { switchedOn } from "../../src/lib/secrets";
import { SOURCE_MUSIC_APPS } from "../../src/music-apps/source-music-apps";
import songPageHtml from "../fixtures/apple-song.html?raw";
import deezerQuotaJson from "../fixtures/deezer-quota.json?raw";
import spotifyHtml from "../fixtures/spotify-track.html?raw";
import { pastedSong, recordedFetcher, type Recorded, type Routes } from "../helpers";

function lookups(routes: Routes, applePages?: ApplePages) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  const log: Log = (entry) => void logged.push(entry);
  const apple = appleAccess({ gate: itunesGate(() => null), pages: applePages, now: () => 1, log });
  const tidal = tidalAccess({ now: () => 1, sharedCache: () => null });
  return {
    fake,
    logged,
    lookups: localLookups({
      fetcher: fake.fetch,
      log,
      apple,
      tidal,
      finders: switchedOn({}, FINDERS),
      isrcSources: switchedOn({}, ISRC_SOURCES),
      sourceMusicApps: switchedOn({}, SOURCE_MUSIC_APPS),
      lines: env.LINES,
      env: {},
    }),
  };
}

describe("lookups: every method returns data, never throws", () => {
  it("reports a source that doesn't exist with the message for the user", async () => {
    const { lookups: l } = lookups({ "https://open.spotify.com/": { status: 404 } });
    const track = pastedSong("spotify", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
    expect(await l.source(track)).toEqual({
      ok: false,
      refused: { code: "musicAppHasNoSong", values: { musicApp: "Spotify" } },
      calls: 1,
    });
  });

  it("reports an unexpected failure without a user message, and logs it", async () => {
    const { lookups: l, logged } = lookups({});
    const track = pastedSong("deezer", "https://www.deezer.com/track/14408104");
    const result = await l.source(track);
    expect(result).toMatchObject({ ok: false, refused: null, calls: 1 });
    expect(logged[0]).toMatchObject({ event: "lookup_failed" });
  });

  it("answers a source music app that is switched off with a failure, and asks nobody", async () => {
    const { lookups: l, fake, logged } = lookups({});
    const track: TrackRef = {
      kind: "track",
      musicApp: "tidal",
      id: "1781883",
      storefront: null,
      canonical: "https://tidal.com/track/1781883",
    };
    expect(await l.source(track)).toEqual({
      ok: false,
      refused: null,
      error: "unknown source music app: tidal",
      calls: 0,
    });
    expect(fake.calls).toEqual([]);
    expect(logged).toEqual([{ event: "lookup_failed", error: "unknown source music app: tidal" }]);
  });
});

describe("the requests a lookup counts", () => {
  it("returns the source with its link and the number of requests it took", async () => {
    const { lookups: l } = lookups({ "https://open.spotify.com/track/": { body: spotifyHtml } });
    const track = pastedSong("spotify", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=x");
    expect(await l.source(track)).toMatchObject({
      ok: true,
      calls: 1,
      meta: { title: "Never Gonna Give You Up", artist: "Rick Astley" },
      link: { musicApp: "spotify", match: "source", url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC" },
    });
  });

  it("counts an Apple page read elsewhere on the lookup's behalf", async () => {
    const asked: string[] = [];
    const applePages: ApplePages = {
      search: () => Promise.resolve([]),
      song: (id, storefront) => {
        asked.push(`song ${storefront} ${id}`);
        return Promise.resolve(parseSongPage(songPageHtml, id, storefront));
      },
    };
    const { lookups: l, fake } = lookups(
      { "https://itunes.apple.com/": { status: 429, headers: { "Retry-After": "30" } } },
      applePages,
    );
    const track = pastedSong("apple", "https://music.apple.com/de/song/never-gonna-give-you-up/1559523359");
    expect(await l.source(track)).toMatchObject({
      ok: true,
      calls: 2,
      meta: { title: "Never Gonna Give You Up" },
      link: { musicApp: "apple", match: "source" },
    });
    expect(asked).toEqual(["song de 1559523359"]);
    expect(fake.calls).toHaveLength(1);
  });
});

describe("lookups: finder throttling", () => {
  it.each<[string, Recorded, number]>([
    ["HTTP 429", { status: 429, headers: { "Retry-After": "30" } }, 30],
    ["HTTP 200 quota error", { body: deezerQuotaJson }, 60],
  ])("logs Deezer %s as finder_throttled without failing the look", async (_, response, retryAfterSeconds) => {
    const { lookups: l, logged } = lookups({ "https://api.deezer.com/": response });
    const result = await l.findLinks("deezer", {
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: null,
      durationMs: 213_000,
      artworkUrl: null,
      isrc: "GBARL0600786",
    });
    expect(result).toEqual({ links: [], details: {}, failed: false, calls: 1 });
    expect(logged).toEqual([{ event: "finder_throttled", finder: "deezer", retryAfterSeconds }]);
  });
});

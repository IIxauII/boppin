import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import type { BopStore } from "../src/bop-store";
import type { LogEntry } from "../src/lib/log";
import { Refusal } from "@boppin/paste";
import { ask } from "../src/lib/http";
import { FINDERS, type Finder } from "../src/real-links";
import type { SecretValues } from "../src/secrets";
import { SOURCE_MUSIC_APPS, type SourceMusicApp } from "../src/source-music-apps";
import { itunesGate } from "../src/music-apps/itunes";
import type { Opened, Pasted } from "../src/looks";
import type { Steps } from "../src/look-steps";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { Fetcher, TrackMeta } from "../src/types";
import { resetBops, testBopStore, testStart } from "./bops";
import searchPageHtml from "./fixtures/apple-search.html?raw";
import audiomackOembedJson from "./fixtures/audiomack-oembed.json?raw";
import bandcampNoIsrcHtml from "./fixtures/bandcamp-track-no-isrc.html?raw";
import bandcampHtml from "./fixtures/bandcamp-track.html?raw";
import bandcampChallengeHtml from "./fixtures/bandcamp-challenge.html?raw";
import bandcampSearchBeSweetJson from "./fixtures/bandcamp-search-be-sweet.json?raw";
import deezerBeSweetJson from "./fixtures/deezer-isrc-be-sweet.json?raw";
import deezerSwedenJson from "./fixtures/deezer-search-sweden.json?raw";
import songPageHtml from "./fixtures/apple-song.html?raw";
import deezerIsrcJson from "./fixtures/deezer-isrc.json?raw";
import deezerNotFoundJson from "./fixtures/deezer-notfound.json?raw";
import deezerIsrcGotyeJson from "./fixtures/deezer-isrc-gotye.json?raw";
import deezerIsrcGotyeGbJson from "./fixtures/deezer-isrc-gotye-gb.json?raw";
import deezerIsrcKreeshaJson from "./fixtures/deezer-isrc-kreesha.json?raw";
import deezerSearchNoneJson from "./fixtures/deezer-search-none.json?raw";
import musicBrainzSearchGotye from "./fixtures/musicbrainz-search-gotye.json";
import musicBrainzSearchGotyeJson from "./fixtures/musicbrainz-search-gotye.json?raw";
import embedTwoArtistsHtml from "./fixtures/spotify-embed-two-artists.html?raw";
import deezerSearchLastLastJson from "./fixtures/deezer-search-last-last.json?raw";
import deezerBlindingLightsJson from "./fixtures/deezer-search-blinding-lights.json?raw";
import qqMusicDetailJson from "./fixtures/qqmusic-detail.json?raw";
import qqMusicNotFoundJson from "./fixtures/qqmusic-detail-notfound.json?raw";
import qqMusicDetailRick from "./fixtures/qqmusic-detail-rick.json";
import qqMusicDetailRickJson from "./fixtures/qqmusic-detail-rick.json?raw";
import qqMusicSearchRickJson from "./fixtures/qqmusic-search-rick.json?raw";
import itunesSearch from "./fixtures/itunes-search.json";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import embedHtml from "./fixtures/spotify-embed.html?raw";
import spotifyHtml from "./fixtures/spotify-track.html?raw";
import {
  appleHeld,
  HEALTHY,
  recordedFetcher,
  testLooksFor,
  tidalSearchKeeping,
  type Recorded,
  type Routes,
  type TestLooksOptions,
} from "./helpers";
import musicBrainzJson from "./fixtures/musicbrainz-isrc.json?raw";
import { bandcampAnswers, bandcampCalls } from "./bandcamp";
import { linesDrained } from "./lines";
import {
  musicBrainzAnswers,
  musicBrainzCalls,
  musicBrainzHeld,
  musicBrainzSearchAnswers,
  musicBrainzSearches,
} from "./musicbrainz";
import { qqMusicAnswers, qqMusicCalls } from "./qqmusic";
import tidalTokenJson from "./fixtures/tidal-token.json?raw";
import tidalTracksJson from "./fixtures/tidal-tracks-isrc.json?raw";
import tidalTracksNoneJson from "./fixtures/tidal-tracks-none.json?raw";
import tidalTrack from "./fixtures/tidal-track.json";
import tidalTrackJson from "./fixtures/tidal-track.json?raw";
import tidalSearchGotye from "./fixtures/tidal-search-gotye.json";
import tidalSearchGotyeJson from "./fixtures/tidal-search-gotye.json?raw";
import deezerSearchBbcJson from "./fixtures/deezer-search-bbc.json?raw";
import youTubeOembedBbcJson from "./fixtures/youtube-oembed-bbc.json?raw";
import youTubeOembedRickJson from "./fixtures/youtube-oembed-rick-topic.json?raw";
import youTubeQuotaExceededJson from "./fixtures/youtube-quota-exceeded.json?raw";
import youTubeVideosBbcJson from "./fixtures/youtube-videos-bbc.json?raw";
import youTubeVideosRickJson from "./fixtures/youtube-videos-rick-topic.json?raw";
import { YOUTUBE_TEST_KEY } from "./youtube";

const OWN_HOST = "boppin.test";
const SPOTIFY_LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const DEEZER_LINK = "https://www.deezer.com/track/14408104";
const APPLE_LINK = "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421";
const NO_DEEZER_MATCH = JSON.stringify({ data: [], total: 0 });
const NO_APPLE_MATCH = JSON.stringify({ resultCount: 0, results: [] });

const OUTCOMES = new Set<unknown>(["made", "joined", "looked", "look_failed", "rechecked", "recheck_failed"]);

function setup(
  routes: Routes = HEALTHY,
  options: {
    readonly now?: () => number;
    readonly steps?: (inProcess: Steps) => Steps;
    readonly fetcher?: Fetcher;
  } & Pick<TestLooksOptions, "finders" | "sourceMusicApps" | "secrets"> = {},
) {
  const fake = recordedFetcher(routes);
  const logged: LogEntry[] = [];
  const { looks, store } = testLooksFor(env, options.fetcher ?? fake.fetch, {
    now: options.now ?? (() => Date.now()),
    log: (entry) => void logged.push(entry),
    itunesGate: itunesGate(() => null),
    steps: options.steps,
    finders: options.finders,
    sourceMusicApps: options.sourceMusicApps,
    secrets: options.secrets,
  });
  return {
    fake,
    logged,
    store,
    paste: (input: string): Promise<Pasted> => looks.paste(input, OWN_HOST),
    open: (id: string, byPerson = true): Promise<Opened | null> => looks.open(id, byPerson),
  };
}

/** The bop as stored once the look that runs after the answer is done, and the MusicBrainz line has answered. */
async function afterLook(
  store: BopStore,
  result: { readonly bop: Bop; readonly look: Promise<void> | null },
): Promise<Bop> {
  await result.look;
  await linesDrained();
  return (await store.find({ id: result.bop.recording.id }))!;
}

function outcomes(logged: readonly LogEntry[]): LogEntry[] {
  return logged.filter((entry) => OUTCOMES.has(entry.event));
}

function matches(bop: Bop): Record<string, string> {
  return Object.fromEntries(bop.links.map((link) => [link.musicApp, link.match]));
}

async function failureOf(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending;
  } catch (error) {
    return error;
  }
  throw new Error("expected the paste to fail");
}

/** Today's source music app list, with Spotify's entry replaced by what `entry` makes of it. */
function sourceMusicAppsWithSpotify(entry: (spotify: SourceMusicApp) => SourceMusicApp): SourceMusicApp[] {
  return SOURCE_MUSIC_APPS.map((musicApp) => (musicApp.id === "spotify" ? entry(musicApp) : musicApp));
}

/** The steps, but a look's end can't be recorded while `fails` says so. */
function failingToRecord(inProcess: Steps, fails: () => boolean): Steps {
  return {
    ...inProcess,
    recordLook: (look) => (fails() ? Promise.reject(new Error("D1 is down")) : inProcess.recordLook(look)),
  };
}

beforeEach(resetBops);

describe("pasting a new song", () => {
  it("answers once Spotify and Deezer have, with Deezer's ISRC, and stores Apple's link after the answer", async () => {
    const apple = appleHeld();
    const { logged, store, paste } = setup(HEALTHY, { fetcher: apple.fetch });
    const result = await paste(`${SPOTIFY_LINK}?si=abc`);
    const { bop, cached, upstreamCalls } = result;

    expect(bop.recording.id).toMatch(/^[0-9A-Za-z]{8}$/u);
    expect(bop.recording).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      isrc: "GBARL0600786",
    });
    expect(cached).toBe(false);
    expect(matches(bop)).toEqual({
      spotify: "source",
      apple: "search",
      deezer: "fuzzy",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
    const byMusicApp = Object.fromEntries(bop.links.map((link) => [link.musicApp, link.url]));
    expect(byMusicApp.spotify).toBe(SPOTIFY_LINK);
    expect(byMusicApp.deezer).toBe(DEEZER_LINK);
    expect(byMusicApp.youtube).toBe(
      "https://music.youtube.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    );
    expect(upstreamCalls).toBe(2);
    expect(result.look).not.toBeNull();
    expect(outcomes(logged)).toEqual([
      { event: "made", id: bop.recording.id, source: "spotify", isrc: "GBARL0600786", matches: matches(bop) },
    ]);
    expect(matches((await store.find({ id: bop.recording.id }))!).apple).toBe("search");

    apple.release();
    const after = await afterLook(store, result);
    expect(after.links.find((link) => link.musicApp === "apple")).toMatchObject({ url: APPLE_LINK, match: "fuzzy" });
    expect(apple.calls).toHaveLength(3);
    expect(outcomes(logged).at(-1)).toEqual({ event: "looked", id: bop.recording.id, found: ["apple"], failed: false });
    expect((await store.open(bop.recording.id))?.looking).toBe(false);
  });

  it("converts a Deezer link by ISRC, and joins that bop when the Spotify link is pasted later", async () => {
    const { logged, store, paste } = setup();
    const fromDeezer = await paste(DEEZER_LINK);
    expect(fromDeezer.bop.recording.isrc).toBe("GBARL0600786");
    expect(matches(fromDeezer.bop)).toMatchObject({ deezer: "source", apple: "search", spotify: "search" });
    expect(matches(await afterLook(store, fromDeezer))).toMatchObject({
      deezer: "source",
      apple: "fuzzy",
      spotify: "search",
    });
    expect(outcomes(logged)[0]).toEqual(
      expect.objectContaining({ event: "made", id: fromDeezer.bop.recording.id, source: "deezer" }),
    );

    logged.length = 0;
    const fromSpotify = await paste(SPOTIFY_LINK);
    expect(fromSpotify.bop.recording.id).toBe(fromDeezer.bop.recording.id);
    expect(matches(fromSpotify.bop)).toMatchObject({ deezer: "source", apple: "fuzzy", spotify: "source" });
    expect(outcomes(logged)[0]).toEqual(
      expect.objectContaining({ event: "joined", id: fromDeezer.bop.recording.id, source: "spotify" }),
    );
  });

  it("converts a pasted ISRC through Deezer, and answers it again from the stored bop", async () => {
    const { fake, store, paste } = setup({
      ...HEALTHY,
      "https://api.deezer.com/track/isrc:GBARL0600786": { body: deezerIsrcJson },
    });
    const first = await paste("GB-ARL-06-00786");
    expect(first.bop.recording).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      isrc: "GBARL0600786",
    });
    expect(first.cached).toBe(false);
    expect(matches(first.bop)).toMatchObject({ deezer: "source", apple: "search", spotify: "search" });
    expect(fake.calls[0]).toBe("https://api.deezer.com/track/isrc:GBARL0600786");
    expect(first.upstreamCalls).toBe(1);
    expect(matches(await afterLook(store, first))).toMatchObject({ deezer: "source", apple: "fuzzy" });
    const calls = fake.calls.length;

    expect(await paste("gbarl0600786")).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
      look: null,
    });
    expect((await paste(DEEZER_LINK)).bop.recording.id).toBe(first.bop.recording.id);
    expect(fake.calls).toHaveLength(calls);
  });

  it("converts an Apple Music link, with only MusicBrainz left to ask after the answer", async () => {
    const { fake, logged, store, paste } = setup();
    const result = await paste(APPLE_LINK);
    const { bop, upstreamCalls } = result;
    expect(bop.recording).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      isrc: "GBARL0600786",
    });
    expect(matches(bop)).toMatchObject({ apple: "source", deezer: "fuzzy", spotify: "search" });
    expect(upstreamCalls).toBe(fake.calls.length);
    expect(outcomes(logged)).toEqual([expect.objectContaining({ event: "made", source: "apple" })]);

    await afterLook(store, result);
    expect(fake.calls).toHaveLength(upstreamCalls);
    expect(musicBrainzCalls.map((call) => call.isrc)).toEqual(["GBARL0600786"]);
  });

  it("converts an apple.co link into the bop its long link makes, and answers the long link from it", async () => {
    // The redirect has the shape recorded from apple.co/sagharbor, pointed at the song the fixtures hold.
    const landsOn = `${APPLE_LINK.replace("music.apple.com", "geo.music.apple.com")}?app=music&ls=1`;
    const routes = { ...HEALTHY, "https://apple.co/rickroll": { status: 302, headers: { Location: landsOn } } };
    const { fake, store, paste } = setup(routes);
    const result = await paste("https://apple.co/rickroll");
    expect(result.bop.recording).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      isrc: "GBARL0600786",
    });
    expect(matches(result.bop)).toMatchObject({ apple: "source" });
    expect(result.bop.links.find((link) => link.musicApp === "apple")).toMatchObject({ trackId: "1559885421" });

    await afterLook(store, result);
    const calls = fake.calls.length;
    for (const link of [APPLE_LINK, "https://apple.co/rickroll"]) {
      expect(await paste(link)).toMatchObject({
        bop: { recording: { id: result.bop.recording.id } },
        cached: true,
        upstreamCalls: 0,
      });
    }
    expect(fake.calls).toHaveLength(calls);
  });

  it("refuses an apple.co link that lands on an album, and makes no bop", async () => {
    const album =
      "https://music.apple.com/us/album/that-guy-single/6781040566?app=music&ls=1&itscg=80005&itsct=sng_tyler_thatguy_062426";
    const { fake, paste } = setup({
      ...HEALTHY,
      "https://apple.co/thatguy": { status: 302, headers: { Location: album } },
    });
    expect(await failureOf(paste("https://apple.co/thatguy"))).toMatchObject({ code: "notASong" });
    expect(fake.calls).toEqual(["https://apple.co/thatguy"]);
  });

  it("says a music service isn't answering when apple.co refuses, remembers neither that nor a dead link, and makes the bop once it answers", async () => {
    const landsOn = `${APPLE_LINK.replace("music.apple.com", "geo.music.apple.com")}?app=music&ls=1`;
    const answers = [
      { status: 429 },
      { status: 503 },
      { status: 404 },
      { status: 302, headers: { Location: landsOn } },
    ];
    const { fake, paste } = setup({
      ...HEALTHY,
      "https://apple.co/rickroll": () => answers.shift()!,
    });
    const asked = () => fake.calls.filter((url) => url === "https://apple.co/rickroll").length;

    const unavailable = { code: "musicAppNotAnswering", status: 502, values: {} };
    expect(await failureOf(paste("https://apple.co/rickroll"))).toMatchObject(unavailable);
    expect(await failureOf(paste("https://apple.co/rickroll"))).toMatchObject(unavailable);
    expect(await failureOf(paste("https://apple.co/rickroll"))).toMatchObject({
      code: "musicAppShortLinkNotASong",
      values: {},
    });
    expect(asked()).toBe(3);

    const result = await paste("https://apple.co/rickroll");
    expect(asked()).toBe(4);
    expect(result).toMatchObject({ cached: false, bop: { recording: { isrc: "GBARL0600786" } } });
  });

  it("reads Apple's public pages after the answer when the iTunes API throttles, then stops asking the API", async () => {
    const { fake, logged, store, paste } = setup({
      ...HEALTHY,
      "https://itunes.apple.com/search": { status: 429, headers: { "Retry-After": "30" } },
      "https://itunes.apple.com/lookup": { status: 429, headers: { "Retry-After": "30" } },
      "https://music.apple.com/de/search": { body: searchPageHtml },
      "https://music.apple.com/de/song/": { body: songPageHtml },
    });
    const first = await paste(SPOTIFY_LINK);
    expect(first.upstreamCalls).toBe(2);
    expect(matches(await afterLook(store, first)).apple).toBe("fuzzy");
    expect(fake.calls.filter((url) => url.startsWith("https://itunes.apple.com/"))).toHaveLength(1);
    expect(logged).toContainEqual({ event: "itunes_throttled", retryAfterSeconds: 30 });

    // A second, different link in the same isolate goes straight to the pages.
    await resetBops();
    const second = await paste(DEEZER_LINK);
    expect(matches(await afterLook(store, second)).apple).toBe("fuzzy");
    expect(fake.calls.filter((url) => url.startsWith("https://itunes.apple.com/"))).toHaveLength(1);
  });

  it("refuses a track link that points somewhere other than the music app", async () => {
    const poisoned = structuredClone(itunesSearch);
    for (const result of poisoned.results) result.trackViewUrl = "https://evil.example/phish?i=1";
    const { store, paste } = setup({
      ...HEALTHY,
      "https://itunes.apple.com/search": { body: JSON.stringify(poisoned) },
    });
    const after = await afterLook(store, await paste(SPOTIFY_LINK));
    expect(matches(after).apple).toBe("search");
    expect(after.links.every((link) => !link.url.includes("evil.example"))).toBe(true);
  });

  it("keeps Apple's search link when Apple fails after the answer, and looks again ten minutes later", async () => {
    let clock = testStart();
    let itunes: Recorded = { status: 500 };
    const { fake, logged, store, paste } = setup(
      {
        ...HEALTHY,
        "https://itunes.apple.com/search": () => itunes,
        "https://music.apple.com/": { status: 500 },
      },
      { now: () => clock },
    );
    const first = await paste(SPOTIFY_LINK);
    expect(matches(await afterLook(store, first)).apple).toBe("search");
    expect(outcomes(logged).at(-1)).toEqual({ event: "looked", id: first.bop.recording.id, found: [], failed: true });

    // Inside the 10-minute retry window, a paste asks nobody and looks for nothing.
    const calls = fake.calls.length;
    clock += 9 * 60 * 1000;
    expect(await paste(SPOTIFY_LINK)).toMatchObject({ cached: true, upstreamCalls: 0, look: null });
    expect(fake.calls.length).toBe(calls);

    // Past it, the same paste still answers at once, and finds Apple after the answer.
    itunes = { body: itunesSearchJson };
    clock += 2 * 60 * 1000;
    logged.length = 0;
    const second = await paste(SPOTIFY_LINK);
    expect(second).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
    expect(matches(second.bop).apple).toBe("search");
    expect(matches(await afterLook(store, second)).apple).toBe("fuzzy");
    expect(fake.calls.slice(calls)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
    expect(outcomes(logged)).toEqual([
      { event: "rechecked", id: first.bop.recording.id, found: ["apple"], failed: false },
    ]);
  });

  it.each([
    ["is blocked", { "https://open.spotify.com/track/": { status: 403 } }],
    [
      "times out",
      {
        "https://open.spotify.com/track/": () => {
          throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
        },
      },
    ],
  ])("still finds the song when Spotify's page %s, from the embed page", async (_, spotify: Routes) => {
    const { fake, paste } = setup({
      ...HEALTHY,
      ...spotify,
      "https://open.spotify.com/embed/track/": { body: embedHtml },
    });
    const { bop } = await paste(SPOTIFY_LINK);
    expect(bop.recording).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      isrc: "GBARL0600786",
    });
    expect(fake.calls.slice(0, 2)).toEqual([
      SPOTIFY_LINK,
      "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC",
    ]);
  });
});

const audiomack = (oembed = audiomackOembedJson): Record<string, Recorded> => ({
  "https://creators.audiomack.com/oembed": { body: oembed },
  "https://api.deezer.com/search": { body: deezerSearchLastLastJson },
  "https://itunes.apple.com/search": { body: NO_APPLE_MATCH },
});

describe("pasting an Audiomack song", () => {
  const ALIAS = "https://audiomack.com/burna-boy/song/last-last";
  const OWN_LINK = "https://audiomack.com/burna-boy/song/last-last-africa";

  it("makes a bop from Deezer's match on title, artist and album, with the song's own link as Audiomack's real link", async () => {
    const { fake, logged, store, paste } = setup(audiomack());
    const result = await paste(ALIAS);
    const { bop } = result;
    expect(bop.recording).toMatchObject({
      title: "Last Last",
      artist: "Burna Boy",
      album: "Love, Damini",
      isrc: "USAT22204901",
      durationMs: 172_000,
    });
    expect(bop.recording.artworkUrl).toBe("https://i.audiomack.com/burna-boy/3f53fd5249.webp");
    expect(bop.links.find((link) => link.musicApp === "audiomack")).toEqual({
      musicApp: "audiomack",
      trackId: "burna-boy/last-last-africa",
      url: OWN_LINK,
      match: "source",
    });
    expect(bop.links.find((link) => link.musicApp === "deezer")).toMatchObject({
      url: "https://www.deezer.com/track/1814473417",
      match: "fuzzy",
    });
    expect(fake.calls).toEqual([
      "https://creators.audiomack.com/oembed?format=json&url=https%3A%2F%2Faudiomack.com%2Fburna-boy%2Fsong%2Flast-last",
      "https://api.deezer.com/search?q=Burna%20Boy%20Last%20Last&limit=15",
    ]);
    expect(outcomes(logged)).toEqual([
      expect.objectContaining({ event: "made", source: "audiomack", isrc: "USAT22204901" }),
    ]);
    await afterLook(store, result);
  });

  it("answers the song's own link from the bop its alias made", async () => {
    const { fake, store, paste } = setup(audiomack());
    const first = await paste(ALIAS);
    await afterLook(store, first);
    const calls = fake.calls.length;
    expect(await paste(OWN_LINK)).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
    expect(fake.calls).toHaveLength(calls);
  });

  it("finds no ISRC when the album differs from every candidate's, and says boppin couldn't find the song", async () => {
    const otherAlbum = JSON.stringify({ ...JSON.parse(audiomackOembedJson), album: "Twice as Tall" });
    const { store, paste } = setup(audiomack(otherAlbum));
    expect(await failureOf(paste(ALIAS))).toMatchObject({ code: "songNotFound", status: 404, values: {} });
    expect(await store.find({ pastedLink: ALIAS })).toBeNull();
  });

  it.each(["https://audiomack.com/burna-boy/album/love-damini", "https://audiomack.com/burna-boy/playlist/hits"])(
    "refuses %s as unsupported, asking nobody",
    async (pasted) => {
      const { fake, paste } = setup(audiomack());
      expect(await failureOf(paste(pasted))).toMatchObject({ code: "notASong", status: 422 });
      expect(fake.calls).toHaveLength(0);
    },
  );
});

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

describe("pasting a QQ Music song", () => {
  const QQ_DETAIL = "https://u.y.qq.com/cgi-bin/musicu.fcg";
  const QQ_ROUTES = {
    "https://api.deezer.com/search": { body: deezerBlindingLightsJson },
    "https://itunes.apple.com/search": { body: NO_APPLE_MATCH },
  };
  const qqCalls = (calls: readonly string[]) => calls.filter((url) => url.startsWith(QQ_DETAIL));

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

describe("pasting a Bandcamp track", () => {
  const BE_SWEET = "https://michellezauner.bandcamp.com/track/be-sweet";
  const SWEDEN = "https://c418.bandcamp.com/track/sweden";
  const BANDCAMP: Record<string, Recorded> = {
    [BE_SWEET]: { body: bandcampHtml },
    [SWEDEN]: { body: bandcampNoIsrcHtml },
    "https://api.deezer.com/track/isrc:USJ5G2022502": { body: deezerBeSweetJson },
    "https://api.deezer.com/track/1257797152": { body: deezerBeSweetJson },
    "https://api.deezer.com/search": { body: deezerSwedenJson },
    "https://itunes.apple.com/search": { body: NO_APPLE_MATCH },
  };

  it("makes a bop under the ISRC on the track page, with the pasted link as Bandcamp's real link", async () => {
    const { fake, logged, paste } = setup(BANDCAMP);
    const { bop, upstreamCalls } = await paste(`${BE_SWEET}?from=embed`);
    expect(bop.recording).toMatchObject({
      title: "Be Sweet",
      artist: "Japanese Breakfast",
      album: "Jubilee",
      durationMs: 195_000,
      isrc: "USJ5G2022502",
    });
    expect(bop.links.find((link) => link.musicApp === "bandcamp")).toEqual({
      musicApp: "bandcamp",
      trackId: "michellezauner/be-sweet",
      url: BE_SWEET,
      match: "source",
    });
    expect(bop.links.find((link) => link.musicApp === "deezer")).toMatchObject({
      url: "https://www.deezer.com/track/1257797152",
      match: "isrc",
    });
    expect(fake.calls.slice(0, 2)).toEqual([BE_SWEET, "https://api.deezer.com/track/isrc:USJ5G2022502"]);
    expect(upstreamCalls).toBe(2);
    expect(outcomes(logged)[0]).toMatchObject({ event: "made", source: "bandcamp", isrc: "USJ5G2022502" });
  });

  it("joins the bop a Deezer link to the same recording made, by the ISRC on the page", async () => {
    const { paste } = setup(BANDCAMP);
    const fromDeezer = await paste("https://www.deezer.com/track/1257797152");
    const { bop } = await paste(BE_SWEET);
    expect(bop.recording.id).toBe(fromDeezer.bop.recording.id);
    expect(bop.links.find((link) => link.musicApp === "bandcamp")).toMatchObject({ url: BE_SWEET, match: "source" });
  });

  it("gets the ISRC from Deezer when the artist entered none", async () => {
    const { paste } = setup(BANDCAMP);
    const { bop } = await paste(SWEDEN);
    expect(bop.recording).toMatchObject({ title: "Sweden", artist: "C418", isrc: "TCAAW1157087" });
    expect(bop.links.find((link) => link.musicApp === "bandcamp")).toMatchObject({ url: SWEDEN, match: "source" });
    expect(bop.links.find((link) => link.musicApp === "deezer")).toMatchObject({
      url: "https://www.deezer.com/track/3765726752",
      match: "fuzzy",
    });
  });

  it("says boppin couldn't find the song when there is no ISRC on the page and Deezer has no match, and stores nothing", async () => {
    const { store, paste } = setup({ ...BANDCAMP, "https://api.deezer.com/search": { body: NO_DEEZER_MATCH } });
    expect(await failureOf(paste(SWEDEN))).toMatchObject({ code: "songNotFound", values: {} });
    expect(await store.find({ pastedLink: SWEDEN })).toBeNull();
  });

  it("refuses an album link as unsupported, and asks nobody", async () => {
    const { fake, paste } = setup(BANDCAMP);
    expect(await failureOf(paste("https://michellezauner.bandcamp.com/album/jubilee"))).toMatchObject({
      code: "notASong",
      status: 422,
    });
    expect(fake.calls).toEqual([]);
  });
});

const bandcampLink = (bop: Bop) => bop.links.find((link) => link.musicApp === "bandcamp");

describe("finding a Bandcamp link for a song pasted from another music app (recorded Bandcamp answers)", () => {
  const BE_SWEET = "https://michellezauner.bandcamp.com/track/be-sweet";
  const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";
  const FROM_DEEZER = "https://www.deezer.com/track/1257797152";
  const ROUTES: Record<string, Recorded> = {
    "https://api.deezer.com/track/1257797152": { body: deezerBeSweetJson },
    "https://itunes.apple.com/search": { body: NO_APPLE_MATCH },
  };

  it("stores the track Bandcamp's search finds, once its page's length matches, in two Bandcamp calls", async () => {
    bandcampAnswers({ search: { body: bandcampSearchBeSweetJson }, pages: { [BE_SWEET]: { body: bandcampHtml } } });
    const { store, paste } = setup(ROUTES);
    const after = await afterLook(store, await paste(FROM_DEEZER));

    expect(bandcampLink(after)).toEqual({
      musicApp: "bandcamp",
      trackId: "michellezauner/be-sweet",
      url: BE_SWEET,
      match: "fuzzy",
    });
    expect(bandcampCalls).toEqual([SEARCH, BE_SWEET]);
  });

  it("refuses a hit whose page length differs, and keeps the Bandcamp search link", async () => {
    const longer = bandcampHtml.replace('"duration":"P00H03M15S"', '"duration":"P00H03M20S"');
    expect(longer).not.toBe(bandcampHtml);
    bandcampAnswers({ search: { body: bandcampSearchBeSweetJson }, pages: { [BE_SWEET]: { body: longer } } });
    const { store, paste } = setup(ROUTES);
    const after = await afterLook(store, await paste(FROM_DEEZER));

    expect(bandcampLink(after)).toMatchObject({
      match: "search",
      url: "https://bandcamp.com/search?q=Japanese%20Breakfast%20Be%20Sweet&item_type=t",
    });
    expect(bandcampCalls).toEqual([SEARCH, BE_SWEET]);
  });

  /** A failed look is backdated, to fall due again in ten minutes. */
  async function lookWith(search: Recorded): Promise<{ after: Bop; failed: boolean }> {
    bandcampAnswers({ search, pages: { [BE_SWEET]: { body: bandcampHtml } } });
    const { store, paste } = setup(ROUTES);
    const startedAt = Date.now();
    const after = await afterLook(store, await paste(FROM_DEEZER));
    return { after, failed: after.recording.checkedAt < startedAt };
  }

  it("leaves the look not failed when the client challenge comes in place of the search answer", async () => {
    const { after, failed } = await lookWith({ body: bandcampChallengeHtml });
    expect(failed).toBe(false);
    expect(bandcampLink(after)).toMatchObject({ match: "search" });
    expect(bandcampCalls).toEqual([SEARCH]);
  });

  it("fails the look when the search gets no answer", async () => {
    const { after, failed } = await lookWith({ status: 503 });
    expect(failed).toBe(true);
    expect(bandcampLink(after)).toMatchObject({ match: "search" });
    expect(bandcampCalls).toEqual([SEARCH]);
  });
});

/** The recorded search, with the picked recording's ISRCs replaced. */
const searchListing = (isrcs: readonly string[]): Recorded => {
  const body: { recordings: { id: string; isrcs?: readonly string[] }[] } = structuredClone(musicBrainzSearchGotye);
  for (const recording of body.recordings) if (recording.id.startsWith("5b6ad1ba")) recording.isrcs = isrcs;
  return { body: JSON.stringify(body) };
};

describe("a Spotify paste Deezer's search misses (recorded MusicBrainz and Deezer answers)", () => {
  const GOTYE_LINK = "https://open.spotify.com/track/4wCmqSrbyCgxEXROQE6vtV";
  const ROUTES: Record<string, Recorded> = {
    ...HEALTHY,
    // Spotify's track page fails, so its embed page gives the details: no ISRC.
    "https://open.spotify.com/track/": { status: 403 },
    "https://open.spotify.com/embed/track/4wCmqSrbyCgxEXROQE6vtV": { body: embedTwoArtistsHtml },
    "https://api.deezer.com/search": { body: deezerSearchNoneJson },
    "https://api.deezer.com/track/isrc:": { body: deezerNotFoundJson },
    "https://api.deezer.com/track/isrc:AUZS21100040": { body: deezerIsrcGotyeJson },
    "https://api.deezer.com/track/isrc:GBUM71111004": { body: deezerIsrcGotyeGbJson },
    "https://api.deezer.com/track/isrc:CAEZ11200024": { body: deezerIsrcKreeshaJson },
  };

  it("makes a bop under the ISRCs MusicBrainz's recording lists and Deezer confirms, dropping another song's", async () => {
    musicBrainzSearchAnswers(() => ({ body: musicBrainzSearchGotyeJson }));
    const { fake, store, paste } = setup(ROUTES);
    const result = await paste(GOTYE_LINK);
    const { bop } = result;
    expect(bop.recording).toMatchObject({
      title: "Somebody That I Used To Know",
      artist: "Gotye, Kimbra",
      isrc: "GBUM71111004",
    });
    expect(bop.links.find((link) => link.musicApp === "deezer")).toEqual({
      musicApp: "deezer",
      trackId: "790831662",
      url: "https://www.deezer.com/track/790831662",
      match: "isrc",
    });
    expect((await store.find({ isrcs: ["AUZS21100040"] }))?.recording.id).toBe(bop.recording.id);
    expect((await store.find({ isrcs: ["GBUM71111004"] }))?.recording.id).toBe(bop.recording.id);
    expect(await store.find({ isrcs: ["CAEZ11200024"] })).toBeNull();
    expect(fake.calls.filter((url) => url.startsWith("https://api.deezer.com/"))).toEqual([
      expect.stringContaining("https://api.deezer.com/search?q="),
      "https://api.deezer.com/track/isrc:CAEZ11200024",
      "https://api.deezer.com/track/isrc:GBUM71111004",
      "https://api.deezer.com/track/isrc:AUZS21100040",
    ]);
    expect(musicBrainzSearches).toHaveLength(1);
    // Spotify's two pages, Deezer's search, MusicBrainz's search and Deezer's three ISRC answers.
    expect(result.upstreamCalls).toBe(7);
    await afterLook(store, result);
    expect(fake.calls.filter((url) => url.startsWith("https://api.deezer.com/search"))).toHaveLength(1);
  });

  it("keeps a recording's one ISRC that Deezer doesn't have", async () => {
    musicBrainzSearchAnswers(() => searchListing(["QZPRB2600001"]));
    const { store, paste } = setup(ROUTES);
    const result = await paste(GOTYE_LINK);
    expect(result.bop.recording.isrc).toBe("QZPRB2600001");
    await afterLook(store, result);
  });

  it("keeps none of a recording's several ISRCs when Deezer confirms none, and makes no bop", async () => {
    musicBrainzSearchAnswers(() => searchListing(["QZPRB2600001", "CAEZ11200024"]));
    const { store, paste } = setup(ROUTES);
    expect(await failureOf(paste(GOTYE_LINK))).toMatchObject({ code: "songNotFound", values: {} });
    expect(await store.find({ pastedLink: GOTYE_LINK })).toBeNull();
  });

  it("drops a recording's one ISRC when Deezer's track for it is another song", async () => {
    musicBrainzSearchAnswers(() => searchListing(["CAEZ11200024"]));
    const { paste } = setup(ROUTES);
    expect(await failureOf(paste(GOTYE_LINK))).toMatchObject({ code: "songNotFound", values: {} });
  });

  it("keeps the ISRCs Deezer confirms when another one's check fails", async () => {
    musicBrainzSearchAnswers(() => ({ body: musicBrainzSearchGotyeJson }));
    const { store, paste } = setup({ ...ROUTES, "https://api.deezer.com/track/isrc:CAEZ11200024": { status: 500 } });
    const result = await paste(GOTYE_LINK);
    expect(result.bop.recording.isrc).toBe("GBUM71111004");
    await afterLook(store, result);
  });

  it("fails MusicBrainz's answer, not just misses, when no ISRC of several could be checked", async () => {
    musicBrainzSearchAnswers(() => searchListing(["QZPRB2600001", "QZPRB2600002"]));
    const { logged, paste } = setup({ ...ROUTES, "https://api.deezer.com/track/isrc:": { status: 500 } });
    expect(await failureOf(paste(GOTYE_LINK))).toMatchObject({ code: "songNotFound", values: {} });
    expect(logged).toContainEqual(expect.objectContaining({ event: "target_failed", source: "musicbrainz" }));
  });

  it("says boppin couldn't find the song when MusicBrainz fails too, not that a music service isn't answering", async () => {
    musicBrainzSearchAnswers(() => ({ status: 500 }));
    const { logged, paste } = setup(ROUTES);
    expect(await failureOf(paste(GOTYE_LINK))).toMatchObject({ code: "songNotFound", values: {} });
    expect(logged).toContainEqual(expect.objectContaining({ event: "target_failed", source: "musicbrainz" }));
  });
});

describe("a Spotify paste Deezer's search misses, with TIDAL's secrets set", () => {
  const GOTYE_LINK = "https://open.spotify.com/track/4wCmqSrbyCgxEXROQE6vtV";
  const TIDAL_SET = { TIDAL_CLIENT_ID: "client-id", TIDAL_CLIENT_SECRET: "client-secret" };
  const TIDAL_SEARCH = "https://openapi.tidal.com/v2/searchResults";
  const ROUTES: Record<string, Recorded> = {
    ...HEALTHY,
    "https://open.spotify.com/track/": { status: 403 },
    "https://open.spotify.com/embed/track/4wCmqSrbyCgxEXROQE6vtV": { body: embedTwoArtistsHtml },
    "https://api.deezer.com/search": { body: deezerSearchNoneJson },
    "https://api.deezer.com/track/isrc:": { body: deezerNotFoundJson },
    "https://api.deezer.com/track/isrc:AUZS21100040": { body: deezerIsrcGotyeJson },
    "https://api.deezer.com/track/isrc:GBUM71111004": { body: deezerIsrcGotyeGbJson },
    "https://auth.tidal.com/v1/oauth2/token": { body: tidalTokenJson },
    [TIDAL_SEARCH]: { body: tidalSearchGotyeJson },
    "https://openapi.tidal.com/v2/tracks": { body: tidalTracksNoneJson },
  };

  it("gets its ISRC from TIDAL's search, and MusicBrainz isn't asked", async () => {
    musicBrainzSearchAnswers(() => ({ body: musicBrainzSearchGotyeJson }));
    const { fake, store, paste } = setup(ROUTES, { secrets: TIDAL_SET });
    const result = await paste(GOTYE_LINK);
    expect(result.bop.recording).toMatchObject({
      title: "Somebody That I Used To Know",
      artist: "Gotye, Kimbra",
      isrc: "AUZS21100040",
    });
    expect(fake.calls.filter((url) => url.startsWith(TIDAL_SEARCH))).toHaveLength(1);
    expect(musicBrainzSearches).toHaveLength(0);
    const after = await afterLook(store, result);
    expect(after.links.find((link) => link.musicApp === "deezer")).toMatchObject({
      trackId: "43816071",
      match: "isrc",
    });
  });

  it("asks MusicBrainz when TIDAL's hits fail the fuzzy rule: another artist's, and a remix named only in `version`", async () => {
    musicBrainzSearchAnswers(() => ({ body: musicBrainzSearchGotyeJson }));
    const { paste } = setup(
      { ...ROUTES, [TIDAL_SEARCH]: tidalSearchKeeping(tidalSearchGotye, "900000001", "900000002") },
      { secrets: TIDAL_SET },
    );
    expect((await paste(GOTYE_LINK)).bop.recording.isrc).toBe("GBUM71111004");
    expect(musicBrainzSearches).toHaveLength(1);
  });

  it("asks MusicBrainz when TIDAL throttles the search, without waiting it out", async () => {
    musicBrainzSearchAnswers(() => ({ body: musicBrainzSearchGotyeJson }));
    const { fake, logged, paste } = setup(
      { ...ROUTES, [TIDAL_SEARCH]: { status: 429, headers: { "Retry-After": "4" } } },
      { secrets: TIDAL_SET },
    );
    const started = Date.now();
    expect((await paste(GOTYE_LINK)).bop.recording.isrc).toBe("GBUM71111004");
    expect(Date.now() - started).toBeLessThan(3000);
    expect(fake.calls.filter((url) => url.startsWith(TIDAL_SEARCH))).toHaveLength(1);
    expect(musicBrainzSearches).toHaveLength(1);
    expect(
      logged
        .filter((entry) => entry.event === "target_failed")
        .filter((entry) => [entry.finder, entry.source].includes("tidal")),
    ).toEqual([]);
  });

  it("says boppin couldn't find the song, not that a music service isn't answering, when TIDAL rejects the key and MusicBrainz misses", async () => {
    const { logged, paste } = setup(
      { ...ROUTES, "https://auth.tidal.com/v1/oauth2/token": { status: 401 } },
      { secrets: TIDAL_SET },
    );
    expect(await failureOf(paste(GOTYE_LINK))).toMatchObject({ code: "songNotFound", values: {} });
    expect(logged).toContainEqual(expect.objectContaining({ event: "key_rejected", source: "tidal" }));
    expect(musicBrainzSearches).toHaveLength(1);
  });

  it("says a music service isn't answering when TIDAL's search fails and MusicBrainz misses", async () => {
    const { paste } = setup({ ...ROUTES, [TIDAL_SEARCH]: { status: 500 } }, { secrets: TIDAL_SET });
    expect(await failureOf(paste(GOTYE_LINK))).toMatchObject({ code: "musicAppNotAnswering", values: {} });
    expect(musicBrainzSearches).toHaveLength(1);
  });
});

describe("a paste with no ISRC makes no bop", () => {
  it("says boppin couldn't find the song when Deezer has no match, and stores nothing", async () => {
    const { store, paste } = setup({ ...HEALTHY, "https://api.deezer.com/search": { body: NO_DEEZER_MATCH } });
    const error = await failureOf(paste(SPOTIFY_LINK));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ code: "songNotFound", status: 404, values: {} });
    expect(await store.find({ pastedLink: SPOTIFY_LINK })).toBeNull();
    expect(await store.find({ track: { musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC" } })).toBeNull();
  });

  it("says a music service isn't answering when Deezer fails, and stores nothing", async () => {
    const { logged, store, paste } = setup({ ...HEALTHY, "https://api.deezer.com/search": { status: 500 } });
    const error = await failureOf(paste(SPOTIFY_LINK));
    expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
    expect(logged).toContainEqual(expect.objectContaining({ event: "target_failed", source: "deezer" }));
    expect(await store.find({ pastedLink: SPOTIFY_LINK })).toBeNull();
  });

  it("says boppin couldn't find the song when Spotify gives only a title, without asking Deezer", async () => {
    const titleOnly =
      '<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"state":{"data":{"entity":{"name":"Never Gonna Give You Up"}}}}}}</script>';
    const { fake, paste } = setup({
      "https://open.spotify.com/track/": { status: 403 },
      "https://open.spotify.com/embed/track/": { body: titleOnly },
    });
    expect(await failureOf(paste(SPOTIFY_LINK))).toMatchObject({ code: "songNotFound", values: {} });
    expect(fake.calls).toEqual([SPOTIFY_LINK, "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC"]);
  });
});

describe("pasting a known song", () => {
  it("answers a repeated paste without asking any music app, and logs no outcome", async () => {
    const { fake, logged, store, paste } = setup();
    const first = await paste(SPOTIFY_LINK);
    await afterLook(store, first);
    const callsAfterFirst = fake.calls.length;

    logged.length = 0;
    const again = await paste(`${SPOTIFY_LINK}?si=another-share-token`);
    expect(again).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
      look: null,
    });
    expect(fake.calls).toHaveLength(callsAfterFirst);
    expect(outcomes(logged)).toEqual([]);
  });

  it("recognises the same song pasted from another music app, without asking any music app", async () => {
    const { fake, store, paste } = setup();
    const first = await paste(SPOTIFY_LINK);
    await afterLook(store, first);
    const calls = fake.calls.length;
    for (const link of ["https://www.deezer.com/de/track/14408104", APPLE_LINK]) {
      expect(await paste(link)).toMatchObject({
        bop: { recording: { id: first.bop.recording.id } },
        cached: true,
        upstreamCalls: 0,
      });
    }
    expect(fake.calls).toHaveLength(calls);
  });

  it("gives back the bop behind a pasted boppin link, without asking any music app", async () => {
    const { fake, store, paste } = setup();
    const first = await paste(SPOTIFY_LINK);
    await afterLook(store, first);
    const { id } = first.bop.recording;
    const calls = fake.calls.length;
    for (const link of [
      `https://${OWN_HOST}/s/${id}`,
      `https://boppin.de/s/${id}`,
      `https://www.boppin.de/s/${id}?show=1`,
      `https://${OWN_HOST}/?r=${id}`,
    ]) {
      const again = await paste(link);
      expect(again).toMatchObject({
        bop: { recording: { id, title: "Never Gonna Give You Up" } },
        cached: true,
        upstreamCalls: 0,
      });
    }
    expect(fake.calls).toHaveLength(calls);
  });

  it("finds a pasted ISRC in a bop made from another music app, without asking any music app", async () => {
    const { fake, store, paste } = setup();
    const first = await paste(SPOTIFY_LINK);
    await afterLook(store, first);
    const calls = fake.calls.length;
    expect(await paste("GBARL0600786")).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
    expect(fake.calls).toHaveLength(calls);
  });
});

describe("pasting a song a bop already holds, from a source music app that gives its ISRC", () => {
  /** Spotify's details carry the ISRC, as a source music app with an API's do. */
  const sourceMusicApps = sourceMusicAppsWithSpotify((spotify) => ({
    ...spotify,
    async source(track, tools) {
      const read = await spotify.source(track, tools);
      return { ...read, meta: { ...read.meta, isrc: "GBARL0600786" } };
    },
  }));

  it("joins the bop once the source music app has answered, asking no finder, and starts no look for a bop that isn't due", async () => {
    let itunes = NO_APPLE_MATCH;
    const { fake, logged, store, paste } = setup(
      { ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) },
      { sourceMusicApps },
    );
    const fromDeezer = await paste(DEEZER_LINK);
    expect(matches(await afterLook(store, fromDeezer))).toMatchObject({
      deezer: "source",
      apple: "search",
      spotify: "search",
    });
    itunes = itunesSearchJson;
    const calls = fake.calls.length;
    const asked = musicBrainzCalls.length;

    logged.length = 0;
    const fromSpotify = await paste(SPOTIFY_LINK);
    expect(fromSpotify).toMatchObject({
      bop: { recording: { id: fromDeezer.bop.recording.id } },
      cached: false,
      upstreamCalls: 1,
      look: null,
    });
    expect(matches(fromSpotify.bop)).toMatchObject({ deezer: "source", apple: "search", spotify: "source" });
    expect(fromSpotify.bop.links.find((link) => link.musicApp === "spotify")?.url).toBe(SPOTIFY_LINK);
    expect(outcomes(logged)).toEqual([
      {
        event: "joined",
        id: fromDeezer.bop.recording.id,
        source: "spotify",
        isrc: "GBARL0600786",
        matches: matches(fromSpotify.bop),
      },
    ]);

    await linesDrained();
    expect(fake.calls.slice(calls)).toEqual([SPOTIFY_LINK]);
    expect(musicBrainzCalls).toHaveLength(asked);
    expect(await paste(`${SPOTIFY_LINK}?si=abc`)).toMatchObject({ cached: true, upstreamCalls: 0 });
  });

  it("starts one look when the bop it joins is due, asking only for the music apps the bop is missing", async () => {
    let clock = testStart();
    let itunes = NO_APPLE_MATCH;
    const { fake, logged, store, paste } = setup(
      { ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) },
      { now: () => clock, sourceMusicApps },
    );
    const fromDeezer = await paste(DEEZER_LINK);
    await afterLook(store, fromDeezer);
    itunes = itunesSearchJson;
    const calls = fake.calls.length;

    clock += 25 * 60 * 60 * 1000;
    logged.length = 0;
    const fromSpotify = await paste(SPOTIFY_LINK);
    expect(fromSpotify).toMatchObject({
      bop: { recording: { id: fromDeezer.bop.recording.id } },
      cached: false,
      upstreamCalls: 1,
    });
    expect(fromSpotify.look).not.toBeNull();
    expect(matches(await afterLook(store, fromSpotify))).toMatchObject({
      deezer: "source",
      apple: "fuzzy",
      spotify: "source",
    });
    expect(fake.calls.slice(calls)).toEqual([SPOTIFY_LINK, expect.stringContaining("https://itunes.apple.com/search")]);
    expect(outcomes(logged)).toEqual([
      expect.objectContaining({ event: "joined", id: fromDeezer.bop.recording.id }),
      { event: "rechecked", id: fromDeezer.bop.recording.id, found: ["apple"], failed: false },
    ]);
  });

  it("asks the finders as before when no bop holds the ISRC", async () => {
    const { fake, paste } = setup(
      { ...HEALTHY, "https://api.deezer.com/track/isrc:GBARL0600786": { body: deezerIsrcJson } },
      { sourceMusicApps },
    );
    const result = await paste(SPOTIFY_LINK);
    expect(result).toMatchObject({ cached: false, upstreamCalls: 2 });
    expect(matches(result.bop)).toMatchObject({ spotify: "source", deezer: "isrc" });
    expect(fake.calls.slice(0, 2)).toEqual([SPOTIFY_LINK, "https://api.deezer.com/track/isrc:GBARL0600786"]);
    await result.look;
  });
});

describe("re-checking a known song", () => {
  it("re-checks a bop missing a real link after a day, after the answer, asking only the music app that was missing", async () => {
    let clock = testStart();
    let itunes = NO_APPLE_MATCH;
    const { fake, logged, store, paste } = setup(
      { ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) },
      { now: () => clock },
    );
    const first = await paste(SPOTIFY_LINK);
    expect(matches(await afterLook(store, first))).toMatchObject({ deezer: "fuzzy", apple: "search" });

    itunes = itunesSearchJson;
    const calls = fake.calls.length;
    clock += 25 * 60 * 60 * 1000;
    logged.length = 0;
    const later = await paste(SPOTIFY_LINK);
    expect(later).toMatchObject({ cached: true, upstreamCalls: 0 });
    expect(matches(await afterLook(store, later))).toMatchObject({ deezer: "fuzzy", apple: "fuzzy" });
    expect(fake.calls.slice(calls)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
    expect(outcomes(logged)).toEqual([
      { event: "rechecked", id: first.bop.recording.id, found: ["apple"], failed: false },
    ]);
  });

  it("fills an old bop's Tidal and YouTube search links from MusicBrainz, by its ISRC, when a person opens it", async () => {
    let clock = testStart();
    // Stored before MusicBrainz was asked: real links from the music apps boppin asks itself.
    const meta: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: null,
      durationMs: 213_573,
      artworkUrl: null,
      isrc: "GBARL0600786",
    };
    const spotify: MusicAppLink = {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: SPOTIFY_LINK,
      match: "source",
    };
    const deezer: MusicAppLink = { musicApp: "deezer", trackId: "14408104", url: DEEZER_LINK, match: "isrc" };
    const apple: MusicAppLink = { musicApp: "apple", trackId: "1559885421", url: APPLE_LINK, match: "fuzzy" };
    const { bop } = await testBopStore(() => clock).recordPaste({
      source: { meta, link: spotify },
      links: [deezer, apple],
      details: {},
      failed: false,
      pastedLinks: [],
    });
    musicBrainzAnswers({ GBARL0600786: { body: musicBrainzJson } });
    const { fake, store, open } = setup(HEALTHY, { now: () => clock });

    clock += 25 * 60 * 60 * 1000;
    const opened = (await open(bop.recording.id))!;
    expect(opened).toMatchObject({ looking: true });
    expect(matches(opened.bop)).toMatchObject({ youtube: "search", tidal: "search" });
    const after = await afterLook(store, opened);
    expect(matches(after)).toEqual({
      spotify: "source",
      apple: "fuzzy",
      deezer: "isrc",
      youtube: "isrc",
      tidal: "isrc",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
    expect(after.links.find((link) => link.musicApp === "tidal")?.url).toBe("https://tidal.com/track/490851477");
    expect(fake.calls).toEqual([]);
    expect(musicBrainzCalls.map((call) => call.isrc)).toEqual(["GBARL0600786"]);
  });

  it("fills in the artist and matches of a title-only bop once Spotify's page is readable again", async () => {
    let clock = testStart();
    // Stored by an older boppin, which made a bop from a title alone.
    const titleOnly: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: null,
    };
    const spotify: MusicAppLink = {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: SPOTIFY_LINK,
      match: "source",
    };
    const { bop } = await testBopStore(() => clock).recordPaste({
      source: { meta: titleOnly, link: spotify },
      links: [],
      details: {},
      failed: true,
      pastedLinks: [SPOTIFY_LINK],
    });

    const { fake, logged, store, paste } = setup(
      { ...HEALTHY, "https://open.spotify.com/track/": { body: spotifyHtml } },
      { now: () => clock },
    );
    clock += 11 * 60 * 1000;
    const again = await paste(SPOTIFY_LINK);
    expect(again.bop.recording.artist).toBe("");
    const after = await afterLook(store, again);
    expect(after.recording).toMatchObject({
      id: bop.recording.id,
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      isrc: "GBARL0600786",
    });
    expect(matches(after)).toMatchObject({ deezer: "fuzzy", apple: "fuzzy" });
    expect(after.links.find((link) => link.musicApp === "tidal")?.url).toBe(
      "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    );
    expect(fake.calls[0]).toBe(SPOTIFY_LINK);
    expect(outcomes(logged)).toEqual([
      expect.objectContaining({ event: "rechecked", id: bop.recording.id, failed: false }),
    ]);
  });

  it("keeps each link it stored as it was found when the look's end can't be recorded, and logs recheck_failed", async () => {
    let clock = testStart();
    let recordFails = false;
    let itunes = NO_APPLE_MATCH;
    const { logged, store, paste } = setup(
      { ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) },
      {
        now: () => clock,
        steps: (inProcess) => failingToRecord(inProcess, () => recordFails),
      },
    );
    const first = await paste(SPOTIFY_LINK);
    expect(matches(await afterLook(store, first)).apple).toBe("search");

    itunes = itunesSearchJson;
    recordFails = true;
    clock += 25 * 60 * 60 * 1000;
    logged.length = 0;
    const later = await paste(SPOTIFY_LINK);
    expect(matches(await afterLook(store, later)).apple).toBe("fuzzy");
    expect(outcomes(logged)).toEqual([{ event: "recheck_failed", id: first.bop.recording.id, error: "D1 is down" }]);
  });
});

async function dueBop() {
  let clock = testStart();
  let itunes = NO_APPLE_MATCH;
  const routes = { ...HEALTHY, "https://itunes.apple.com/search": () => ({ body: itunes }) };
  const harness = setup(routes, { now: () => clock });
  const first = await harness.paste(SPOTIFY_LINK);
  await afterLook(harness.store, first);
  itunes = itunesSearchJson;
  clock += 25 * 60 * 60 * 1000;
  return { ...harness, id: first.bop.recording.id, later: (ms: number) => void (clock += ms) };
}

describe("opening a bop page", () => {
  it("by a person starts a re-check of a due bop, after the answer", async () => {
    const { fake, store, open, id } = await dueBop();
    const calls = fake.calls.length;
    const opened = await open(id);
    expect(opened).toMatchObject({ looking: true, bop: { recording: { id } } });
    expect(matches(opened!.bop).apple).toBe("search");
    expect(matches(await afterLook(store, opened!)).apple).toBe("fuzzy");
    expect(fake.calls.slice(calls)).toEqual([expect.stringContaining("https://itunes.apple.com/search")]);
    expect((await open(id))?.looking).toBe(false);
  });

  it("starts one re-check for 20 people opening it at the same moment, and all 20 pages listen", async () => {
    const { fake, open, id } = await dueBop();
    const calls = fake.calls.length;
    const opened = await Promise.all(Array.from({ length: 20 }, () => open(id)));
    expect(opened.every((one) => one?.looking === true)).toBe(true);
    const looks = opened.map((one) => one!.look).filter((look) => look !== null);
    expect(looks).toHaveLength(1);
    await Promise.all(looks);
    expect(fake.calls.slice(calls)).toHaveLength(1);
  });

  it("by a Preview bot starts nothing", async () => {
    const { fake, open, id } = await dueBop();
    const calls = fake.calls.length;
    expect(await open(id, false)).toMatchObject({ looking: false, look: null });
    expect(fake.calls).toHaveLength(calls);
  });

  it("starts nothing for a bop that isn't due, and says no look is running", async () => {
    const { store, paste, open } = setup();
    const first = await paste(SPOTIFY_LINK);
    await afterLook(store, first);
    expect(await open(first.bop.recording.id)).toMatchObject({ looking: false, look: null });
  });

  it("while the paste's own look runs says so, and starts nothing more", async () => {
    const apple = appleHeld();
    const { open, paste } = setup(HEALTHY, { fetcher: apple.fetch });
    const pasted = await paste(SPOTIFY_LINK);
    expect(await open(pasted.bop.recording.id)).toMatchObject({ looking: true, look: null });
    apple.release();
    await pasted.look;
    await linesDrained();
    expect(await open(pasted.bop.recording.id)).toMatchObject({ looking: false, look: null });
  });

  it("finds nothing for an ID with no bop", async () => {
    const { open } = setup();
    expect(await open("AAAAAAAA")).toBeNull();
  });
});

describe("a paste that can't be converted", () => {
  it("says a pasted boppin link that doesn't exist is gone", async () => {
    const { fake, paste } = setup();
    const error = await failureOf(paste("https://boppin.de/s/AAAAAAAA"));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({
      code: "noSuchBop",
      values: {},
      status: 404,
      pasteInstead: "songLink",
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("treats a malformed Deezer answer for an ISRC as a failing music app, not a miss", async () => {
    const { logged, paste } = setup({
      "https://api.deezer.com/track/isrc:": { body: JSON.stringify({ id: "x/../1", title: "Odd" }) },
    });
    const error = await failureOf(paste("GBARL0600786"));
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(Refusal);
    expect(logged).toContainEqual(expect.objectContaining({ event: "lookup_failed" }));
    expect(outcomes(logged)).toEqual([]);
  });

  it("says when no music app knows a pasted ISRC", async () => {
    const { paste } = setup({ "https://api.deezer.com/track/isrc:": { body: deezerNotFoundJson } });
    const error = await failureOf(paste("USXXX2600001"));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({
      code: "isrcNotFound",
      values: { isrc: "USXXX2600001" },
      status: 404,
      pasteInstead: "songLink",
    });
  });

  it.each([
    ["", 400, "emptyPasteBox"],
    ["hello there", 400, "notALink"],
    ["https://example.com/song", 422, "unknownSite"],
    ["https://tidal.com/browse/track/1", 422, "notASourceMusicApp"],
    ["https://open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4", 422, "notASong"],
  ])("rejects %j with %d %s", async (input, status, code) => {
    const { fake, paste } = setup();
    const error = await failureOf(paste(input));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ status, code });
    expect(fake.calls).toHaveLength(0);
  });

  it.each(["Bohemian Rhapsody Queen", "will.i.am", "example.com/song"])(
    "refuses the words %j as not a link: they are a song search, which the music app refuses before `paste`",
    async (input) => {
      const { fake, paste } = setup();
      const error = await failureOf(paste(input));
      expect(error).toBeInstanceOf(Refusal);
      expect(error).toMatchObject({
        status: 400,
        code: "notALink",
        values: {},
        pasteInstead: "songLink",
      });
      expect(fake.calls).toHaveLength(0);
    },
  );

  it("reports a source that is down with a message for the user", async () => {
    const { paste } = setup({ "https://open.spotify.com/": { status: 503 } });
    const error = await failureOf(paste(SPOTIFY_LINK));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
  });

  it("reports a network failure of the source as a music app failure, not a message for the user", async () => {
    const { logged, paste } = setup(HEALTHY, {
      fetcher: () => Promise.reject(new TypeError("network down")),
    });
    const error = await failureOf(paste(DEEZER_LINK));
    expect(error).not.toBeInstanceOf(Refusal);
    expect(error).toMatchObject({ message: "network down" });
    expect(logged).toContainEqual({ event: "lookup_failed", error: "network down" });
  });
});

const toKeyed = (calls: readonly string[]) => calls.filter((url) => url.startsWith("https://keyed.test/"));

describe("a finder that names a secret", () => {
  const AMAZON: MusicAppLink = {
    musicApp: "amazon",
    trackId: "B0FAKE0001",
    url: "https://music.amazon.com/tracks/B0FAKE0001",
    match: "isrc",
  };
  const keyed: Finder = {
    name: "keyed",
    musicApps: ["amazon"],
    secrets: ["TEST_KEY"],
    canRun: () => true,
    async find(_details, { fetcher, secrets }) {
      const answer = await ask(fetcher, `https://keyed.test/search?key=${secrets.TEST_KEY}`, {
        label: "Keyed",
        read: "json",
      });
      if (answer.kind !== "answered") throw answer.error;
      return { links: [AMAZON], details: {} };
    },
  };
  const finders = [...FINDERS, keyed];

  it("isn't asked while the secret is unset, and the paste makes the calls it made before", async () => {
    const { fake, store, paste } = setup(HEALTHY, { finders });
    const result = await paste(SPOTIFY_LINK);
    expect(result.upstreamCalls).toBe(2);
    expect(matches(await afterLook(store, result)).amazon).toBe("search");
    expect(toKeyed(fake.calls)).toEqual([]);
  });

  it("is asked after the answer with the secret set, and its link is stored", async () => {
    const { fake, store, paste } = setup(
      { ...HEALTHY, "https://keyed.test/": { body: "{}" } },
      { finders, secrets: { TEST_KEY: "s3cret" } },
    );
    const result = await paste(SPOTIFY_LINK);
    expect(result.upstreamCalls).toBe(2);
    expect(matches(await afterLook(store, result)).amazon).toBe("isrc");
    expect(toKeyed(fake.calls)).toEqual(["https://keyed.test/search?key=s3cret"]);
  });

  it.each([401, 403])(
    "leaves the look not failed when the music app answers the key with %i: no re-check ten minutes later",
    async (status) => {
      let clock = testStart();
      const { fake, logged, store, paste } = setup(
        { ...HEALTHY, "https://keyed.test/": { status } },
        { finders, secrets: { TEST_KEY: "revoked" }, now: () => clock },
      );
      const first = await paste(SPOTIFY_LINK);
      expect(matches(await afterLook(store, first)).amazon).toBe("search");
      expect(logged).toContainEqual({ event: "key_rejected", finder: "keyed", status });
      expect(outcomes(logged).at(-1)).toMatchObject({ event: "looked", failed: false });

      const calls = fake.calls.length;
      clock += 11 * 60 * 1000;
      expect(await paste(SPOTIFY_LINK)).toMatchObject({ cached: true, upstreamCalls: 0, look: null });
      expect(fake.calls.length).toBe(calls);
    },
  );
});

const toTidal = (calls: readonly string[]) => calls.filter((url) => url.includes("tidal.com/"));

describe("the Tidal finder", () => {
  const SECRETS = { TIDAL_CLIENT_ID: "client-id", TIDAL_CLIENT_SECRET: "client-secret" };
  const TIDAL: Record<string, Recorded> = {
    "https://auth.tidal.com/v1/oauth2/token": { body: tidalTokenJson },
    "https://openapi.tidal.com/v2/tracks": { body: tidalTracksJson },
  };

  it("stores a new bop's Tidal link, found by its ISRC, without waiting for the MusicBrainz line", async () => {
    const musicBrainz = musicBrainzHeld({ GBARL0600786: { body: musicBrainzJson } });
    const { fake, logged, store, paste } = setup({ ...HEALTHY, ...TIDAL }, { secrets: SECRETS });
    const result = await paste(SPOTIFY_LINK);
    expect(result.upstreamCalls).toBe(2);
    await result.look;
    const looked = (await store.find({ id: result.bop.recording.id }))!;
    expect(looked.links.find((link) => link.musicApp === "tidal")).toEqual({
      musicApp: "tidal",
      trackId: "1781883",
      url: "https://tidal.com/browse/track/1781883",
      match: "isrc",
    });
    expect(outcomes(logged).at(-1)).toEqual({
      event: "looked",
      id: result.bop.recording.id,
      found: ["apple", "tidal"],
      failed: false,
    });
    expect(toTidal(fake.calls)).toEqual([
      "https://auth.tidal.com/v1/oauth2/token",
      "https://openapi.tidal.com/v2/tracks?filter[isrc]=GBARL0600786&countryCode=DE",
    ]);

    // A real link is never replaced, so MusicBrainz's own Tidal link isn't taken.
    musicBrainz.release();
    const after = await afterLook(store, result);
    expect(after.links.find((link) => link.musicApp === "tidal")?.url).toBe("https://tidal.com/browse/track/1781883");
    expect(matches(after).youtube).toBe("isrc");
  });

  it("isn't asked with the secrets unset, and the look runs as before, not failed", async () => {
    const { fake, logged, store, paste } = setup({ ...HEALTHY, ...TIDAL });
    const result = await paste(SPOTIFY_LINK);
    expect(matches(await afterLook(store, result)).tidal).toBe("search");
    expect(toTidal(fake.calls)).toEqual([]);
    expect(outcomes(logged).at(-1)).toMatchObject({ event: "looked", found: ["apple"], failed: false });
  });

  it("leaves Tidal to the MusicBrainz finder when TIDAL has no track with the ISRC", async () => {
    musicBrainzAnswers({ GBARL0600786: { body: musicBrainzJson } });
    const { logged, store, paste } = setup(
      { ...HEALTHY, ...TIDAL, "https://openapi.tidal.com/v2/tracks": { body: tidalTracksNoneJson } },
      { secrets: SECRETS },
    );
    const result = await paste(SPOTIFY_LINK);
    const after = await afterLook(store, result);
    expect(after.links.find((link) => link.musicApp === "tidal")).toMatchObject({
      url: "https://tidal.com/track/490851477",
      match: "isrc",
    });
    expect(outcomes(logged).at(-1)).toMatchObject({ event: "looked", found: ["apple"], failed: false });
  });

  it("leaves the search link when neither TIDAL nor MusicBrainz knows the ISRC", async () => {
    const { store, paste } = setup(
      { ...HEALTHY, ...TIDAL, "https://openapi.tidal.com/v2/tracks": { body: tidalTracksNoneJson } },
      { secrets: SECRETS },
    );
    const result = await paste(SPOTIFY_LINK);
    expect((await afterLook(store, result)).links.find((link) => link.musicApp === "tidal")).toMatchObject({
      match: "search",
      url: "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    });
  });
});

describe("pasting a TIDAL song", () => {
  const SECRETS = { TIDAL_CLIENT_ID: "client-id", TIDAL_CLIENT_SECRET: "client-secret" };
  const TRACK_URL = "https://openapi.tidal.com/v2/tracks/1781883";
  const DEEZER_BY_ISRC = "https://api.deezer.com/track/isrc:GBARL0600786";
  const ROUTES: Record<string, Recorded> = {
    ...HEALTHY,
    "https://auth.tidal.com/v1/oauth2/token": { body: tidalTokenJson },
    "https://openapi.tidal.com/v2/tracks?": { body: tidalTracksJson },
    [TRACK_URL]: { body: tidalTrackJson },
    [DEEZER_BY_ISRC]: { body: deezerIsrcJson },
  };

  it.each(["https://tidal.com/browse/track/1781883/u", "https://listen.tidal.com/track/1781883"])(
    "makes a bop from %s with TIDAL's ISRC and Deezer's details, and the pasted link as its Tidal real link",
    async (pasted) => {
      const { fake, logged, store, paste } = setup(ROUTES, { secrets: SECRETS });
      const result = await paste(pasted);
      // TIDAL's terms don't let a bop keep TIDAL's details: Deezer's length and cover, not TIDAL's 3:33.
      expect(result.bop.recording).toMatchObject({
        isrc: "GBARL0600786",
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        album: "Reeling In The Decades",
        durationMs: 211_000,
        artworkUrl:
          "https://cdn-images.dzcdn.net/images/cover/a37761cd98b72998ff1d8cbfedbf0863/1000x1000-000000-80-0-0.jpg",
      });
      expect(result.bop.links.find((link) => link.musicApp === "tidal")).toEqual({
        musicApp: "tidal",
        trackId: "1781883",
        url: "https://tidal.com/track/1781883",
        match: "source",
      });
      expect(matches(result.bop)).toMatchObject({ tidal: "source", deezer: "isrc" });
      expect(result.upstreamCalls).toBe(3);
      expect(outcomes(logged)).toEqual([
        expect.objectContaining({ event: "made", source: "tidal", isrc: "GBARL0600786" }),
      ]);

      await afterLook(store, result);
      expect(toTidal(fake.calls)).toEqual([
        "https://auth.tidal.com/v1/oauth2/token",
        `${TRACK_URL}?countryCode=DE&include=artists`,
      ]);
    },
  );

  it("answers the same song pasted again from the stored bop, without asking TIDAL", async () => {
    const { fake, paste } = setup(ROUTES, { secrets: SECRETS });
    const first = await paste("https://tidal.com/browse/track/1781883");
    await first.look;
    const again = await paste("https://listen.tidal.com/track/1781883");
    expect(again).toMatchObject({ bop: { recording: { id: first.bop.recording.id } }, cached: true, upstreamCalls: 0 });
    expect(toTidal(fake.calls).filter((url) => url.startsWith(TRACK_URL))).toHaveLength(1);
  });

  it("joins the bop that already holds its ISRC, keeping that bop's details and its Tidal link", async () => {
    const compilation = structuredClone(tidalTrack);
    compilation.data.id = "51130851";
    compilation.data.attributes.duration = "PT3M34S";
    const { logged, store, paste } = setup(
      { ...ROUTES, "https://openapi.tidal.com/v2/tracks/51130851": { body: JSON.stringify(compilation) } },
      { secrets: SECRETS },
    );
    const first = await afterLook(store, await paste(SPOTIFY_LINK));
    expect(first.links.find((link) => link.musicApp === "tidal")).toMatchObject({ trackId: "1781883", match: "isrc" });

    const joined = await paste("https://tidal.com/browse/track/51130851");
    expect(joined.bop.recording).toEqual(first.recording);
    expect(joined.bop.links.find((link) => link.musicApp === "tidal")).toMatchObject({
      trackId: "1781883",
      match: "isrc",
    });
    expect(outcomes(logged).at(-1)).toMatchObject({ event: "joined", id: first.recording.id, source: "tidal" });
    expect(await paste("https://tidal.com/track/51130851")).toMatchObject({
      bop: { recording: { id: first.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
  });

  it("joins the bop that holds its ISRC without asking Deezer, which needn't know the song", async () => {
    const { fake, logged, store, paste } = setup(
      { ...ROUTES, [DEEZER_BY_ISRC]: { status: 500 }, "https://api.deezer.com/search": { status: 500 } },
      { secrets: SECRETS },
    );
    const meta: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: null,
      durationMs: 213_573,
      artworkUrl: null,
      isrc: "GBARL0600786",
    };
    const spotify: MusicAppLink = {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: SPOTIFY_LINK,
      match: "source",
    };
    const { bop } = await store.recordPaste({
      source: { meta, link: spotify },
      links: [],
      details: {},
      failed: false,
      pastedLinks: [],
    });

    const joined = await paste("https://tidal.com/browse/track/1781883");
    expect(joined.bop.recording).toEqual(bop.recording);
    expect(joined.bop.links.find((link) => link.musicApp === "tidal")).toEqual({
      musicApp: "tidal",
      trackId: "1781883",
      url: "https://tidal.com/track/1781883",
      match: "source",
    });
    expect(outcomes(logged)).toEqual([
      expect.objectContaining({ event: "joined", id: bop.recording.id, source: "tidal" }),
    ]);
    expect(fake.calls.filter((url) => url.startsWith("https://api.deezer.com/"))).toEqual([]);
  });

  it("refuses a TIDAL paste while TIDAL is switched off, as it does a music app it can't read from, and asks nobody", async () => {
    const { fake, paste } = setup(ROUTES);
    const error = await failureOf(paste("https://tidal.com/browse/track/1781883"));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({
      code: "notASourceMusicApp",
      values: { musicApp: "Tidal" },
      status: 422,
      pasteInstead: "songLink",
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("makes no bop when Deezer has no match, since a bop can't keep TIDAL's details", async () => {
    const { store, paste } = setup(
      {
        ...ROUTES,
        [DEEZER_BY_ISRC]: { body: deezerNotFoundJson },
        "https://api.deezer.com/search": { body: NO_DEEZER_MATCH },
      },
      { secrets: SECRETS },
    );
    const error = await failureOf(paste("https://tidal.com/browse/track/1781883"));
    expect(error).toMatchObject({ code: "songNotFound", status: 404, values: {} });
    expect(await store.find({ isrcs: ["GBARL0600786"] })).toBeNull();
  });

  it("says a music service isn't answering when Deezer fails, and makes no bop", async () => {
    const { store, paste } = setup({ ...ROUTES, [DEEZER_BY_ISRC]: { status: 500 } }, { secrets: SECRETS });
    const error = await failureOf(paste("https://tidal.com/browse/track/1781883"));
    expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
    expect(await store.find({ isrcs: ["GBARL0600786"] })).toBeNull();
  });
});

describe("pasting a YouTube Music song (recorded oEmbed answers)", () => {
  const SECRETS = { YOUTUBE_API_KEY: YOUTUBE_TEST_KEY };
  const TOPIC_LINK = "https://music.youtube.com/watch?v=-aIiQj79b6Q";
  const OEMBED = "https://www.youtube.com/oembed";
  const VIDEOS = "https://www.googleapis.com/youtube/v3/videos";
  const ROUTES: Record<string, Recorded> = {
    ...HEALTHY,
    [OEMBED]: { body: youTubeOembedRickJson },
    [VIDEOS]: { body: youTubeVideosRickJson },
  };
  const toYouTube = (calls: readonly string[]) =>
    calls.filter((url) => url.startsWith(OEMBED) || url.startsWith(VIDEOS));

  it.each([TOPIC_LINK, "https://youtu.be/-aIiQj79b6Q?si=AbCdEfGh123", "https://www.youtube.com/watch?v=-aIiQj79b6Q"])(
    "makes a bop from %s with the ISRC of Deezer's match, and the pasted video as its YouTube Music real link",
    async (pasted) => {
      const { fake, logged, store, paste } = setup(ROUTES, { secrets: SECRETS });
      const result = await paste(pasted);
      expect(result.bop.recording).toMatchObject({
        isrc: "GBARL0600786",
        title: "Never Gonna Give You Up",
        artist: "Rick Astley",
        durationMs: 213_000,
      });
      expect(result.bop.recording.artworkUrl).toMatch(/^https:\/\/[^/]+\.dzcdn\.net\//u);
      expect(result.bop.links.find((link) => link.musicApp === "youtube")).toEqual({
        musicApp: "youtube",
        trackId: "-aIiQj79b6Q",
        url: TOPIC_LINK,
        match: "source",
      });
      expect(matches(result.bop)).toMatchObject({ youtube: "source", deezer: "fuzzy" });
      expect(fake.calls).toEqual([
        `${OEMBED}?format=json&url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D-aIiQj79b6Q`,
        `${VIDEOS}?part=contentDetails&id=-aIiQj79b6Q`,
        "https://api.deezer.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&limit=15",
      ]);
      expect(outcomes(logged)).toEqual([
        expect.objectContaining({ event: "made", source: "youtube", isrc: "GBARL0600786" }),
      ]);
      await afterLook(store, result);
    },
  );

  it("answers the same video pasted again, in another form, from the stored bop without asking YouTube", async () => {
    const { fake, store, paste } = setup(ROUTES, { secrets: SECRETS });
    const first = await paste(TOPIC_LINK);
    await afterLook(store, first);
    expect(await paste("https://youtu.be/-aIiQj79b6Q")).toMatchObject({
      bop: { recording: { id: first.bop.recording.id } },
      cached: true,
      upstreamCalls: 0,
    });
    expect(toYouTube(fake.calls)).toHaveLength(2);
  });

  it("joins the bop its ISRC leads to, keeping that bop's details and taking the pasted video as its YouTube Music link", async () => {
    const { logged, store, paste } = setup(ROUTES, { secrets: SECRETS });
    const first = await afterLook(store, await paste(SPOTIFY_LINK));
    expect(first.links.find((link) => link.musicApp === "youtube")).toMatchObject({ match: "search" });

    const joined = await paste(TOPIC_LINK);
    expect(joined.bop.recording).toEqual(first.recording);
    expect(joined.bop.links.find((link) => link.musicApp === "youtube")).toEqual({
      musicApp: "youtube",
      trackId: "-aIiQj79b6Q",
      url: TOPIC_LINK,
      match: "source",
    });
    expect(outcomes(logged).at(-1)).toMatchObject({ event: "joined", id: first.recording.id, source: "youtube" });
  });

  it("says boppin couldn't find the song for a video that isn't one the ISRC sources find, and stores nothing", async () => {
    const BBC_LINK = "https://www.youtube.com/watch?v=XGxIE1hr0w4";
    const routes = {
      ...ROUTES,
      [OEMBED]: { body: youTubeOembedBbcJson },
      [VIDEOS]: { body: youTubeVideosBbcJson },
      "https://api.deezer.com/search": { body: deezerSearchBbcJson },
    };
    const { store, paste } = setup(routes, { secrets: SECRETS });
    const error = await failureOf(paste(BBC_LINK));
    expect(error).toMatchObject({ code: "songNotFound", status: 404, values: {} });
    expect(await store.find({ pastedLink: "https://music.youtube.com/watch?v=XGxIE1hr0w4" })).toBeNull();
  });

  it("refuses a YouTube Music paste while YouTube Music is switched off, as it does a music app it can't read from, and asks nobody", async () => {
    const { fake, paste } = setup(ROUTES);
    const error = await failureOf(paste(TOPIC_LINK));
    expect(error).toBeInstanceOf(Refusal);
    expect(error).toMatchObject({
      code: "notASourceMusicApp",
      values: { musicApp: "YouTube Music" },
      status: 422,
      pasteInstead: "songLink",
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("says a music service isn't answering when YouTube Music's day's quota is spent, and makes no bop", async () => {
    const { store, paste } = setup(
      { ...ROUTES, [VIDEOS]: { status: 403, body: youTubeQuotaExceededJson } },
      { secrets: SECRETS },
    );
    const error = await failureOf(paste(TOPIC_LINK));
    expect(error).toMatchObject({ code: "musicAppNotAnswering", status: 502, values: {} });
    expect(await store.find({ isrcs: ["GBARL0600786"] })).toBeNull();
  });
});

describe("a source music app that names a secret", () => {
  const sourceMusicApps = sourceMusicAppsWithSpotify((spotify) => ({ ...spotify, secrets: ["TEST_SPOTIFY_KEY"] }));

  it.each([SPOTIFY_LINK, "https://spotify.link/AbCdEf"])(
    "refuses %s while the secret is unset, as it does a music app it can't read from, and asks nobody",
    async (pasted) => {
      const { fake, paste } = setup(HEALTHY, { sourceMusicApps });
      const error = await failureOf(paste(pasted));
      expect(error).toBeInstanceOf(Refusal);
      expect(error).toMatchObject({
        code: "notASourceMusicApp",
        values: { musicApp: "Spotify" },
        status: 422,
        pasteInstead: "songLink",
      });
      expect(fake.calls).toHaveLength(0);
    },
  );

  it("isn't asked again by the re-check of a bop it gave only a title for", async () => {
    let clock = testStart();
    const titleOnly: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: "GBARL0600786",
    };
    const spotify: MusicAppLink = {
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: SPOTIFY_LINK,
      match: "source",
    };
    const { bop } = await testBopStore(() => clock).recordPaste({
      source: { meta: titleOnly, link: spotify },
      links: [],
      details: {},
      failed: true,
      pastedLinks: [],
    });

    const { fake, logged, open } = setup(HEALTHY, { sourceMusicApps, now: () => clock });
    clock += 11 * 60 * 1000;
    const opened = await open(bop.recording.id);
    await opened!.look;
    await linesDrained();
    expect(fake.calls.filter((url) => url.startsWith("https://open.spotify.com/"))).toEqual([]);
    expect(outcomes(logged)).toEqual([expect.objectContaining({ event: "rechecked" })]);
  });

  it("still takes a paste from another source music app", async () => {
    const { store, paste } = setup(HEALTHY, { sourceMusicApps });
    expect((await afterLook(store, await paste(DEEZER_LINK))).recording.isrc).toBe("GBARL0600786");
  });

  it("takes the paste with the secret set", async () => {
    const { store, paste } = setup(HEALTHY, { sourceMusicApps, secrets: { TEST_SPOTIFY_KEY: "key" } });
    expect((await afterLook(store, await paste(SPOTIFY_LINK))).recording.isrc).toBe("GBARL0600786");
  });
});

function fakeSpotify() {
  const read: Array<{ link: string; secrets: SecretValues }> = [];
  const fake = (spotify: SourceMusicApp): SourceMusicApp<"spotify"> => ({
    id: "spotify",
    secrets: ["FAKE_KEY"],
    links: spotify.links,
    async source(track, { fetcher, secrets }) {
      read.push({ link: track.canonical, secrets });
      const answer = await ask(fetcher, `https://fake.test/track/${track.id}`, { label: "Fake", read: "json" });
      if (answer.kind !== "answered") throw answer.error;
      return {
        meta: {
          title: "Never Gonna Give You Up",
          artist: "Rick Astley",
          album: null,
          durationMs: 213_573,
          artworkUrl: null,
          isrc: "GBARL0600786",
        },
        link: { musicApp: "spotify", trackId: track.id, url: track.canonical, match: "source" },
      };
    },
  });
  return { read, sourceMusicApps: sourceMusicAppsWithSpotify(fake) };
}

describe("a source music app handed in with its own source", () => {
  it("is what a paste is read by, with its secret by the name its entry gave", async () => {
    const { read, sourceMusicApps } = fakeSpotify();
    const routes = {
      ...HEALTHY,
      "https://fake.test/": { body: "{}" },
      "https://api.deezer.com/track/isrc:GBARL0600786": { body: deezerIsrcJson },
    };
    const { fake, store, paste } = setup(routes, {
      sourceMusicApps,
      secrets: { FAKE_KEY: "s3cret", OTHER_KEY: "other" },
    });
    const result = await paste(SPOTIFY_LINK);
    expect(read).toEqual([{ link: SPOTIFY_LINK, secrets: { FAKE_KEY: "s3cret" } }]);
    expect(fake.calls[0]).toBe("https://fake.test/track/4uLU6hMCjMI75M1A2tKUQC");
    expect(fake.calls.filter((url) => url.startsWith("https://open.spotify.com/"))).toEqual([]);
    const bop = await afterLook(store, result);
    expect(bop.links.find((link) => link.musicApp === "spotify")).toEqual({
      musicApp: "spotify",
      trackId: "4uLU6hMCjMI75M1A2tKUQC",
      url: SPOTIFY_LINK,
      match: "source",
    });
  });

  it("is refused while its secret is unset, and never read", async () => {
    const { read, sourceMusicApps } = fakeSpotify();
    const { fake, paste } = setup({ ...HEALTHY, "https://fake.test/": { body: "{}" } }, { sourceMusicApps });
    expect(await failureOf(paste(SPOTIFY_LINK))).toMatchObject({
      code: "notASourceMusicApp",
      values: { musicApp: "Spotify" },
    });
    expect(read).toEqual([]);
    expect(fake.calls).toHaveLength(0);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { resetBops, matches } from "../bops";
import deezerIsrcJson from "../fixtures/deezer-isrc.json?raw";
import embedHtml from "../fixtures/spotify-embed.html?raw";
import { appleHeld, HEALTHY, type Routes } from "../helpers";
import { musicBrainzCalls } from "../musicbrainz";
import { SPOTIFY_LINK, DEEZER_LINK, APPLE_LINK } from "../song-links";
import { setup, afterLook, outcomes } from "./looks-setup";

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
});

describe("pasting a link from Deezer or Apple Music", () => {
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
});

describe("pasting an ISRC", () => {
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

describe("pasting a Spotify link whose page can't be read", () => {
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

import { beforeEach, describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import { resetBops, testStart } from "./bops";
import deezerIsrcJson from "./fixtures/deezer-isrc.json?raw";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import { failureOf, HEALTHY } from "./helpers";
import { linesDrained } from "./lines";
import { musicBrainzCalls } from "./musicbrainz";
import { SPOTIFY_LINK, DEEZER_LINK, APPLE_LINK } from "./song-links";
import {
  OWN_HOST,
  NO_APPLE_MATCH,
  setup,
  afterLook,
  outcomes,
  matches,
  sourceMusicAppsWithSpotify,
} from "./looks-setup";

beforeEach(resetBops);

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
});

describe("pasting a boppin link", () => {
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
});

/** Spotify's details carry the ISRC, as a source music app with an API's do. */
const sourceMusicApps = sourceMusicAppsWithSpotify((spotify) => ({
  ...spotify,
  async source(track, tools) {
    const read = await spotify.source(track, tools);
    return { ...read, meta: { ...read.meta, isrc: "GBARL0600786" } };
  },
}));

describe("joining a bop by the ISRC a source music app gives", () => {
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
});

describe("a look for a song from a source music app that gives its ISRC", () => {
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

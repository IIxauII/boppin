import { beforeEach, describe, expect, it } from "vitest";
import { Refusal } from "@boppin/paste";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import { resetBops } from "./bops";
import deezerIsrcJson from "./fixtures/deezer-isrc.json?raw";
import deezerNotFoundJson from "./fixtures/deezer-notfound.json?raw";
import { failureOf, HEALTHY, type Recorded } from "./helpers";
import tidalTokenJson from "./fixtures/tidal-token.json?raw";
import tidalTracksJson from "./fixtures/tidal-tracks-isrc.json?raw";
import tidalTrack from "./fixtures/tidal-track.json";
import tidalTrackJson from "./fixtures/tidal-track.json?raw";
import { SPOTIFY_LINK } from "./song-links";
import { NO_DEEZER_MATCH, setup, afterLook, outcomes, matches, toTidal } from "./looks-setup";

beforeEach(resetBops);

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

describe("pasting a TIDAL song", () => {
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
});

describe("joining a bop with a TIDAL song", () => {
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
});

describe("joining a bop with a TIDAL song Deezer needn't know", () => {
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
});

describe("a TIDAL song that makes no bop", () => {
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

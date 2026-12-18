import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import deezerNotFoundJson from "./fixtures/deezer-notfound.json?raw";
import deezerIsrcGotyeJson from "./fixtures/deezer-isrc-gotye.json?raw";
import deezerIsrcGotyeGbJson from "./fixtures/deezer-isrc-gotye-gb.json?raw";
import deezerSearchNoneJson from "./fixtures/deezer-search-none.json?raw";
import musicBrainzSearchGotyeJson from "./fixtures/musicbrainz-search-gotye.json?raw";
import embedTwoArtistsHtml from "./fixtures/spotify-embed-two-artists.html?raw";
import { failureOf, HEALTHY, tidalSearchKeeping, type Recorded } from "./helpers";
import musicBrainzJson from "./fixtures/musicbrainz-isrc.json?raw";
import { musicBrainzAnswers, musicBrainzHeld, musicBrainzSearchAnswers, musicBrainzSearches } from "./musicbrainz";
import tidalTokenJson from "./fixtures/tidal-token.json?raw";
import tidalTracksJson from "./fixtures/tidal-tracks-isrc.json?raw";
import tidalTracksNoneJson from "./fixtures/tidal-tracks-none.json?raw";
import tidalSearchGotye from "./fixtures/tidal-search-gotye.json";
import tidalSearchGotyeJson from "./fixtures/tidal-search-gotye.json?raw";
import { SPOTIFY_LINK } from "./song-links";
import { setup, afterLook, outcomes, matches, toTidal } from "./looks-setup";

beforeEach(resetBops);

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

describe("a Spotify paste Deezer's search misses, with TIDAL's secrets set", () => {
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
});

describe("a Spotify paste Deezer's search misses when TIDAL's search fails", () => {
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

const SECRETS = { TIDAL_CLIENT_ID: "client-id", TIDAL_CLIENT_SECRET: "client-secret" };
const TIDAL: Record<string, Recorded> = {
  "https://auth.tidal.com/v1/oauth2/token": { body: tidalTokenJson },
  "https://openapi.tidal.com/v2/tracks": { body: tidalTracksJson },
};

describe("the Tidal finder", () => {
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
});

describe("the Tidal finder when TIDAL doesn't know the ISRC", () => {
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

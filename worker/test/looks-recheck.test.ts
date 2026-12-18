import { beforeEach, describe, expect, it } from "vitest";
import type { Steps } from "../src/look-steps";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import { resetBops, testBopStore, testStart } from "./bops";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import spotifyHtml from "./fixtures/spotify-track.html?raw";
import { appleHeld, HEALTHY } from "./helpers";
import musicBrainzJson from "./fixtures/musicbrainz-isrc.json?raw";
import { linesDrained } from "./lines";
import { musicBrainzAnswers, musicBrainzCalls } from "./musicbrainz";
import { SPOTIFY_LINK, DEEZER_LINK, APPLE_LINK } from "./song-links";
import { NO_APPLE_MATCH, setup, afterLook, outcomes, matches } from "./looks-setup";

beforeEach(resetBops);

/** The steps, but a look's end can't be recorded while `fails` says so. */
function failingToRecord(inProcess: Steps, fails: () => boolean): Steps {
  return {
    ...inProcess,
    recordLook: (look) => (fails() ? Promise.reject(new Error("D1 is down")) : inProcess.recordLook(look)),
  };
}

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

/** A bop stored before MusicBrainz was asked: real links from the music apps boppin asks itself. */
async function bopBeforeMusicBrainz(): Promise<Bop> {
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
  const { bop } = await testBopStore().recordPaste({
    source: { meta, link: spotify },
    links: [deezer, apple],
    details: {},
    failed: false,
    pastedLinks: [],
  });
  return bop;
}

describe("re-checking an old bop", () => {
  it("fills an old bop's Tidal and YouTube search links from MusicBrainz, by its ISRC, when a person opens it", async () => {
    let clock = testStart();
    const bop = await bopBeforeMusicBrainz();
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
});

describe("re-checking a title-only bop", () => {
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

describe("opening a due bop's page", () => {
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
});

describe("opening a bop page that starts no re-check", () => {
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

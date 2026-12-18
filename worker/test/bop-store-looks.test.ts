import { beforeEach, describe, expect, it } from "vitest";
import { coveredMusicApps, FINDERS, type Finder } from "../src/real-links";
import { switchedOn } from "../src/secrets";
import { resetBops, storedMatches, storeRows, testBopStore, testStart } from "./bops";
import { linesDrained } from "./lines";
import { musicBrainzCalls, musicBrainzHeld, relation } from "./musicbrainz";
import {
  COVERED_MUSIC_APPS,
  MINUTE,
  DAY,
  RICK,
  SPOTIFY,
  DEEZER,
  APPLE,
  look,
  NOTHING,
  EVERY_OTHER_MUSIC_APP,
  matches,
} from "./bop-store-pastes";

let T0 = testStart();

beforeEach(async () => {
  await resetBops();
  T0 = testStart();
});

describe("a look a new paste starts", () => {
  it("starts with a paste that leaves a music app some finder covers without a real link, and shows as running", async () => {
    const store = testBopStore(() => T0);
    const { bop, startedLook } = await store.recordPaste(look({ links: [DEEZER] }));
    expect(startedLook).toBe(true);
    expect(await store.open(bop.recording.id)).toEqual({ bop, looking: true });
    expect(await store.startLook(bop.recording.id)).toBe(false);
  });

  it("doesn't start with a paste that has a real link for every music app", async () => {
    const store = testBopStore(() => T0);
    const { bop, startedLook } = await store.recordPaste(look({ links: EVERY_OTHER_MUSIC_APP }));
    expect(startedLook).toBe(false);
    expect(await store.open(bop.recording.id)).toEqual({ bop, looking: false });
  });
});

describe("a look a paste that joins a bop starts", () => {
  it("doesn't start with a paste that joins a bop looked at less than a day ago, even with a covered music app left on a search link", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const first = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop: first.bop, source: null, ...NOTHING, failed: false });
    await linesDrained();

    clock = T0 + DAY - 1;
    const joined = await store.recordPaste(
      look({ source: { meta: RICK, link: { ...DEEZER, match: "source" } }, ...NOTHING, pastedLinks: [DEEZER.url] }),
    );
    expect(joined).toMatchObject({ joined: true, startedLook: false });
    expect(matches(joined.bop).apple).toBe("search");
    expect(await store.open(first.bop.recording.id)).toMatchObject({ looking: false });
  });

  it("starts with a paste that joins a due bop: a day after a clean look, ten minutes after a failed one", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const first = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop: first.bop, source: null, ...NOTHING, failed: true });
    await linesDrained();
    const join = () =>
      store.recordPaste(
        look({ source: { meta: RICK, link: { ...DEEZER, match: "source" } }, ...NOTHING, pastedLinks: [DEEZER.url] }),
      );

    clock = T0 + 10 * MINUTE - 1;
    expect(await join()).toMatchObject({ joined: true, startedLook: false });
    clock = T0 + 10 * MINUTE;
    expect(await join()).toMatchObject({ joined: true, startedLook: true });

    const after = await store.recordLook({ bop: first.bop, source: null, ...NOTHING, failed: false });
    await linesDrained();
    clock += DAY - 1;
    expect(await join()).toMatchObject({ joined: true, startedLook: false });
    clock += 1;
    expect(await join()).toMatchObject({ joined: true, startedLook: true });
    expect(after?.recording.id).toBe(first.bop.recording.id);
  });
});

describe("a look while it runs", () => {
  it("runs one at a time, and frees its lock about 35 s after it started if it never ends", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ links: EVERY_OTHER_MUSIC_APP }));
    expect(await store.startLook(bop.recording.id)).toBe(true);
    clock = T0 + 34 * 1000;
    expect(await store.startLook(bop.recording.id)).toBe(false);
    expect((await store.open(bop.recording.id))?.looking).toBe(true);
    clock = T0 + 35 * 1000;
    expect((await store.open(bop.recording.id))?.looking).toBe(false);
    expect(await store.startLook(bop.recording.id)).toBe(true);
  });

  it("starts once for 20 openings at the same moment", async () => {
    const store = testBopStore(() => T0);
    const { bop } = await store.recordPaste(look({ links: EVERY_OTHER_MUSIC_APP }));
    const started = await Promise.all(Array.from({ length: 20 }, () => store.startLook(bop.recording.id)));
    expect(started.filter(Boolean)).toHaveLength(1);
  });

  it("stores each link found as it arrives, and leads the music app's track to the bop", async () => {
    const store = testBopStore(() => T0);
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordFound(bop.recording.id, [APPLE]);
    expect(await storedMatches(bop.recording.id)).toEqual({ spotify: "source", deezer: "isrc", apple: "fuzzy" });
    expect((await store.find({ track: { musicApp: "apple", trackId: APPLE.trackId! } }))?.recording.id).toBe(
      bop.recording.id,
    );
  });

  it("opens nothing for an ID with no bop", async () => {
    const store = testBopStore(() => T0);
    expect(await store.open("AAAAAAAA")).toBeNull();
    expect(await store.startLook("AAAAAAAA")).toBe(false);
  });
});

describe("a look's end", () => {
  it("frees its lock when its end is recorded, with only Amazon Music and SoundCloud left, and asks MusicBrainz nothing", async () => {
    const store = testBopStore(() => T0);
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    const others = EVERY_OTHER_MUSIC_APP.filter((link) => link.musicApp !== "deezer").filter((link) =>
      COVERED_MUSIC_APPS.has(link.musicApp),
    );
    const after = await store.recordLook({ bop, source: null, links: others, details: {}, failed: false });
    expect(await store.open(bop.recording.id)).toEqual({ bop: after, looking: false });
    expect(musicBrainzCalls).toEqual([]);
  });

  it("holds its lock past its end until the MusicBrainz line has answered for the bop's ISRC", async () => {
    const store = testBopStore(() => T0);
    const musicBrainz = musicBrainzHeld({});
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop, source: null, links: [APPLE], details: {}, failed: false });
    expect((await store.open(bop.recording.id))?.looking).toBe(true);
    musicBrainz.release();
    await linesDrained();
    expect((await store.open(bop.recording.id))?.looking).toBe(false);
    expect(musicBrainzCalls.map((call) => call.isrc)).toEqual(["GBARL0600786"]);
  });

  it("frees its lock at its end for a bop with no ISRC, makes no MusicBrainz call, and isn't marked failed", async () => {
    // As an older boppin stored a bop whose ISRC another bop held.
    await storeRows({ ...RICK, isrc: null, id: "Ab3dE9xZ", createdAt: T0, checkedAt: T0 }, [SPOTIFY]);
    let clock = T0 + DAY;
    const store = testBopStore(() => clock);
    const bop = (await store.find({ id: "Ab3dE9xZ" }))!;
    expect(await store.startLook(bop.recording.id)).toBe(true);
    const after = await store.recordLook({ bop, source: null, ...NOTHING, failed: false });
    // The QQ Music and Bandcamp finders search by title and artist, so their answers end the look.
    await linesDrained();
    expect(await store.open(bop.recording.id)).toEqual({ bop: after, looking: false });
    expect(musicBrainzCalls).toEqual([]);
    clock += DAY - 1;
    expect(store.isDue(after!)).toBe(false);
  });
});

describe("MusicBrainz's links on a bop's look", () => {
  it("takes MusicBrainz's Amazon Music and SoundCloud links when the line is asked for another music app", async () => {
    const store = testBopStore(() => T0);
    const recording = {
      length: RICK.durationMs,
      relations: [
        relation("https://tidal.com/browse/track/490851477"),
        relation("https://music.amazon.de/tracks/B0FAKE0001"),
        relation("https://soundcloud.com/rick/never"),
      ],
    };
    const musicBrainz = musicBrainzHeld({
      [RICK.isrc!]: { body: JSON.stringify({ isrc: RICK.isrc, recordings: [recording] }) },
    });
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop, source: null, links: [APPLE], details: {}, failed: false });
    musicBrainz.release();
    await linesDrained();
    expect(await storedMatches(bop.recording.id)).toMatchObject({ tidal: "isrc", amazon: "isrc", soundcloud: "isrc" });
  });
});

describe("a finder that names a secret", () => {
  const amazonFinder: Finder = {
    name: "amazon",
    musicApps: ["amazon"],
    secrets: ["TEST_AMAZON_KEY"],
    canRun: () => true,
    find: () => Promise.resolve({ links: [], details: {} }),
  };
  const ALL = [...FINDERS, amazonFinder];
  const ALL_BUT_AMAZON = EVERY_OTHER_MUSIC_APP.filter((link) => link.musicApp !== "amazon");

  it("is switched off while the secret is unset: a bop missing only its music app starts no look and isn't due", async () => {
    const finders = switchedOn({}, ALL);
    expect(finders.map((finder) => finder.name)).toEqual(["deezer", "apple", "musicbrainz", "qqmusic", "bandcamp"]);
    expect(coveredMusicApps(finders).has("amazon")).toBe(false);

    let clock = T0;
    const store = testBopStore(() => clock, undefined, finders);
    const { bop, startedLook } = await store.recordPaste(look({ links: ALL_BUT_AMAZON }));
    expect(matches(bop).amazon).toBe("search");
    expect(startedLook).toBe(false);
    clock = T0 + 365 * DAY;
    expect(store.isDue(bop)).toBe(false);
  });

  it("is in the list with the secret set: its music app is covered, so the same bop starts a look and falls due", async () => {
    const finders = switchedOn({ TEST_AMAZON_KEY: "key" }, ALL);
    expect(finders.map((finder) => finder.name)).toEqual([
      "deezer",
      "apple",
      "musicbrainz",
      "qqmusic",
      "bandcamp",
      "amazon",
    ]);
    expect(coveredMusicApps(finders).has("amazon")).toBe(true);

    let clock = T0;
    const store = testBopStore(() => clock, undefined, finders);
    const { bop, startedLook } = await store.recordPaste(look({ links: ALL_BUT_AMAZON }));
    expect(startedLook).toBe(true);
    clock = T0 + DAY;
    expect(store.isDue(bop)).toBe(true);
  });
});

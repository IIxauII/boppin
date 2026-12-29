import { beforeEach, describe, expect, it } from "vitest";
import type { PasteLook } from "../../src/bops/bop-store";
import { CATALOG } from "@boppin/catalog";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../../src/lib/types";
import { foundLink, resetBops, storedMatches, storeRows, testBopStore, testStart, matches } from "../bops";
import {
  COVERED_MUSIC_APPS,
  MINUTE,
  DAY,
  RICK,
  SPOTIFY,
  DEEZER,
  APPLE,
  deezerDetails,
  look,
  NOTHING,
  EVERY_OTHER_MUSIC_APP,
  searchingOn,
  stored,
} from "./bop-store-setup";

beforeEach(resetBops);

describe("what a re-check asks for", () => {
  it("asks about the music apps that still have a search link, with the bop's details", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    expect(store.recheckAsk(bop, null)).toEqual({
      musicApps: ["apple", "youtube", "tidal", "amazon", "soundcloud", "qobuz", "audiomack", "qqmusic", "bandcamp"],
      details: RICK,
    });
  });

  it("asks with the source's details when they were read again, keeping the bop's ISRC", async () => {
    const store = testBopStore();
    const titleOnly: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: "GBARL0600786",
    };
    const { bop } = await store.recordPaste(look({ source: { meta: titleOnly, link: SPOTIFY }, ...NOTHING }));
    const readAgain = { ...RICK, title: "Never Gonna Give You Up (Remastered)", isrc: "USXXX2600001" };
    expect(store.recheckAsk(bop, readAgain).details).toEqual({ ...readAgain, isrc: "GBARL0600786" });
  });
});

describe("recording a re-check", () => {
  it("stores only the real links it found", async () => {
    const store = testBopStore();
    const { bop, lockUntil } = await store.recordPaste(look({ links: [DEEZER] }));
    const after = await store.recordLook({
      bop,
      source: { ...RICK, album: "Read again" },
      links: [APPLE],
      details: {},
      failed: false,
      lockUntil: lockUntil!,
    });
    expect(await storedMatches(bop.recording.id)).toEqual({ spotify: "source", deezer: "isrc", apple: "fuzzy" });
    expect(matches(after!)).toEqual({
      spotify: "source",
      apple: "fuzzy",
      deezer: "isrc",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
  });

  it("never replaces a real link", async () => {
    const store = testBopStore();
    const { bop, lockUntil } = await store.recordPaste(look());
    const otherDeezer: MusicAppLink = {
      musicApp: "deezer",
      trackId: "999",
      url: "https://www.deezer.com/track/999",
      match: "fuzzy",
    };
    const otherApple: MusicAppLink = { ...APPLE, trackId: "1", url: "https://music.apple.com/de/song/1" };
    const after = await store.recordLook({
      bop,
      source: null,
      links: [otherDeezer, otherApple],
      details: deezerDetails(),
      failed: false,
      lockUntil: lockUntil!,
    });
    expect(after?.links).toEqual(bop.links);
  });
});

describe("a search link a re-check finds again", () => {
  it("replaces a search link with a real link found now", async () => {
    const store = testBopStore();
    const { bop, lockUntil } = await store.recordPaste(look({ links: [DEEZER] }));
    const after = await store.recordLook({
      bop,
      source: null,
      links: [APPLE],
      details: {},
      failed: false,
      lockUntil: lockUntil!,
    });
    expect(after?.links.find((link) => link.musicApp === "apple")).toEqual(APPLE);
  });

  it("replaces a search link with a newer one once the artist is known", async () => {
    const store = testBopStore();
    const titleOnly: TrackMeta = { ...RICK, artist: "", isrc: null };
    const { bop, lockUntil } = await store.recordPaste(
      look({ source: { meta: titleOnly, link: SPOTIFY }, ...NOTHING, failed: true }),
    );
    expect(bop.links.find((link) => link.musicApp === "tidal")?.url).toBe(
      "https://tidal.com/search?q=Never%20Gonna%20Give%20You%20Up",
    );

    const after = await store.recordLook({ bop, source: RICK, ...NOTHING, failed: false, lockUntil: lockUntil! });
    expect(after?.recording.artist).toBe("Rick Astley");
    expect(after?.links.find((link) => link.musicApp === "tidal")?.url).toBe(
      "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    );
    expect(matches(after!)).toMatchObject({ spotify: "source", deezer: "search", apple: "search" });
  });
});

const noIsrc = (trackId: string): PasteLook =>
  look({
    source: {
      meta: { ...RICK, isrc: null },
      link: { ...SPOTIFY, trackId, url: `https://open.spotify.com/track/${trackId}` },
    },
    ...NOTHING,
    pastedLinks: [],
  });

const onDeezer = (isrc: string) => ({ links: [DEEZER], details: deezerDetails({ isrc, album: "Found now" }) });

describe("the ISRC a re-check finds", () => {
  it("fills in the ISRC only when no other bop holds it, and never changes one already there", async () => {
    let clock = testStart();
    const store = testBopStore(() => clock);
    await store.recordPaste(look({ pastedLinks: [] }));
    const { bop: taken, lockUntil: takenLock } = await store.recordPaste(noIsrc("a"));
    const { bop: free, lockUntil: freeLock } = await store.recordPaste(noIsrc("b"));
    clock = testStart() + DAY;

    const afterTaken = await store.recordLook({
      bop: taken,
      source: null,
      ...onDeezer("GBARL0600786"),
      failed: false,
      lockUntil: takenLock!,
    });
    expect(afterTaken?.recording).toMatchObject({ isrc: null, checkedAt: testStart() + DAY });
    expect(afterTaken?.links.find((link) => link.musicApp === "deezer")).toEqual(DEEZER);

    const afterFree = await store.recordLook({
      bop: free,
      source: null,
      ...onDeezer("USXXX2600001"),
      failed: false,
      lockUntil: freeLock!,
    });
    expect(afterFree?.recording.isrc).toBe("USXXX2600001");
    const again = await store.recordLook({
      bop: afterFree!,
      source: { ...RICK, isrc: "USXXX2600002" },
      ...onDeezer("USXXX2600003"),
      failed: false,
      lockUntil: freeLock!,
    });
    expect(again?.recording.isrc).toBe("USXXX2600001");
  });
});

describe("re-check timing", () => {
  it("is not due before a day has passed since a clean look", async () => {
    let clock = testStart();
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    clock = testStart() + DAY - 1;
    expect(store.isDue(bop)).toBe(false);
    clock = testStart() + DAY;
    expect(store.isDue(bop)).toBe(true);
  });

  it("is due ten minutes after a failed look, from a paste or a re-check", async () => {
    let clock = testStart();
    const store = testBopStore(() => clock);
    const { bop, lockUntil } = await store.recordPaste(look({ ...NOTHING, failed: true }));
    clock = testStart() + 10 * MINUTE - 1;
    expect(store.isDue(bop)).toBe(false);
    clock = testStart() + 10 * MINUTE;
    expect(store.isDue(bop)).toBe(true);

    const after = await store.recordLook({ bop, source: null, ...NOTHING, failed: true, lockUntil: lockUntil! });
    expect(store.isDue(after!)).toBe(false);
    clock += 10 * MINUTE;
    expect(store.isDue(after!)).toBe(true);
  });
});

describe("a bop due for a music app a finder covers", () => {
  it("is due for a Catalog music app some finder covers that the bop's rows lack, and asks about it", async () => {
    await storeRows(stored(), [SPOTIFY, APPLE]);
    let clock = testStart();
    const store = testBopStore(() => clock);
    const bop = await store.find({ id: stored().id });
    expect(COVERED_MUSIC_APPS.has("deezer")).toBe(true);
    expect(store.isDue(bop!)).toBe(false);
    clock = testStart() + DAY;
    expect(store.isDue(bop!)).toBe(true);
    expect(store.recheckAsk(bop!, null).musicApps).toEqual([
      "deezer",
      "youtube",
      "tidal",
      "amazon",
      "soundcloud",
      "qobuz",
      "audiomack",
      "qqmusic",
      "bandcamp",
    ]);
  });

  it("is due for a covered music app a bop has no link for at all, not even a search link", () => {
    const store = testBopStore(() => testStart() + DAY);
    const [missing, ...others] = [...COVERED_MUSIC_APPS];
    const allCovered = { recording: stored(), links: [...COVERED_MUSIC_APPS].map((musicApp) => foundLink(musicApp)) };
    const oneMissing = { recording: stored(), links: others.map((musicApp) => foundLink(musicApp)) };
    expect(store.isDue(allCovered)).toBe(false);
    expect(store.isDue(oneMissing)).toBe(true);
    expect(store.recheckAsk(oneMissing, null).musicApps).toContain(missing);
  });
});

describe("a bop due for a music app MusicBrainz covers", () => {
  it("is due for Qobuz and Audiomack on a bop stored with a real link for each of the seven music apps before them", async () => {
    const before = EVERY_OTHER_MUSIC_APP.filter((link) => !["qobuz", "audiomack"].includes(link.musicApp));
    await storeRows(stored(), [SPOTIFY, ...before]);
    let clock = testStart();
    const store = testBopStore(() => clock);
    const bop = await store.find({ id: stored().id });
    expect(store.isDue(bop!)).toBe(false);
    clock = testStart() + DAY;
    expect(store.isDue(bop!)).toBe(true);
    expect(store.recheckAsk(bop!, null).musicApps).toEqual(["qobuz", "audiomack"]);
  });

  it("is due when a music app a finder or MusicBrainz covers has no real link, and not for Amazon Music or SoundCloud alone", async () => {
    let clock = testStart();
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ failed: true }));
    clock = testStart() + 365 * DAY;

    expect(CATALOG.map((musicApp) => musicApp.id).filter((id) => !COVERED_MUSIC_APPS.has(id))).toEqual([
      "amazon",
      "soundcloud",
    ]);
    expect(store.isDue(searchingOn(bop, ["amazon", "soundcloud"]))).toBe(false);
    for (const musicApp of COVERED_MUSIC_APPS) {
      expect(store.isDue(searchingOn(bop, [musicApp]))).toBe(true);
    }
  });
});

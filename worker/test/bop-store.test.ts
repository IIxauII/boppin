import { beforeEach, describe, expect, it } from "vitest";
import { CATALOG } from "@boppin/catalog";
import type { MusicAppLink } from "@boppin/bop";
import { resetBops, storedMatches, storedSize, storeRows, testBopStore, testStart, matches } from "./bops";
import { DAY, RICK, SPOTIFY, APPLE, look, olderRow, stored } from "./bop-store-setup";

beforeEach(resetBops);

describe("reading a bop", () => {
  it("shows a search link, built from the bop's details, for every Catalog music app its rows lack, in Catalog order", async () => {
    // A bop stored before Deezer and YouTube Music and the rest were in the Catalog.
    await storeRows(stored(), [APPLE, SPOTIFY]);
    const bop = await testBopStore().find({ id: stored().id });
    expect(bop?.links.map((link) => link.musicApp)).toEqual(CATALOG.map((musicApp) => musicApp.id));
    expect(matches(bop!)).toEqual({
      spotify: "source",
      apple: "fuzzy",
      deezer: "search",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
    expect(bop?.links.find((link) => link.musicApp === "deezer")).toEqual({
      musicApp: "deezer",
      trackId: null,
      url: "https://www.deezer.com/search/Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
      match: "search",
    });
  });

  it("shows a bop whose rows cover the whole Catalog just as its rows hold it, when the search rows match its details", async () => {
    // The rows an older boppin wrote for a paste that found Deezer and Apple: a search row for every other music app.
    const rows = CATALOG.map((musicApp) => olderRow(musicApp.id));
    const backwards = [...rows];
    backwards.reverse();
    await storeRows(stored(), backwards);
    expect(await testBopStore().find({ id: stored().id })).toEqual({ recording: stored(), links: rows });
  });
});

describe("a search row an older boppin stored", () => {
  it("ignores a search row an older boppin stored, showing a search link built from the bop's details now", async () => {
    // Stored when only the title was known.
    const legacy: MusicAppLink = {
      musicApp: "tidal",
      trackId: null,
      url: "https://tidal.com/search?q=Never%20Gonna%20Give%20You%20Up",
      match: "search",
    };
    await storeRows(stored(), [SPOTIFY, legacy]);
    const bop = await testBopStore().find({ id: stored().id });
    expect(bop?.links.find((link) => link.musicApp === "tidal")).toEqual({
      ...legacy,
      url: "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    });
  });

  it("replaces a search row an older boppin stored with a real link found now", async () => {
    const legacy: MusicAppLink = {
      musicApp: "apple",
      trackId: null,
      url: "https://music.apple.com/de/search?term=Never",
      match: "search",
    };
    await storeRows(stored(), [SPOTIFY, legacy]);
    const store = testBopStore(() => testStart() + DAY);
    const bop = await store.find({ id: stored().id });
    const after = await store.recordLook({ bop: bop!, source: null, links: [APPLE], details: {}, failed: false });
    expect(after?.links.find((link) => link.musicApp === "apple")).toEqual(APPLE);
    expect(await storedMatches(stored().id)).toEqual({ spotify: "source", apple: "fuzzy" });
  });
});

describe("finding a bop", () => {
  it("finds a bop by its ID, by a pasted link, by a music app's track and by its ISRC", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look());
    expect(await store.find({ id: bop.recording.id })).toEqual(bop);
    expect(await store.find({ pastedLink: SPOTIFY.url })).toEqual(bop);
    expect(await store.find({ track: { musicApp: "apple", trackId: "1559885421" } })).toEqual(bop);
    expect(await store.find({ isrcs: ["GBARL0600786"] })).toEqual(bop);
  });

  it("finds nothing for an unknown ID, pasted link, track or ISRC", async () => {
    const store = testBopStore();
    await store.recordPaste(look());
    expect(await store.find({ id: "AAAAAAAA" })).toBeNull();
    expect(await store.find({ pastedLink: "https://open.spotify.com/track/other" })).toBeNull();
    expect(await store.find({ track: { musicApp: "spotify", trackId: "other" } })).toBeNull();
    expect(await store.find({ isrcs: ["USXXX2600001"] })).toBeNull();
  });

  it("opens nothing for an ID with no bop", async () => {
    const store = testBopStore();
    expect(await store.open("AAAAAAAA")).toBeNull();
    expect(await store.startLook("AAAAAAAA")).toBe(false);
  });

  it("remembers the given pasted links for the bop it finds, and none when it finds nothing", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look());
    const short = "https://spotify.link/abc";
    expect(await store.find({ track: { musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC" } }, [short])).toEqual(
      bop,
    );
    expect(await store.find({ pastedLink: short })).toEqual(bop);

    const unknown = "https://spotify.link/unknown";
    expect(await store.find({ isrcs: ["USXXX2600001"] }, [unknown])).toBeNull();
    expect(await store.find({ pastedLink: unknown })).toBeNull();
  });
});

describe("a bop's object", () => {
  it("stores a bop with real details and a link for every music app in under 24 KB", async () => {
    const store = testBopStore();
    const links = CATALOG.map((musicApp): MusicAppLink => ({
      musicApp: musicApp.id,
      trackId: `${musicApp.id}-1559885421`,
      url: `https://${musicApp.id}.example/track/${musicApp.id}-1559885421?si=0123456789abcdef`,
      match: "isrc",
    }));
    expect(links).toHaveLength(11);
    links[0] = { ...links[0]!, match: "source" };
    const { bop } = await store.recordPaste(look({ source: { meta: RICK, link: links[0] }, links: links.slice(1) }));
    expect(await storedMatches(bop.recording.id)).toEqual(
      Object.fromEntries(links.map((link) => [link.musicApp, link.match])),
    );
    const size = await storedSize(bop.recording.id);
    expect(size).toBeLessThan(24 * 1024);
  });
});

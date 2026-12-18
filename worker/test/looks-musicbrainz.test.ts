import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import deezerIsrcKreeshaJson from "./fixtures/deezer-isrc-kreesha.json?raw";
import musicBrainzSearchGotye from "./fixtures/musicbrainz-search-gotye.json";
import musicBrainzSearchGotyeJson from "./fixtures/musicbrainz-search-gotye.json?raw";
import { failureOf, type Recorded } from "./helpers";
import { musicBrainzSearchAnswers, musicBrainzSearches } from "./musicbrainz";
import { setup, afterLook } from "./looks-setup";
import { GOTYE_LINK, GOTYE_ROUTES } from "./gotye";

beforeEach(resetBops);

const ROUTES: Record<string, Recorded> = {
  ...GOTYE_ROUTES,
  "https://api.deezer.com/track/isrc:CAEZ11200024": { body: deezerIsrcKreeshaJson },
};

describe("a Spotify paste Deezer's search misses (recorded MusicBrainz and Deezer answers)", () => {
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
});

/** The recorded search, with the picked recording's ISRCs replaced. */
const searchListing = (isrcs: readonly string[]): Recorded => {
  const body: { recordings: { id: string; isrcs?: readonly string[] }[] } = structuredClone(musicBrainzSearchGotye);
  for (const recording of body.recordings) if (recording.id.startsWith("5b6ad1ba")) recording.isrcs = isrcs;
  return { body: JSON.stringify(body) };
};

describe("which of a MusicBrainz recording's ISRCs a paste keeps", () => {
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
});

describe("a Spotify paste Deezer's search misses when MusicBrainz's answer fails", () => {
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

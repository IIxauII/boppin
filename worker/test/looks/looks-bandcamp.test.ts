import { beforeEach, describe, expect, it } from "vitest";
import type { Bop } from "@boppin/bop";
import { resetBops } from "../bops";
import bandcampNoIsrcHtml from "../fixtures/bandcamp-track-no-isrc.html?raw";
import bandcampHtml from "../fixtures/bandcamp-track.html?raw";
import bandcampChallengeHtml from "../fixtures/bandcamp-challenge.html?raw";
import bandcampSearchBeSweetJson from "../fixtures/bandcamp-search-be-sweet.json?raw";
import deezerBeSweetJson from "../fixtures/deezer-isrc-be-sweet.json?raw";
import deezerSwedenJson from "../fixtures/deezer-search-sweden.json?raw";
import { failureOf, type Recorded } from "../helpers";
import { bandcampAnswers, bandcampCalls } from "../bandcamp";
import { NO_DEEZER_MATCH, NO_APPLE_MATCH, setup, afterLook, outcomes } from "./looks-setup";

beforeEach(resetBops);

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

describe("pasting a Bandcamp track", () => {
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
});

describe("a Bandcamp link with no ISRC on its page", () => {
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

const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";
const FROM_DEEZER = "https://www.deezer.com/track/1257797152";
const ROUTES: Record<string, Recorded> = {
  "https://api.deezer.com/track/1257797152": { body: deezerBeSweetJson },
  "https://itunes.apple.com/search": { body: NO_APPLE_MATCH },
};

describe("finding a Bandcamp link for a song pasted from another music app (recorded Bandcamp answers)", () => {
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
});

/** A failed look is backdated, to fall due again in ten minutes. */
async function lookWith(search: Recorded): Promise<{ after: Bop; failed: boolean }> {
  bandcampAnswers({ search, pages: { [BE_SWEET]: { body: bandcampHtml } } });
  const { store, paste } = setup(ROUTES);
  const startedAt = Date.now();
  const after = await afterLook(store, await paste(FROM_DEEZER));
  return { after, failed: after.recording.checkedAt < startedAt };
}

describe("a Bandcamp search that gives no answer", () => {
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

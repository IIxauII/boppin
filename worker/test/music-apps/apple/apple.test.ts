import { describe, expect, it } from "vitest";
import { parseSongPage } from "../../../src/music-apps/apple/apple-pages";
import searchHtml from "../../fixtures/apple-search.html?raw";
import songHtml from "../../fixtures/apple-song.html?raw";
import lookup from "../../fixtures/itunes-lookup.json";
import lookupJson from "../../fixtures/itunes-lookup.json?raw";
import search from "../../fixtures/itunes-search.json";
import searchJson from "../../fixtures/itunes-search.json?raw";
import { SOURCE, TRACK_URL, pasted, THROTTLED, apple, PAGES_ANSWER, itunesCalls, pagesElsewhere } from "./apple";

const ALBUM_TRACK_URL = "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421";

const cutOff = () => Promise.reject(new Error("Worker exceeded CPU time limit."));

describe("Apple access: a pasted track from the iTunes Lookup API (recorded responses)", () => {
  it("looks up the pasted track", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/lookup": { body: lookupJson } });
    const { meta, link } = await look().source(pasted("1559885421", "de"));
    expect(meta).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: "Whenever You Need Somebody",
      durationMs: 213_573,
    });
    expect(meta.artworkUrl).toMatch(/\/600x600bb\.jpg$/u);
    expect(link).toEqual({ musicApp: "apple", trackId: "1559885421", url: ALBUM_TRACK_URL, match: "source" });
    expect(fake.calls).toEqual(["https://itunes.apple.com/lookup?id=1559885421&country=de&entity=song"]);
  });

  it("uses the German storefront when the link has none", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/lookup": { body: lookupJson } });
    await look().source(pasted("1559885421", null));
    expect(fake.calls[0]).toContain("country=de");
  });

  it.each([0, -100])("treats trackTimeMillis %d as an unknown duration", async (trackTimeMillis) => {
    const invalid = structuredClone(lookup);
    invalid.results[0]!.trackTimeMillis = trackTimeMillis;
    const { look } = apple({ "https://itunes.apple.com/lookup": { body: JSON.stringify(invalid) } });
    expect((await look().source(pasted("1559885421", "de"))).meta.durationMs).toBeNull();
  });
});

describe("Apple access: a real link from the iTunes Search API (recorded responses)", () => {
  it("finds the track by the fuzzy rule: not a mix, not the piano version, and the closest length of the rest", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/search": { body: searchJson } });
    expect(await look().findRealLink(SOURCE)).toEqual({
      musicApp: "apple",
      trackId: "1559885421",
      url: ALBUM_TRACK_URL,
      match: "fuzzy",
    });
    expect(fake.calls).toHaveLength(1);
  });

  it("finds no real link when no result passes the fuzzy rule", async () => {
    const { look } = apple({ "https://itunes.apple.com/search": { body: searchJson } });
    expect(await look().findRealLink({ ...SOURCE, durationMs: 100_000 })).toBeNull();
  });

  it("searches without the title's version notes", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/search": { body: searchJson } });
    await look().findRealLink({ ...SOURCE, title: "Never Gonna Give You Up - 2022 Remaster" });
    expect(fake.calls[0]).toContain("term=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&");
  });

  it("refuses a real link that points somewhere other than Apple Music", async () => {
    const poisoned = structuredClone(search);
    for (const result of poisoned.results) result.trackViewUrl = "https://evil.example/phish?i=1";
    const { look } = apple({ "https://itunes.apple.com/search": { body: JSON.stringify(poisoned) } });
    expect(await look().findRealLink(SOURCE)).toBeNull();
  });

  it("skips a search result with a malformed trackViewUrl without aborting the search", async () => {
    const withBadUrl = structuredClone(search);
    withBadUrl.results[0]!.trackViewUrl = "not a url";
    const { look } = apple({ "https://itunes.apple.com/search": { body: JSON.stringify(withBadUrl) } });
    expect(await look().findRealLink(SOURCE)).toEqual({
      musicApp: "apple",
      trackId: "1559885421",
      url: ALBUM_TRACK_URL,
      match: "fuzzy",
    });
  });
});

describe("Apple access: counting the requests for pages read in-process", () => {
  it("counts pages read in-process through the look's own fetcher", async () => {
    const real = apple({ "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER });
    await real.look().findRealLink(SOURCE);
    expect(real.calls()).toBe(3);
    expect(real.fake.calls).toHaveLength(3);

    const source = apple({ "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER });
    await source.look().source(pasted("1559523359", "de"));
    expect(source.calls()).toBe(2);
    expect(source.fake.calls).toHaveLength(2);
  });
});

describe("Apple access: counting the requests for pages read elsewhere", () => {
  it("counts pages read elsewhere, which the look's fetcher never sees", async () => {
    const elsewhere = pagesElsewhere();
    const real = apple({ "https://itunes.apple.com/": THROTTLED }, { pages: elsewhere.pages });
    expect(await real.look().findRealLink(SOURCE)).toEqual({
      musicApp: "apple",
      trackId: "1559523359",
      url: TRACK_URL,
      match: "fuzzy",
    });
    expect(elsewhere.asked).toEqual(["search de Rick Astley Never Gonna Give You Up", "song de 1559523359"]);
    expect(real.fake.calls).toHaveLength(1);
    expect(real.calls()).toBe(3);

    const forSource = pagesElsewhere();
    const source = apple({ "https://itunes.apple.com/": THROTTLED }, { pages: forSource.pages });
    expect(await source.look().source(pasted("1559523359", "de"))).toMatchObject({
      meta: { title: "Never Gonna Give You Up" },
      link: { musicApp: "apple", match: "source" },
    });
    expect(forSource.asked).toEqual(["song de 1559523359"]);
    expect(source.fake.calls).toHaveLength(1);
    expect(source.calls()).toBe(2);
  });

  it("counts a page read elsewhere that fails, since the request was made", async () => {
    const forSource = apple(
      { "https://itunes.apple.com/": THROTTLED },
      { pages: pagesElsewhere({ appleSongPage: cutOff }).pages },
    );
    await expect(forSource.look().source(pasted("1559523359", "de"))).rejects.toThrow(
      "Worker exceeded CPU time limit.",
    );
    expect(forSource.calls()).toBe(2);

    const forRealLink = apple(
      { "https://itunes.apple.com/": THROTTLED },
      { pages: pagesElsewhere({ appleSearchPage: cutOff }).pages },
    );
    await expect(forRealLink.look().findRealLink(SOURCE)).rejects.toThrow("Worker exceeded CPU time limit.");
    expect(forRealLink.calls()).toBe(2);
  });
});

describe("Apple access: what a look answers for a pasted track", () => {
  it("says the song doesn't exist when the page read elsewhere finds none", async () => {
    const elsewhere = pagesElsewhere({ appleSongPage: () => Promise.resolve(null) });
    const { look } = apple({ "https://itunes.apple.com/": THROTTLED }, { pages: elsewhere.pages });
    await expect(look().source(pasted("1", "de"))).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Apple Music" },
    });
  });

  it("reads the song page, without logging, when Lookup knows no such track", async () => {
    const { fake, logged, look } = apple({
      "https://itunes.apple.com/lookup": { body: '{"resultCount":0,"results":[]}' },
      "https://music.apple.com/de/song/1559523359": { body: songHtml },
    });
    expect((await look().source(pasted("1559523359", "de"))).meta).toMatchObject({ title: "Never Gonna Give You Up" });
    expect(fake.calls).toHaveLength(2);
    expect(logged).toEqual([]);
  });

  it("falls back to the pasted link, on the German storefront when it has none, if Apple's own link is off its host", async () => {
    const elsewhere = pagesElsewhere({
      appleSongPage: (id, storefront) =>
        Promise.resolve({
          ...parseSongPage(songHtml, id, storefront)!,
          url: "https://evil.example/song",
        }),
    });
    const { look } = apple({ "https://itunes.apple.com/": THROTTLED }, { pages: elsewhere.pages });
    const { link } = await look().source(pasted("1559523359", null));
    expect(link).toEqual({
      musicApp: "apple",
      trackId: "1559523359",
      url: "https://music.apple.com/de/song/1559523359",
      match: "source",
    });
    expect(elsewhere.asked).toEqual(["song de 1559523359"]);
  });
});

describe("Apple access: what a look answers when a page fails", () => {
  it("rejects the whole call on a failed page: no next hit, and the gate stays as it was", async () => {
    const { fake, look } = apple({
      "https://itunes.apple.com/": { status: 500 },
      "https://music.apple.com/de/search": { body: searchHtml },
      "https://music.apple.com/de/song/": { status: 503 },
    });
    await expect(look().findRealLink(SOURCE)).rejects.toThrow("music.apple.com answered 503");
    expect(fake.calls.filter((url) => url.includes("/song/"))).toHaveLength(1);
    await expect(look().findRealLink(SOURCE)).rejects.toThrow("music.apple.com answered 503");
    expect(itunesCalls(fake.calls)).toBe(2);
  });
});

import { describe, expect, it } from "vitest";
import { findBandcampLink } from "../../src/music-apps/bandcamp";
import type { Fetcher, TrackMeta } from "../../src/lib/types";
import challengeHtml from "../fixtures/bandcamp-challenge.html?raw";
import searchBeSweetJson from "../fixtures/bandcamp-search-be-sweet.json?raw";
import searchNoneJson from "../fixtures/bandcamp-search-none.json?raw";
import searchSwedenJson from "../fixtures/bandcamp-search-sweden.json?raw";
import noIsrcHtml from "../fixtures/bandcamp-track-no-isrc.html?raw";
import trackHtml from "../fixtures/bandcamp-track.html?raw";
import { networkDown, recordedFetcher, type Recorded, type Routes } from "../helpers";
import { PAGE, SWEDEN, jsonLd } from "./bandcamp";

const searchBody = (text: string) =>
  JSON.stringify({ search_text: text, search_filter: "t", full_page: false, fan_id: null });

function finder(routes: Routes) {
  const fake = recordedFetcher(routes);
  const bodies: unknown[] = [];
  const redirects: Array<RequestInit["redirect"]> = [];
  const logged: Array<Record<string, unknown>> = [];
  const fetch: Fetcher = (url, init) => {
    bodies.push(init?.body);
    redirects.push(init?.redirect);
    return fake.fetch(url, init);
  };
  return {
    fake,
    bodies,
    redirects,
    logged,
    find: (details: TrackMeta) => findBandcampLink(fetch, details, (entry) => void logged.push(entry)),
  };
}

const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";

const BE_SWEET: TrackMeta = {
  title: "Be Sweet",
  artist: "Japanese Breakfast",
  album: "Jubilee",
  durationMs: 196_000,
  artworkUrl: null,
  isrc: "USJ5G2022502",
};

describe("Bandcamp finder: search, then the best hit's track page (recorded answers)", () => {
  it("links the official track, past the edits listed before it, as a fuzzy match, in one search and one page read", async () => {
    const { fake, bodies, logged, find } = finder({
      [SEARCH]: { body: searchBeSweetJson },
      [PAGE]: { body: trackHtml },
    });
    expect(await find(BE_SWEET)).toEqual({
      musicApp: "bandcamp",
      trackId: "michellezauner/be-sweet",
      url: PAGE,
      match: "fuzzy",
    });
    expect(fake.calls).toEqual([SEARCH, PAGE]);
    expect(bodies[0]).toBe(searchBody("Japanese Breakfast Be Sweet"));
    expect(logged).toEqual([]);
  });

  it("takes the first hit with the song's own title and artist, 14th in the list, over a later copy under the same names", async () => {
    const sweden: TrackMeta = {
      title: "Sweden",
      artist: "C418",
      album: "Minecraft - Volume Alpha",
      durationMs: 215_500,
      artworkUrl: null,
      isrc: "TCAAW1157087",
    };
    const { fake, bodies, find } = finder({ [SEARCH]: { body: searchSwedenJson }, [SWEDEN]: { body: noIsrcHtml } });
    expect(await find(sweden)).toEqual({ musicApp: "bandcamp", trackId: "c418/sweden", url: SWEDEN, match: "fuzzy" });
    expect(fake.calls).toEqual([SEARCH, SWEDEN]);
    expect(bodies[0]).toBe(searchBody("C418 Sweden"));
  });

  it("searches without a version note, and still reads the track it names", async () => {
    const { fake, bodies, find } = finder({ [SEARCH]: { body: searchBeSweetJson }, [PAGE]: { body: trackHtml } });
    expect(await find({ ...BE_SWEET, title: "Be Sweet (Radio Edit)" })).toMatchObject({ url: PAGE });
    expect(bodies[0]).toBe(searchBody("Japanese Breakfast Be Sweet"));
    expect(fake.calls).toEqual([SEARCH, PAGE]);
  });

  it("refuses the hit when its page's length is more than 3 s off, without reading another", async () => {
    const { fake, find } = finder({ [SEARCH]: { body: searchBeSweetJson }, [PAGE]: { body: trackHtml } });
    expect(await find({ ...BE_SWEET, durationMs: 198_500 })).toBeNull();
    expect(fake.calls).toEqual([SEARCH, PAGE]);
  });
});

describe("Bandcamp finder: hits it can't take", () => {
  it.each([
    ["no hit at all", searchNoneJson],
    ["no hit with the song's title and artist", searchSwedenJson],
  ])("finds nothing on %s, in the one search call", async (_, body) => {
    const { fake, logged, find } = finder({ [SEARCH]: { body } });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH]);
    expect(logged).toEqual([]);
  });

  it("passes over a hit whose link isn't a bandcamp.com track link", async () => {
    const hits = [
      { name: "Be Sweet", band_name: "Japanese Breakfast", item_url_path: "https://music.example.com/track/be-sweet" },
      { name: "Be Sweet", band_name: "Japanese Breakfast", item_url_path: PAGE },
    ];
    const { fake, find } = finder({
      [SEARCH]: { body: JSON.stringify({ auto: { results: hits } }) },
      [PAGE]: { body: trackHtml },
    });
    expect(await find(BE_SWEET)).toMatchObject({ url: PAGE });
    expect(fake.calls).toEqual([SEARCH, PAGE]);
  });

  it("passes over a hit missing a field, and still reads a complete one after it", async () => {
    const hits = [
      { name: "Be Sweet", band_name: "", item_url_path: "https://someone.bandcamp.com/track/be-sweet" },
      { name: "Be Sweet", band_name: "Japanese Breakfast", item_url_path: PAGE },
    ];
    const { fake, logged, find } = finder({
      [SEARCH]: { body: JSON.stringify({ auto: { results: hits } }) },
      [PAGE]: { body: trackHtml },
    });
    expect(await find(BE_SWEET)).toMatchObject({ url: PAGE });
    expect(fake.calls).toEqual([SEARCH, PAGE]);
    expect(logged).toEqual([]);
  });
});

describe("Bandcamp finder: an answer it can't read", () => {
  it.each([
    ["its client challenge", { body: challengeHtml }, "challenge"],
    ["no result list", { body: '{"auto":{}}' }, "changed shape"],
    [
      "only hits without a link",
      { body: JSON.stringify({ auto: { results: [{ name: "Be Sweet", band_name: "Japanese Breakfast" }] } }) },
      "changed shape",
    ],
    ["text that isn't JSON", { body: "<html>maintenance</html>" }, "changed shape"],
    ["a 403", { status: 403 }, "blocked (403)"],
    ["a 429", { status: 429 }, "blocked (429)"],
  ])("finds nothing when the search answers %s, and logs it", async (_, search: Recorded, reason) => {
    const { fake, redirects, logged, find } = finder({ [SEARCH]: search, [PAGE]: { body: trackHtml } });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH]);
    expect(redirects).toEqual(["manual"]);
    expect(logged).toEqual([{ event: "bandcamp_unusable_answer", call: "search", reason }]);
  });

  it.each([
    ["its client challenge", { body: challengeHtml }, "challenge"],
    ["a page that is an album's", { body: jsonLd('{"@type":"MusicAlbum","name":"Jubilee"}') }, "no recording"],
    ["a 404", { status: 404 }, "missing"],
    ["a 403", { status: 403 }, "blocked (403)"],
  ])("finds nothing when the hit's page answers %s, and logs it", async (_, page: Recorded, reason) => {
    const { fake, redirects, logged, find } = finder({ [SEARCH]: { body: searchBeSweetJson }, [PAGE]: page });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH, PAGE]);
    expect(redirects).toEqual(["manual", "manual"]);
    expect(logged).toEqual([{ event: "bandcamp_unusable_answer", call: "page", url: PAGE, reason }]);
  });

  it.each([
    ["the search", { [SEARCH]: { status: 503 } }, "Bandcamp search answered 503"],
    ["the search", { [SEARCH]: networkDown }, "network down"],
    ["the page", { [SEARCH]: { body: searchBeSweetJson }, [PAGE]: { status: 502 } }, "Bandcamp answered 502"],
  ])("throws when %s gets no answer, so the line counts the call failed", async (_, routes: Routes, message) => {
    const { logged, find } = finder(routes);
    await expect(find(BE_SWEET)).rejects.toThrow(message);
    expect(logged).toEqual([]);
  });
});

describe("Bandcamp finder: rejected redirects", () => {
  it("finds nothing when the search answers a redirect, and logs it", async () => {
    const { fake, redirects, logged, find } = finder({
      [SEARCH]: { status: 302, headers: { Location: "https://custom.example/search" } },
      [PAGE]: { body: trackHtml },
    });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH]);
    expect(redirects).toEqual(["manual"]);
    expect(logged).toEqual([{ event: "bandcamp_unusable_answer", call: "search", reason: "redirected" }]);
  });

  it.each([
    ["a 301 redirect to a custom domain", 301, "https://custom.example/track/be-sweet"],
    ["a 302 redirect to a custom domain", 302, "https://custom.example/track/be-sweet"],
    ["an http downgrade redirect", 302, "http://michellezauner.bandcamp.com/track/be-sweet"],
  ])("finds nothing when the hit's page answers %s, and logs it", async (_, status, location) => {
    const { fake, redirects, logged, find } = finder({
      [SEARCH]: { body: searchBeSweetJson },
      [PAGE]: { status, headers: { Location: location } },
    });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH, PAGE]);
    expect(redirects).toEqual(["manual", "manual"]);
    expect(logged).toEqual([{ event: "bandcamp_unusable_answer", call: "page", url: PAGE, reason: "redirected" }]);
  });
});

describe("Bandcamp finder: intra-Bandcamp page redirects", () => {
  it("follows an intra-Bandcamp redirect on the hit's page", async () => {
    const moved = "https://japanesebreakfast.bandcamp.com/track/be-sweet";
    const { fake, redirects, logged, find } = finder({
      [SEARCH]: { body: searchBeSweetJson },
      [PAGE]: { status: 301, headers: { Location: moved } },
      [moved]: { body: trackHtml },
    });
    expect(await find(BE_SWEET)).toEqual({
      musicApp: "bandcamp",
      trackId: "michellezauner/be-sweet",
      url: PAGE,
      match: "fuzzy",
    });
    expect(fake.calls).toEqual([SEARCH, PAGE, moved]);
    expect(redirects).toEqual(["manual", "manual", "manual"]);
    expect(logged).toEqual([]);
  });

  it("logs and returns null when the hit's page exceeds the redirect hop limit", async () => {
    const hop1 = "https://hop1.bandcamp.com/track/be-sweet";
    const hop2 = "https://hop2.bandcamp.com/track/be-sweet";
    const hop3 = "https://hop3.bandcamp.com/track/be-sweet";
    const { fake, logged, find } = finder({
      [SEARCH]: { body: searchBeSweetJson },
      [PAGE]: { status: 302, headers: { Location: hop1 } },
      [hop1]: { status: 302, headers: { Location: hop2 } },
      [hop2]: { status: 302, headers: { Location: hop3 } },
      [hop3]: { body: trackHtml },
    });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH, PAGE, hop1, hop2]);
    expect(logged).toEqual([{ event: "bandcamp_unusable_answer", call: "page", url: PAGE, reason: "redirected" }]);
  });
});

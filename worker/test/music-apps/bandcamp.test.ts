import { describe, expect, it } from "vitest";
import { parseLink, type TrackRef } from "@boppin/paste";
import { bandcampLook, findBandcampLink } from "../../src/music-apps/bandcamp";
import type { Fetcher, TrackMeta } from "../../src/types";
import challengeHtml from "../fixtures/bandcamp-challenge.html?raw";
import searchBeSweetJson from "../fixtures/bandcamp-search-be-sweet.json?raw";
import searchNoneJson from "../fixtures/bandcamp-search-none.json?raw";
import searchSwedenJson from "../fixtures/bandcamp-search-sweden.json?raw";
import noIsrcHtml from "../fixtures/bandcamp-track-no-isrc.html?raw";
import trackHtml from "../fixtures/bandcamp-track.html?raw";
import { recordedFetcher, trackedBody, type Recorded } from "../helpers";

const PAGE = "https://michellezauner.bandcamp.com/track/be-sweet";
const PASTED = parseLink(`${PAGE}?from=embed`) as TrackRef & { musicApp: "bandcamp" };
const SWEDEN = "https://c418.bandcamp.com/track/sweden";

const jsonLd = (json: string): string =>
  `<html><head><script src="x.js"></script><script type="application/ld+json">${json}</script></head></html>`;

function bandcamp(routes: Record<string, Recorded | (() => Recorded)>) {
  const fake = recordedFetcher(routes);
  return { fake, look: bandcampLook(fake.fetch) };
}

describe("Bandcamp look: the pasted track", () => {
  it("reads title, artist, album, length, cover and ISRC from the track page's JSON-LD", async () => {
    const { fake, look } = bandcamp({ [PAGE]: { body: trackHtml } });
    expect((await look.source(PASTED)).meta).toEqual({
      title: "Be Sweet",
      artist: "Japanese Breakfast",
      album: "Jubilee",
      durationMs: 195_000,
      artworkUrl: "https://f4.bcbits.com/img/a1594462619_10.jpg",
      isrc: "USJ5G2022502",
    });
    expect(fake.calls).toEqual([PAGE]);
  });

  it("links to the pasted track by its link without the query", async () => {
    const { look } = bandcamp({ [PAGE]: { body: trackHtml } });
    expect((await look.source(PASTED)).link).toEqual({
      musicApp: "bandcamp",
      trackId: "michellezauner/be-sweet",
      url: PAGE,
      match: "source",
    });
  });

  it("gives no ISRC when the artist entered none", async () => {
    const { look } = bandcamp({ [SWEDEN]: { body: noIsrcHtml } });
    const track = parseLink(SWEDEN) as TrackRef & { musicApp: "bandcamp" };
    expect((await look.source(track)).meta).toMatchObject({
      title: "Sweden",
      artist: "C418",
      album: "Minecraft - Volume Alpha",
      durationMs: 215_000,
      isrc: null,
    });
  });

  it("stops reading at the end of the JSON-LD block", async () => {
    const body = trackedBody([
      trackHtml,
      '\n<div id="pagedata" data-tralbum="{&quot;current&quot;:{}}"></div></body></html>',
    ]);
    const look = bandcampLook(() => Promise.resolve(new Response(body.stream)));
    expect((await look.source(PASTED)).meta.title).toBe("Be Sweet");
    expect(body.pulls()).toBe(1);
    expect(body.cancelled()).toBe(true);
  });

  it.each([
    ["an ISRC written with hyphens", '"isrcCode":"us-j5g-20-22502"', "USJ5G2022502"],
    ["an ISRC that isn't one", '"isrcCode":"n/a"', null],
    ["an empty ISRC", '"isrcCode":""', null],
  ])("reads %s", async (_, field, isrc) => {
    const { look } = bandcamp({
      [PAGE]: {
        body: jsonLd(`{"@type":"MusicRecording","name":"Be Sweet","byArtist":{"name":"Japanese Breakfast"},${field}}`),
      },
    });
    expect((await look.source(PASTED)).meta.isrc).toBe(isrc);
  });

  it("keeps a song with no album, length or cover", async () => {
    const { look } = bandcamp({
      [PAGE]: {
        body: jsonLd(
          '{"@type":"MusicRecording","name":"Be Sweet","byArtist":{"name":"Japanese Breakfast"},"duration":"soon","image":7}',
        ),
      },
    });
    expect((await look.source(PASTED)).meta).toEqual({
      title: "Be Sweet",
      artist: "Japanese Breakfast",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: null,
    });
  });

  it("reads a length given with hours and with the ISO T", async () => {
    const { look } = bandcamp({
      [PAGE]: {
        body: jsonLd('{"@type":"MusicRecording","name":"Long","byArtist":{"name":"A"},"duration":"PT01H02M03S"}'),
      },
    });
    expect((await look.source(PASTED)).meta.durationMs).toBe(3_723_000);
  });

  it("says the song isn't there when the page is a 404", async () => {
    const { look } = bandcamp({ [PAGE]: { status: 404, body: "" } });
    await expect(look.source(PASTED)).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Bandcamp" },
    });
  });

  it.each([
    ["the client challenge it answers some addresses with", { body: challengeHtml }],
    [
      "a page that is an album's",
      { body: jsonLd('{"@type":"MusicAlbum","name":"Jubilee","byArtist":{"name":"Japanese Breakfast"}}') },
    ],
    ["a JSON-LD block that isn't JSON", { body: jsonLd("{nope") }],
    [
      "a recording with no title",
      { body: jsonLd('{"@type":"MusicRecording","byArtist":{"name":"Japanese Breakfast"}}') },
    ],
    ["a 503", { status: 503, body: "" }],
  ] as const)("calls Bandcamp unavailable on %s", async (_, answer) => {
    const { look } = bandcamp({ [PAGE]: answer });
    await expect(look.source(PASTED)).rejects.toMatchObject({ code: "musicAppNotAnswering", values: {} });
  });
});

describe("Bandcamp finder: search, then the best hit's track page (recorded answers)", () => {
  const SEARCH = "https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic";
  const BE_SWEET: TrackMeta = {
    title: "Be Sweet",
    artist: "Japanese Breakfast",
    album: "Jubilee",
    durationMs: 196_000,
    artworkUrl: null,
    isrc: "USJ5G2022502",
  };
  const searchBody = (text: string) =>
    JSON.stringify({ search_text: text, search_filter: "t", full_page: false, fan_id: null });

  function finder(routes: Record<string, Recorded | (() => Recorded)>) {
    const fake = recordedFetcher(routes);
    const bodies: unknown[] = [];
    const logged: Array<Record<string, unknown>> = [];
    const fetch: Fetcher = (url, init) => {
      bodies.push(init?.body);
      return fake.fetch(url, init);
    };
    return {
      fake,
      bodies,
      logged,
      find: (details: TrackMeta) => findBandcampLink(fetch, details, (entry) => void logged.push(entry)),
    };
  }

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
  ])("finds nothing when the search answers %s, and logs it", async (_, search, reason) => {
    const { fake, logged, find } = finder({ [SEARCH]: search, [PAGE]: { body: trackHtml } });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH]);
    expect(logged).toEqual([{ event: "bandcamp_unusable_answer", call: "search", reason }]);
  });

  it.each([
    ["its client challenge", { body: challengeHtml }, "challenge"],
    ["a page that is an album's", { body: jsonLd('{"@type":"MusicAlbum","name":"Jubilee"}') }, "no recording"],
    ["a 404", { status: 404 }, "missing"],
    ["a 403", { status: 403 }, "blocked (403)"],
  ])("finds nothing when the hit's page answers %s, and logs it", async (_, page, reason) => {
    const { fake, logged, find } = finder({ [SEARCH]: { body: searchBeSweetJson }, [PAGE]: page });
    expect(await find(BE_SWEET)).toBeNull();
    expect(fake.calls).toEqual([SEARCH, PAGE]);
    expect(logged).toEqual([{ event: "bandcamp_unusable_answer", call: "page", url: PAGE, reason }]);
  });

  const down = (): Recorded => {
    throw new TypeError("network down");
  };

  it.each([
    ["the search", { [SEARCH]: { status: 503 } }, "Bandcamp search answered 503"],
    ["the search", { [SEARCH]: down }, "network down"],
    ["the page", { [SEARCH]: { body: searchBeSweetJson }, [PAGE]: { status: 502 } }, "Bandcamp answered 502"],
  ])("throws when %s gets no answer, so the line counts the call failed", async (_, routes, message) => {
    const { logged, find } = finder(routes);
    await expect(find(BE_SWEET)).rejects.toThrow(message);
    expect(logged).toEqual([]);
  });
});

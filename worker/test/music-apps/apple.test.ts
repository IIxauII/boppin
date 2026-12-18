import { describe, expect, it } from "vitest";
import {
  appleAccess,
  applePagesOverBinding,
  artwork600,
  itunesGate,
  parseSearchPage,
  parseSongPage,
  type ApplePageCalls,
  type ApplePages,
  type ItunesGate,
} from "../../src/music-apps/apple";
import type { TrackRef } from "@boppin/paste";
import type { Fetcher } from "../../src/types";
import searchHtml from "../fixtures/apple-search.html?raw";
import songHtml from "../fixtures/apple-song.html?raw";
import throttledText from "../fixtures/itunes-429.txt?raw";
import lookupJson from "../fixtures/itunes-lookup.json?raw";
import searchJson from "../fixtures/itunes-search.json?raw";
import { recordedFetcher, type Recorded } from "../helpers";

const SOURCE = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 214_000,
  artworkUrl: null,
  isrc: null,
};
const ALBUM_TRACK_URL = "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421";
const TRACK_URL = "https://music.apple.com/de/album/never-gonna-give-you-up/1559523357?i=1559523359";
const pasted = (id: string, storefront: string | null): TrackRef & { musicApp: "apple" } => ({
  kind: "track",
  musicApp: "apple",
  id,
  storefront,
  canonical: `https://music.apple.com/song/${id}`,
});
// What Cloudflare's shared egress IP gets from the iTunes API (measured 2026-11-11).
const THROTTLED = { status: 429, body: throttledText, headers: { "Retry-After": "28" } };

interface AccessOptions {
  gate?: ItunesGate;
  pages?: ApplePages;
  now?: () => number;
}

function apple(routes: Record<string, Recorded | (() => Recorded)>, options: AccessOptions = {}) {
  const fake = recordedFetcher(routes);
  const logged: Array<Record<string, unknown>> = [];
  let calls = 0;
  const count = () => {
    calls++;
  };
  const fetcher: Fetcher = (url, init) => (count(), fake.fetch(url, init));
  const access = appleAccess({
    gate: options.gate ?? itunesGate(() => null),
    pages: options.pages,
    now: options.now ?? (() => 1),
    log: (entry) => void logged.push(entry),
  });
  return { fake, logged, calls: () => calls, look: () => access.forLook(fetcher, count) };
}

describe("Apple access: iTunes Search/Lookup API (recorded responses)", () => {
  it("looks up the pasted track", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/lookup": { body: lookupJson } });
    const { meta, link } = await look().source(pasted("1559885421", "de"));
    expect(meta).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: "Whenever You Need Somebody",
      durationMs: 213_573,
    });
    expect(meta.artworkUrl).toMatch(/\/600x600bb\.jpg$/);
    expect(link).toEqual({ musicApp: "apple", trackId: "1559885421", url: ALBUM_TRACK_URL, match: "source" });
    expect(fake.calls).toEqual(["https://itunes.apple.com/lookup?id=1559885421&country=de&entity=song"]);
  });

  it("uses the German storefront when the link has none", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/lookup": { body: lookupJson } });
    await look().source(pasted("1559885421", null));
    expect(fake.calls[0]).toContain("country=de");
  });

  it("finds the track by the fuzzy rule: not a mix, not the piano version, and the closest length of the rest", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/search": { body: searchJson } });
    // Three releases pass the rule (214.72 s, 213.56 s remaster, 213.57 s); the literal title closest to 214 s wins.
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
    const poisoned = JSON.parse(searchJson) as { results: Array<{ trackViewUrl: string }> };
    for (const result of poisoned.results) result.trackViewUrl = "https://evil.example/phish?i=1";
    const { look } = apple({ "https://itunes.apple.com/search": { body: JSON.stringify(poisoned) } });
    expect(await look().findRealLink(SOURCE)).toBeNull();
  });
});

describe("Apple access: public pages, used when the iTunes API throttles (recorded responses)", () => {
  it("reads a song from its page's JSON-LD", () => {
    expect(parseSongPage(songHtml, "1559523359", "de")).toEqual({
      trackId: "1559523359",
      url: "https://music.apple.com/de/song/never-gonna-give-you-up/1559523359",
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: "3 Originals",
      durationMs: 214_000,
      artworkUrl: expect.stringMatching(/^https:\/\/is1-ssl\.mzstatic\.com\/.+\/600x600bb\.jpg$/),
      isrc: null,
    });
    expect(parseSongPage("<html><head></head></html>", "1", "de")).toBeNull();
  });

  it("links a song whose page names no URL on the storefront the page was read from", () => {
    const unlinked =
      '<head><script type="application/ld+json">{"name":"Song","audio":{"byArtist":[{"name":"Artist"}]}}</script></head>';
    expect(parseSongPage(unlinked, "42", "us")?.url).toBe("https://music.apple.com/us/song/42");
  });

  it("reads the song rows from the search page", () => {
    const hits = parseSearchPage(searchHtml);
    expect(hits.length).toBeGreaterThan(5);
    expect(hits[0]).toMatchObject({
      trackId: "1559523359",
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      url: TRACK_URL,
      durationMs: null,
    });
    expect(parseSearchPage("<html></html>")).toEqual([]);
  });

  it("reads the same rows when the song section can't be cut out on its own", () => {
    // Without a section after it, the cut has no end marker and the whole blob is parsed instead.
    const cut = searchHtml.indexOf('{"id":"square-section - playlist"');
    expect(cut).toBeGreaterThan(0);
    const songsLast = `${searchHtml.slice(0, cut - 1)}]}}]}</script></body></html>`;
    expect(parseSearchPage(songsLast)).toEqual(parseSearchPage(searchHtml));
    expect(
      parseSearchPage('<script id="serialized-server-data">{"data":[{"id":"track-section - song","items":[</script>'),
    ).toEqual([]);
  });

  it("falls back to the song page for a pasted link when the API answers 429, and logs the throttle", async () => {
    const { fake, logged, look } = apple({
      "https://itunes.apple.com/": THROTTLED,
      "https://music.apple.com/de/song/1559523359": { body: songHtml },
    });
    const { meta, link } = await look().source(pasted("1559523359", "de"));
    expect(meta).toMatchObject({ title: "Never Gonna Give You Up", artist: "Rick Astley", durationMs: 214_000 });
    expect(link).toEqual({
      musicApp: "apple",
      trackId: "1559523359",
      url: "https://music.apple.com/de/song/never-gonna-give-you-up/1559523359",
      match: "source",
    });
    expect(logged).toEqual([{ event: "itunes_throttled", retryAfterSeconds: 28 }]);
    expect(fake.calls).toHaveLength(2);
  });

  it("falls back to search page + song page for a real link when the API answers 403", async () => {
    const { fake, logged, look } = apple({
      "https://itunes.apple.com/": { status: 403 },
      "https://music.apple.com/de/search": { body: searchHtml },
      "https://music.apple.com/de/song/": { body: songHtml },
    });
    // The link is the search hit's album URL; the length came from the song page.
    expect(await look().findRealLink(SOURCE)).toEqual({
      musicApp: "apple",
      trackId: "1559523359",
      url: TRACK_URL,
      match: "fuzzy",
    });
    expect(logged).toEqual([{ event: "itunes_throttled", retryAfterSeconds: 60 }]);
    expect(fake.calls).toEqual([
      "https://itunes.apple.com/search?term=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up&entity=song&country=de&limit=15",
      "https://music.apple.com/de/search?term=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
      "https://music.apple.com/de/song/1559523359",
    ]);
  });

  it("falls back to the pages on any other API failure too, and logs it without failing the look", async () => {
    const { logged, look } = apple({
      "https://itunes.apple.com/": { status: 500 },
      "https://music.apple.com/de/search": { body: searchHtml },
      "https://music.apple.com/de/song/": { body: songHtml },
    });
    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect((await look().source(pasted("1559523359", "de"))).meta).toMatchObject({ title: "Never Gonna Give You Up" });
    expect(logged).toEqual([
      { event: "itunes_failed", error: "iTunes answered 500" },
      { event: "itunes_failed", error: "iTunes answered 500" },
    ]);
  });

  it("checks at most three song pages and gives up when none has the right length", async () => {
    const { fake, look } = apple({
      "https://itunes.apple.com/": THROTTLED,
      "https://music.apple.com/de/search": { body: searchHtml },
      "https://music.apple.com/de/song/": { body: songHtml },
    });
    expect(await look().findRealLink({ ...SOURCE, durationMs: 100_000 })).toBeNull();
    expect(fake.calls.filter((url) => url.includes("/song/")).length).toBeLessThanOrEqual(3);
  });

  it("says the song doesn't exist when the page is a 404", async () => {
    const { look } = apple({ "https://itunes.apple.com/": THROTTLED, "https://music.apple.com/": { status: 404 } });
    await expect(look().source(pasted("1", "de"))).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Apple Music" },
    });
  });
});

function sharedCache(): { cache: Cache; stored: Map<string, Response> } {
  const stored = new Map<string, Response>();
  const cache = {
    match: (key: string) => Promise.resolve(stored.get(key)?.clone()),
    put: (key: string, response: Response) => {
      stored.set(key, response);
      return Promise.resolve();
    },
  } as unknown as Cache;
  return { cache, stored };
}

const PAGES_ANSWER = {
  "https://music.apple.com/de/search": { body: searchHtml },
  "https://music.apple.com/de/song/": { body: songHtml },
};

const itunesCalls = (calls: string[]) => calls.filter((url) => url.startsWith("https://itunes.apple.com/")).length;

describe("Apple access: the iTunes throttle gate", () => {
  it("skips the API entirely, on later looks too, once it has throttled", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER });
    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(itunesCalls(fake.calls)).toBe(1);

    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(await look().source(pasted("1559523359", "de"))).toMatchObject({
      meta: { title: "Never Gonna Give You Up" },
    });
    expect(itunesCalls(fake.calls)).toBe(1);
  });

  it.each([
    ["429", THROTTLED, 28],
    ["403", { status: 403 }, 60],
  ])("takes a %s from the API as a refusal that starts the back-off", async (_, refusal, seconds) => {
    let time = 1;
    const { fake, logged, look } = apple(
      { "https://itunes.apple.com/": refusal, ...PAGES_ANSWER },
      { now: () => time },
    );
    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(logged).toEqual([{ event: "itunes_throttled", retryAfterSeconds: seconds }]);
    time = 600_000;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(1);
    time = 600_001;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
  });

  it("stays away for 600 s from each refusal's arrival, whatever Retry-After says", async () => {
    let time = 0;
    // Each refusal takes 10 s to arrive, so the back-off runs from its answer, not from the check before it.
    const refusedSlowly = () => ((time += 10_000), THROTTLED);
    const { fake, look } = apple({ "https://itunes.apple.com/": refusedSlowly, ...PAGES_ANSWER }, { now: () => time });
    await look().findRealLink(SOURCE);
    time = 609_999;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(1);

    // Open again, refused again: the new back-off runs from this refusal, not the first.
    time = 610_000;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
    time = 1_219_999;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
    time = 1_220_000;
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(3);
  });

  it("keeps asking the API after a failure that isn't a throttle", async () => {
    const { fake, look } = apple({ "https://itunes.apple.com/": { status: 500 }, ...PAGES_ANSWER });
    await look().findRealLink(SOURCE);
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(2);
  });

  it("reads the gate only when an iTunes call is about to happen", async () => {
    let clockReads = 0;
    let cacheReads = 0;
    const { cache } = sharedCache();
    const counted = {
      match: (key: string) => (cacheReads++, cache.match(key)),
      put: cache.put.bind(cache),
    } as unknown as Cache;
    const { look } = apple(
      { "https://itunes.apple.com/search": { body: searchJson } },
      { gate: itunesGate(() => counted), now: () => (clockReads++, 1) },
    );
    const opened = look();
    expect([clockReads, cacheReads]).toEqual([0, 0]);
    await opened.findRealLink(SOURCE);
    expect([clockReads, cacheReads]).toEqual([1, 1]);
  });

  it("shares the throttle with other isolates through the cache, so they skip the API too", async () => {
    const { cache, stored } = sharedCache();
    const routes = { "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER };
    const isolateA = apple(routes, { gate: itunesGate(() => cache) });
    await isolateA.look().findRealLink(SOURCE);
    expect(itunesCalls(isolateA.fake.calls)).toBe(1);
    expect(stored.size).toBe(1);

    const isolateB = apple(routes, { gate: itunesGate(() => cache) });
    expect(await isolateB.look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    expect(itunesCalls(isolateB.fake.calls)).toBe(0);
  });

  it("never fails a look because the shared cache is broken", async () => {
    const broken = {
      match: () => Promise.reject(new Error("cache down")),
      put: () => Promise.reject(new Error("cache down")),
    } as unknown as Cache;
    const { fake, look } = apple(
      { "https://itunes.apple.com/": THROTTLED, ...PAGES_ANSWER },
      { gate: itunesGate(() => broken) },
    );
    expect(await look().findRealLink(SOURCE)).toMatchObject({ trackId: "1559523359" });
    // The isolate's own memory still closed the gate.
    await look().findRealLink(SOURCE);
    expect(itunesCalls(fake.calls)).toBe(1);
  });
});

function pagesElsewhere(overrides: Partial<ApplePageCalls> = {}) {
  const asked: string[] = [];
  const binding: ApplePageCalls = {
    appleSearchPage: (term, storefront) => {
      asked.push(`search ${storefront} ${term}`);
      return overrides.appleSearchPage?.(term, storefront) ?? Promise.resolve(parseSearchPage(searchHtml));
    },
    appleSongPage: (id, storefront) => {
      asked.push(`song ${storefront} ${id}`);
      return overrides.appleSongPage?.(id, storefront) ?? Promise.resolve(parseSongPage(songHtml, id, storefront));
    },
  };
  return { pages: applePagesOverBinding(binding), asked };
}

const cutOff = () => Promise.reject(new Error("Worker exceeded CPU time limit."));

describe("Apple access: counting every request a look makes", () => {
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

describe("Apple access: what a look answers", () => {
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
          ...(parseSongPage(songHtml, id, storefront) as NonNullable<ReturnType<typeof parseSongPage>>),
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

const SONG = { title: "Song", artist: "Artist", album: "Album", durationMs: 200_000, artworkUrl: null, isrc: null };
interface Release {
  id: string;
  title: string;
  album: string;
  durationMs?: number;
}
const hitUrl = (id: string) => `https://music.apple.com/de/album/x/1?i=${id}`;

/** Built by hand rather than recorded: one recording can't give several releases of a song that all fit. */
function pagesListing(releases: Release[]) {
  const elsewhere = pagesElsewhere({
    appleSearchPage: () =>
      Promise.resolve(
        releases.map((r) => ({
          trackId: r.id,
          url: hitUrl(r.id),
          title: r.title,
          artist: SONG.artist,
          album: null,
          durationMs: null,
          artworkUrl: null,
          isrc: null,
        })),
      ),
    appleSongPage: (id) => {
      const r = releases.find((release) => release.id === id);
      return Promise.resolve(
        r === undefined
          ? null
          : {
              trackId: id,
              url: `https://music.apple.com/de/song/x/${id}`,
              title: r.title,
              artist: SONG.artist,
              album: r.album,
              durationMs: r.durationMs ?? SONG.durationMs,
              artworkUrl: null,
              isrc: null,
            },
      );
    },
  });
  const { look } = apple({ "https://itunes.apple.com/": THROTTLED }, { pages: elsewhere.pages });
  const songsRead = () => elsewhere.asked.filter((line) => line.startsWith("song ")).map((line) => line.split(" ")[2]);
  return { look, songsRead };
}

describe("Apple access: picking among public-page hits that all fit", () => {
  it("prefers the same literal title over a version of it listed first", async () => {
    const { look, songsRead } = pagesListing([
      { id: "1", title: "Song (Remastered)", album: "Album" },
      { id: "2", title: "Song", album: "Album" },
    ]);
    expect(await look().findRealLink(SONG)).toEqual({
      musicApp: "apple",
      trackId: "2",
      url: hitUrl("2"),
      match: "fuzzy",
    });
    // Hits carry their titles, so the order is settled before any song page is read.
    expect(songsRead()).toEqual(["2"]);
  });

  it("reads on past a fit on another album, and picks the release that was shared", async () => {
    const { look, songsRead } = pagesListing([
      { id: "1", title: "Song", album: "Greatest Hits" },
      { id: "2", title: "Song", album: "Album" },
    ]);
    expect(await look().findRealLink(SONG)).toMatchObject({ trackId: "2", url: hitUrl("2") });
    expect(songsRead()).toEqual(["1", "2"]);
  });

  it("reads no further once a page has the literal title and the source's album, or the source names none", async () => {
    const releases = [
      { id: "1", title: "Song", album: "Album", durationMs: 202_000 },
      { id: "2", title: "Song", album: "Album" },
      { id: "3", title: "Song", album: "Greatest Hits" },
    ];
    const withAlbum = pagesListing(releases);
    expect(await withAlbum.look().findRealLink(SONG)).toMatchObject({ trackId: "1" });
    expect(withAlbum.songsRead()).toEqual(["1"]);

    const noAlbum = pagesListing(releases);
    expect(await noAlbum.look().findRealLink({ ...SONG, album: null })).toMatchObject({ trackId: "1" });
    expect(noAlbum.songsRead()).toEqual(["1"]);
  });

  it("reads a literal-title hit listed past the first three ahead of the versions before it", async () => {
    const { look, songsRead } = pagesListing([
      { id: "1", title: "Song (Remastered)", album: "Album" },
      { id: "2", title: "Song - Mono", album: "Album" },
      { id: "3", title: "Song (Radio Edit)", album: "Album" },
      { id: "4", title: "Song", album: "Album" },
    ]);
    expect(await look().findRealLink(SONG)).toMatchObject({ trackId: "4" });
    expect(songsRead()).toEqual(["4"]);
  });

  it("reads at most three song pages, and picks the best of those that fit", async () => {
    const { look, songsRead } = pagesListing([
      { id: "1", title: "Song (Remastered)", album: "Greatest Hits" },
      { id: "2", title: "Song", album: "Greatest Hits", durationMs: 202_000 },
      { id: "3", title: "Song - Mono", album: "Album" },
      { id: "4", title: "Song (Radio Edit)", album: "Album" },
    ]);
    // "Song" first, then the versions in search order; none is a full match, so the literal title wins.
    expect(await look().findRealLink(SONG)).toMatchObject({ trackId: "2" });
    expect(songsRead()).toEqual(["2", "1", "3"]);
  });
});

describe("artwork600", () => {
  it("rewrites any Apple artwork size to a 600 px square", () => {
    expect(artwork600("https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b/c/cover.jpg/100x100bb.jpg")).toBe(
      "https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b/c/cover.jpg/600x600bb.jpg",
    );
    expect(artwork600("https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b/c/cover.jpg/1200x630wp-60.jpg")).toBe(
      "https://is1-ssl.mzstatic.com/image/thumb/Music/v4/a/b/c/cover.jpg/600x600bb.jpg",
    );
    expect(artwork600(null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { artwork600 } from "../../../src/music-apps/apple/apple-artwork";
import { parseSearchPage, parseSongPage } from "../../../src/music-apps/apple/apple-pages";
import searchHtml from "../../fixtures/apple-search.html?raw";
import songHtml from "../../fixtures/apple-song.html?raw";
import { textLike } from "../../matchers";
import { SOURCE, TRACK_URL, pasted, THROTTLED, apple, pagesElsewhere } from "./apple";

const SONG = { title: "Song", artist: "Artist", album: "Album", durationMs: 200_000, artworkUrl: null, isrc: null };

interface Release {
  readonly id: string;
  readonly title: string;
  readonly album: string;
  readonly durationMs?: number;
}

const hitUrl = (id: string) => `https://music.apple.com/de/album/x/1?i=${id}`;

function pagesListing(releases: readonly Release[]) {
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

describe("Apple's public pages: what is read from them (recorded responses)", () => {
  it("reads a song from its page's JSON-LD", () => {
    expect(parseSongPage(songHtml, "1559523359", "de")).toEqual({
      trackId: "1559523359",
      url: "https://music.apple.com/de/song/never-gonna-give-you-up/1559523359",
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: "3 Originals",
      durationMs: 214_000,
      artworkUrl: textLike(/^https:\/\/is1-ssl\.mzstatic\.com\/.+\/600x600bb\.jpg$/u),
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
    const cut = searchHtml.indexOf('{"id":"square-section - playlist"');
    expect(cut).toBeGreaterThan(0);
    const songsLast = `${searchHtml.slice(0, cut - 1)}]}}]}</script></body></html>`;
    expect(parseSearchPage(songsLast)).toEqual(parseSearchPage(searchHtml));
    expect(
      parseSearchPage('<script id="serialized-server-data">{"data":[{"id":"track-section - song","items":[</script>'),
    ).toEqual([]);
  });
});

describe("Apple's public pages: song duration fallback", () => {
  it("parses numeric seconds from music:song:duration when JSON-LD has no ISO duration", () => {
    const numeric =
      '<head><meta property="music:song:duration" content="213"><script type="application/ld+json">{"name":"Song","audio":{"byArtist":[{"name":"Artist"}]}}</script></head>';
    expect(parseSongPage(numeric, "42", "us")?.durationMs).toBe(213_000);
    const nonPositive =
      '<head><meta property="music:song:duration" content="0"><script type="application/ld+json">{"name":"Song","audio":{"byArtist":[{"name":"Artist"}]}}</script></head>';
    expect(parseSongPage(nonPositive, "42", "us")?.durationMs).toBeNull();
  });
});

describe("Apple access: a pasted track from the public pages, when the iTunes API throttles (recorded responses)", () => {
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

  it("says the song doesn't exist when the page is a 404", async () => {
    const { look } = apple({ "https://itunes.apple.com/": THROTTLED, "https://music.apple.com/": { status: 404 } });
    await expect(look().source(pasted("1", "de"))).rejects.toMatchObject({
      code: "musicAppHasNoSong",
      values: { musicApp: "Apple Music" },
    });
  });
});

describe("Apple access: a real link from the public pages, when the iTunes API fails (recorded responses)", () => {
  it("falls back to search page + song page for a real link when the API answers 403", async () => {
    const { fake, logged, look } = apple({
      "https://itunes.apple.com/": { status: 403 },
      "https://music.apple.com/de/search": { body: searchHtml },
      "https://music.apple.com/de/song/": { body: songHtml },
    });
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
});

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
});

describe("Apple access: how many song pages it reads to pick a hit", () => {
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

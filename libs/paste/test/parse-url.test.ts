import { describe, expect, it } from "vitest";
import { findTrackUrl, LINK_PATTERN, linkTextIn, LONGEST_PASTE, linkUrl, parseLink, readTrackLink } from "../src";
import { errorOf, SPOTIFY_ID } from "./pastes.ts";

describe("parseLink: ISRC", () => {
  it.each([
    "GBARL0600786",
    "gbarl0600786",
    "  GBARL0600786\n",
    "GB-ARL-06-00786",
    "GB ARL 06 00786",
    "ISRC: GBARL0600786",
    "isrc GB-ARL-06-00786",
  ])("reads %j as an ISRC", (input) => {
    expect(parseLink(input)).toEqual({ kind: "isrc", isrc: "GBARL0600786" });
  });

  it.each(["GBARL060078", "GBARL06007860", "GBARL06OO786", "12ARL0600786"])("does not read %j as an ISRC", (input) => {
    expect(parseLink(input)).toMatchObject({ kind: "words" });
  });
});

describe("parseLink: boppin", () => {
  it.each([
    "https://boppin.de/s/Ab3dE9xZ",
    "boppin.de/s/Ab3dE9xZ",
    "https://www.boppin.de/s/Ab3dE9xZ/?show=1",
    "https://boppin.de/?r=Ab3dE9xZ",
    "Listen to this: https://boppin.de/s/Ab3dE9xZ.",
  ])("reads %j as a bop's short link", (input) => {
    expect(parseLink(input)).toEqual({ kind: "bop", id: "Ab3dE9xZ" });
  });

  it("reads links to the host it is served from", () => {
    expect(parseLink("http://localhost:8787/s/Ab3dE9xZ", "localhost")).toEqual({ kind: "bop", id: "Ab3dE9xZ" });
    expect(errorOf("http://localhost:8787/s/Ab3dE9xZ").code).toBe("unknownSite");
  });

  it.each(["https://boppin.de/", "https://boppin.de/s/short", "https://boppin.de/change?id=Ab3dE9xZ"])(
    "says %j is not a song",
    (input) => {
      expect(errorOf(input)).toMatchObject({ code: "boppinLinkNotABop", values: {} });
    },
  );
});

describe("parseLink: everything else", () => {
  it.each([
    ["https://music.amazon.de/albums/B0123?trackAsin=B0456", "Amazon Music"],
    ["https://music.amazon.co.uk/albums/B0123?trackAsin=B0456", "Amazon Music"],
    ["https://music.amazon.co.jp/albums/B0123?trackAsin=B0456", "Amazon Music"],
    ["https://soundcloud.com/artist/track", "SoundCloud"],
    ["https://open.qobuz.com/track/200804904", "Qobuz"],
    ["https://play.qobuz.com/track/200804904", "Qobuz"],
    ["https://www.qobuz.com/de-de/album/flowers-miley-cyrus/ezc4lvzlbfdkb", "Qobuz"],
  ])("names the music app it can't read from in %s", (input, musicApp) => {
    expect(errorOf(input)).toMatchObject({ code: "notASourceMusicApp", values: { musicApp }, status: 422 });
  });

  it.each([
    "https://example.com/some/page",
    "https://amazon.evil.example/tracks/B0123",
    "https://music.amazon.com.evil.example/tracks/B0123",
  ])("says it doesn't know the site of %s", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "unknownSite", values: {}, status: 422 });
  });

  it.each([
    ["", "emptyPasteBox"],
    ["   ", "emptyPasteBox"],
    ["https://open.spotify.com/track/short", "notASongLink"],
    ["https://open.spotify.com/", "notASongLink"],
    ["x".repeat(3000), "pasteTooLong"],
  ] as const)("rejects %j as %s", (input, code) => {
    expect(errorOf(input).code).toBe(code);
  });

  it("reads 2,048 code units and refuses 2,049 as too long, counted before trimming", () => {
    const link = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=";
    expect(parseLink(link.padEnd(LONGEST_PASTE, "x"))).toMatchObject({ kind: "track", id: "4uLU6hMCjMI75M1A2tKUQC" });
    expect(errorOf(link.padEnd(LONGEST_PASTE + 1, "x")).code).toBe("pasteTooLong");
    expect(errorOf(` ${link.padEnd(LONGEST_PASTE, "x")}`).code).toBe("pasteTooLong");
    expect(errorOf(" ".repeat(LONGEST_PASTE + 1)).code).toBe("pasteTooLong");
    expect(errorOf(`${link}${"🎵".repeat(LONGEST_PASTE / 2)}`).code).toBe("pasteTooLong");
  });
});

describe("parseLink: words for a song search", () => {
  it.each([
    "will.i.am",
    "Panic! at the Disco.com",
    "Bohemian Rhapsody Queen",
    "never gonna give you up",
    "example.com/song",
    "spotify.com",
    "javascript:alert(1)",
    `javascript:https://open.spotify.com/track/${SPOTIFY_ID}`,
    `ftp://example.com/?next=https://open.spotify.com/track/${SPOTIFY_ID}`,
    "myhttp://example.com",
    "ftp://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
    "will.i.am.",
  ])("reads %j as words", (input) => {
    expect(parseLink(input)).toEqual({ kind: "words", text: input });
  });

  it("reads the words without the space around them", () => {
    expect(parseLink("  Bohemian Rhapsody Queen\n")).toEqual({ kind: "words", text: "Bohemian Rhapsody Queen" });
  });

  it.each(["spotify:foo", "SPOTIFY:foo"])("refuses %j as not a link, not as words", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notALink", values: {} });
  });

  it("still refuses text over 2048 characters as too long", () => {
    expect(errorOf("x".repeat(3000))).toMatchObject({ code: "pasteTooLong", values: {} });
  });
});

describe("linkTextIn and LINK_PATTERN", () => {
  it.each([
    `javascript:https://open.spotify.com/track/${SPOTIFY_ID}`,
    `ftp://example.com/?next=https://open.spotify.com/track/${SPOTIFY_ID}`,
    "myhttp://example.com",
  ])("does not match an embedded scheme in %j", (input) => {
    expect(LINK_PATTERN.test(input)).toBe(false);
    expect(linkTextIn(input)).toBeNull();
  });

  it("trims long runs of trailing punctuation without backtracking", () => {
    const link = `https://open.spotify.com/track/${SPOTIFY_ID}`;
    expect(linkTextIn(`${link}${".".repeat(5000)}`)).toBe(link);
    expect(linkTextIn(`[${link}].`)).toBe(link);
  });
});

describe("parseLink: links without https://, and what stays a link", () => {
  it.each([
    ["deezer.com/track/3135556", { kind: "track", musicApp: "deezer", id: "3135556" }],
    ["deezer.com/track/3135556!", { kind: "track", musicApp: "deezer", id: "3135556" }],
    ["spotify.link/abc", { kind: "short", musicApp: "spotify" }],
    ["youtube.com/watch?v=-aIiQj79b6Q", { kind: "track", musicApp: "youtube" }],
    ["boppin.de/s/Ab3dE9xZ", { kind: "bop", id: "Ab3dE9xZ" }],
    ["boppin.de/s/Ab3dE9xZ.", { kind: "bop", id: "Ab3dE9xZ" }],
  ] as const)("still reads the bare domain %j as a link", (input, link) => {
    expect(parseLink(input)).toMatchObject(link);
  });

  it.each([
    ["youtube.com/watch?v=x", "notASongLink"],
    ["soundcloud.com/artist/track", "notASourceMusicApp"],
    ["music.amazon.de/albums/B0123", "notASourceMusicApp"],
    ["open.qobuz.com/track/1", "notASourceMusicApp"],
    ["spotify.link", "unknownSite"],
    ["open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4", "notASong"],
  ])("refuses the bare domain %j of a known host as its https link is refused (%s)", (input, code) => {
    const { values } = errorOf(`https://${input}`);
    expect(errorOf(input)).toMatchObject({ code, values });
  });

  it("reads a bare domain of the host boppin is served from as a link", () => {
    expect(parseLink("bop.example.org/s/Ab3dE9xZ", "bop.example.org")).toEqual({ kind: "bop", id: "Ab3dE9xZ" });
    expect(parseLink("bop.example.org/s/Ab3dE9xZ")).toEqual({ kind: "words", text: "bop.example.org/s/Ab3dE9xZ" });
  });

  it("still says it doesn't know the site behind an http(s) link", () => {
    expect(errorOf("https://example.com/song")).toMatchObject({ code: "unknownSite", values: {} });
  });
});

describe("findTrackUrl", () => {
  it("finds a track URL inside a short link's landing page", () => {
    expect(findTrackUrl(`<a href="https://open.spotify.com/track/${SPOTIFY_ID}?si=1">open</a>`, "spotify")).toBe(
      `https://open.spotify.com/track/${SPOTIFY_ID}`,
    );
    expect(
      findTrackUrl(`<a href="https://open.spotify.com/intl-DE/track/${SPOTIFY_ID}?si=1">open</a>`, "spotify"),
    ).toBe(`https://open.spotify.com/intl-DE/track/${SPOTIFY_ID}`);
    expect(findTrackUrl(`<a href="https://open.spotify.com/track/${SPOTIFY_ID}X">open</a>`, "spotify")).toBeNull();
    expect(findTrackUrl('window.location = "https://www.deezer.com/de/track/14408104?x=1"', "deezer")).toBe(
      "https://www.deezer.com/de/track/14408104",
    );
    expect(findTrackUrl('window.location = "https://www.deezer.com/DE/track/14408104?x=1"', "deezer")).toBe(
      "https://www.deezer.com/DE/track/14408104",
    );
    expect(findTrackUrl('window.location = "https://www.deezer.com/track/123456789012345678901"', "deezer")).toBeNull();
    expect(findTrackUrl('window.location = "https://www.deezer.com/de/track/14408104?x=1"', "spotify")).toBeNull();
    expect(findTrackUrl("<html>nothing</html>", "spotify")).toBeNull();
  });
});

const readUrl = (url: string) => readTrackLink(linkUrl(new URL(url)));

describe("readTrackLink", () => {
  it("reads an Audiomack song in capitals as the same song in lower case, as a paste of it is read", () => {
    const track = {
      kind: "track",
      musicApp: "audiomack",
      id: "oasis/songbird-6907985",
      storefront: null,
      canonical: "https://audiomack.com/oasis/song/songbird-6907985",
    };
    expect(readUrl("https://audiomack.com/Oasis/song/Songbird-6907985")).toEqual(track);
    expect(readUrl("https://audiomack.com/oasis/song/songbird-6907985")).toEqual(track);
    expect(parseLink("https://audiomack.com/Oasis/song/Songbird-6907985")).toEqual(track);
  });

  it("keeps an Apple Music song's storefront", () => {
    expect(readUrl("https://music.apple.com/gb/song/1624945512")).toMatchObject({
      musicApp: "apple",
      id: "1624945512",
      storefront: "gb",
    });
  });

  it.each([
    "https://open.spotify.com/album/2noRn2Aes5aoNVsU6iWThc",
    "https://spotify.link/abc",
    "https://deezer.page.link/abc",
    "https://audiomack.com/oasis",
    "https://open.qobuz.com/track/200804904",
    "https://example.com/track/1",
    "https://boppin.de/s/Ab3dE9xZ",
  ])("reads %s as no song, refusing nothing", (url) => {
    expect(readUrl(url)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../pastes.ts";

describe("parseLink: Apple Music", () => {
  it.each([
    ["https://music.apple.com/de/album/never-gonna-give-you-up/1559523357?i=1559523359", "de"],
    ["https://music.apple.com/us/album/never-gonna-give-you-up/1559523357?i=1559523359&uo=4", "us"],
    ["https://music.apple.com/de/album/1559523357?i=1559523359", "de"],
    ["https://music.apple.com/de/song/never-gonna-give-you-up/1559523359", "de"],
    ["https://music.apple.com/gb/song/1559523359", "gb"],
    ["https://geo.music.apple.com/de/album/never-gonna-give-you-up/1559523357?i=1559523359&app=music", "de"],
    ["https://itunes.apple.com/de/album/never-gonna-give-you-up/id1559523357?i=1559523359", "de"],
    ["https://music.apple.com/album/never-gonna-give-you-up/1559523357?i=1559523359", null],
  ])("reads the track from %s", (input, storefront) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "apple",
      id: "1559523359",
      storefront,
      canonical: "https://music.apple.com/song/1559523359",
    });
  });

  it("rejects an album link without ?i=", () => {
    expect(errorOf("https://music.apple.com/de/album/3-originals/1559523357").code).toBe("notASong");
  });

  it("reads the song out of the link apple.co/sagharbor lands on, which starts its tracking with a second ?", () => {
    const landed =
      "https://geo.music.apple.com/us/album/sag-harbor/6781030197?i=6781030199?app=music&ls=1&itscg=80005&itsct=sng_tyler_sagharbor_062426";
    expect(parseLink(landed)).toMatchObject({ musicApp: "apple", id: "6781030199", storefront: "us" });
    expect(errorOf("https://music.apple.com/us/album/sag-harbor/6781030197?i=?app=music").code).toBe("notASong");
  });

  it.each([
    ["https://apple.co/sagharbor", "https://apple.co/sagharbor"],
    ["apple.co/47OzHUx?x=1", "https://apple.co/47OzHUx"],
    ["https://www.apple.co/sagharbor", "https://apple.co/sagharbor"],
  ])("treats %s as a short link to follow", (input, short) => {
    expect(parseLink(input)).toEqual({ kind: "short", musicApp: "apple", url: short, canonical: short });
  });

  it("says apple.co itself is not a song", () => {
    expect(errorOf("https://apple.co/").code).toBe("unknownSite");
  });

  it("rejects playlists and artists", () => {
    expect(errorOf("https://music.apple.com/de/playlist/x/pl.504a9420747e43ec93e4faa999a8bef9").code).toBe("notASong");
    expect(errorOf("https://music.apple.com/de/artist/rick-astley/669771").code).toBe("notASong");
    expect(errorOf("https://music.apple.com/de/album/1559523357?i=123456789012345678901").code).toBe("notASong");
  });
});

describe("parseLink: Apple Music invalid paths", () => {
  it.each([
    "https://music.apple.com/de/album?i=1559523359",
    "https://music.apple.com/de/album/a/b/1559523357?i=1559523359",
    "https://music.apple.com/de/song/a/b/1559523359",
    "https://music.apple.com/de/song/123456789012345678901",
  ])("says %s doesn't point to a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "Apple Music" } });
  });
});

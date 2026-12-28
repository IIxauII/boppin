import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../pastes.ts";

describe("parseLink: Deezer", () => {
  it.each([
    "https://www.deezer.com/track/14408104",
    "https://www.deezer.com/de/track/14408104",
    "https://deezer.com/us/track/14408104?utm_source=deezer",
    "https://www.deezer.com/track/14408104/",
  ])("reads the track from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "deezer",
      id: "14408104",
      storefront: null,
      canonical: "https://www.deezer.com/track/14408104",
    });
  });

  it.each([
    "https://deezer.page.link/AbCdEfGh12345678",
    "https://link.deezer.com/s/30AbCdEfGh",
    "https://dzr.page.link/abc",
  ])("treats %s as a short link to follow", (input) => {
    const parsed = parseLink(input);
    expect(parsed).toMatchObject({ kind: "short", musicApp: "deezer", canonical: input });
  });

  it("ignores punctuation around the link", () => {
    expect(parseLink("(https://www.deezer.com/track/14408104).")).toMatchObject({ musicApp: "deezer", id: "14408104" });
    expect(parseLink("https://music.apple.com/de/album/x/1559523357?i=1559523359.")).toMatchObject({
      musicApp: "apple",
      id: "1559523359",
    });
  });

  it("rejects albums and playlists", () => {
    expect(errorOf("https://www.deezer.com/de/album/1234").code).toBe("notASong");
    expect(errorOf("https://www.deezer.com/playlist/1234").code).toBe("notASong");
  });

  it.each([
    "https://www.deezer.com/track/14408104/extra",
    "https://www.deezer.com/de/track/14408104/extra",
    "https://www.deezer.com/track/123456789012345678901",
  ])("says %s doesn't point to a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "Deezer" } });
  });
});

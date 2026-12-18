import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../error-of.ts";

describe("parseLink: Audiomack", () => {
  it.each([
    "https://audiomack.com/burna-boy/song/last-last",
    "https://www.audiomack.com/burna-boy/song/last-last/",
    "https://audiomack.com/burna-boy/song/last-last?share=1",
    "audiomack.com/burna-boy/song/last-last",
    "https://audiomack.com/song/burna-boy/last-last",
    "https://audiomack.com/embed/song/burna-boy/last-last",
    "https://audiomack.com/Burna-Boy/song/Last-Last",
  ])("reads the song from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "audiomack",
      id: "burna-boy/last-last",
      storefront: null,
      canonical: "https://audiomack.com/burna-boy/song/last-last",
    });
  });

  it.each([
    "https://audiomack.com/burna-boy/album/love-damini",
    "https://audiomack.com/album/burna-boy/love-damini",
    "https://audiomack.com/embed/album/burna-boy/love-damini",
    "https://audiomack.com/burna-boy/playlist/hits",
    "https://audiomack.com/embed/playlist/burna-boy/hits",
    "https://audiomack.com/burna-boy",
  ])("refuses %s as not a single song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASong", status: 422 });
  });

  it.each([
    "https://audiomack.com/",
    "https://audiomack.com/burna-boy/song",
    "https://audiomack.com/burna-boy/song/a%22b",
  ])("says %s is not a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "Audiomack" } });
  });
});

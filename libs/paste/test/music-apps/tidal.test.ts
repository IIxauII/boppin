import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../pastes.ts";

describe("parseLink: TIDAL", () => {
  it.each([
    "https://tidal.com/track/1781883",
    "https://tidal.com/track/1781883/u",
    "https://tidal.com/browse/track/1781883",
    "https://tidal.com/browse/track/1781883/u",
    "https://www.tidal.com/browse/track/1781883?u",
    "https://listen.tidal.com/track/1781883",
    "https://listen.tidal.com/album/1781864/track/1781883",
    "tidal.com/browse/track/1781883",
    "Check this out: https://tidal.com/browse/track/1781883/u.",
  ])("reads the song from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "tidal",
      id: "1781883",
      storefront: null,
      canonical: "https://tidal.com/track/1781883",
    });
  });

  it.each([
    "https://tidal.com/browse/album/1781864",
    "https://listen.tidal.com/album/1781864",
    "https://tidal.com/browse/playlist/5b1b7a4f-0d4b-4f0a-9c2b-6f5e5d4c3b2a",
    "https://tidal.com/browse/artist/1234",
    "https://listen.tidal.com/mix/0123456789abcdef",
    "https://tidal.com/browse/video/1234",
  ])("refuses %s as not a single song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASong", status: 422 });
  });

  it.each([
    "https://tidal.com/",
    "https://tidal.com/browse/track/abc",
    "https://listen.tidal.com/track/",
    "https://tidal.com/search?q=never",
    "https://offer.tidal.com/track/1781883",
    "https://tidal.com/track/123456789012345678901",
  ])("says %s doesn't point to a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "Tidal" } });
  });

  it.each(["https://.tidal.com/track/1781883", "https://a..tidal.com/track/1781883"])(
    "doesn't take %s for Tidal",
    (input) => {
      expect(errorOf(input)).toMatchObject({ code: "unknownSite", values: {} });
    },
  );
});

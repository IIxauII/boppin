import { describe, expect, it } from "vitest";
import { parseLink } from "../../src";
import { errorOf } from "../pastes.ts";

const BE_SWEET = "https://michellezauner.bandcamp.com/track/be-sweet";

describe("parseLink: Bandcamp", () => {
  it.each([
    BE_SWEET,
    `${BE_SWEET}?from=embed`,
    `${BE_SWEET}#lyrics`,
    `${BE_SWEET}/`,
    "http://MichelleZauner.Bandcamp.com/track/be-sweet",
    "https://michellezauner.bandcamp.com/track/Be-Sweet",
    "michellezauner.bandcamp.com/track/be-sweet",
    `New one! ${BE_SWEET}.`,
  ])("reads the track from %s", (input) => {
    expect(parseLink(input)).toEqual({
      kind: "track",
      musicApp: "bandcamp",
      id: "michellezauner/be-sweet",
      storefront: null,
      canonical: BE_SWEET,
    });
  });

  it.each([
    "https://michellezauner.bandcamp.com/album/jubilee",
    "https://michellezauner.bandcamp.com/album/jubilee?label=1",
  ])("refuses the album %s as unsupported", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASong", status: 422 });
  });

  it.each([
    "https://michellezauner.bandcamp.com/",
    "https://michellezauner.bandcamp.com/music",
    "https://michellezauner.bandcamp.com/track/",
    "https://michellezauner.bandcamp.com/track/be-sweet/extra",
    "https://bandcamp.com/discover",
    "https://daily.bandcamp.com/features/some-story",
    "https://www.bandcamp.com/track/be-sweet",
    "https://-bad.bandcamp.com/track/be-sweet",
    "https://bad-.bandcamp.com/track/be-sweet",
  ])("says %s is not a song", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "notASongLink", values: { musicApp: "Bandcamp" } });
  });
});

describe("parseLink: hosts that aren't Bandcamp's", () => {
  it.each([
    "https://bandcamp.com.evil.example/track/be-sweet",
    "https://notbandcamp.com/track/be-sweet",
    "https://.bandcamp.com/track/be-sweet",
    "https://a..bandcamp.com/track/be-sweet",
  ])("doesn't take %s for Bandcamp", (input) => {
    expect(errorOf(input)).toMatchObject({ code: "unknownSite", values: {} });
  });

  // An artist's own domain serves the same pages, but nothing in the host says it is Bandcamp's.
  it("refuses a track on an artist's own domain as an unknown site", () => {
    expect(errorOf("https://music.someartist.example/track/be-sweet")).toMatchObject({
      code: "unknownSite",
      status: 422,
    });
  });
});

import { describe, expect, it } from "vitest";
import { parseLink, type ShortRef } from "@boppin/paste";
import { expandShortLink } from "../../src/http/short-links";
import { recordedFetcher } from "../helpers";

const SPOTIFY_ID = "4uLU6hMCjMI75M1A2tKUQC";

function short(url: string): ShortRef {
  const parsed = parseLink(url);
  if (parsed.kind !== "short") throw new Error("not a short link");
  return parsed;
}

describe("expandShortLink redirect length", () => {
  it("accepts a redirect track URL longer than the paste-box limit", async () => {
    const longLocation = `https://open.spotify.com/track/${SPOTIFY_ID}?si=${"a".repeat(2500)}`;
    const fake = recordedFetcher({
      "https://spotify.link/AbC123": { status: 307, headers: { Location: longLocation } },
    });
    expect(await expandShortLink(fake.fetch, short("https://spotify.link/AbC123"))).toEqual({
      kind: "track",
      musicApp: "spotify",
      id: SPOTIFY_ID,
      storefront: null,
      canonical: `https://open.spotify.com/track/${SPOTIFY_ID}`,
    });
  });
});

describe("expandShortLink malformed and unsafe redirect locations", () => {
  it.each([
    ["malformed Location", "https://[invalid"],
    ["custom port", "https://spotify.link:8443/next"],
    ["username", "https://user@spotify.link/next"],
    ["username and password", "https://user:pass@spotify.link/next"],
    ["password only", "https://:pass@spotify.link/next"],
  ])("refuses a redirect with a %s", async (_, location) => {
    const fake = recordedFetcher({
      "https://spotify.link/": { status: 302, headers: { Location: location } },
    });
    await expect(expandShortLink(fake.fetch, short("https://spotify.link/x"))).rejects.toMatchObject({
      code: "musicAppShortLinkNotASong",
    });
    expect(fake.calls).toEqual(["https://spotify.link/x"]);
  });
});

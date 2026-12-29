import { describe, expect, it } from "vitest";
import { CATALOG, httpsOn, MARKS, onArtworkHost, onMusicAppHost, plainHttpsUrl } from "../src";

describe.each(CATALOG.map((musicApp) => [musicApp.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    expect(MARKS[id].body).toMatch(/<(path|circle)/u);
  });
});

it("a wildcard host sits beside a fixed host in one list", () => {
  const hosts = ["bandcamp.com", "*.bandcamp.com"];
  expect(httpsOn("https://bandcamp.com/discover", hosts)).toBe(true);
  expect(httpsOn("https://artist.bandcamp.com/track/a-song", hosts)).toBe(true);
});

describe("host checks reject userinfo, ports, and malformed wildcard subdomains", () => {
  it.each([
    { musicApp: "spotify", url: "https://evil.example@open.spotify.com/track/123" },
    { musicApp: "spotify", url: "https://@open.spotify.com/track/123" },
    { musicApp: "spotify", url: "https://u:p@open.spotify.com/track/123" },
    { musicApp: "spotify", url: "https://:p@open.spotify.com/track/123" },
    { musicApp: "spotify", url: "https://open.spotify.com:443/track/123" },
    { musicApp: "spotify", url: "https://open.spotify.com:8443/track/123" },
    { musicApp: "bandcamp", url: "https://.bandcamp.com/track/a" },
    { musicApp: "bandcamp", url: "https://.a.bandcamp.com/track/a" },
    { musicApp: "bandcamp", url: "https://a..bandcamp.com/track/a" },
  ] as const)("rejects $url for $musicApp", ({ musicApp, url }) => {
    expect(onMusicAppHost({ musicApp, url })).toBe(false);
  });

  it.each([
    "https://evil.example@i.scdn.co/img.jpg",
    "https://@i.scdn.co/img.jpg",
    "https://u:p@i.scdn.co/img.jpg",
    "https://i.scdn.co:443/img.jpg",
    "https://i.scdn.co:9999/img.jpg",
    "https://.scdn.co/img.jpg",
    "https://a..scdn.co/img.jpg",
  ])("rejects artwork URL %s", (url) => {
    expect(onArtworkHost(url)).toBe(false);
  });

  it("still accepts valid music app and artwork URLs", () => {
    expect(onMusicAppHost({ musicApp: "spotify", url: "https://open.spotify.com/track/123" })).toBe(true);
    expect(onMusicAppHost({ musicApp: "bandcamp", url: "https://artist.bandcamp.com/track/a" })).toBe(true);
    expect(onArtworkHost("https://i.scdn.co/img.jpg")).toBe(true);
  });

  it("plainHttpsUrl resolves safe relative redirects and rejects ports, userinfo, and scheme downgrades", () => {
    const base = "https://artist.bandcamp.com/track/old";
    expect(plainHttpsUrl("/track/new", base)?.toString()).toBe("https://artist.bandcamp.com/track/new");
    expect(plainHttpsUrl("//other.bandcamp.com/track/new", base)?.toString()).toBe(
      "https://other.bandcamp.com/track/new",
    );
    expect(plainHttpsUrl("https://other.bandcamp.com:443/track/new", base)).toBeNull();
    expect(plainHttpsUrl("//other.bandcamp.com:443/track/new", base)).toBeNull();
    expect(plainHttpsUrl("https://@other.bandcamp.com/track/new", base)).toBeNull();
    expect(plainHttpsUrl("http://artist.bandcamp.com/track/new", base)).toBeNull();
    expect(plainHttpsUrl("//other.bandcamp.com/track/new", "http://artist.bandcamp.com/track/old")).toBeNull();
    expect(plainHttpsUrl("   ", base)).toBeNull();
  });
});

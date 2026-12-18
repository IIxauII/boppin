import { describe, expect, it } from "vitest";
import { CATALOG, httpsOn, MARKS, onMusicAppHost } from "../src";

describe.each(CATALOG.map((musicApp) => [musicApp.id] as const))("the catalog's %s", (id) => {
  it("has a mark", () => {
    expect(MARKS[id].body).toMatch(/<(path|circle)/u);
  });
});

const onBandcampHost = (url: string) => onMusicAppHost({ musicApp: "bandcamp", url });

describe("a host suffix rule, as Bandcamp's link hosts have it", () => {
  it.each(["https://artist.bandcamp.com/track/a-song", "https://some.artist.bandcamp.com/"])("accepts %s", (url) => {
    expect(onBandcampHost(url)).toBe(true);
  });

  it.each([
    "https://bandcamp.com.evil.example/track/a-song",
    "https://notbandcamp.com/track/a-song",
    "https://bandcamp.com/track/a-song",
    "https://artist.bandcamp.com@evil.example/track/a-song",
    "http://artist.bandcamp.com/track/a-song",
  ])("refuses %s", (url) => {
    expect(onBandcampHost(url)).toBe(false);
  });

  it("sits beside a fixed host in one list", () => {
    const hosts = ["bandcamp.com", "*.bandcamp.com"];
    expect(httpsOn("https://bandcamp.com/discover", hosts)).toBe(true);
    expect(httpsOn("https://artist.bandcamp.com/track/a-song", hosts)).toBe(true);
  });
});

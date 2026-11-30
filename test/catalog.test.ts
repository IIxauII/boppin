import { describe, expect, it } from "vitest";
import { asLink, httpsOn, onAppHost, CATALOG, searchLink } from "../src/apps/catalog";
import { MUSICBRAINZ_LINK_APPS } from "../src/apps/musicbrainz";
import { coveredApps, FINDERS } from "../src/real-links";
import { appIcon } from "../src/ui/app-icons";
import { APP_ID_PATTERN } from "../src/ui/share";
import { exampleLinks } from "./apps";

// What one App is lives in several places, and the compiler checks only some of them. This walks
// every Catalog entry through each one; `mise run page-checks` does the same on the page itself.
describe.each(CATALOG.map((app) => [app.id, app] as const))("the catalog's %s", (id, app) => {
  it("has a mark", () => {
    expect(String(appIcon(id))).toMatch(/<svg[^>]*>.*<(path|circle)/);
  });

  it("has a search link that carries the song", () => {
    const link = searchLink(id, { title: "Blue Monday", artist: "New Order" });
    expect(link.match).toBe("search");
    expect(new URL(link.url).protocol).toBe("https:");
    expect(decodeURIComponent(link.url.replaceAll("+", " "))).toContain("New Order Blue Monday");
  });

  // The page puts the id into a selector, so it swaps no link in for an id its check refuses.
  it("has an id the share page's script accepts", () => {
    expect(id).toMatch(APP_ID_PATTERN);
  });

  it("keeps a real link on each of its link hosts", () => {
    for (const link of exampleLinks(app)) {
      expect(onAppHost(link), link.url).toBe(true);
      expect(asLink(id, { providerId: "1", url: link.url, title: "", artist: "", album: null, durationMs: null, artworkUrl: null, isrc: null }, "isrc")?.url).toBe(link.url);
    }
  });
});

describe("the catalog", () => {
  // A finder's or MusicBrainz's links are kept only when they are on the App's own host, so an App
  // without one, or with no entry at all, would lose every link found for it, without a word.
  it("gives every App a finder or MusicBrainz finds links for at least one real-link host", () => {
    const apps = new Set([...coveredApps(FINDERS), ...MUSICBRAINZ_LINK_APPS]);
    const withoutHosts = [...apps].filter((app) => (CATALOG.find((entry) => entry.id === app)?.linkHosts ?? []).length === 0);
    expect(withoutHosts).toEqual([]);
  });
});

describe("the share page script's App id check", () => {
  it.each(["spotify", "qq-music", "music163"])("accepts %s", (id) => {
    expect(id).toMatch(APP_ID_PATTERN);
  });

  it.each(['apple"]', "apple music", "Apple", "", "a.b"])("refuses %j", (id) => {
    expect(id).not.toMatch(APP_ID_PATTERN);
  });
});

describe("a host suffix rule, as Bandcamp's link hosts have it", () => {
  const bandcamp = (url: string) => onAppHost({ provider: "bandcamp", url });

  it.each(["https://artist.bandcamp.com/track/a-song", "https://some.artist.bandcamp.com/"])("accepts %s", (url) => {
    expect(bandcamp(url)).toBe(true);
  });

  it.each([
    "https://bandcamp.com.evil.example/track/a-song",
    "https://notbandcamp.com/track/a-song",
    "https://bandcamp.com/track/a-song",
    "https://artist.bandcamp.com@evil.example/track/a-song",
    "http://artist.bandcamp.com/track/a-song",
  ])("refuses %s", (url) => {
    expect(bandcamp(url)).toBe(false);
  });

  it("sits beside a fixed host in one list", () => {
    const hosts = ["bandcamp.com", "*.bandcamp.com"];
    expect(httpsOn("https://bandcamp.com/discover", hosts)).toBe(true);
    expect(httpsOn("https://artist.bandcamp.com/track/a-song", hosts)).toBe(true);
  });
});

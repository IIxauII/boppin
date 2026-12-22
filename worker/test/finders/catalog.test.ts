import { describe, expect, it } from "vitest";
import { CATALOG, onMusicAppHost, type MusicAppId } from "@boppin/catalog";
import linkHostCases from "@boppin/catalog/cases/link-hosts.json";
import { asLink, searchLink } from "../../src/music-apps/music-app-links";
import { MUSICBRAINZ_LINK_MUSIC_APPS } from "../../src/music-apps/musicbrainz";
import { coveredMusicApps, FINDERS } from "../../src/finders/real-links";
import { forWorker, oneOf } from "../helpers";
import { exampleLinks } from "./example-links";

describe.each(CATALOG.map((musicApp) => [musicApp.id, musicApp] as const))("the catalog's %s", (id, musicApp) => {
  it("has a search link that carries the song", () => {
    const link = searchLink(id, { title: "Blue Monday", artist: "New Order" });
    expect(link.match).toBe("search");
    expect(new URL(link.url).protocol).toBe("https:");
    expect(decodeURIComponent(link.url.replaceAll("+", " "))).toContain("New Order Blue Monday");
  });

  it("keeps a real link on each of its link hosts", () => {
    for (const link of exampleLinks(musicApp)) {
      expect(onMusicAppHost(link), link.url).toBe(true);
      expect(
        asLink(
          id,
          {
            trackId: "1",
            url: link.url,
            title: "",
            artist: "",
            album: null,
            durationMs: null,
            artworkUrl: null,
            isrc: null,
          },
          "isrc",
        )?.url,
      ).toBe(link.url);
    }
  });
});

const linkHosts = (musicApp: MusicAppId) => CATALOG.find((entry) => entry.id === musicApp)?.linkHosts ?? [];

describe("the catalog", () => {
  // A found link that isn't on the music app's own host is dropped without a word.
  it("gives every music app a finder or MusicBrainz finds links for at least one real-link host", () => {
    const musicApps = new Set([...coveredMusicApps(FINDERS), ...MUSICBRAINZ_LINK_MUSIC_APPS]);
    const withoutHosts = [...musicApps].filter((musicApp) => linkHosts(musicApp).length === 0);
    expect(withoutHosts).toEqual([]);
  });
});

describe("a music app's link hosts (libs/catalog/cases/link-hosts.json)", () => {
  const ids = CATALOG.map(({ id }) => id);

  it.each(forWorker(linkHostCases.cases))("$link on $musicApp's: $onItsHosts", ({ link, musicApp, onItsHosts }) => {
    expect(onMusicAppHost({ musicApp: oneOf(ids, musicApp), url: link })).toBe(onItsHosts);
  });
});

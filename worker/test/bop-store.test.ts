import { beforeEach, describe, expect, it } from "vitest";
import type { PasteLook } from "../src/bop-store";
import { CATALOG, type MusicAppId } from "@boppin/catalog";
import { searchLink } from "../src/music-apps/music-app-links";
import { coveredMusicApps, FINDERS, type Finder, type FoundDetails } from "../src/real-links";
import { switchedOn } from "../src/secrets";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import { failWrites, resetBops, storedMatches, storedSize, storeRows, testBopStore, testStart } from "./bops";
import { linesDrained } from "./lines";
import { musicBrainzCalls, musicBrainzHeld } from "./musicbrainz";

/** What today's finders cover: none of them names a secret. */
const COVERED_MUSIC_APPS = coveredMusicApps(FINDERS);

let T0 = testStart();
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: "Whenever You Need Somebody",
  durationMs: 213_573,
  artworkUrl: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673",
  isrc: "GBARL0600786",
};

const SPOTIFY: MusicAppLink = {
  musicApp: "spotify",
  trackId: "4uLU6hMCjMI75M1A2tKUQC",
  url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  match: "source",
};
const DEEZER: MusicAppLink = {
  musicApp: "deezer",
  trackId: "14408104",
  url: "https://www.deezer.com/track/14408104",
  match: "isrc",
};
const APPLE: MusicAppLink = {
  musicApp: "apple",
  trackId: "1559885421",
  url: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
  match: "fuzzy",
};

function deezerDetails(overrides: FoundDetails = {}): FoundDetails {
  const { isrc, artist, album, durationMs } = RICK;
  return {
    isrc,
    artist,
    album,
    durationMs,
    artworkUrl: "https://e-cdns-images.dzcdn.net/images/cover/abc/500x500.jpg",
    ...overrides,
  };
}

function look(overrides: Partial<PasteLook> = {}): PasteLook {
  return {
    source: { meta: RICK, link: SPOTIFY },
    links: [DEEZER, APPLE],
    details: deezerDetails(),
    failed: false,
    pastedLinks: [SPOTIFY.url],
    ...overrides,
  };
}

const NOTHING = { links: [], details: {} };

/** A real link for every music app but Spotify, the pasted one: nothing left for any look to find. */
const EVERY_OTHER_MUSIC_APP: MusicAppLink[] = [
  DEEZER,
  APPLE,
  { musicApp: "youtube", trackId: "dQw4w9WgXcQ", url: "https://music.youtube.com/watch?v=dQw4w9WgXcQ", match: "isrc" },
  { musicApp: "tidal", trackId: "490851477", url: "https://tidal.com/track/490851477", match: "isrc" },
  { musicApp: "amazon", trackId: "B0FAKE0001", url: "https://music.amazon.com/tracks/B0FAKE0001", match: "isrc" },
  { musicApp: "soundcloud", trackId: "rick/never", url: "https://soundcloud.com/rick/never", match: "isrc" },
  { musicApp: "qobuz", trackId: "200804904", url: "https://open.qobuz.com/track/200804904", match: "isrc" },
  { musicApp: "audiomack", trackId: "rick/never", url: "https://audiomack.com/rick/song/never", match: "isrc" },
  { musicApp: "bandcamp", trackId: "rick/never", url: "https://rick.bandcamp.com/track/never", match: "isrc" },
  {
    musicApp: "qqmusic",
    trackId: "000th8ka2NdnID",
    url: "https://y.qq.com/n/ryqq_v2/songDetail/000th8ka2NdnID",
    match: "fuzzy",
  },
];

function matches(bop: { links: MusicAppLink[] }): Record<string, string> {
  return Object.fromEntries(bop.links.map((link) => [link.musicApp, link.match]));
}

beforeEach(async () => {
  await resetBops();
  T0 = testStart();
});

describe("recording a new paste", () => {
  it("creates a bop with the real links found and a search link for every other music app", async () => {
    const store = testBopStore(() => T0);
    const { bop, joined } = await store.recordPaste(look({ links: [DEEZER] }));
    expect(joined).toBe(false);
    expect(bop.recording.id).toMatch(/^[0-9A-Za-z]{8}$/);
    expect(matches(bop)).toEqual({
      spotify: "source",
      apple: "search",
      deezer: "isrc",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
    expect(bop.links.find((link) => link.musicApp === "youtube")?.url).toBe(
      "https://music.youtube.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    );

    expect(await store.find({ id: bop.recording.id })).toEqual(bop);
  });

  it("stores only the real links: the search links are built when the bop is read", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    expect(await storedMatches(bop.recording.id)).toEqual({ spotify: "source", deezer: "isrc" });
  });

  it("never lets a found link replace the pasted one", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(
      look({ links: [{ ...SPOTIFY, trackId: "x", url: "https://open.spotify.com/track/x", match: "isrc" }] }),
    );
    expect(bop.links.find((link) => link.musicApp === "spotify")).toEqual(SPOTIFY);
  });
});

const stored = () => ({ id: "Ab3dE9xZ", ...RICK, createdAt: T0, checkedAt: T0 });

describe("reading a bop", () => {
  it("shows a search link, built from the bop's details, for every Catalog music app its rows lack, in Catalog order", async () => {
    // A bop stored before Deezer and YouTube Music and the rest were in the Catalog.
    await storeRows(stored(), [APPLE, SPOTIFY]);
    const bop = await testBopStore().find({ id: stored().id });
    expect(bop?.links.map((link) => link.musicApp)).toEqual(CATALOG.map((musicApp) => musicApp.id));
    expect(matches(bop!)).toEqual({
      spotify: "source",
      apple: "fuzzy",
      deezer: "search",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
    expect(bop?.links.find((link) => link.musicApp === "deezer")).toEqual({
      musicApp: "deezer",
      trackId: null,
      url: "https://www.deezer.com/search/Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
      match: "search",
    });
  });

  it("shows a bop whose rows cover the whole Catalog just as its rows hold it, when the search rows match its details", async () => {
    // The rows an older boppin wrote for a paste that found Deezer and Apple: a search row for every other music app.
    const rows = CATALOG.map(
      (musicApp) =>
        [SPOTIFY, DEEZER, APPLE].find((link) => link.musicApp === musicApp.id) ?? searchLink(musicApp.id, RICK),
    );
    const backwards = [...rows];
    backwards.reverse();
    await storeRows(stored(), backwards);
    expect(await testBopStore().find({ id: stored().id })).toEqual({ recording: stored(), links: rows });
  });

  it("ignores a search row an older boppin stored, showing a search link built from the bop's details now", async () => {
    // Stored when only the title was known.
    const legacy: MusicAppLink = {
      musicApp: "tidal",
      trackId: null,
      url: "https://tidal.com/search?q=Never%20Gonna%20Give%20You%20Up",
      match: "search",
    };
    await storeRows(stored(), [SPOTIFY, legacy]);
    const bop = await testBopStore().find({ id: stored().id });
    expect(bop?.links.find((link) => link.musicApp === "tidal")).toEqual({
      ...legacy,
      url: "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    });
  });
});

describe("finding a bop", () => {
  it("finds a bop by its ID, by a pasted link, by a music app's track and by its ISRC", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look());
    expect(await store.find({ id: bop.recording.id })).toEqual(bop);
    expect(await store.find({ pastedLink: SPOTIFY.url })).toEqual(bop);
    expect(await store.find({ track: { musicApp: "apple", trackId: "1559885421" } })).toEqual(bop);
    expect(await store.find({ isrcs: ["GBARL0600786"] })).toEqual(bop);
  });

  it("finds nothing for an unknown ID, pasted link, track or ISRC", async () => {
    const store = testBopStore();
    await store.recordPaste(look());
    expect(await store.find({ id: "AAAAAAAA" })).toBeNull();
    expect(await store.find({ pastedLink: "https://open.spotify.com/track/other" })).toBeNull();
    expect(await store.find({ track: { musicApp: "spotify", trackId: "other" } })).toBeNull();
    expect(await store.find({ isrcs: ["USXXX2600001"] })).toBeNull();
  });

  it("remembers the given pasted links for the bop it finds, and none when it finds nothing", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look());
    const short = "https://spotify.link/abc";
    expect(await store.find({ track: { musicApp: "spotify", trackId: "4uLU6hMCjMI75M1A2tKUQC" } }, [short])).toEqual(
      bop,
    );
    expect(await store.find({ pastedLink: short })).toEqual(bop);

    const unknown = "https://spotify.link/unknown";
    expect(await store.find({ isrcs: ["USXXX2600001"] }, [unknown])).toBeNull();
    expect(await store.find({ pastedLink: unknown })).toBeNull();
  });
});

describe("building a bop from a look", () => {
  it("takes the source's details, with the details found filling the gaps", async () => {
    const store = testBopStore();
    const titleOnly: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: null,
    };
    const found = deezerDetails({ album: "Deezer's album" });
    const { bop } = await store.recordPaste(look({ source: { meta: titleOnly, link: SPOTIFY }, details: found }));
    expect(bop.recording).toMatchObject({
      title: "Never Gonna Give You Up",
      artist: "Rick Astley",
      album: "Deezer's album",
      durationMs: 213_573,
      artworkUrl: "https://e-cdns-images.dzcdn.net/images/cover/abc/500x500.jpg",
      isrc: "GBARL0600786",
    });

    // Details the source has win over the ones found.
    const other: MusicAppLink = { ...SPOTIFY, trackId: "x", url: "https://open.spotify.com/track/x" };
    const { bop: full } = await store.recordPaste(
      look({ source: { meta: { ...RICK, isrc: "GBARL0600787" }, link: other }, details: found, pastedLinks: [] }),
    );
    expect(full.recording).toMatchObject({ ...RICK, isrc: "GBARL0600787" });
  });

  it("drops artwork from a host outside the music apps' image hosts, falling back to the artwork found", async () => {
    const store = testBopStore();
    const evil = { ...RICK, artworkUrl: "https://evil.example/cover.jpg" };
    const { bop } = await store.recordPaste(look({ source: { meta: evil, link: SPOTIFY } }));
    expect(bop.recording.artworkUrl).toBe("https://e-cdns-images.dzcdn.net/images/cover/abc/500x500.jpg");

    const other: MusicAppLink = { ...SPOTIFY, trackId: "y", url: "https://open.spotify.com/track/y" };
    const plainHttp = deezerDetails({ isrc: null, artworkUrl: "http://e-cdns-images.dzcdn.net/x.jpg" });
    const { bop: none } = await store.recordPaste(
      look({ source: { meta: { ...evil, isrc: null }, link: other }, details: plainHttp, pastedLinks: [] }),
    );
    expect(none.recording.artworkUrl).toBeNull();
  });

  it("takes artwork from any subdomain of a music app's image domain, but not from the bare domain", async () => {
    const store = testBopStore();
    const mosaic = { ...RICK, isrc: null, artworkUrl: "https://mosaic.scdn.co/640/abc" };
    const { bop } = await store.recordPaste(look({ source: { meta: mosaic, link: SPOTIFY }, details: {} }));
    expect(bop.recording.artworkUrl).toBe("https://mosaic.scdn.co/640/abc");

    const other: MusicAppLink = { ...SPOTIFY, trackId: "z", url: "https://open.spotify.com/track/z" };
    const bare = { ...RICK, isrc: null, artworkUrl: "https://scdn.co/image/abc" };
    const { bop: none } = await store.recordPaste(
      look({ source: { meta: bare, link: other }, details: {}, pastedLinks: [] }),
    );
    expect(none.recording.artworkUrl).toBeNull();
  });
});

describe("joining a bop", () => {
  it("joins the bop that already holds the ISRC, merging only real links, and remembers the pasted links", async () => {
    const store = testBopStore();
    const fromDeezer = await store.recordPaste(
      look({ source: { meta: RICK, link: { ...DEEZER, match: "source" } }, ...NOTHING, pastedLinks: [DEEZER.url] }),
    );
    expect(matches(fromDeezer.bop)).toMatchObject({ deezer: "source", spotify: "search", apple: "search" });

    const fromSpotify = await store.recordPaste(
      look({ source: { meta: { ...RICK, artist: "Someone Else" }, link: SPOTIFY } }),
    );
    expect(fromSpotify.joined).toBe(true);
    expect(fromSpotify.bop.recording).toEqual(fromDeezer.bop.recording);
    expect(matches(fromSpotify.bop)).toEqual({
      spotify: "source",
      apple: "fuzzy",
      deezer: "source",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
    expect(fromSpotify.bop.links.find((link) => link.musicApp === "youtube")).toEqual(
      fromDeezer.bop.links.find((link) => link.musicApp === "youtube"),
    );
    expect(await store.find({ pastedLink: SPOTIFY.url })).toEqual(fromSpotify.bop);
    expect(await storedMatches(fromSpotify.bop.recording.id)).toEqual({
      spotify: "source",
      apple: "fuzzy",
      deezer: "source",
    });
  });
});

describe("two pastes of one song at once", () => {
  it("give one bop with both music apps' links, for each of 10 songs pasted from Spotify and Deezer at the same moment", async () => {
    const store = testBopStore();
    const songs = Array.from({ length: 10 }, (_, n) => {
      const isrc = `QZPRB26${String(n).padStart(5, "0")}`;
      const meta = { ...RICK, title: `Song ${n}`, isrc };
      const spotify: MusicAppLink = { ...SPOTIFY, trackId: `sp${n}`, url: `https://open.spotify.com/track/sp${n}` };
      const deezer: MusicAppLink = {
        ...DEEZER,
        trackId: `dz${n}`,
        url: `https://www.deezer.com/track/dz${n}`,
        match: "source",
      };
      return { meta, spotify, deezer };
    });
    const pairs = await Promise.all(
      songs.map(({ meta, spotify, deezer }) =>
        Promise.all([
          store.recordPaste(look({ source: { meta, link: spotify }, ...NOTHING, pastedLinks: [spotify.url] })),
          store.recordPaste(look({ source: { meta, link: deezer }, ...NOTHING, pastedLinks: [deezer.url] })),
        ]),
      ),
    );
    for (const [[fromSpotify, fromDeezer], song] of pairs.map((pair, n) => [pair, songs[n]!] as const)) {
      expect(fromSpotify.bop.recording.id).toBe(fromDeezer.bop.recording.id);
      expect(fromSpotify.joined).toBe(!fromDeezer.joined);
      const bop = await store.find({ isrcs: [song.meta.isrc] });
      expect(matches(bop!)).toMatchObject({ spotify: "source", deezer: "source" });
    }
  });
});

describe("a paste with several ISRCs", () => {
  const GOTYE_AU = "AUZS21100040";
  const GOTYE_GB = "GBUM71111004";
  const spotifyTrack = (id: string): MusicAppLink => ({
    ...SPOTIFY,
    trackId: id,
    url: `https://open.spotify.com/track/${id}`,
  });
  const pasted = (isrcs: string[], track = "sp1") =>
    look({ source: { meta: { ...RICK, isrc: null }, link: spotifyTrack(track) }, ...NOTHING, isrcs, pastedLinks: [] });

  it("indexes each of them for the new bop, which shows the first", async () => {
    const store = testBopStore();
    const { bop, joined } = await store.recordPaste(pasted([GOTYE_GB, GOTYE_AU]));
    expect(joined).toBe(false);
    expect(bop.recording.isrc).toBe(GOTYE_GB);
    expect(await store.find({ isrcs: [GOTYE_AU] })).toEqual(bop);
    expect(await store.find({ isrcs: [GOTYE_GB] })).toEqual(bop);
  });

  it("finds the bop of the first ISRC that leads to one", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(pasted([GOTYE_AU]));
    expect(await store.find({ isrcs: ["USXXX2600001", GOTYE_AU] })).toEqual(bop);
  });

  it("joins the bop that already holds one of them, and indexes the others for it", async () => {
    const store = testBopStore();
    const first = await store.recordPaste(pasted([GOTYE_AU], "sp1"));
    const second = await store.recordPaste(pasted([GOTYE_GB, GOTYE_AU], "sp2"));
    expect(second.joined).toBe(true);
    expect(second.bop.recording).toEqual(first.bop.recording);
    expect((await store.find({ isrcs: [GOTYE_GB] }))?.recording.id).toBe(first.bop.recording.id);
  });

  it("joins the first in source order when they lead to two bops, and moves neither ISRC", async () => {
    const store = testBopStore();
    const au = await store.recordPaste(pasted([GOTYE_AU], "sp1"));
    const gb = await store.recordPaste(pasted([GOTYE_GB], "sp2"));
    const both = await store.recordPaste(pasted([GOTYE_GB, GOTYE_AU, "USXXX2600001"], "sp3"));
    expect(both.bop.recording.id).toBe(gb.bop.recording.id);
    expect((await store.find({ isrcs: [GOTYE_AU] }))?.recording.id).toBe(au.bop.recording.id);
    expect((await store.find({ isrcs: ["USXXX2600001"] }))?.recording.id).toBe(gb.bop.recording.id);
  });

  it("gives one bop for two pastes of one song claiming different ISRCs at the same moment, for each of 10 songs", async () => {
    const store = testBopStore();
    const songs = Array.from(
      { length: 10 },
      (_, n) => [`QZPRB26${String(n).padStart(5, "0")}`, `QZPRC26${String(n).padStart(5, "0")}`] as const,
    );
    const pairs = await Promise.all(
      songs.map(([one, other], n) =>
        Promise.all([
          store.recordPaste(pasted([one, other], `a${n}`)),
          store.recordPaste(pasted([other, one], `b${n}`)),
          store.recordPaste(pasted([other], `c${n}`)),
        ]),
      ),
    );
    for (const [first, second, third] of pairs) {
      expect(second.bop.recording.id).toBe(first.bop.recording.id);
      expect(third.bop.recording.id).toBe(first.bop.recording.id);
      expect([first.joined, second.joined, third.joined].filter((joined) => !joined)).toHaveLength(1);
    }
  });
});

describe("a bop's object", () => {
  it("stores a bop with real details and a link for every music app in under 24 KB", async () => {
    const store = testBopStore();
    const links = CATALOG.map((musicApp): MusicAppLink => ({
      musicApp: musicApp.id,
      trackId: `${musicApp.id}-1559885421`,
      url: `https://${musicApp.id}.example/track/${musicApp.id}-1559885421?si=0123456789abcdef`,
      match: musicApp.id === "spotify" ? "source" : "isrc",
    }));
    expect(links).toHaveLength(11);
    const { bop } = await store.recordPaste(look({ source: { meta: RICK, link: links[0]! }, links: links.slice(1) }));
    expect(await storedMatches(bop.recording.id)).toEqual(
      Object.fromEntries(links.map((link) => [link.musicApp, link.match])),
    );
    const size = await storedSize(bop.recording.id);
    expect(size).toBeLessThan(24 * 1024);
  });
});

describe("what a re-check asks for", () => {
  it("asks about the music apps that still have a search link, with the bop's details", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    expect(store.recheckAsk(bop, null)).toEqual({
      musicApps: ["apple", "youtube", "tidal", "amazon", "soundcloud", "qobuz", "audiomack", "qqmusic", "bandcamp"],
      details: RICK,
    });
  });

  it("asks with the source's details when they were read again, keeping the bop's ISRC", async () => {
    const store = testBopStore();
    const titleOnly: TrackMeta = {
      title: "Never Gonna Give You Up",
      artist: "",
      album: null,
      durationMs: null,
      artworkUrl: null,
      isrc: "GBARL0600786",
    };
    const { bop } = await store.recordPaste(look({ source: { meta: titleOnly, link: SPOTIFY }, ...NOTHING }));
    const readAgain = { ...RICK, title: "Never Gonna Give You Up (Remastered)", isrc: "USXXX2600001" };
    expect(store.recheckAsk(bop, readAgain).details).toEqual({ ...readAgain, isrc: "GBARL0600786" });
  });
});

describe("recording a re-check", () => {
  it("stores only the real links it found", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    const after = await store.recordLook({
      bop,
      source: { ...RICK, album: "Read again" },
      links: [APPLE],
      details: {},
      failed: false,
    });
    expect(await storedMatches(bop.recording.id)).toEqual({ spotify: "source", deezer: "isrc", apple: "fuzzy" });
    expect(matches(after!)).toEqual({
      spotify: "source",
      apple: "fuzzy",
      deezer: "isrc",
      youtube: "search",
      tidal: "search",
      amazon: "search",
      soundcloud: "search",
      qobuz: "search",
      audiomack: "search",
      bandcamp: "search",
      qqmusic: "search",
    });
  });

  it("replaces a search row an older boppin stored with a real link found now", async () => {
    const legacy: MusicAppLink = {
      musicApp: "apple",
      trackId: null,
      url: "https://music.apple.com/de/search?term=Never",
      match: "search",
    };
    await storeRows(stored(), [SPOTIFY, legacy]);
    const store = testBopStore(() => T0 + DAY);
    const bop = await store.find({ id: stored().id });
    const after = await store.recordLook({ bop: bop!, source: null, links: [APPLE], details: {}, failed: false });
    expect(after?.links.find((link) => link.musicApp === "apple")).toEqual(APPLE);
    expect(await storedMatches(stored().id)).toEqual({ spotify: "source", apple: "fuzzy" });
  });

  it("never replaces a real link", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look());
    const otherDeezer: MusicAppLink = {
      musicApp: "deezer",
      trackId: "999",
      url: "https://www.deezer.com/track/999",
      match: "fuzzy",
    };
    const otherApple: MusicAppLink = { ...APPLE, trackId: "1", url: "https://music.apple.com/de/song/1" };
    const after = await store.recordLook({
      bop,
      source: null,
      links: [otherDeezer, otherApple],
      details: deezerDetails(),
      failed: false,
    });
    expect(after?.links).toEqual(bop.links);
  });

  it("replaces a search link with a real link found now", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    const after = await store.recordLook({ bop, source: null, links: [APPLE], details: {}, failed: false });
    expect(after?.links.find((link) => link.musicApp === "apple")).toEqual(APPLE);
  });

  it("replaces a search link with a newer one once the artist is known", async () => {
    const store = testBopStore();
    const titleOnly: TrackMeta = { ...RICK, artist: "", isrc: null };
    const { bop } = await store.recordPaste(
      look({ source: { meta: titleOnly, link: SPOTIFY }, ...NOTHING, failed: true }),
    );
    expect(bop.links.find((link) => link.musicApp === "tidal")?.url).toBe(
      "https://tidal.com/search?q=Never%20Gonna%20Give%20You%20Up",
    );

    const after = await store.recordLook({ bop, source: RICK, ...NOTHING, failed: false });
    expect(after?.recording.artist).toBe("Rick Astley");
    expect(after?.links.find((link) => link.musicApp === "tidal")?.url).toBe(
      "https://tidal.com/search?q=Rick%20Astley%20Never%20Gonna%20Give%20You%20Up",
    );
    expect(matches(after!)).toMatchObject({ spotify: "source", deezer: "search", apple: "search" });
  });

  it("fills in the ISRC only when no other bop holds it, and never changes one already there", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const noIsrc = (trackId: string): PasteLook =>
      look({
        source: {
          meta: { ...RICK, isrc: null },
          link: { ...SPOTIFY, trackId, url: `https://open.spotify.com/track/${trackId}` },
        },
        ...NOTHING,
        pastedLinks: [],
      });
    await store.recordPaste(look({ pastedLinks: [] }));
    const { bop: taken } = await store.recordPaste(noIsrc("a"));
    const { bop: free } = await store.recordPaste(noIsrc("b"));
    const onDeezer = (isrc: string) => ({ links: [DEEZER], details: deezerDetails({ isrc, album: "Found now" }) });
    clock = T0 + DAY;

    // Another bop holds GBARL0600786: the ISRC stays empty, but the rest of the re-check is written.
    const afterTaken = await store.recordLook({ bop: taken, source: null, ...onDeezer("GBARL0600786"), failed: false });
    expect(afterTaken?.recording).toMatchObject({ isrc: null, checkedAt: T0 + DAY });
    expect(afterTaken?.links.find((link) => link.musicApp === "deezer")).toEqual(DEEZER);

    const afterFree = await store.recordLook({ bop: free, source: null, ...onDeezer("USXXX2600001"), failed: false });
    expect(afterFree?.recording.isrc).toBe("USXXX2600001");
    const again = await store.recordLook({
      bop: afterFree!,
      source: { ...RICK, isrc: "USXXX2600002" },
      ...onDeezer("USXXX2600003"),
      failed: false,
    });
    expect(again?.recording.isrc).toBe("USXXX2600001");
  });

  it("changes nothing when the link write fails: the details and checked_at stay as they were", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    clock = T0 + DAY;

    const restore = await failWrites({ bop: bop.recording.id, table: "link" }, "INSERT");
    try {
      const recheck = store.recordLook({
        bop,
        source: { ...RICK, album: "Read again" },
        links: [APPLE],
        details: {},
        failed: false,
      });
      await expect(recheck).rejects.toThrow("the store is down");
    } finally {
      await restore();
    }
    expect(await store.find({ id: bop.recording.id })).toEqual(bop);
  });

  it("fails on any other D1 error while filling the ISRC, so the next re-check can still fill it", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(
      look({ source: { meta: { ...RICK, isrc: null }, link: SPOTIFY }, ...NOTHING }),
    );
    clock = T0 + DAY;
    const found = { links: [DEEZER], details: deezerDetails({ isrc: "USXXX2600001" }), failed: false };

    const restore = await failWrites({ index: "bop_by_isrc" }, "INSERT");
    try {
      await expect(store.recordLook({ bop, source: null, ...found })).rejects.toThrow("the store is down");
    } finally {
      await restore();
    }
    expect(await store.find({ id: bop.recording.id })).toEqual(bop);

    const after = await store.recordLook({ bop, source: null, ...found });
    expect(after?.recording).toMatchObject({ isrc: "USXXX2600001", checkedAt: T0 + DAY });
  });
});

describe("an ISRC claimed but not stored", () => {
  it("is filled in by the next paste that joins the bop with it, after a re-check claimed it and failed to store it", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(
      look({ source: { meta: { ...RICK, isrc: null }, link: SPOTIFY }, ...NOTHING }),
    );
    clock = T0 + DAY;

    const restore = await failWrites({ bop: bop.recording.id, table: "bop" }, "UPDATE");
    try {
      await expect(
        store.recordLook({ bop, source: null, links: [DEEZER], details: deezerDetails(), failed: false }),
      ).rejects.toThrow("the store is down");
    } finally {
      await restore();
    }
    expect((await store.find({ id: bop.recording.id }))?.recording.isrc).toBeNull();

    const fromDeezer = await store.recordPaste(
      look({ source: { meta: RICK, link: { ...DEEZER, match: "source" } }, ...NOTHING, pastedLinks: [DEEZER.url] }),
    );
    expect(fromDeezer).toMatchObject({
      joined: true,
      bop: { recording: { id: bop.recording.id, isrc: "GBARL0600786" } },
    });
    expect((await store.find({ isrcs: ["GBARL0600786"] }))?.recording.isrc).toBe("GBARL0600786");
  });
});

describe("a track or pasted-link row that can't be written", () => {
  function loggedStore(now: () => number = () => T0) {
    const logged: Record<string, unknown>[] = [];
    return { store: testBopStore(now, (entry) => void logged.push(entry)), logged };
  }

  it("still gives the paste its bop, found by its ISRC, and logs the failed write", async () => {
    const { store, logged } = loggedStore();
    const restore = await failWrites({ index: "bop_by_track" }, "INSERT");
    let recorded;
    try {
      recorded = await store.recordPaste(look({ links: [DEEZER] }));
    } finally {
      await restore();
    }
    expect(recorded.joined).toBe(false);
    expect(await store.find({ isrcs: [RICK.isrc!] })).toEqual(recorded.bop);
    expect(logged).toEqual([
      {
        event: "index_write_failed",
        id: recorded.bop.recording.id,
        error: expect.stringContaining("the store is down"),
      },
    ]);
  });

  it("still gives a find its bop, and logs the failed write", async () => {
    const { store, logged } = loggedStore();
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    const restore = await failWrites({ index: "bop_by_pasted_link" }, "INSERT");
    let found;
    try {
      found = await store.find({ track: { musicApp: "deezer", trackId: DEEZER.trackId! } }, [DEEZER.url]);
    } finally {
      await restore();
    }
    expect(found).toEqual(bop);
    expect(await store.find({ isrcs: [RICK.isrc!] })).toEqual(bop);
    expect(logged).toEqual([
      { event: "index_write_failed", id: bop.recording.id, error: expect.stringContaining("the store is down") },
    ]);
  });

  it("still stores and gives a re-check's new links, and logs the failed write", async () => {
    let clock = T0;
    const { store, logged } = loggedStore(() => clock);
    const { bop } = await store.recordPaste(look({ links: [] }));
    clock = T0 + DAY;
    const restore = await failWrites({ index: "bop_by_track" }, "INSERT");
    let after;
    try {
      after = await store.recordLook({ bop, source: null, links: [DEEZER], details: deezerDetails(), failed: false });
    } finally {
      await restore();
    }
    expect(after?.links.find((link) => link.musicApp === "deezer")).toEqual(DEEZER);
    expect(after?.recording.checkedAt).toBe(T0 + DAY);
    expect(await store.find({ isrcs: [RICK.isrc!] })).toEqual(after);
    expect(logged).toEqual([
      { event: "index_write_failed", id: bop.recording.id, error: expect.stringContaining("the store is down") },
    ]);
  });
});

describe("re-check timing", () => {
  it("is not due before a day has passed since a clean look", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    clock = T0 + DAY - 1;
    expect(store.isDue(bop)).toBe(false);
    clock = T0 + DAY;
    expect(store.isDue(bop)).toBe(true);
  });

  it("is due ten minutes after a failed look, from a paste or a re-check", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ ...NOTHING, failed: true }));
    clock = T0 + 10 * MINUTE - 1;
    expect(store.isDue(bop)).toBe(false);
    clock = T0 + 10 * MINUTE;
    expect(store.isDue(bop)).toBe(true);

    const after = await store.recordLook({ bop, source: null, ...NOTHING, failed: true });
    expect(store.isDue(after!)).toBe(false);
    clock += 10 * MINUTE;
    expect(store.isDue(after!)).toBe(true);
  });

  it("is due for a Catalog music app some finder covers that the bop's rows lack, and asks about it", async () => {
    // A bop stored before Deezer was in the Catalog.
    await storeRows(stored(), [SPOTIFY, APPLE]);
    let clock = T0;
    const store = testBopStore(() => clock);
    const bop = await store.find({ id: stored().id });
    expect(COVERED_MUSIC_APPS.has("deezer")).toBe(true);
    expect(store.isDue(bop!)).toBe(false);
    clock = T0 + DAY;
    expect(store.isDue(bop!)).toBe(true);
    expect(store.recheckAsk(bop!, null).musicApps).toEqual([
      "deezer",
      "youtube",
      "tidal",
      "amazon",
      "soundcloud",
      "qobuz",
      "audiomack",
      "qqmusic",
      "bandcamp",
    ]);
  });

  it("is due for Qobuz and Audiomack on a bop stored with a real link for each of the seven music apps before them", async () => {
    const before = EVERY_OTHER_MUSIC_APP.filter((link) => link.musicApp !== "qobuz" && link.musicApp !== "audiomack");
    await storeRows(stored(), [SPOTIFY, ...before]);
    let clock = T0;
    const store = testBopStore(() => clock);
    const bop = await store.find({ id: stored().id });
    expect(store.isDue(bop!)).toBe(false);
    clock = T0 + DAY;
    expect(store.isDue(bop!)).toBe(true);
    expect(store.recheckAsk(bop!, null).musicApps).toEqual(["qobuz", "audiomack"]);
  });

  it("is due for a covered music app a bop has no link for at all, not even a search link", () => {
    const store = testBopStore(() => T0 + DAY);
    const realLinks = (musicApps: readonly MusicAppId[]): MusicAppLink[] =>
      musicApps.map((musicApp) => ({
        musicApp,
        trackId: "1",
        url: `https://example.test/${musicApp}`,
        match: "fuzzy",
      }));
    const [missing, ...others] = [...COVERED_MUSIC_APPS];
    const allCovered = { recording: stored(), links: realLinks([...COVERED_MUSIC_APPS]) };
    const oneMissing = { recording: stored(), links: realLinks(others) };
    expect(store.isDue(allCovered)).toBe(false);
    expect(store.isDue(oneMissing)).toBe(true);
    expect(store.recheckAsk(oneMissing, null).musicApps).toContain(missing);
  });

  it("is due when a music app a finder or MusicBrainz covers has no real link, and not for Amazon Music or SoundCloud alone", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ failed: true }));
    clock = T0 + 365 * DAY;
    const searchOn = (musicApps: Iterable<string>) => {
      const search = new Set(musicApps);
      return {
        ...bop,
        links: bop.links.map((link) => ({
          ...link,
          match: search.has(link.musicApp) ? ("search" as const) : ("fuzzy" as const),
        })),
      };
    };

    expect(CATALOG.map((musicApp) => musicApp.id).filter((id) => !COVERED_MUSIC_APPS.has(id))).toEqual([
      "amazon",
      "soundcloud",
    ]);
    expect(store.isDue(searchOn(["amazon", "soundcloud"]))).toBe(false);
    for (const musicApp of COVERED_MUSIC_APPS) {
      expect(store.isDue(searchOn([musicApp]))).toBe(true);
    }
  });
});

describe("a look", () => {
  it("starts with a paste that leaves a music app some finder covers without a real link, and shows as running", async () => {
    const store = testBopStore(() => T0);
    const { bop, startedLook } = await store.recordPaste(look({ links: [DEEZER] }));
    expect(startedLook).toBe(true);
    expect(await store.open(bop.recording.id)).toEqual({ bop, looking: true });
    expect(await store.startLook(bop.recording.id)).toBe(false);
  });

  it("doesn't start with a paste that has a real link for every music app", async () => {
    const store = testBopStore(() => T0);
    const { bop, startedLook } = await store.recordPaste(look({ links: EVERY_OTHER_MUSIC_APP }));
    expect(startedLook).toBe(false);
    expect(await store.open(bop.recording.id)).toEqual({ bop, looking: false });
  });

  it("doesn't start with a paste that joins a bop looked at less than a day ago, even with a covered music app left on a search link", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const first = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop: first.bop, source: null, ...NOTHING, failed: false });
    await linesDrained();

    clock = T0 + DAY - 1;
    const joined = await store.recordPaste(
      look({ source: { meta: RICK, link: { ...DEEZER, match: "source" } }, ...NOTHING, pastedLinks: [DEEZER.url] }),
    );
    expect(joined).toMatchObject({ joined: true, startedLook: false });
    expect(matches(joined.bop).apple).toBe("search");
    expect(await store.open(first.bop.recording.id)).toMatchObject({ looking: false });
  });

  it("starts with a paste that joins a due bop: a day after a clean look, ten minutes after a failed one", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const first = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop: first.bop, source: null, ...NOTHING, failed: true });
    await linesDrained();
    const join = () =>
      store.recordPaste(
        look({ source: { meta: RICK, link: { ...DEEZER, match: "source" } }, ...NOTHING, pastedLinks: [DEEZER.url] }),
      );

    clock = T0 + 10 * MINUTE - 1;
    expect(await join()).toMatchObject({ joined: true, startedLook: false });
    clock = T0 + 10 * MINUTE;
    expect(await join()).toMatchObject({ joined: true, startedLook: true });

    const after = await store.recordLook({ bop: first.bop, source: null, ...NOTHING, failed: false });
    await linesDrained();
    clock += DAY - 1;
    expect(await join()).toMatchObject({ joined: true, startedLook: false });
    clock += 1;
    expect(await join()).toMatchObject({ joined: true, startedLook: true });
    expect(after?.recording.id).toBe(first.bop.recording.id);
  });

  it("runs one at a time, and frees its lock about 35 s after it started if it never ends", async () => {
    let clock = T0;
    const store = testBopStore(() => clock);
    const { bop } = await store.recordPaste(look({ links: EVERY_OTHER_MUSIC_APP }));
    expect(await store.startLook(bop.recording.id)).toBe(true);
    clock = T0 + 34 * 1000;
    expect(await store.startLook(bop.recording.id)).toBe(false);
    expect((await store.open(bop.recording.id))?.looking).toBe(true);
    clock = T0 + 35 * 1000;
    expect((await store.open(bop.recording.id))?.looking).toBe(false);
    expect(await store.startLook(bop.recording.id)).toBe(true);
  });

  it("starts once for 20 openings at the same moment", async () => {
    const store = testBopStore(() => T0);
    const { bop } = await store.recordPaste(look({ links: EVERY_OTHER_MUSIC_APP }));
    const started = await Promise.all(Array.from({ length: 20 }, () => store.startLook(bop.recording.id)));
    expect(started.filter(Boolean)).toHaveLength(1);
  });

  it("stores each link found as it arrives, and leads the music app's track to the bop", async () => {
    const store = testBopStore(() => T0);
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordFound(bop.recording.id, [APPLE]);
    expect(await storedMatches(bop.recording.id)).toEqual({ spotify: "source", deezer: "isrc", apple: "fuzzy" });
    expect((await store.find({ track: { musicApp: "apple", trackId: APPLE.trackId! } }))?.recording.id).toBe(
      bop.recording.id,
    );
  });

  it("frees its lock when its end is recorded, with only Amazon Music and SoundCloud left, and asks MusicBrainz nothing", async () => {
    const store = testBopStore(() => T0);
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    const others = EVERY_OTHER_MUSIC_APP.filter(
      (link) => link.musicApp !== "deezer" && COVERED_MUSIC_APPS.has(link.musicApp),
    );
    const after = await store.recordLook({ bop, source: null, links: others, details: {}, failed: false });
    expect(await store.open(bop.recording.id)).toEqual({ bop: after, looking: false });
    expect(musicBrainzCalls).toEqual([]);
  });

  it("holds its lock past its end until the MusicBrainz line has answered for the bop's ISRC", async () => {
    const store = testBopStore(() => T0);
    const musicBrainz = musicBrainzHeld({});
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop, source: null, links: [APPLE], details: {}, failed: false });
    expect((await store.open(bop.recording.id))?.looking).toBe(true);
    musicBrainz.release();
    await linesDrained();
    expect((await store.open(bop.recording.id))?.looking).toBe(false);
    expect(musicBrainzCalls.map((call) => call.isrc)).toEqual(["GBARL0600786"]);
  });

  it("takes MusicBrainz's Amazon Music and SoundCloud links when the line is asked for another music app", async () => {
    const store = testBopStore(() => T0);
    const relation = (resource: string) => ({ "target-type": "url", url: { resource } });
    const recording = {
      length: RICK.durationMs,
      relations: [
        relation("https://tidal.com/browse/track/490851477"),
        relation("https://music.amazon.de/tracks/B0FAKE0001"),
        relation("https://soundcloud.com/rick/never"),
      ],
    };
    const musicBrainz = musicBrainzHeld({
      [RICK.isrc!]: { body: JSON.stringify({ isrc: RICK.isrc, recordings: [recording] }) },
    });
    const { bop } = await store.recordPaste(look({ links: [DEEZER] }));
    await store.recordLook({ bop, source: null, links: [APPLE], details: {}, failed: false });
    musicBrainz.release();
    await linesDrained();
    expect(await storedMatches(bop.recording.id)).toMatchObject({ tidal: "isrc", amazon: "isrc", soundcloud: "isrc" });
  });

  it("frees its lock at its end for a bop with no ISRC, makes no MusicBrainz call, and isn't marked failed", async () => {
    // As an older boppin stored a bop whose ISRC another bop held.
    await storeRows({ ...RICK, isrc: null, id: "Ab3dE9xZ", createdAt: T0, checkedAt: T0 }, [SPOTIFY]);
    let clock = T0 + DAY;
    const store = testBopStore(() => clock);
    const bop = (await store.find({ id: "Ab3dE9xZ" }))!;
    expect(await store.startLook(bop.recording.id)).toBe(true);
    const after = await store.recordLook({ bop, source: null, ...NOTHING, failed: false });
    // The QQ Music and Bandcamp finders search by title and artist, so their answers end the look.
    await linesDrained();
    expect(await store.open(bop.recording.id)).toEqual({ bop: after, looking: false });
    expect(musicBrainzCalls).toEqual([]);
    clock += DAY - 1;
    expect(store.isDue(after!)).toBe(false);
  });

  it("opens nothing for an ID with no bop", async () => {
    const store = testBopStore(() => T0);
    expect(await store.open("AAAAAAAA")).toBeNull();
    expect(await store.startLook("AAAAAAAA")).toBe(false);
  });
});

describe("a finder that names a secret", () => {
  const amazonFinder: Finder = {
    name: "amazon",
    musicApps: ["amazon"],
    secrets: ["TEST_AMAZON_KEY"],
    canRun: () => true,
    find: () => Promise.resolve({ links: [], details: {} }),
  };
  const ALL = [...FINDERS, amazonFinder];
  const ALL_BUT_AMAZON = EVERY_OTHER_MUSIC_APP.filter((link) => link.musicApp !== "amazon");

  it("is switched off while the secret is unset: a bop missing only its music app starts no look and isn't due", async () => {
    const finders = switchedOn({}, ALL);
    expect(finders.map((finder) => finder.name)).toEqual(["deezer", "apple", "musicbrainz", "qqmusic", "bandcamp"]);
    expect(coveredMusicApps(finders).has("amazon")).toBe(false);

    let clock = T0;
    const store = testBopStore(() => clock, undefined, finders);
    const { bop, startedLook } = await store.recordPaste(look({ links: ALL_BUT_AMAZON }));
    expect(matches(bop).amazon).toBe("search");
    expect(startedLook).toBe(false);
    clock = T0 + 365 * DAY;
    expect(store.isDue(bop)).toBe(false);
  });

  it("is in the list with the secret set: its music app is covered, so the same bop starts a look and falls due", async () => {
    const finders = switchedOn({ TEST_AMAZON_KEY: "key" }, ALL);
    expect(finders.map((finder) => finder.name)).toEqual([
      "deezer",
      "apple",
      "musicbrainz",
      "qqmusic",
      "bandcamp",
      "amazon",
    ]);
    expect(coveredMusicApps(finders).has("amazon")).toBe(true);

    let clock = T0;
    const store = testBopStore(() => clock, undefined, finders);
    const { bop, startedLook } = await store.recordPaste(look({ links: ALL_BUT_AMAZON }));
    expect(startedLook).toBe(true);
    clock = T0 + DAY;
    expect(store.isDue(bop)).toBe(true);
  });
});

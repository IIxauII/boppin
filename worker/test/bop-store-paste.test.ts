import { beforeEach, describe, expect, it } from "vitest";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import { resetBops, storedMatches, testBopStore, testStart } from "./bops";
import { RICK, SPOTIFY, DEEZER, deezerDetails, look, NOTHING, matches } from "./bop-store-pastes";

let T0 = testStart();

beforeEach(async () => {
  await resetBops();
  T0 = testStart();
});

describe("recording a new paste", () => {
  it("creates a bop with the real links found and a search link for every other music app", async () => {
    const store = testBopStore(() => T0);
    const { bop, joined } = await store.recordPaste(look({ links: [DEEZER] }));
    expect(joined).toBe(false);
    expect(bop.recording.id).toMatch(/^[0-9A-Za-z]{8}$/u);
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

describe("a bop's details from a look", () => {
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
});

describe("a bop's artwork from a look", () => {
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
      const meta: TrackMeta & { readonly isrc: string } = { ...RICK, title: `Song ${n}`, isrc };
      const spotify: MusicAppLink = { ...SPOTIFY, trackId: `sp${n}`, url: `https://open.spotify.com/track/sp${n}` };
      const deezer: MusicAppLink = {
        ...DEEZER,
        trackId: `dz${n}`,
        url: `https://www.deezer.com/track/dz${n}`,
        match: "source",
      };
      return { meta, spotify, deezer } as const;
    });
    const pairs = await Promise.all(
      songs.map(({ meta, spotify, deezer }) =>
        Promise.all([
          store.recordPaste(look({ source: { meta, link: spotify }, ...NOTHING, pastedLinks: [spotify.url] })),
          store.recordPaste(look({ source: { meta, link: deezer }, ...NOTHING, pastedLinks: [deezer.url] })),
        ]),
      ),
    );
    for (const [n, [fromSpotify, fromDeezer]] of pairs.entries()) {
      expect(fromSpotify.bop.recording.id).toBe(fromDeezer.bop.recording.id);
      expect(fromSpotify.joined).toBe(!fromDeezer.joined);
      const bop = await store.find({ isrcs: [songs[n]!.meta.isrc] });
      expect(matches(bop!)).toMatchObject({ spotify: "source", deezer: "source" });
    }
  });
});

const spotifyTrack = (id: string): MusicAppLink => ({
  ...SPOTIFY,
  trackId: id,
  url: `https://open.spotify.com/track/${id}`,
});

const pastedWith = (isrcs: readonly string[], track = "sp1") =>
  look({ source: { meta: { ...RICK, isrc: null }, link: spotifyTrack(track) }, ...NOTHING, isrcs, pastedLinks: [] });

describe("a paste with several ISRCs", () => {
  const GOTYE_AU = "AUZS21100040";
  const GOTYE_GB = "GBUM71111004";

  it("indexes each of them for the new bop, which shows the first", async () => {
    const store = testBopStore();
    const { bop, joined } = await store.recordPaste(pastedWith([GOTYE_GB, GOTYE_AU]));
    expect(joined).toBe(false);
    expect(bop.recording.isrc).toBe(GOTYE_GB);
    expect(await store.find({ isrcs: [GOTYE_AU] })).toEqual(bop);
    expect(await store.find({ isrcs: [GOTYE_GB] })).toEqual(bop);
  });

  it("finds the bop of the first ISRC that leads to one", async () => {
    const store = testBopStore();
    const { bop } = await store.recordPaste(pastedWith([GOTYE_AU]));
    expect(await store.find({ isrcs: ["USXXX2600001", GOTYE_AU] })).toEqual(bop);
  });

  it("joins the bop that already holds one of them, and indexes the others for it", async () => {
    const store = testBopStore();
    const first = await store.recordPaste(pastedWith([GOTYE_AU], "sp1"));
    const second = await store.recordPaste(pastedWith([GOTYE_GB, GOTYE_AU], "sp2"));
    expect(second.joined).toBe(true);
    expect(second.bop.recording).toEqual(first.bop.recording);
    expect((await store.find({ isrcs: [GOTYE_GB] }))?.recording.id).toBe(first.bop.recording.id);
  });

  it("joins the first in source order when they lead to two bops, and moves neither ISRC", async () => {
    const store = testBopStore();
    const au = await store.recordPaste(pastedWith([GOTYE_AU], "sp1"));
    const gb = await store.recordPaste(pastedWith([GOTYE_GB], "sp2"));
    const both = await store.recordPaste(pastedWith([GOTYE_GB, GOTYE_AU, "USXXX2600001"], "sp3"));
    expect(both.bop.recording.id).toBe(gb.bop.recording.id);
    expect((await store.find({ isrcs: [GOTYE_AU] }))?.recording.id).toBe(au.bop.recording.id);
    expect((await store.find({ isrcs: ["USXXX2600001"] }))?.recording.id).toBe(gb.bop.recording.id);
  });
});

describe("two pastes of one song claiming different ISRCs at once", () => {
  it("gives one bop for two pastes of one song claiming different ISRCs at the same moment, for each of 10 songs", async () => {
    const store = testBopStore();
    const songs = Array.from(
      { length: 10 },
      (_, n) => [`QZPRB26${String(n).padStart(5, "0")}`, `QZPRC26${String(n).padStart(5, "0")}`] as const,
    );
    const pairs = await Promise.all(
      songs.map(([one, other], n) =>
        Promise.all([
          store.recordPaste(pastedWith([one, other], `a${n}`)),
          store.recordPaste(pastedWith([other, one], `b${n}`)),
          store.recordPaste(pastedWith([other], `c${n}`)),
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

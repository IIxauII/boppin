import { env } from "cloudflare:workers";
import { afterAll } from "vitest";
import type { BopStore } from "../src/bop-store";
import { lineOf } from "../src/line";
import { musicBrainzFinder } from "../src/music-apps/musicbrainz";
import type { MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import { testBopStore } from "./bops";
import type { Recorded } from "./helpers";
import { lineGapMs, linesDrained } from "./lines";

// A file's last test can leave a line's call running, and one still running when its file ends fails the run.
afterAll(() => linesDrained());

export const BUSY: Recorded = {
  status: 503,
  body: '{"error": "The MusicBrainz web server is currently busy. Please try again later."}',
};

export const GAP_MS = lineGapMs(musicBrainzFinder);

export const enqueue = (id: string, finder = "musicbrainz") => lineOf(env.LINES, finder).enqueue(finder, id);

export const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};

export const OTHER: TrackMeta = {
  title: "Get Lucky",
  artist: "Daft Punk",
  album: null,
  durationMs: 248_413,
  artworkUrl: null,
  isrc: "USQX91300809",
};

export const THIRD: TrackMeta = {
  title: "Take On Me",
  artist: "a-ha",
  album: null,
  durationMs: 225_280,
  artworkUrl: null,
  isrc: "NOAAA8500001",
};

export const spotify = (id: string): MusicAppLink => ({
  musicApp: "spotify",
  trackId: id,
  url: `https://open.spotify.com/track/${id}`,
  match: "source",
});

export const youtube = (id: string): MusicAppLink => ({
  musicApp: "youtube",
  trackId: id,
  url: `https://music.youtube.com/watch?v=${id}`,
  match: "fuzzy",
});

/** A bop as a paste stores it, checked now. */
export async function seed(meta: TrackMeta = RICK): Promise<{ readonly store: BopStore; readonly id: string }> {
  const store = testBopStore(() => Date.now());
  const { bop } = await store.recordPaste({
    source: { meta, link: spotify(`track${meta.isrc}`) },
    links: [],
    details: {},
    failed: false,
    pastedLinks: [],
  });
  return { store, id: bop.recording.id };
}

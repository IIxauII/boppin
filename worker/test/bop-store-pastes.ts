import { afterAll } from "vitest";
import type { PasteLook } from "../src/bop-store";
import type { MusicAppId } from "@boppin/catalog";
import { searchLink } from "../src/music-apps/music-app-links";
import { coveredMusicApps, FINDERS, type FoundDetails } from "../src/real-links";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../src/types";
import { testStart } from "./bops";
import { linesDrained } from "./lines";

// A file's last test can leave a line's call running, and one still running when its file ends fails the run.
afterAll(() => linesDrained());

/** What today's finders cover: none of them names a secret. */
export const COVERED_MUSIC_APPS = coveredMusicApps(FINDERS);

export const MINUTE = 60 * 1000;

export const DAY = 24 * 60 * MINUTE;

export const RICK: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: "Whenever You Need Somebody",
  durationMs: 213_573,
  artworkUrl: "https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673",
  isrc: "GBARL0600786",
};

export const SPOTIFY: MusicAppLink = {
  musicApp: "spotify",
  trackId: "4uLU6hMCjMI75M1A2tKUQC",
  url: "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  match: "source",
};

export const DEEZER: MusicAppLink = {
  musicApp: "deezer",
  trackId: "14408104",
  url: "https://www.deezer.com/track/14408104",
  match: "isrc",
};

export const APPLE: MusicAppLink = {
  musicApp: "apple",
  trackId: "1559885421",
  url: "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421",
  match: "fuzzy",
};

export function deezerDetails(overrides: FoundDetails = {}): FoundDetails {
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

export function look(overrides: Partial<PasteLook> = {}): PasteLook {
  return {
    source: { meta: RICK, link: SPOTIFY },
    links: [DEEZER, APPLE],
    details: deezerDetails(),
    failed: false,
    pastedLinks: [SPOTIFY.url],
    ...overrides,
  };
}

export const NOTHING = { links: [], details: {} };

/** A real link for every music app but Spotify, the pasted one: nothing left for any look to find. */
export const EVERY_OTHER_MUSIC_APP: MusicAppLink[] = [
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

export function matches(bop: { readonly links: readonly MusicAppLink[] }): Record<string, string> {
  return Object.fromEntries(bop.links.map((link) => [link.musicApp, link.match]));
}

/** The row an older boppin stored: a search row for a music app its paste found no link for. */
export const olderRow = (musicApp: MusicAppId) =>
  [SPOTIFY, DEEZER, APPLE].find((link) => link.musicApp === musicApp) ?? searchLink(musicApp, RICK);

/** The bop, but with a search link for each of `musicApps` and a real one for every other. */
export const searchingOn = (bop: Bop, musicApps: readonly MusicAppId[]): Bop => ({
  ...bop,
  links: bop.links.map((link) => ({ ...link, match: musicApps.includes(link.musicApp) ? "search" : "fuzzy" })),
});

/** A bop's recording as an older boppin stored it when the test began. */
export const stored = () => ({ id: "Ab3dE9xZ", ...RICK, createdAt: testStart(), checkedAt: testStart() });

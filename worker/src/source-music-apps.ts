import type { AppleLook } from "./apps/apple";
import { audiomackLook } from "./apps/audiomack";
import { bandcampLook } from "./apps/bandcamp";
import { deezerLook } from "./apps/deezer";
import { qqMusicLook } from "./apps/qqmusic";
import { spotifyLook } from "./apps/spotify";
import { TIDAL_SECRETS, type TidalLook } from "./apps/tidal";
import { YOUTUBE_SECRETS, youTubeLook } from "./apps/youtube";
import type { NeedsSecrets, SecretValues } from "./secrets";
import type { AppLink } from "@boppin/bop";
import { SOURCE_MUSIC_APP_IDS, SOURCE_MUSIC_APP_LINKS, type SourceMusicAppId, type SourceMusicAppLinks, type TrackOf } from "@boppin/paste";
import type { Fetcher, TrackMeta } from "./types";

export interface SourceMusicApp<P extends string = SourceMusicAppId> extends NeedsSecrets {
  id: P;
  links: SourceMusicAppLinks;
  /**
   * Throws a `PasteError` with the visitor's message when the App has no song at the link or isn't
   * answering; any other throw is the App failing.
   *
   * A method, not a function-typed property: only a method's parameters are compared both ways, which
   * lets one App's entry sit in a list of all. The `source` step's find by `id` keeps another App's
   * track away from it.
   */
  source(track: TrackOf<P>, tools: SourceMusicAppTools): Promise<{ meta: TrackMeta; link: AppLink }>;
}

/** Requests through `fetcher`, `apple` and `tidal` are counted. */
export interface SourceMusicAppTools {
  fetcher: Fetcher;
  apple: AppleLook;
  /** Holds the Tidal finder's token. */
  tidal: TidalLook;
  /** The source music app's own, by the names it gave. */
  secrets: SecretValues;
  log(entry: Record<string, unknown>): void;
}

type Entries = { [P in SourceMusicAppId]: Omit<SourceMusicApp<P>, "links"> };

/**
 * Keyed by source music app, so a row's `id` is its key and every source music app the link reader knows has
 * one. A row's links are the library's for its key, never picked by hand.
 */
function table(entries: Entries): Entries {
  return entries;
}

const ENTRIES = table({
  spotify: { id: "spotify", secrets: [], source: (track, { fetcher }) => spotifyLook(fetcher).source(track) },
  apple: { id: "apple", secrets: [], source: (track, { apple }) => apple.source(track) },
  deezer: { id: "deezer", secrets: [], source: (track, { fetcher }) => deezerLook(fetcher).source(track) },
  tidal: { id: "tidal", secrets: TIDAL_SECRETS, source: (track, { tidal, secrets }) => tidal.source(track, secrets) },
  audiomack: { id: "audiomack", secrets: [], source: (track, { fetcher }) => audiomackLook(fetcher).source(track) },
  qqmusic: { id: "qqmusic", secrets: [], source: (track, { fetcher, log }) => qqMusicLook(fetcher, log).source(track) },
  bandcamp: { id: "bandcamp", secrets: [], source: (track, { fetcher }) => bandcampLook(fetcher).source(track) },
  youtube: { id: "youtube", secrets: YOUTUBE_SECRETS, source: (track, { fetcher, secrets, log }) => youTubeLook(fetcher, secrets, log).source(track) },
});

/**
 * Every source music app boppin has. Each `env` gives its own through `switchedOn` (`src/secrets.ts`): a
 * paste from one left out is refused like a paste from an App boppin can't read from. Its link is
 * still recognised: the link reader goes by `@boppin/paste`'s table, not by an `env`'s. In that
 * table's order, which the "Paste a ... song link" message names them in.
 */
export const SOURCE_MUSIC_APPS: readonly SourceMusicApp[] = SOURCE_MUSIC_APP_IDS.map((id): SourceMusicApp => ({ ...ENTRIES[id], links: SOURCE_MUSIC_APP_LINKS[id] }));

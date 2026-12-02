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
import { SOURCE_APP_IDS, SOURCE_APP_LINKS, type SourceAppId, type SourceAppLinks, type TrackOf } from "@boppin/paste";
import type { Fetcher, TrackMeta } from "./types";

export interface SourceApp<P extends string = SourceAppId> extends NeedsSecrets {
  id: P;
  links: SourceAppLinks;
  /**
   * Throws a `PasteError` with the visitor's message when the App has no song at the link or isn't
   * answering; any other throw is the App failing.
   *
   * A method, not a function-typed property: only a method's parameters are compared both ways, which
   * lets one App's entry sit in a list of all. The `source` step's find by `id` keeps another App's
   * track away from it.
   */
  source(track: TrackOf<P>, tools: SourceAppTools): Promise<{ meta: TrackMeta; link: AppLink }>;
}

/** Requests through `fetcher`, `apple` and `tidal` are counted. */
export interface SourceAppTools {
  fetcher: Fetcher;
  apple: AppleLook;
  /** Holds the Tidal finder's token. */
  tidal: TidalLook;
  /** The source app's own, by the names it gave. */
  secrets: SecretValues;
  log(entry: Record<string, unknown>): void;
}

/** Keyed by source app, so a row's `id` is its key and every source app the link reader knows has one. */
function table(entries: { [P in SourceAppId]: SourceApp<P> }): { [P in SourceAppId]: SourceApp<P> } {
  return entries;
}

const ENTRIES = table({
  spotify: { id: "spotify", secrets: [], links: SOURCE_APP_LINKS.spotify, source: (track, { fetcher }) => spotifyLook(fetcher).source(track) },
  apple: { id: "apple", secrets: [], links: SOURCE_APP_LINKS.apple, source: (track, { apple }) => apple.source(track) },
  deezer: { id: "deezer", secrets: [], links: SOURCE_APP_LINKS.deezer, source: (track, { fetcher }) => deezerLook(fetcher).source(track) },
  tidal: { id: "tidal", secrets: TIDAL_SECRETS, links: SOURCE_APP_LINKS.tidal, source: (track, { tidal, secrets }) => tidal.source(track, secrets) },
  audiomack: { id: "audiomack", secrets: [], links: SOURCE_APP_LINKS.audiomack, source: (track, { fetcher }) => audiomackLook(fetcher).source(track) },
  qqmusic: { id: "qqmusic", secrets: [], links: SOURCE_APP_LINKS.qqmusic, source: (track, { fetcher, log }) => qqMusicLook(fetcher, log).source(track) },
  bandcamp: { id: "bandcamp", secrets: [], links: SOURCE_APP_LINKS.bandcamp, source: (track, { fetcher }) => bandcampLook(fetcher).source(track) },
  youtube: { id: "youtube", secrets: YOUTUBE_SECRETS, links: SOURCE_APP_LINKS.youtube, source: (track, { fetcher, secrets, log }) => youTubeLook(fetcher, secrets, log).source(track) },
});

/**
 * Every source app boppin has. Each `env` gives its own through `switchedOn` (`src/secrets.ts`): a
 * paste from one left out is refused like a paste from an App boppin can't read from. Its link is
 * still recognised: the link reader goes by `@boppin/paste`'s table, not by an `env`'s. In that
 * table's order, which the "Paste a ... song link" message names them in.
 */
export const SOURCE_APPS: readonly SourceApp[] = SOURCE_APP_IDS.map((id) => ENTRIES[id]);

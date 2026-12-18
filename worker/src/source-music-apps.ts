import type { AppleLook } from "./music-apps/apple";
import type { Log } from "./lib/log";
import { audiomackLook } from "./music-apps/audiomack";
import { bandcampLook } from "./music-apps/bandcamp";
import { deezerLook } from "./music-apps/deezer";
import { qqMusicLook } from "./music-apps/qqmusic";
import { spotifyLook } from "./music-apps/spotify";
import { TIDAL_SECRETS, type TidalLook } from "./music-apps/tidal";
import { YOUTUBE_SECRETS, youTubeLook } from "./music-apps/youtube";
import type { NeedsSecrets, SecretValues } from "./secrets";
import type { MusicAppLink } from "@boppin/bop";
import {
  SOURCE_MUSIC_APP_IDS,
  SOURCE_MUSIC_APP_LINKS,
  type SourceMusicAppId,
  type SourceMusicAppLinks,
  type TrackOf,
} from "@boppin/paste";
import type { Fetcher, TrackMeta } from "./types";

interface SourceReader<P extends string> {
  /**
   * Throws a `Refusal` with the message for the person who pasted when the music app has no song at the link or isn't
   * answering; any other throw is the music app failing.
   *
   * A method, not a function-typed property: only a method's parameters are compared both ways, which
   * lets one music app's entry sit in a list of all. The `source` step's find by `id` keeps another music app's
   * track away from it. `Readonly`, below, makes it readonly and leaves it a method.
   */
  source(
    track: TrackOf<P>,
    tools: SourceMusicAppTools,
  ): Promise<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>;
}

export interface SourceMusicApp<P extends string = SourceMusicAppId> extends NeedsSecrets, Readonly<SourceReader<P>> {
  readonly id: P;
  readonly links: SourceMusicAppLinks;
}

/** Requests through `fetcher`, `apple` and `tidal` are counted. */
export interface SourceMusicAppTools {
  readonly fetcher: Fetcher;
  readonly apple: AppleLook;
  /** Holds the Tidal finder's token. */
  readonly tidal: TidalLook;
  /** The source music app's own, by the names it gave. */
  readonly secrets: SecretValues;
  readonly log: Log;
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
  youtube: {
    id: "youtube",
    secrets: YOUTUBE_SECRETS,
    source: (track, { fetcher, secrets, log }) => youTubeLook(fetcher, secrets, log).source(track),
  },
});

/**
 * Every source music app boppin has. Each `env` gives its own through `switchedOn` (`src/secrets.ts`): a
 * paste from one left out is refused like a paste from a music app boppin can't read from. Its link is
 * still recognised: the link reader goes by `@boppin/paste`'s table, not by an `env`'s. In that
 * table's order, which what to paste instead after a refusal names them in (`src/refusal-text.ts`).
 */
export const SOURCE_MUSIC_APPS: readonly SourceMusicApp[] = SOURCE_MUSIC_APP_IDS.map((id): SourceMusicApp => ({
  ...ENTRIES[id],
  links: SOURCE_MUSIC_APP_LINKS[id],
}));

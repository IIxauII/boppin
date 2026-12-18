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
   * A method, not a function-typed property: TypeScript compares only a method's parameters both ways, which lets one
   * music app's entry sit in a list of all.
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

export interface SourceMusicAppTools {
  readonly fetcher: Fetcher;
  readonly apple: AppleLook;
  readonly tidal: TidalLook;
  readonly secrets: SecretValues;
  readonly log: Log;
}

type Entries = { [P in SourceMusicAppId]: Omit<SourceMusicApp<P>, "links"> };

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

export const SOURCE_MUSIC_APPS: readonly SourceMusicApp[] = SOURCE_MUSIC_APP_IDS.map((id): SourceMusicApp => ({
  ...ENTRIES[id],
  links: SOURCE_MUSIC_APP_LINKS[id],
}));

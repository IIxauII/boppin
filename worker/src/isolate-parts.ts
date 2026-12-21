import type { RouterOptions } from "./web/types";
import type { Log } from "./lib/log";
import { itunesGate, type ItunesGate } from "./music-apps/apple/itunes";
import { deezerGate, watchDeezer } from "./music-apps/deezer";
import { tidalAccess, type TidalAccess } from "./music-apps/tidal/tidal";
import { songSuggest } from "./suggestions/song-search";
import type { Fetcher, SharedCache } from "./lib/types";
import { visitorAllowed } from "./suggestions/visitor-limit";

export interface IsolateBase {
  readonly fetcher: Fetcher;
  readonly now: () => number;
  readonly log: Log;
  readonly sharedCache: () => SharedCache | null;
}

export interface IsolateParts {
  readonly itunesGate: ItunesGate;
  readonly watched: Fetcher;
  readonly tidal: TidalAccess;
  readonly routerOptions: (looksFor: RouterOptions["looksFor"]) => RouterOptions;
}

export function isolateParts(base: IsolateBase): IsolateParts {
  const { now, log, sharedCache } = base;
  const deezerThrottle = deezerGate(sharedCache);
  const watched = watchDeezer(base.fetcher, deezerThrottle, { now, log });
  return {
    itunesGate: itunesGate(sharedCache),
    watched,
    tidal: tidalAccess({ now, sharedCache }),
    routerOptions: (looksFor) => ({
      looksFor,
      suggestFor: (env, visitor) =>
        songSuggest({
          fetcher: watched,
          throttled: () => deezerThrottle.throttled(now()),
          allowed: () => visitorAllowed(env.SUGGESTIONS, visitor),
          log,
        }),
      pasteAllowed: (env, visitor) => visitorAllowed(env.PASTES, visitor),
    }),
  };
}

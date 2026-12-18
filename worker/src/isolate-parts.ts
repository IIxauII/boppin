import type { RouterOptions } from "./router";
import type { Log } from "./lib/log";
import { itunesGate, type ItunesGate } from "./music-apps/itunes";
import { deezerGate, watchDeezer } from "./music-apps/deezer";
import { tidalAccess, type TidalAccess } from "./music-apps/tidal";
import { songSuggest } from "./song-search";
import type { Fetcher, SharedCache } from "./types";
import { visitorAllowed } from "./visitor-limit";

export interface IsolateBase {
  /** As it reaches the network: `isolateParts` puts the watch for Deezer's refusals around it. */
  readonly fetcher: Fetcher;
  readonly now: () => number;
  readonly log: Log;
  /** What the isolates of one data centre share; null where there is none. */
  readonly sharedCache: () => SharedCache | null;
}

export interface IsolateParts {
  readonly itunesGate: ItunesGate;
  /** `base.fetcher`, closing the Deezer gate when Deezer refuses a call. */
  readonly watched: Fetcher;
  readonly tidal: TidalAccess;
  /** The suggestions go through `watched`, under the visitor limit. */
  readonly routerOptions: (looksFor: RouterOptions["looksFor"]) => RouterOptions;
}

/**
 * What one isolate keeps for all its invocations, built once when the isolate starts: upstream
 * health (the iTunes and Deezer gates) and TIDAL's token, which is then fetched once for as long
 * as it lasts, not per look. Each is also shared, through the cache, with the data centre's other
 * isolates.
 */
export function isolateParts(base: IsolateBase): IsolateParts {
  const { now, log, sharedCache } = base;
  const deezerThrottle = deezerGate(sharedCache);
  const watched = watchDeezer(base.fetcher, deezerThrottle, { now, log });
  return {
    itunesGate: itunesGate(sharedCache),
    watched,
    tidal: tidalAccess({ now, sharedCache }),
    // A suggestion call is one Deezer call, so it runs in the request's own invocation.
    routerOptions: (looksFor) => ({
      looksFor,
      suggestFor: (env, request) =>
        songSuggest({
          fetcher: watched,
          throttled: () => deezerThrottle.throttled(now()),
          allowed: () => visitorAllowed(env.SUGGESTIONS, request),
          log,
        }),
    }),
  };
}

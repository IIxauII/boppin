/** TIDAL for the tests of how boppin reaches it: the lookups over recorded answers, and what they sent. */
import { env } from "cloudflare:workers";
import { ISRC_SOURCES } from "../../src/isrc-sources";
import type { Log } from "../../src/lib/log";
import { localLookups } from "../../src/lookups";
import { appleAccess } from "../../src/music-apps/apple";
import { itunesGate } from "../../src/music-apps/itunes";
import { tidalAccess } from "../../src/music-apps/tidal";
import { FINDERS } from "../../src/real-links";
import { switchedOn } from "../../src/secrets";
import { SOURCE_MUSIC_APPS } from "../../src/source-music-apps";
import type { Fetcher, SharedCache, TrackMeta } from "../../src/types";
import { recordedFetcher, type Recorded, type Routes } from "../helpers";

const SECRETS = { TIDAL_CLIENT_ID: "client-id", TIDAL_CLIENT_SECRET: "client-secret" };

export const TOKEN_URL = "https://auth.tidal.com/v1/oauth2/token";

export const TRACKS_URL = "https://openapi.tidal.com/v2/tracks";

export const SONG: TrackMeta = {
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
  album: null,
  durationMs: 213_573,
  artworkUrl: null,
  isrc: "GBARL0600786",
};

interface Sent {
  readonly url: string;
  readonly method: string;
  readonly headers: Readonly<Pick<Headers, "get">>;
  readonly body: string | null;
}

function notingSent(routes: Routes): { readonly fetcher: Fetcher; readonly sent: readonly Sent[] } {
  const fake = recordedFetcher(routes);
  const sent: Sent[] = [];
  const fetcher: Fetcher = (url, init) => {
    sent.push({
      url,
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : null,
    });
    return fake.fetch(url, init);
  };
  return { fetcher, sent };
}

export function tidalLookups(
  routes: Routes,
  options: {
    readonly now?: () => number;
    readonly sharedCache?: () => SharedCache | null;
    readonly sleep?: (ms: number) => Promise<void>;
  } = {},
) {
  const { fetcher, sent } = notingSent(routes);
  const logged: Array<Record<string, unknown>> = [];
  const log: Log = (entry) => void logged.push(entry);
  const tidal = tidalAccess({
    sharedCache: options.sharedCache ?? (() => null),
    now: options.now ?? (() => START),
    sleep: options.sleep ?? (async () => {}),
  });
  const apple = appleAccess({ gate: itunesGate(() => null), now: () => 1, log });
  const lookups = localLookups({
    fetcher,
    log,
    apple,
    tidal,
    finders: switchedOn(SECRETS, FINDERS),
    isrcSources: ISRC_SOURCES,
    sourceMusicApps: switchedOn(SECRETS, SOURCE_MUSIC_APPS),
    lines: env.LINES,
    env: SECRETS,
  });
  const read = (id = "1781883") =>
    lookups.source({
      kind: "track",
      musicApp: "tidal",
      id,
      storefront: null,
      canonical: `https://tidal.com/track/${id}`,
    });
  const search = (details: TrackMeta) =>
    lookups.findIsrcs("tidal", {
      track: {
        kind: "track",
        musicApp: "spotify",
        id: "x",
        storefront: null,
        canonical: "https://open.spotify.com/track/x",
      },
      details,
      until: Date.now() + 3000,
    });
  return { sent, logged, find: (details: TrackMeta = SONG) => lookups.findLinks("tidal", details), read, search };
}

export const START = 1_800_000_000_000;

/** Each token call answers the next of these. */
export function tokens(...values: readonly string[]): () => Recorded {
  let next = 0;
  return () => ({
    body: JSON.stringify({
      scope: "",
      token_type: "Bearer",
      access_token: values[next++] ?? "spent",
      expires_in: 14400,
    }),
  });
}

export const bearers = (sent: readonly Sent[]) =>
  sent.filter((request) => request.url.startsWith(TRACKS_URL)).map((request) => request.headers.get("Authorization"));

export const tokenCalls = (sent: readonly Sent[]) => sent.filter((request) => request.url === TOKEN_URL).length;

/** Each call answers the next of these, and the last one from then on. */
export function inTurn(...answers: readonly Recorded[]): () => Recorded {
  let next = 0;
  return () => answers[Math.min(next++, answers.length - 1)]!;
}

export const THROTTLED: Recorded = { status: 429, headers: { "Retry-After": "4" } };

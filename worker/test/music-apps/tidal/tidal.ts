import { env } from "cloudflare:workers";
import { ISRC_SOURCES } from "../../../src/isrc-sources/isrc-sources";
import type { Log } from "../../../src/lib/log";
import { localLookups } from "../../../src/look-steps/lookups";
import { appleAccess } from "../../../src/music-apps/apple/apple";
import { itunesGate } from "../../../src/music-apps/apple/itunes";
import { tidalAccess } from "../../../src/music-apps/tidal/tidal";
import { FINDERS } from "../../../src/finders/real-links";
import { switchedOn } from "../../../src/lib/secrets";
import { SOURCE_MUSIC_APPS } from "../../../src/music-apps/source-music-apps";
import type { Fetcher, SharedCache, TrackMeta } from "../../../src/lib/types";
import { recordedFetcher, type Recorded, type Routes } from "../../helpers";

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
  readonly redirect: RequestInit["redirect"];
}

function notingSent(
  routes: Routes,
  wrapFetcher?: (fetch: Fetcher) => Fetcher,
): { readonly fetcher: Fetcher; readonly sent: readonly Sent[] } {
  const fake = recordedFetcher(routes);
  const inner = wrapFetcher === undefined ? fake.fetch : wrapFetcher(fake.fetch);
  const sent: Sent[] = [];
  const fetcher: Fetcher = (url, init) => {
    sent.push({
      url,
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : null,
      redirect: init?.redirect,
    });
    return inner(url, init);
  };
  return { fetcher, sent };
}

interface TidalLookupsOptions {
  readonly now?: () => number;
  readonly sharedCache?: () => SharedCache | null;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly wrapFetcher?: (fetch: Fetcher) => Fetcher;
}

export function tidalLookups(routes: Routes, options: TidalLookupsOptions = {}) {
  const { fetcher, sent } = notingSent(routes, options.wrapFetcher);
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

export function inTurn(...answers: readonly Recorded[]): () => Recorded {
  let next = 0;
  return () => answers[Math.min(next++, answers.length - 1)]!;
}

export const THROTTLED: Recorded = { status: 429, headers: { "Retry-After": "4" } };

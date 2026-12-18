import { createExecutionContext } from "cloudflare:test";
import { parseLink, Refusal, REFUSAL_CODES, type SourceMusicAppId, type TrackOf } from "@boppin/paste";
import { createRouter, type RouterOptions } from "../src/router";
import type { BopStore } from "../src/bop-store";
import { log, type Log } from "../src/lib/log";
import { isolateParts } from "../src/isolate-parts";
import { lookParts } from "../src/look-parts";
import { appleAccess } from "../src/music-apps/apple";
import type { ItunesGate } from "../src/music-apps/itunes";
import { tidalAccess, type TidalAccess } from "../src/music-apps/tidal";
import type { Looks } from "../src/looks";
import type { Steps } from "../src/look-steps";
import type { IsrcSource } from "../src/isrc-sources";
import type { AnyFinder } from "../src/real-links";
import type { SecretValues } from "../src/secrets";
import type { SourceMusicApp } from "../src/source-music-apps";
import type { Fetcher, SharedCache } from "../src/types";
import deezerSearchJson from "./fixtures/deezer-search.json?raw";
import deezerTrackJson from "./fixtures/deezer-track.json?raw";
import itunesLookupJson from "./fixtures/itunes-lookup.json?raw";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import spotifyHtml from "./fixtures/spotify-track.html?raw";
import { linesBase } from "./lines";
import { recordedResponse, type Recorded, type Routes } from "./recorded";

export type { Recorded, Routes } from "./recorded";

export const HEALTHY: Record<string, Recorded> = {
  "https://open.spotify.com/track/": { body: spotifyHtml },
  "https://api.deezer.com/search": { body: deezerSearchJson },
  "https://api.deezer.com/track/14408104": { body: deezerTrackJson },
  "https://itunes.apple.com/search": { body: itunesSearchJson },
  "https://itunes.apple.com/lookup": { body: itunesLookupJson },
};

export interface TestLooksOptions {
  readonly now: () => number;
  readonly log: Log;
  /** Keep one across pastes to see it stay closed. */
  readonly itunesGate: ItunesGate;
  /** Keep one across pastes to keep its token. One of its own for each `Looks` by default. */
  readonly tidal?: TidalAccess;
  readonly steps?: ((inProcess: Steps) => Steps) | undefined;
  /** Every finder there is, before `secrets` switches any off. Today's by default. */
  readonly finders?: readonly AnyFinder[] | undefined;
  /** Every ISRC source there is, before `secrets` switches any off. Today's by default. */
  readonly isrcSources?: readonly IsrcSource[];
  /** Every source music app there is, before `secrets` switches any off. Today's by default. */
  readonly sourceMusicApps?: readonly SourceMusicApp[] | undefined;
  /** The secrets set in this Worker's `env`: the tests' lines' by default (`linesBase`). */
  readonly secrets?: SecretValues | undefined;
  /** How long a paste waits for its ISRC sources. boppin.de's 3 s by default. */
  readonly isrcWaitMs?: number | undefined;
}

export function testLooksFor(
  env: Env,
  fetcher: Fetcher,
  options: TestLooksOptions,
): { looks: Looks; store: BopStore; sourceMusicApps: readonly SourceMusicApp[] } {
  const { now, log: logTo } = options;
  const lines = linesBase(env);
  const parts = lookParts(env, {
    now,
    log: logTo,
    allFinders: options.finders ?? lines.allFinders,
    allIsrcSources: options.isrcSources ?? lines.allIsrcSources,
    allSourceMusicApps: options.sourceMusicApps,
    secrets: options.secrets ?? lines.secrets,
    isrcWaitMs: options.isrcWaitMs,
  });
  const inProcess = parts.inProcessSteps({
    fetcher,
    apple: appleAccess({ gate: options.itunesGate, now, log: logTo }),
    tidal: options.tidal ?? tidalAccess({ now, sharedCache: () => null }),
  });
  return parts.forRequest(options.steps?.(inProcess) ?? inProcess);
}

/** One isolate: its parts are built as src/isolate.ts builds the Worker's, and kept across requests. The `Looks` is the tests' own (`testLooksFor`), with its steps run in-process. */
export function testRouter(
  fetcher: Fetcher,
  options: {
    readonly now?: (() => number) | undefined;
    readonly log?: Log;
  } & Pick<TestLooksOptions, "secrets" | "sourceMusicApps"> &
    Pick<RouterOptions, "endedVersions"> = {},
): ReturnType<typeof createRouter> {
  const { now = () => Date.now(), log: logTo = log, secrets, sourceMusicApps, endedVersions } = options;
  const parts = isolateParts({ fetcher, now, log: logTo, sharedCache: () => null });
  const looksFor = (env: Env) =>
    testLooksFor(env, parts.watched, {
      now,
      log: logTo,
      itunesGate: parts.itunesGate,
      tidal: parts.tidal,
      secrets,
      sourceMusicApps,
    });
  return createRouter({ ...parts.routerOptions(looksFor), endedVersions });
}

const noStore = (): never => {
  throw new Error("no store");
};

/** A router whose every route fails. */
export function storelessRouter(): ReturnType<typeof createRouter> {
  return createRouter({ looksFor: noStore, suggestFor: noStore });
}

interface TidalSearch {
  readonly data: ReadonlyArray<{
    readonly relationships: { readonly tracks: { readonly data: ReadonlyArray<{ readonly id: string }> } };
  }>;
}

/** A recorded TIDAL search answer, keeping only the hits with these track IDs. */
export function tidalSearchKeeping(recorded: TidalSearch, ...ids: readonly string[]): Recorded {
  const data = recorded.data.map(({ relationships, ...search }) => {
    const { tracks } = relationships;
    const kept = { ...tracks, data: tracks.data.filter((hit) => ids.includes(hit.id)) };
    return { ...search, relationships: { ...relationships, tracks: kept } };
  });
  return { body: JSON.stringify({ ...recorded, data }) };
}

export interface FakeFetcher {
  readonly fetch: Fetcher;
  readonly calls: readonly string[];
}

export interface TrackedBody {
  readonly stream: ReadableStream<Uint8Array>;
  readonly cancelled: () => boolean;
  readonly pulls: () => number;
}

/** Nothing is pulled until it is read (highWaterMark 0), so a body released unread shows 0 pulls. */
export function trackedBody(
  parts: readonly string[] = [],
  options: { readonly failWith?: Readonly<Error> } = {},
): TrackedBody {
  const encoder = new TextEncoder();
  let pulled = 0;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const part = parts[pulled++];
        if (part !== undefined) controller.enqueue(encoder.encode(part));
        else if (options.failWith === undefined) controller.close();
        else controller.error(options.failWith);
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, cancelled: () => cancelled, pulls: () => pulled };
}

/** A route that throws makes the request reject, as a timeout or a network error does. */
export function recordedFetcher(routes: Routes): FakeFetcher {
  const prefixes = Object.keys(routes).toSorted((a, b) => b.length - a.length);
  const calls: string[] = [];
  return {
    calls,
    fetch: (url) =>
      Promise.try(() => {
        calls.push(url);
        const prefix = prefixes.find((candidate) => url.startsWith(candidate));
        const route = prefix === undefined ? undefined : routes[prefix];
        if (route === undefined) throw new Error(`unexpected request in test: ${url}`);
        return recordedResponse(typeof route === "function" ? route() : route);
      }),
  };
}

/** A route for `recordedFetcher` whose music app can't be reached. */
export function networkDown(): never {
  throw new TypeError("network down");
}

/** Takes the first step on its first call, the next on the next, and the last on every call after. */
export function inTurn<Args extends readonly unknown[], Result>(
  ...steps: readonly ((...args: Args) => Result)[]
): (...args: Args) => Result {
  let turn = 0;
  return (...args) => steps[Math.min(turn++, steps.length - 1)]!(...args);
}

/** What `pattern` finds in `text`: its first group, or all of the match when it has none. Finding nothing fails the test. */
export function matched(pattern: RegExp, text: string): string {
  const match = pattern.exec(text);
  if (match === null) throw new Error(`nothing matches ${pattern}`);
  return match[1] ?? match[0];
}

/** The share ID of the bop page a paste was answered with. */
export function madeId(answer: Response): string {
  return matched(/^\/s\/([0-9A-Za-z]{8})\?made=1$/u, answer.headers.get("Location")!);
}

/** A request's context whose `kept` holds what it was asked to keep running after its answer, for a test to await. */
export function keptContext(): { ctx: ExecutionContext; kept: Promise<unknown>[] } {
  const kept: Promise<unknown>[] = [];
  const ctx = Object.assign(createExecutionContext(), {
    waitUntil: (promise: Promise<unknown>) => void kept.push(promise),
  });
  return { ctx, kept };
}

export type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> };

/** An imported JSON file's type is mutable all the way down, so its cases are handed out readonly. */
export const forWorker = <C extends { readonly builds: readonly string[] }>(
  cases: readonly C[],
): readonly DeepReadonly<C>[] => cases.filter((one) => one.builds.includes("worker"));

/** A word read from JSON, where it is any text, as one of those the code knows. */
export function oneOf<Word extends string>(words: readonly Word[], said: string): Word {
  const known = words.find((word) => word === said);
  if (known === undefined) throw new Error(`${said} is none of ${words.join(", ")}`);
  return known;
}

/** A case gives its code as a plain string from JSON. */
export function refusalOf(code: string, values: Readonly<Record<string, string>> = {}): Refusal {
  return new Refusal({ code: oneOf(REFUSAL_CODES, code), values });
}

/** The song a pasted link leads to, as the paste reads it. */
export function pastedSong<A extends SourceMusicAppId>(musicApp: A, url: string): TrackOf<A> {
  const link = parseLink(url);
  if (link.kind !== "track" || link.musicApp !== musicApp) throw new Error(`${url} is no ${musicApp} song`);
  return { ...link, musicApp };
}

/** The data attributes of a page's `<body>`, which its script reads. */
export function bodyData(page: string): Record<string, string> {
  const body = /<body ([^>]*)>/u.exec(page)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/data-([\w-]+)="([^"]*)"/gu)].map((match) => [match[1]!, match[2]!]));
}

/** `fetch`, but a request under `prefix` waits for what `until` gives as it is made. */
export function holding(prefix: string, until: () => Promise<void>, fetch: Fetcher): Fetcher {
  return async (url, init) => {
    if (url.startsWith(prefix)) await until();
    return fetch(url, init);
  };
}

export function held(prefix: string, routes: Routes = HEALTHY): FakeFetcher & { release: () => void } {
  const fake = recordedFetcher(routes);
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  return { fetch: holding(prefix, () => released, fake.fetch), calls: fake.calls, release };
}

/** The runtime's shared cache, kept in `stored`, as far as the Worker uses it. */
export function sharedCache(): { cache: SharedCache; stored: Map<RequestInfo | URL, Response> } {
  const stored = new Map<RequestInfo | URL, Response>();
  const cache: SharedCache = {
    match: (key) => Promise.resolve(stored.get(key)?.clone()),
    put: (key, response) => {
      stored.set(key, response);
      return Promise.resolve();
    },
  };
  return { cache, stored };
}

/** The runtime's shared cache when it can be neither read nor written. */
export const BROKEN_CACHE: SharedCache = {
  match: () => Promise.reject(new Error("cache down")),
  put: () => Promise.reject(new Error("cache down")),
};

/** Apple is asked only by a paste's look, which keeps running while it is held. */
export const appleHeld = () => held("https://itunes.apple.com/");

/** What a paste that has to fail fails with. */
export async function failureOf(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending;
  } catch (error) {
    return error;
  }
  throw new Error("expected the paste to fail");
}

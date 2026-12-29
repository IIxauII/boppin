import { createExecutionContext } from "cloudflare:test";
import type { BopAnswer } from "@boppin/bop";
import { parseLink, Refusal, REFUSAL_CODES, type SourceMusicAppId, type TrackOf } from "@boppin/paste";
import type { RouterOptions } from "../src/web/types";
import { createRouter } from "../src/web/router";
import type { BopStore } from "../src/bops/bop-store";
import { log, type Log } from "../src/lib/log";
import { isolateParts } from "../src/isolate-parts";
import { lookParts } from "../src/looks/look-parts";
import { appleAccess } from "../src/music-apps/apple/apple";
import type { ItunesGate } from "../src/music-apps/apple/itunes";
import { tidalAccess, type TidalAccess } from "../src/music-apps/tidal/tidal";
import type { Looks } from "../src/looks/looks";
import type { Steps } from "../src/look-steps/look-steps";
import type { IsrcSource } from "../src/isrc-sources/isrc-sources";
import type { AnyFinder } from "../src/music-apps/finder-types";
import type { SecretValues } from "../src/lib/secrets";
import type { SourceMusicApp } from "../src/music-apps/source-music-apps";
import type { Fetcher, SharedCache } from "../src/lib/types";
import deezerSearchJson from "./fixtures/deezer-search.json?raw";
import deezerTrackJson from "./fixtures/deezer-track.json?raw";
import itunesLookupJson from "./fixtures/itunes-lookup.json?raw";
import itunesSearchJson from "./fixtures/itunes-search.json?raw";
import spotifyHtml from "./fixtures/spotify-track.html?raw";
import { withAnswersChecked } from "./answer-schemas";
import { markLooksUsed } from "./bops";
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
  readonly itunesGate: ItunesGate;
  readonly tidal?: TidalAccess;
  readonly steps?: ((inProcess: Steps) => Steps) | undefined;
  readonly finders?: readonly AnyFinder[] | undefined;
  readonly isrcSources?: readonly IsrcSource[];
  readonly sourceMusicApps?: readonly SourceMusicApp[] | undefined;
  readonly secrets?: SecretValues | undefined;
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
  const looksFor = (env: Env) => {
    markLooksUsed();
    return testLooksFor(env, parts.watched, {
      now,
      log: logTo,
      itunesGate: parts.itunesGate,
      tidal: parts.tidal,
      secrets,
      sourceMusicApps,
    });
  };
  return withAnswersChecked(createRouter({ ...parts.routerOptions(looksFor), endedVersions }));
}

const noStore = (): never => {
  throw new Error("no store");
};

export function storelessRouter(): ReturnType<typeof createRouter> {
  return withAnswersChecked(createRouter({ looksFor: noStore, suggestFor: noStore, pasteAllowed: noStore }));
}

interface TidalSearch {
  readonly data: ReadonlyArray<{
    readonly relationships: { readonly tracks: { readonly data: ReadonlyArray<{ readonly id: string }> } };
  }>;
}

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

/** With highWaterMark 0 nothing is pulled until it is read, so a body released unread shows 0 pulls. */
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

export function networkDown(): never {
  throw new TypeError("network down");
}

export function inTurn<Args extends readonly unknown[], Result>(
  ...steps: readonly ((...args: Args) => Result)[]
): (...args: Args) => Result {
  let turn = 0;
  return (...args) => steps[Math.min(turn++, steps.length - 1)]!(...args);
}

export function matched(pattern: RegExp, text: string): string {
  const match = pattern.exec(text);
  if (match === null) throw new Error(`nothing matches ${pattern}`);
  return match[1] ?? match[0];
}

export async function madeId(answer: Response): Promise<string> {
  const { bop } = await answer.clone().json<BopAnswer>();
  return matched(/^[0-9A-Za-z]{8}$/u, bop.id);
}

export function keptContext(): { ctx: ExecutionContext; kept: Promise<unknown>[] } {
  const kept: Promise<unknown>[] = [];
  const ctx = Object.assign(createExecutionContext(), {
    waitUntil: (promise: Promise<unknown>) => void kept.push(promise),
  });
  return { ctx, kept };
}

export type DeepReadonly<T> = { readonly [K in keyof T]: DeepReadonly<T[K]> };

export const forWorker = <C extends { readonly builds: readonly string[] }>(
  cases: readonly C[],
): readonly DeepReadonly<C>[] => cases.filter((one) => one.builds.includes("worker"));

export function oneOf<Word extends string>(words: readonly Word[], said: string): Word {
  const known = words.find((word) => word === said);
  if (known === undefined) throw new Error(`${said} is none of ${words.join(", ")}`);
  return known;
}

export function refusalOf(code: string, values: Readonly<Record<string, string>> = {}): Refusal {
  return new Refusal({ code: oneOf(REFUSAL_CODES, code), values });
}

export function pastedSong<A extends SourceMusicAppId>(musicApp: A, url: string): TrackOf<A> {
  const link = parseLink(url);
  if (link.kind !== "track" || link.musicApp !== musicApp) throw new Error(`${url} is no ${musicApp} song`);
  return { ...link, musicApp };
}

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

export const BROKEN_CACHE: SharedCache = {
  match: () => Promise.reject(new Error("cache down")),
  put: () => Promise.reject(new Error("cache down")),
};

export const appleHeld = () => held("https://itunes.apple.com/");

export async function failureOf(pending: Promise<unknown>): Promise<unknown> {
  try {
    await pending;
  } catch (error) {
    return error;
  }
  throw new Error("expected the paste to fail");
}

export function textPost(text: string, headers: Readonly<Record<string, string>> = {}): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ text }),
  };
}

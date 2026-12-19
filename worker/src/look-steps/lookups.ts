import { keyRejected, ThrottledError } from "../http/errors";
import { Refusal } from "@boppin/paste";
import { describe, type Log } from "../lib/log";
import { expandShortLink } from "../http/short-links";
import type { AppleAccess } from "../music-apps/apple/apple";
import { deezerLook } from "../music-apps/deezer";
import type { TidalAccess } from "../music-apps/tidal/tidal";
import type { IsrcAsk, IsrcSource, IsrcsFound } from "../isrc-sources/isrc-sources";
import { lineOf, type Line } from "../lines/line";
import { findersAtOnce, foundNothing } from "../finders/real-links";
import type { AnyFinder, LinksFound } from "../music-apps/finder-types";
import { secretsFor, type NeedsSecrets } from "../lib/secrets";
import type { Outcome, Steps } from "./look-steps";
import type { SourceMusicApp } from "../music-apps/source-music-apps";
import type { Fetcher, TrackMeta } from "../lib/types";

export interface LocalLookupOptions {
  readonly fetcher: Fetcher;
  readonly log: Log;
  readonly apple: AppleAccess;
  readonly tidal: TidalAccess;
  readonly finders: readonly AnyFinder[];
  readonly isrcSources: readonly IsrcSource[];
  readonly sourceMusicApps: readonly SourceMusicApp[];
  readonly lines: DurableObjectNamespace<Line>;
  readonly env: object;
}

export function localLookups(
  options: LocalLookupOptions,
): Pick<Steps, "expand" | "isrc" | "source" | "findLinks" | "findIsrcs"> {
  return {
    expand: (short) => outcome(options, async ({ fetcher }) => ({ track: await expandShortLink(fetcher, short) })),

    isrc: (isrc) => outcome(options, ({ fetcher }) => deezerLook(fetcher).isrc(isrc)),

    source: (track) =>
      outcome(options, ({ fetcher, count }) => {
        const musicApp = options.sourceMusicApps.find((candidate) => candidate.id === track.musicApp);
        if (musicApp === undefined) throw new Error(`unknown source music app: ${track.musicApp}`);
        return musicApp.source(track, {
          fetcher,
          apple: options.apple.forLook(fetcher, count),
          tidal: options.tidal.forLook(fetcher),
          secrets: secretsFor(options.env, musicApp),
          log: options.log,
        });
      }),

    findLinks: (finder, details) => findLinks(options, finder, details),
    findIsrcs: (source, ask) => findIsrcs(options, source, ask),
  };
}

interface Counter {
  readonly fetcher: Fetcher;
  readonly count: () => void;
  readonly calls: () => number;
}

function counting(fetcher: Fetcher): Counter {
  let calls = 0;
  const count = () => {
    calls++;
  };
  return { fetcher: (url, init) => (count(), fetcher(url, init)), count, calls: () => calls };
}

async function outcome<T>(options: LocalLookupOptions, work: (counter: Counter) => Promise<T>): Promise<Outcome<T>> {
  const counter = counting(options.fetcher);
  try {
    return { ok: true, ...(await work(counter)), calls: counter.calls() };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, refused: error.facts, calls: counter.calls() };
    options.log({ event: "lookup_failed", error: describe(error) });
    return { ok: false, refused: null, error: describe(error), calls: counter.calls() };
  }
}

async function findLinks(options: LocalLookupOptions, name: string, details: TrackMeta): Promise<LinksFound> {
  const counter = counting(options.fetcher);
  const finder = findersAtOnce(options.finders).find((candidate) => candidate.name === name);
  try {
    if (finder === undefined) throw new Error(`unknown finder: ${name}`);
    if (!finder.canRun(details)) return foundNothing(false);
    // oxlint-disable-next-line unicorn/no-array-callback-reference -- no array's `find`, and what it takes is no callback.
    const found = await finder.find(details, {
      deezer: deezerLook(counter.fetcher),
      apple: options.apple.forLook(counter.fetcher, counter.count),
      tidal: options.tidal.forLook(counter.fetcher),
      fetcher: counter.fetcher,
      secrets: secretsFor(options.env, finder),
    });
    return { ...found, failed: false, calls: counter.calls() };
  } catch (error) {
    const failed = loggedAsFailure(error, { finder: name }, finder, options.log);
    return { ...foundNothing(failed), calls: counter.calls() };
  }
}

async function findIsrcs(options: LocalLookupOptions, name: string, ask: IsrcAsk): Promise<IsrcsFound> {
  const counter = counting(options.fetcher);
  const source = options.isrcSources.find((candidate) => candidate.name === name);
  try {
    if (source === undefined) throw new Error(`unknown ISRC source: ${name}`);
    // oxlint-disable-next-line unicorn/no-array-callback-reference -- no array's `find`, and what it takes is no callback.
    const found = await source.find(ask, {
      deezer: deezerLook(counter.fetcher),
      tidal: options.tidal.forLook(counter.fetcher),
      fetcher: counter.fetcher,
      secrets: secretsFor(options.env, source),
      async line(details) {
        if (source.wait !== "queued") throw new Error(`the ISRC source ${name} has no line`);
        const answer = await lineOf(options.lines, source.line).askFirst(name, details, ask.until);
        for (let call = 0; call < answer.calls; call++) counter.count();
        if (answer.kind === "failed") throw new Error(answer.error);
        return answer.isrcs;
      },
    });
    return { ...found, failed: false, calls: counter.calls() };
  } catch (error) {
    const failed = loggedAsFailure(error, { source: name }, source, options.log);
    return { isrcs: [], links: [], details: {}, failed, calls: counter.calls() };
  }
}

/**
 * A rejected key or a busy music app isn't a failure: a finder's would repeat the look every 10 minutes for every bop,
 * and an ISRC source's would tell the person a music service isn't answering.
 */
function loggedAsFailure(
  error: unknown,
  asked: { readonly finder: string } | { readonly source: string },
  entry: NeedsSecrets | undefined,
  log: Log,
): boolean {
  if (entry !== undefined && entry.secrets.length > 0 && keyRejected(error)) {
    log({ event: "key_rejected", ...asked, status: error.status });
    return false;
  }
  if (error instanceof ThrottledError) {
    const event = "finder" in asked ? "finder_throttled" : "source_throttled";
    log({ event, ...asked, retryAfterSeconds: error.retryAfterSeconds });
    return false;
  }
  log({ event: "target_failed", ...asked, error: describe(error) });
  return true;
}

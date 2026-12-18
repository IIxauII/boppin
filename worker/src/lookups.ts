import { keyRejected, ThrottledError } from "./lib/errors";
import { Refusal } from "@boppin/paste";
import { describe, type Log } from "./lib/log";
import { expandShortLink } from "./lib/short-links";
import type { AppleAccess } from "./music-apps/apple";
import { deezerLook } from "./music-apps/deezer";
import type { TidalAccess } from "./music-apps/tidal";
import type { IsrcAsk, IsrcSource, IsrcsFound } from "./isrc-sources";
import { lineOf, type Line } from "./line";
import { findersAtOnce, foundNothing, type AnyFinder, type LinksFound } from "./real-links";
import { secretsFor } from "./secrets";
import type { Outcome, Steps } from "./look-steps";
import type { SourceMusicApp } from "./source-music-apps";
import type { Fetcher, TrackMeta } from "./types";

export interface LocalLookupOptions {
  readonly fetcher: Fetcher;
  readonly log: Log;
  readonly apple: AppleAccess;
  /** Kept for the isolate's life, as the iTunes gate is: it holds the TIDAL token. */
  readonly tidal: TidalAccess;
  /** The ones switched on. */
  readonly finders: readonly AnyFinder[];
  /** The ones switched on. */
  readonly isrcSources: readonly IsrcSource[];
  /** The ones switched on. */
  readonly sourceMusicApps: readonly SourceMusicApp[];
  /** Where a queued ISRC source's call waits. */
  readonly lines: DurableObjectNamespace<Line>;
  /** Read only for the secrets a finder, a source music app or an ISRC source names. */
  readonly env: object;
}

/** Each step never throws: a failure is in its result. */
export function localLookups(
  options: LocalLookupOptions,
): Pick<Steps, "expand" | "isrc" | "source" | "findLinks" | "findIsrcs"> {
  /** `count` is for requests made elsewhere on this lookup's behalf. */
  function counting(): { fetcher: Fetcher; count: () => void; calls: () => number } {
    let calls = 0;
    const count = () => {
      calls++;
    };
    return { fetcher: (url, init) => (count(), options.fetcher(url, init)), count, calls: () => calls };
  }

  async function outcome<T>(work: (fetcher: Fetcher, count: () => void) => Promise<T>): Promise<Outcome<T>> {
    const counter = counting();
    try {
      return { ok: true, ...(await work(counter.fetcher, counter.count)), calls: counter.calls() };
    } catch (error) {
      if (error instanceof Refusal) return { ok: false, refused: error.facts, calls: counter.calls() };
      options.log({ event: "lookup_failed", error: describe(error) });
      return { ok: false, refused: null, error: describe(error), calls: counter.calls() };
    }
  }

  async function findLinks(name: string, details: TrackMeta): Promise<LinksFound> {
    const counter = counting();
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
      // Asking again changes nothing until the key does, so it must not count as a failure: a failed
      // look is repeated every 10 minutes, for every bop.
      if (finder !== undefined && finder.secrets.length > 0 && keyRejected(error)) {
        options.log({ event: "key_rejected", finder: name, status: error.status });
        return { ...foundNothing(false), calls: counter.calls() };
      }
      // Same reason: a busy music app answers again by the next re-check.
      if (error instanceof ThrottledError) {
        options.log({ event: "finder_throttled", finder: name, retryAfterSeconds: error.retryAfterSeconds });
        return { ...foundNothing(false), calls: counter.calls() };
      }
      options.log({ event: "target_failed", finder: name, error: describe(error) });
      return { ...foundNothing(true), calls: counter.calls() };
    }
  }

  async function findIsrcs(name: string, ask: IsrcAsk): Promise<IsrcsFound> {
    const counter = counting();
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
      const noIsrc = (failed: boolean): IsrcsFound => ({
        isrcs: [],
        links: [],
        details: {},
        failed,
        calls: counter.calls(),
      });
      // A miss, not a failure, as in findLinks: a failure would tell the person a music service isn't answering.
      if (source !== undefined && source.secrets.length > 0 && keyRejected(error)) {
        options.log({ event: "key_rejected", source: name, status: error.status });
        return noIsrc(false);
      }
      if (error instanceof ThrottledError) {
        options.log({ event: "source_throttled", source: name, retryAfterSeconds: error.retryAfterSeconds });
        return noIsrc(false);
      }
      options.log({ event: "target_failed", source: name, error: describe(error) });
      return noIsrc(true);
    }
  }

  return {
    expand: (short) => outcome(async (fetcher) => ({ track: await expandShortLink(fetcher, short) })),

    isrc: (isrc) => outcome((fetcher) => deezerLook(fetcher).isrc(isrc)),

    source: (track) =>
      outcome((fetcher, count) => {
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

    findLinks,
    findIsrcs,
  };
}

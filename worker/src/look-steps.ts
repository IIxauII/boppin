import type { BopStore, PasteLook, PasteRecorded, LookResult } from "./bop-store";
import type { IsrcAsk, IsrcsFound } from "./isrc-sources";
import type { RefusalFacts, ShortRef, TrackRef } from "@boppin/paste";
import { describe, type Log } from "./lib/log";
import { localLookups, type LocalLookupOptions } from "./lookups";
import { foundNothing, type LinksFound } from "./real-links";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "./types";

/** A failed lookup carries its Refusal as a code and values, or, for any other failure, what went wrong for the logs. */
export type Outcome<T> =
  | ({ readonly ok: true } & T & { readonly calls: number })
  | { readonly ok: false; readonly refused: RefusalFacts; readonly calls: number }
  | { readonly ok: false; readonly refused: null; readonly error: string; readonly calls: number };

/**
 * Each method can run as an invocation of its own (production, through the STEPS binding, for its
 * own CPU budget) or right here (tests, local runs). Arguments and results are plain data, so they
 * cross RPC unchanged.
 *
 * Lookups (expand, isrc, source, findLinks, findIsrcs) never reject. A failure, including a cut-off
 * invocation, is in the result. Each result's `calls` counts the requests it made to music apps,
 * pages read elsewhere on its behalf included.
 *
 * Record steps (recordPaste, recordFound, recordLook) reject on failure. A failed recordPaste fails
 * the paste; the others fail only the look, after the answer. They read the same clock as the store
 * the paste calls isDue on.
 */
export interface Steps {
  readonly expand: (short: ShortRef) => Promise<Outcome<{ readonly track: TrackRef }>>;
  /** Asks Deezer: the one music app that looks up an ISRC without a key. */
  readonly isrc: (
    isrc: string,
  ) => Promise<Outcome<{ readonly track: TrackRef; readonly meta: TrackMeta; readonly link: MusicAppLink }>>;
  readonly source: (track: TrackRef) => Promise<Outcome<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>>;
  /** `finder` names one of the switched-on finders asked at once. A finder that can't run on `details` finds nothing. */
  readonly findLinks: (finder: string, details: TrackMeta) => Promise<LinksFound>;
  /** `source` names one of the switched-on ISRC sources. */
  readonly findIsrcs: (source: string, ask: IsrcAsk) => Promise<IsrcsFound>;
  readonly recordPaste: (look: PasteLook) => Promise<PasteRecorded>;
  readonly recordFound: (id: string, links: readonly MusicAppLink[]) => Promise<void>;
  readonly recordLook: (look: LookResult) => Promise<Bop | null>;
}

export interface InProcessStepsOptions extends LocalLookupOptions {
  readonly store: Pick<BopStore, "recordPaste" | "recordFound" | "recordLook">;
}

/** Built by `lookParts` (`src/look-parts.ts`), over the store and the lists of the same build. */
export function inProcessSteps(options: InProcessStepsOptions): Steps {
  const { store } = options;
  const lookups = localLookups(options);
  return {
    ...lookups,
    // Only the record operations: finding a bop is the request's own work, not a step.
    recordPaste: (look) => store.recordPaste(look),
    recordFound: (id, links) => store.recordFound(id, links),
    recordLook: (look) => store.recordLook(look),
  };
}

/**
 * A lookup reports its own failures, but the call to it can itself be refused or cut off (out of
 * CPU, say): that becomes the lookup's failure result too, so every lookup still never throws. A
 * record step that fails rejects, and fails the paste.
 */
export function bindingSteps(binding: Steps, log: Log): Steps {
  const logStepFailed = (step: string, error: unknown): string => {
    const message = describe(error);
    log({ event: "step_failed", step, error: message });
    return message;
  };
  const outcome = async <T>(step: string, call: () => Promise<Outcome<T>>): Promise<Outcome<T>> => {
    try {
      return await call();
    } catch (error) {
      return { ok: false, refused: null, error: logStepFailed(step, error), calls: 0 };
    }
  };
  return {
    expand: (short) => outcome("expand", () => binding.expand(short)),
    isrc: (isrc) => outcome("isrc", () => binding.isrc(isrc)),
    source: (track) => outcome("source", () => binding.source(track)),
    // Logged under the finder's name: each finder is a step of its own.
    findLinks: async (finder, details) => {
      try {
        return await binding.findLinks(finder, details);
      } catch (error) {
        logStepFailed(finder, error);
        return foundNothing(true);
      }
    },
    findIsrcs: async (source, ask) => {
      try {
        return await binding.findIsrcs(source, ask);
      } catch (error) {
        logStepFailed(source, error);
        return { isrcs: [], links: [], details: {}, failed: true, calls: 0 };
      }
    },
    recordPaste: (look) => binding.recordPaste(look),
    recordFound: (id, links) => binding.recordFound(id, links),
    recordLook: (look) => binding.recordLook(look),
  };
}

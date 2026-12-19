import type { BopStore, PasteLook, PasteRecorded, LookResult } from "../bops/bop-store";
import type { IsrcAsk, IsrcsFound } from "../isrc-sources/isrc-sources";
import type { RefusalFacts, ShortRef, TrackRef } from "@boppin/paste";
import { describe, type Log } from "../lib/log";
import { localLookups, type LocalLookupOptions } from "./lookups";
import { foundNothing } from "../finders/real-links";
import type { LinksFound } from "../music-apps/finder-types";
import type { Bop, MusicAppLink } from "@boppin/bop";
import type { TrackMeta } from "../lib/types";

export type Outcome<T> =
  | ({ readonly ok: true } & T & { readonly calls: number })
  | { readonly ok: false; readonly refused: RefusalFacts; readonly calls: number }
  | { readonly ok: false; readonly refused: null; readonly error: string; readonly calls: number };

/** Arguments and results are plain data, so they cross RPC unchanged. */
export interface Steps {
  readonly expand: (short: ShortRef) => Promise<Outcome<{ readonly track: TrackRef }>>;
  readonly isrc: (
    isrc: string,
  ) => Promise<Outcome<{ readonly track: TrackRef; readonly meta: TrackMeta; readonly link: MusicAppLink }>>;
  readonly source: (track: TrackRef) => Promise<Outcome<{ readonly meta: TrackMeta; readonly link: MusicAppLink }>>;
  readonly findLinks: (finder: string, details: TrackMeta) => Promise<LinksFound>;
  readonly findIsrcs: (source: string, ask: IsrcAsk) => Promise<IsrcsFound>;
  readonly recordPaste: (look: PasteLook) => Promise<PasteRecorded>;
  readonly recordFound: (id: string, links: readonly MusicAppLink[]) => Promise<void>;
  readonly recordLook: (look: LookResult) => Promise<Bop | null>;
}

export interface InProcessStepsOptions extends LocalLookupOptions {
  readonly store: Pick<BopStore, "recordPaste" | "recordFound" | "recordLook">;
}

export function inProcessSteps(options: InProcessStepsOptions): Steps {
  const { store } = options;
  const lookups = localLookups(options);
  return {
    ...lookups,
    recordPaste: (look) => store.recordPaste(look),
    recordFound: (id, links) => store.recordFound(id, links),
    recordLook: (look) => store.recordLook(look),
  };
}

/** A lookup reports its own failures, but the call to it can itself be refused or cut off (out of CPU, say). */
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

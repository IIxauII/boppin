import type { MusicAppLink } from "@boppin/bop";
import type { IsrcSource } from "../isrc-sources/isrc-sources";
import type { Log } from "../lib/log";
import type { NeedsSecrets, SecretValues } from "../lib/secrets";
import type { Fetcher, TrackMeta } from "../lib/types";
import type { AnyFinder } from "../music-apps/finder-types";

export type QueuedAnswer =
  | { readonly kind: "answered"; readonly links: readonly MusicAppLink[] }
  | { readonly kind: "failed"; readonly error: string }
  | { readonly kind: "unasked" };

export type WaitedAnswer = (
  | { readonly kind: "answered"; readonly isrcs: readonly string[] }
  | { readonly kind: "failed"; readonly error: string }
) & {
  readonly calls: number;
};

export interface LineStore {
  readonly queuedAsk: (id: string, finder: string) => Promise<TrackMeta | null>;
  readonly recordQueued: (id: string, finder: string, answer: QueuedAnswer) => Promise<void>;
}

export interface LineParts {
  readonly finders: readonly AnyFinder[];
  readonly isrcSources: readonly IsrcSource[];
  /** On the runtime's time, as a line's alarms are. */
  readonly store: () => LineStore;
  readonly secretsFor: (entry: NeedsSecrets) => SecretValues;
}

export interface LineTurn {
  readonly parts: LineParts;
  /** Must send the request with no await before it: the gap is stamped as soon as the call returns. */
  readonly fetcher: Fetcher;
  readonly log: Log;
  readonly budgetCooldownMs?: number;
}

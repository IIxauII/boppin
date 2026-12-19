import type { MusicAppLink } from "@boppin/bop";
import type { MusicAppId } from "@boppin/catalog";
import type { NeedsSecrets, SecretValues } from "../lib/secrets";
import type { Fetcher, TrackMeta } from "../lib/types";
import type { AppleLook } from "./apple/apple";
import type { DeezerLook } from "./deezer";
import type { TidalLook } from "./tidal/tidal";

export type FoundDetails = Partial<
  Pick<TrackMeta, "isrc" | "title" | "artist" | "album" | "durationMs" | "artworkUrl">
>;

export interface LinksFound {
  readonly links: readonly MusicAppLink[];
  readonly details: FoundDetails;
  readonly failed: boolean;
  readonly calls: number;
}

export interface FinderPlan {
  readonly name: string;
  readonly musicApps: readonly MusicAppId[];
  readonly canRun: (details: TrackMeta) => boolean;
}

export interface Finder extends FinderPlan, NeedsSecrets {
  readonly find: (details: TrackMeta, tools: FinderTools) => Promise<Pick<LinksFound, "links" | "details">>;
}

export interface QueuedFinder extends FinderPlan, NeedsSecrets {
  readonly queued: {
    readonly gapMs: number;
    readonly tries: number;
    readonly perDay?: number;
    readonly askAgainAfterMs?: number;
    readonly follows?: string;
  };
  /**
   * Throws `NotAnswered` when the music app refused for a reason that isn't the song's, and `BudgetSpent` when that
   * reason is its own count of the day.
   */
  readonly ask: (details: TrackMeta, fetcher: Fetcher, secrets: SecretValues) => Promise<readonly MusicAppLink[]>;
  readonly whenBudgetSpent?: (
    details: TrackMeta,
    fetcher: Fetcher,
    secrets: SecretValues,
  ) => Promise<readonly MusicAppLink[]>;
}

export type AnyFinder = Finder | QueuedFinder;

export interface FinderTools {
  readonly deezer: DeezerLook;
  readonly apple: AppleLook;
  readonly tidal: TidalLook;
  readonly fetcher: Fetcher;
  readonly secrets: SecretValues;
}

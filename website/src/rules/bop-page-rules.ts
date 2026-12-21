import type { LiveLink } from "@boppin/bop";
import { RULES } from "./look";

export interface AutoOpenReader {
  readonly savedMusicApp: string | null;
  readonly maker: boolean;
}

export interface FoundLink {
  readonly musicApp: string;
  readonly real: boolean;
}

export type ButtonShows = "search link" | "real link" | "no button";

interface BopPageRules {
  /** Times are milliseconds since the page started loading. */
  readonly autoOpens: (reader: AutoOpenReader, link: FoundLink, foundAtMs: number) => boolean;
  readonly stopsListeningAt: (doneAtMs: number | null) => number;
  readonly asksOnComingBack: (backAtMs: number, doneAtMs: number | null) => boolean;
  readonly takesAt: (reachedAtMs: number, leftAtMs: number | null, backAtMs: number | null) => number | null;
  readonly replaces: (
    link: LiveLink,
    sentAtMs: number,
    doneAtMs: number | null,
    shows: (musicApp: string) => ButtonShows,
  ) => boolean;
}

export const BOP_PAGE_RULES: BopPageRules = {
  autoOpens(reader, link, foundAtMs) {
    return (
      !reader.maker &&
      reader.savedMusicApp !== null &&
      link.musicApp === reader.savedMusicApp &&
      link.real &&
      foundAtMs < RULES.autoOpenWithin
    );
  },
  stopsListeningAt(doneAtMs) {
    return doneAtMs === null ? RULES.liveLinksFor : Math.min(doneAtMs, RULES.liveLinksFor);
  },
  asksOnComingBack(backAtMs, doneAtMs) {
    return backAtMs < BOP_PAGE_RULES.stopsListeningAt(doneAtMs);
  },
  takesAt(reachedAtMs, leftAtMs, backAtMs) {
    return leftAtMs === null || reachedAtMs < leftAtMs || (backAtMs !== null && reachedAtMs >= backAtMs)
      ? reachedAtMs
      : backAtMs;
  },
  replaces({ id, url }, sentAtMs, doneAtMs, shows) {
    return (
      sentAtMs < BOP_PAGE_RULES.stopsListeningAt(doneAtMs) &&
      url.indexOf("https://") === 0 &&
      shows(id) === "search link"
    );
  },
};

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

export interface SentLink {
  readonly musicApp: string;
  readonly url: string;
}

interface BopPageRules {
  /** Times are milliseconds since the page started loading. */
  readonly autoOpens: (reader: AutoOpenReader, link: FoundLink, foundAtMs: number) => boolean;
  readonly stopsListeningAt: (doneAtMs: number | null) => number;
  readonly linksIn: (message: unknown) => unknown[];
  readonly asksOnComingBack: (backAtMs: number, doneAtMs: number | null) => boolean;
  readonly takesAt: (reachedAtMs: number, leftAtMs: number | null, backAtMs: number | null) => number | null;
  readonly replaces: (
    link: unknown,
    sentAtMs: number,
    doneAtMs: number | null,
    shows: (musicApp: string) => ButtonShows,
  ) => link is SentLink;
}

// The page's script builds a selector from a sent link's music app id, so it takes no id outside this shape.
export const MUSIC_APP_ID_PATTERN = /^[a-z0-9-]+$/u;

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
  linksIn(message): unknown[] {
    if (typeof message !== "object" || message === null) return [];
    const { type, links } = message as { type?: unknown; links?: unknown };
    return (type === "link" || type === "snapshot") && Array.isArray(links) ? links : [];
  },
  asksOnComingBack(backAtMs, doneAtMs) {
    return backAtMs < BOP_PAGE_RULES.stopsListeningAt(doneAtMs);
  },
  takesAt(reachedAtMs, leftAtMs, backAtMs) {
    return leftAtMs === null || reachedAtMs < leftAtMs || (backAtMs !== null && reachedAtMs >= backAtMs)
      ? reachedAtMs
      : backAtMs;
  },
  replaces(link, sentAtMs, doneAtMs, shows): link is SentLink {
    if (sentAtMs >= BOP_PAGE_RULES.stopsListeningAt(doneAtMs) || typeof link !== "object" || link === null)
      return false;
    const { musicApp, url } = link as { musicApp?: unknown; url?: unknown };
    return (
      typeof musicApp === "string" &&
      MUSIC_APP_ID_PATTERN.test(musicApp) &&
      typeof url === "string" &&
      url.indexOf("https://") === 0 &&
      shows(musicApp) === "search link"
    );
  },
};

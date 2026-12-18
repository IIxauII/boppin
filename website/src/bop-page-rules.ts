import { RULES } from "./look";

interface RuleInputs {
  readonly listenMs: number;
  readonly autoOpenMs: number;
  readonly musicAppId: RegExp;
}

export interface AutoOpenReader {
  readonly savedMusicApp: string | null;
  readonly maker: boolean;
}

export interface FoundLink {
  readonly musicApp: string;
  readonly real: boolean;
}

export type ButtonShows = "search link" | "real link" | "no button";

export interface BopPageRules {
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
  ) => boolean;
}

/**
 * The page's script inlines this function's source, so it reads nothing outside its arguments and holds no named
 * function, as the Worker's bundler (keepNames) adds a call to a helper after each one that the page doesn't have.
 */
export function bopPageRules(inputs: RuleInputs): BopPageRules {
  const rules: BopPageRules = {
    autoOpens(reader, link, foundAtMs) {
      return (
        !reader.maker &&
        reader.savedMusicApp !== null &&
        link.musicApp === reader.savedMusicApp &&
        link.real &&
        foundAtMs < inputs.autoOpenMs
      );
    },
    stopsListeningAt(doneAtMs) {
      return doneAtMs === null ? inputs.listenMs : Math.min(doneAtMs, inputs.listenMs);
    },
    linksIn(message): unknown[] {
      if (typeof message !== "object" || message === null) return [];
      const { type, links } = message as { type?: unknown; links?: unknown };
      return (type === "link" || type === "snapshot") && Array.isArray(links) ? links : [];
    },
    asksOnComingBack(backAtMs, doneAtMs) {
      return backAtMs < rules.stopsListeningAt(doneAtMs);
    },
    takesAt(reachedAtMs, leftAtMs, backAtMs) {
      return leftAtMs === null || reachedAtMs < leftAtMs || (backAtMs !== null && reachedAtMs >= backAtMs)
        ? reachedAtMs
        : backAtMs;
    },
    replaces(link, sentAtMs, doneAtMs, shows) {
      if (sentAtMs >= rules.stopsListeningAt(doneAtMs) || typeof link !== "object" || link === null) return false;
      const { musicApp, url } = link as { musicApp?: unknown; url?: unknown };
      return (
        typeof musicApp === "string" &&
        inputs.musicAppId.test(musicApp) &&
        typeof url === "string" &&
        url.indexOf("https://") === 0 &&
        shows(musicApp) === "search link"
      );
    },
  };
  return rules;
}

// The page's script builds a selector from a sent link's music app id, so it takes no id outside this shape.
export const MUSIC_APP_ID_PATTERN = /^[a-z0-9-]+$/u;

const INPUTS: RuleInputs = {
  listenMs: RULES.liveLinksFor,
  autoOpenMs: RULES.autoOpenWithin,
  musicAppId: MUSIC_APP_ID_PATTERN,
};

export const BOP_PAGE_RULES = bopPageRules(INPUTS);

export function bopPageRulesScript(name: string): string {
  // Not JSON.stringify, which would turn the RegExp into {}.
  const inputs = Object.entries(INPUTS).map(
    ([key, value]: readonly [string, number | RegExp]) => `${key}: ${String(value)}`,
  );
  return `var ${name} = (${bopPageRules.toString()})({ ${inputs.join(", ")} });`;
}

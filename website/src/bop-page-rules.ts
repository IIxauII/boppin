import { RULES } from "./look";

// Rules the bop page shares with the boppin apps, pinned by the rule cases in `@boppin/bop/cases/`.

interface RuleInputs {
  readonly listenMs: number;
  readonly autoOpenMs: number;
  readonly musicAppId: RegExp;
}

/** Whose bop page it is, as Auto-open sees them. */
export interface AutoOpenReader {
  readonly savedMusicApp: string | null;
  readonly maker: boolean;
}

export interface FoundLink {
  readonly musicApp: string;
  readonly real: boolean;
}

/** What a music app's button on the page shows, if it has one. */
export type ButtonShows = "search link" | "real link" | "no button";

export interface BopPageRules {
  /** Times are milliseconds since the page started loading. */
  readonly autoOpens: (reader: AutoOpenReader, link: FoundLink, foundAtMs: number) => boolean;
  readonly stopsListeningAt: (doneAtMs: number | null) => number;
  /** The links a Live links message carries: a message of a type the page doesn't know is passed by. */
  readonly linksIn: (message: unknown) => unknown[];
  /** Coming back after the person left asks once for the links found meanwhile, while the page still listens. */
  readonly asksOnComingBack: (backAtMs: number, doneAtMs: number | null) => boolean;
  /**
   * When the page takes a link that reached it at `reachedAtMs`: one that reached it while the person was away, from
   * `leftAtMs` until `backAtMs` (null while they still are), waits for their coming back, and null is still waiting.
   */
  readonly takesAt: (reachedAtMs: number, leftAtMs: number | null, backAtMs: number | null) => number | null;
  /** `link` is whatever the socket sent. `shows` is asked only of a music app id the page could use in a selector. */
  readonly replaces: (
    link: unknown,
    sentAtMs: number,
    doneAtMs: number | null,
    shows: (musicApp: string) => ButtonShows,
  ) => boolean;
}

/**
 * The bop page's script inlines this function's source, so the page runs what the tests check. It
 * reads nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames)
 * puts a call to its own helper after each one, which the page doesn't have.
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

// The page's script builds a selector from a sent link's music app id, so it takes no id outside this
// shape. test/catalog.test.ts holds every Catalog id to it.
export const MUSIC_APP_ID_PATTERN = /^[a-z0-9-]+$/u;

const INPUTS: RuleInputs = {
  listenMs: RULES.liveLinksFor,
  autoOpenMs: RULES.autoOpenWithin,
  musicAppId: MUSIC_APP_ID_PATTERN,
};

export const BOP_PAGE_RULES = bopPageRules(INPUTS);

/** For a page script: a `var` holding the rules, run from the same source. A number and a RegExp each write themselves as a literal. */
export function bopPageRulesScript(name: string): string {
  const inputs = Object.entries(INPUTS).map(
    ([key, value]: readonly [string, number | RegExp]) => `${key}: ${String(value)}`,
  );
  return `var ${name} = (${bopPageRules.toString()})({ ${inputs.join(", ")} });`;
}

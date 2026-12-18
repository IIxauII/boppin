import { RULES } from "./look";

// How a cover is tried, which boppin.de shares with the boppin apps, pinned by `@boppin/bop/cases/covers.json`.

export type CoverFor = "Suggestion" | "sleeve";

export interface Cover {
  readonly for: CoverFor;
  readonly shows: "the empty sleeve" | "the drawn record" | "the cover";
  /** Tries started so far. */
  readonly tries: number;
  readonly nextTryAt: number | null;
}

interface CoverInputs {
  readonly suggestionTries: number;
  readonly sleeveTries: number;
  readonly apartMs: number;
}

export interface CoverRules {
  /** The first try starts at `now`, where there is an address. */
  readonly start: (place: CoverFor, address: boolean) => Cover;
  readonly loaded: (cover: Cover) => Cover;
  readonly failed: (cover: Cover, now: number) => Cover;
  /** The cover at `now`: a try that is due has started. */
  readonly clock: (cover: Cover, now: number) => Cover;
}

/**
 * The pages' scripts inline this function's source, so the page runs what the tests check. It reads
 * nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames) puts a
 * call to its own helper after each one, which the page doesn't have.
 */
export function coverRules(inputs: CoverInputs): CoverRules {
  return {
    // While a Suggestion's cover loads the empty sleeve shows; the sleeve's drawn record shows until its cover is there.
    start(place, address) {
      if (!address) return { for: place, shows: "the drawn record", tries: 0, nextTryAt: null };
      return {
        for: place,
        shows: place === "Suggestion" ? "the empty sleeve" : "the drawn record",
        tries: 1,
        nextTryAt: null,
      };
    },
    loaded(cover) {
      return Object.assign({}, cover, { shows: "the cover", nextTryAt: null });
    },
    failed(cover, now) {
      const most = cover.for === "Suggestion" ? inputs.suggestionTries : inputs.sleeveTries;
      return Object.assign({}, cover, {
        shows: "the drawn record",
        nextTryAt: cover.tries < most ? now + inputs.apartMs : null,
      });
    },
    clock(cover, now) {
      if (cover.nextTryAt === null || now < cover.nextTryAt) return cover;
      return Object.assign({}, cover, { tries: cover.tries + 1, nextTryAt: null });
    },
  };
}

const INPUTS: CoverInputs = {
  suggestionTries: RULES.suggestionCoverTries,
  sleeveTries: RULES.sleeveCoverTries,
  apartMs: RULES.sleeveCoverApart,
};

export const COVER_RULES = coverRules(INPUTS);

/** For a page script: a `var` holding the rules, run from the same source. */
export function coverRulesScript(name: string): string {
  return `var ${name} = (${coverRules.toString()})(${JSON.stringify(INPUTS)});`;
}

/**
 * For a page script: `${name}(tried, retry)` calls `retry` with the cover once its next try has started, if it
 * has one, by the rules in the page's `var` `rules`. A timer can fire a little before its time as
 * performance.now() counts it: then it waits on.
 */
export function coverRetryScript(name: string, rules: string): string {
  return `function ${name}(tried, retry) {
  if (tried.nextTryAt === null) return;
  setTimeout(function () {
    var due = ${rules}.clock(tried, performance.now());
    if (due.tries === tried.tries) ${name}(tried, retry);
    else retry(due);
  }, Math.max(0, tried.nextTryAt - performance.now()));
}`;
}

import { RULES } from "./look";

export type CoverFor = "Suggestion" | "sleeve";

export interface Cover {
  readonly for: CoverFor;
  readonly shows: "the empty sleeve" | "the drawn record" | "the cover";
  readonly tries: number;
  readonly nextTryAt: number | null;
}

interface CoverInputs {
  readonly suggestionTries: number;
  readonly sleeveTries: number;
  readonly apartMs: number;
}

export interface CoverRules {
  readonly start: (place: CoverFor, address: boolean) => Cover;
  readonly loaded: (cover: Cover) => Cover;
  readonly failed: (cover: Cover, now: number) => Cover;
  readonly clock: (cover: Cover, now: number) => Cover;
}

/**
 * The pages' scripts inline this function's source, so it reads nothing outside its arguments and holds no named
 * function, as the Worker's bundler (keepNames) adds a call to a helper after each one that the page doesn't have.
 */
export function coverRules(inputs: CoverInputs): CoverRules {
  return {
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

export function coverRulesScript(name: string): string {
  return `var ${name} = (${coverRules.toString()})(${JSON.stringify(INPUTS)});`;
}

/** A timer can fire a little before its time as performance.now() counts it: then it waits on. */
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

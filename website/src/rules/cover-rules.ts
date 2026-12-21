import { RULES } from "./look";

export type CoverFor = "Suggestion" | "sleeve";

export interface Cover {
  readonly for: CoverFor;
  readonly shows: "the empty sleeve" | "the drawn record" | "the cover";
  readonly tries: number;
  readonly nextTryAt: number | null;
}

interface CoverRules {
  readonly start: (place: CoverFor, address: boolean) => Cover;
  readonly loaded: (cover: Cover) => Cover;
  readonly failed: (cover: Cover, now: number) => Cover;
  readonly clock: (cover: Cover, now: number) => Cover;
}

export const COVER_RULES: CoverRules = {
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
    const most = cover.for === "Suggestion" ? RULES.suggestionCoverTries : RULES.sleeveCoverTries;
    return Object.assign({}, cover, {
      shows: "the drawn record",
      nextTryAt: cover.tries < most ? now + RULES.sleeveCoverApart : null,
    });
  },
  clock(cover, now) {
    if (cover.nextTryAt === null || now < cover.nextTryAt) return cover;
    return Object.assign({}, cover, { tries: cover.tries + 1, nextTryAt: null });
  },
};

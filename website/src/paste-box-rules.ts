import { ISRC_PATTERN, LINK_PATTERN, SUGGEST_MIN_CHARS } from "@boppin/paste";

// Rules the Paste box shares with the boppin apps, pinned by the rule cases in libs/paste/cases/.

interface Limits {
  minLetters: number;
  link: RegExp;
  isrc: RegExp;
}

/** What the box does by itself with text that just arrived in it. */
export type Arrival = "bop" | "link row" | "isrc row" | "no row";

export interface PasteBoxRules {
  isLink(text: string): boolean;
  songsAskedFor(text: string): string | null;
  onArrival(text: string, arrived: "typed" | "pasted"): Arrival;
}

/**
 * The landing script inlines this function's source, so the page runs what the tests check. It
 * reads nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames)
 * puts a call to its own helper after each one, which the page doesn't have.
 */
export function pasteBoxRules(limits: Limits): PasteBoxRules {
  const rules: PasteBoxRules = {
    // A bare host and path is not a link here: telling a known host from will.i.am takes the
    // server's list, so it goes as words and the server's answer may still give it the link's row.
    isLink(text) {
      return limits.link.test(text) || text.indexOf("spotify:") === 0 || limits.isrc.test(text);
    },
    songsAskedFor(text) {
      const words = text.trim();
      return Array.from(words).length < limits.minLetters || rules.isLink(words) ? null : words;
    },
    onArrival(text, arrived) {
      const trimmed = text.trim();
      if (!rules.isLink(trimmed)) return "no row";
      if (arrived === "pasted") return "bop";
      return limits.isrc.test(trimmed) ? "isrc row" : "link row";
    },
  };
  return rules;
}

const LIMITS = { minLetters: SUGGEST_MIN_CHARS, link: LINK_PATTERN, isrc: ISRC_PATTERN };

export const PASTE_BOX_RULES = pasteBoxRules(LIMITS);

/** For a page script: a `var` holding the rules, run from the same source. */
export function pasteBoxRulesScript(name: string): string {
  return `var ${name} = (${pasteBoxRules.toString()})({ minLetters: ${LIMITS.minLetters}, link: ${LIMITS.link}, isrc: ${LIMITS.isrc} });`;
}

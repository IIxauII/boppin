import { ISRC_PATTERN, LINK_PATTERN, LONGEST_PASTE, SUGGEST_MIN_CHARS } from "@boppin/paste";

interface RuleInputs {
  readonly minLetters: number;
  readonly longest: number;
  readonly link: RegExp;
  readonly isrc: RegExp;
}

export type Arrived = "typed" | "pasted";

export type OnArrival = "bop" | "link row" | "isrc row" | "no row";

export interface PasteBoxRules {
  readonly takes: (text: string) => boolean;
  readonly isLink: (text: string) => boolean;
  readonly songsAskedFor: (text: string) => string | null;
  readonly onArrival: (text: string, arrived: Arrived) => OnArrival;
}

/**
 * The page inlines this function's source, so it reads nothing outside its arguments and holds no named function: the
 * Worker's bundler (keepNames) puts a call to its own helper after each one, which the page doesn't have.
 */
export function pasteBoxRules(inputs: RuleInputs): PasteBoxRules {
  const rules: PasteBoxRules = {
    takes(text) {
      return text.length <= inputs.longest;
    },
    // A bare host and path is not a link here: telling a known host from will.i.am takes the server's list.
    isLink(text) {
      return inputs.link.test(text) || text.indexOf("spotify:") === 0 || inputs.isrc.test(text);
    },
    songsAskedFor(text) {
      const words = text.trim();
      return !rules.takes(text) || Array.from(words).length < inputs.minLetters || rules.isLink(words) ? null : words;
    },
    onArrival(text, arrived) {
      const trimmed = text.trim();
      if (!rules.takes(text) || !rules.isLink(trimmed)) return "no row";
      if (arrived === "pasted") return "bop";
      return inputs.isrc.test(trimmed) ? "isrc row" : "link row";
    },
  };
  return rules;
}

const INPUTS: RuleInputs = {
  minLetters: SUGGEST_MIN_CHARS,
  longest: LONGEST_PASTE,
  link: LINK_PATTERN,
  isrc: ISRC_PATTERN,
};

export const PASTE_BOX_RULES = pasteBoxRules(INPUTS);

/** `String` writes a number and a RegExp as a literal, where JSON has no RegExp. */
export function pasteBoxRulesScript(name: string): string {
  const inputs = Object.entries(INPUTS).map(
    ([key, value]: readonly [string, number | RegExp]) => `${key}: ${String(value)}`,
  );
  return `var ${name} = (${pasteBoxRules.toString()})({ ${inputs.join(", ")} });`;
}

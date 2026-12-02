import { ISRC_PATTERN, LINK_PATTERN, SUGGEST_MIN_CHARS } from "@boppin/paste";

// Rules the Paste box shares with the boppin apps, pinned by the rule cases in `@boppin/paste/cases/`.

interface RuleInputs {
  minLetters: number;
  link: RegExp;
  isrc: RegExp;
}

export type Arrived = "typed" | "pasted";

/** What the box does by itself with text that just arrived in it. */
export type OnArrival = "bop" | "link row" | "isrc row" | "no row";

export interface PasteBoxRules {
  isLink(text: string): boolean;
  songsAskedFor(text: string): string | null;
  onArrival(text: string, arrived: Arrived): OnArrival;
}

/**
 * The landing script inlines this function's source, so the page runs what the tests check. It
 * reads nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames)
 * puts a call to its own helper after each one, which the page doesn't have.
 */
export function pasteBoxRules(inputs: RuleInputs): PasteBoxRules {
  const rules: PasteBoxRules = {
    // A bare host and path is not a link here: telling a known host from will.i.am takes the
    // server's list, so it goes as words and the server's answer may still give it the link's row.
    isLink(text) {
      return inputs.link.test(text) || text.indexOf("spotify:") === 0 || inputs.isrc.test(text);
    },
    // The server holds a call to the same letters: this only saves the request.
    songsAskedFor(text) {
      const words = text.trim();
      return Array.from(words).length < inputs.minLetters || rules.isLink(words) ? null : words;
    },
    onArrival(text, arrived) {
      const trimmed = text.trim();
      if (!rules.isLink(trimmed)) return "no row";
      if (arrived === "pasted") return "bop";
      return inputs.isrc.test(trimmed) ? "isrc row" : "link row";
    },
  };
  return rules;
}

const INPUTS: RuleInputs = { minLetters: SUGGEST_MIN_CHARS, link: LINK_PATTERN, isrc: ISRC_PATTERN };

export const PASTE_BOX_RULES = pasteBoxRules(INPUTS);

/** For a page script: a `var` holding the rules, run from the same source. A number and a RegExp each write themselves as a literal. */
export function pasteBoxRulesScript(name: string): string {
  const inputs = Object.entries(INPUTS).map(([key, value]) => `${key}: ${String(value)}`);
  return `var ${name} = (${pasteBoxRules.toString()})({ ${inputs.join(", ")} });`;
}

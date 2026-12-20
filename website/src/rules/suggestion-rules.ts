import { partsSource } from "./inlined-rules";
import { PASTE_BOX_RULES, type Arrived, type PasteBoxRules } from "./paste-box-rules";

export type Holds =
  | "nothing"
  | "songs"
  | "link row"
  | "isrc row"
  | "songSearchFinding"
  | "songSearchNone"
  | "songSearchShort"
  | "songSearchEmpty"
  | "songSearchLimit"
  | "songSearchDown";

export interface Suggestions {
  readonly box: string;
  readonly holds: Holds;
  readonly rowsFor: string | null;
  readonly open: boolean;
  readonly asking: string | null;
  readonly pausing: boolean;
}

export type SuggestionsAnswer = "songs" | "no songs" | "no answer" | "limit" | "down" | "paste";

export interface Step {
  readonly suggestions: Suggestions;
  readonly ask: string | null;
  readonly bops: "the row" | "the box" | null;
}

export interface SuggestionRules {
  readonly closed: (box: string) => Suggestions;
  readonly arrived: (suggestions: Suggestions, text: string, arrived: Arrived) => Suggestions;
  readonly paused: (suggestions: Suggestions) => Step;
  readonly answered: (suggestions: Suggestions, words: string, answer: SuggestionsAnswer) => Suggestions;
  readonly enter: (suggestions: Suggestions, noteShows: boolean) => Step;
  readonly escape: (suggestions: Suggestions) => Suggestions;
  readonly focused: (suggestions: Suggestions) => Suggestions;
  readonly shows: (suggestions: Suggestions) => Holds;
}

// Inlined into a page script: each function below holds no named function and reads only its arguments
// (src/rules/inlined-rules.ts).

function suggestionArrivals(pasteBox: PasteBoxRules): Pick<SuggestionRules, "closed" | "arrived"> {
  const arrivals: ReturnType<typeof suggestionArrivals> = {
    closed(box) {
      return { box, holds: "nothing", rowsFor: null, open: false, asking: null, pausing: false };
    },
    arrived(suggestions, text, arrived) {
      const arrival = pasteBox.onArrival(text, arrived);
      if (arrival === "link row" || arrival === "isrc row") {
        return { box: text, holds: arrival, rowsFor: text.trim(), open: true, asking: null, pausing: false };
      }
      const words = pasteBox.songsAskedFor(text);
      if (words === null) return arrivals.closed(text);
      const at = Object.assign({}, suggestions, { box: text });
      if (words === suggestions.rowsFor && (suggestions.holds === "songs" || suggestions.holds === "songSearchNone"))
        return Object.assign(at, { open: true, asking: null, pausing: false });
      if (words === suggestions.asking) return at;
      // The limit's and Deezer's notes are about the moment, not the text, so new words keep them.
      const kept =
        suggestions.holds === "songs" ||
        suggestions.holds === "songSearchLimit" ||
        suggestions.holds === "songSearchDown";
      return Object.assign(at, {
        holds: kept ? suggestions.holds : "nothing",
        rowsFor: kept ? suggestions.rowsFor : null,
        asking: words,
        pausing: true,
      });
    },
  };
  return arrivals;
}

function suggestionAnswers(pasteBox: PasteBoxRules): Pick<SuggestionRules, "paused" | "answered"> {
  return {
    paused(suggestions) {
      if (!suggestions.pausing || suggestions.asking === null) return { suggestions, ask: null, bops: null };
      return { suggestions: Object.assign({}, suggestions, { pausing: false }), ask: suggestions.asking, bops: null };
    },
    answered(suggestions, words, answer) {
      if (suggestions.asking !== words || suggestions.pausing) return suggestions;
      const at = Object.assign({}, suggestions, { asking: null, open: true });
      if (answer === "no answer") return Object.assign(at, { holds: "nothing", rowsFor: null, open: suggestions.open });
      if (answer === "limit" || answer === "down")
        return Object.assign(at, { holds: answer === "limit" ? "songSearchLimit" : "songSearchDown", rowsFor: null });
      if (answer === "paste")
        return Object.assign(at, {
          holds: pasteBox.onArrival(words, "typed") === "isrc row" ? "isrc row" : "link row",
          rowsFor: words,
        });
      return Object.assign(at, { holds: answer === "songs" ? "songs" : "songSearchNone", rowsFor: words });
    },
  };
}

function suggestionEnter(pasteBox: PasteBoxRules): Pick<SuggestionRules, "enter"> {
  return {
    // A bop is only made from a row the person has seen, or of a link asked for already, so Enter picks only while the
    // rows are for the box's text, and asks again for a link boppin just refused.
    enter(suggestions, noteShows) {
      const text = suggestions.box;
      if (!pasteBox.takes(text)) return { suggestions, ask: null, bops: null };
      const trimmed = text.trim();
      if (noteShows && pasteBox.isLink(trimmed)) return { suggestions, ask: null, bops: "the box" };
      const words = pasteBox.songsAskedFor(text);
      const key = pasteBox.isLink(trimmed) ? trimmed : words;
      const rows =
        suggestions.holds === "songs" || suggestions.holds === "link row" || suggestions.holds === "isrc row";
      if (rows && key !== null && key === suggestions.rowsFor) {
        return suggestions.open
          ? { suggestions, ask: null, bops: "the row" }
          : { suggestions: Object.assign({}, suggestions, { open: true }), ask: null, bops: null };
      }
      const arrival = pasteBox.onArrival(text, "typed");
      const shown = { box: text, open: true, asking: null, pausing: false };
      if (arrival === "link row" || arrival === "isrc row")
        return { suggestions: Object.assign(shown, { holds: arrival, rowsFor: trimmed }), ask: null, bops: null };
      const note: Holds = trimmed === "" ? "songSearchEmpty" : "songSearchShort";
      if (words === null)
        return { suggestions: Object.assign(shown, { holds: note, rowsFor: null }), ask: null, bops: null };
      if (suggestions.holds === "songSearchNone" && suggestions.rowsFor === words)
        return { suggestions: Object.assign({}, suggestions, { open: true }), ask: null, bops: null };
      const asked = suggestions.asking === words && !suggestions.pausing;
      return {
        suggestions: Object.assign(shown, { holds: "songSearchFinding", rowsFor: null, asking: words }),
        ask: asked ? null : words,
        bops: null,
      };
    },
  };
}

function suggestionPanel(): Pick<SuggestionRules, "escape" | "focused" | "shows"> {
  return {
    escape(suggestions) {
      return Object.assign({}, suggestions, { open: false });
    },
    focused(suggestions) {
      return Object.assign({}, suggestions, { open: suggestions.holds !== "nothing" });
    },
    shows(suggestions) {
      return suggestions.open ? suggestions.holds : "nothing";
    },
  };
}

const PARTS = { suggestionArrivals, suggestionAnswers, suggestionEnter, suggestionPanel } as const;

function suggestionRules(pasteBox: PasteBoxRules, parts: typeof PARTS): SuggestionRules {
  return Object.assign(
    parts.suggestionArrivals(pasteBox),
    parts.suggestionAnswers(pasteBox),
    parts.suggestionEnter(pasteBox),
    parts.suggestionPanel(),
  );
}

export const SUGGESTION_RULES = suggestionRules(PASTE_BOX_RULES, PARTS);

export function suggestionRulesScript(name: string, pasteBoxRules: string): string {
  return `var ${name} = (${suggestionRules.toString()})(${pasteBoxRules}, ${partsSource(PARTS)});`;
}

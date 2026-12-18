import { partsSource } from "./inlined-rules";
import { PASTE_BOX_RULES, type Arrived, type PasteBoxRules } from "./paste-box-rules";

// The Suggestions' rule, which boppin.de shares with the boppin apps, pinned by `@boppin/paste/cases/suggestions.json`.
// The page's script keeps the rows' markup; this keeps what they are and what is asked for.

/** What the panel holds: songs, the link's row, a note by its text's name, or nothing. */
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
  box: string;
  holds: Holds;
  /** The text the songs, the link's row or none found are for: the words asked for, or the link. */
  rowsFor: string | null;
  /** The panel shows what it holds. Escape and a pick close it; on boppin.de losing the focus doesn't. */
  open: boolean;
  /** The words waiting for the pause, or asked for and not answered yet. */
  asking: string | null;
  /** The pause after the last keystroke runs: `asking` isn't asked for yet. */
  pausing: boolean;
}

/** `limit` is the visitor's limit, `down` Deezer not answering, `paste` text the Worker calls a paste. */
export type SuggestionsAnswer = "songs" | "no songs" | "no answer" | "limit" | "down" | "paste";

/** `ask`: the words to ask for now. `picks`: Enter picks the highlighted row. */
export interface Step {
  suggestions: Suggestions;
  ask: string | null;
  picks: boolean;
}

export interface SuggestionRules {
  /** Nothing shows or is asked for: at the start, and after the clear button, a pick or a paste's wait. */
  closed(box: string): Suggestions;
  arrived(suggestions: Suggestions, text: string, arrived: Arrived): Suggestions;
  paused(suggestions: Suggestions): Step;
  /** An answer for `words`, dropped unless they are still asked for. */
  answered(suggestions: Suggestions, words: string, answer: SuggestionsAnswer): Suggestions;
  /** Enter, which changes nothing while a refusal's note shows. */
  enter(suggestions: Suggestions, noteShows: boolean): Step;
  escape(suggestions: Suggestions): Suggestions;
  focused(suggestions: Suggestions): Suggestions;
  shows(suggestions: Suggestions): Holds;
}

// The landing script inlines the source of each function below, so the page runs what the tests check. Each reads
// nothing outside its arguments, and holds no named function: the Worker's bundler (keepNames) puts a call to its own
// helper after each one, which the page doesn't have.

/** What text in the box does: it shows its row, or is asked for after the pause. */
function suggestionArrivals(pasteBox: PasteBoxRules): Pick<SuggestionRules, "closed" | "arrived"> {
  const arrivals: ReturnType<typeof suggestionArrivals> = {
    closed(box) {
      return { box, holds: "nothing", rowsFor: null, open: false, asking: null, pausing: false };
    },
    // Songs for other words stay until new ones come, and so do the limit's and Deezer's notes, which
    // are for the time; any other note is for the text it was shown for. Words asked for are trimmed,
    // so added white space keeps what shows and asks nothing. Back on the words the rows are for, as after an
    // undone keystroke, the words typed meanwhile are no longer asked for.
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

/** What is asked for once the pause ends, and what its answer does. */
function suggestionAnswers(pasteBox: PasteBoxRules): Pick<SuggestionRules, "paused" | "answered"> {
  return {
    paused(suggestions) {
      if (!suggestions.pausing || suggestions.asking === null) return { suggestions, ask: null, picks: false };
      return { suggestions: Object.assign({}, suggestions, { pausing: false }), ask: suggestions.asking, picks: false };
    },
    // No answer shows nothing, and Enter on the same words asks again.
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
    // A bop is only made from a row the person has seen, so Enter picks the highlighted row only while the
    // rows are for the text now in the box; before that it asks for them, or says why it can't.
    enter(suggestions, noteShows) {
      const text = suggestions.box;
      const nothing = { suggestions, ask: null, picks: false };
      if (noteShows || !pasteBox.takes(text)) return nothing;
      const trimmed = text.trim();
      const words = pasteBox.songsAskedFor(text);
      const key = pasteBox.isLink(trimmed) ? trimmed : words;
      const rows =
        suggestions.holds === "songs" || suggestions.holds === "link row" || suggestions.holds === "isrc row";
      if (rows && key !== null && key === suggestions.rowsFor) {
        return suggestions.open
          ? { suggestions, ask: null, picks: true }
          : { suggestions: Object.assign({}, suggestions, { open: true }), ask: null, picks: false };
      }
      const arrival = pasteBox.onArrival(text, "typed");
      const shown = { box: text, open: true, asking: null, pausing: false };
      if (arrival === "link row" || arrival === "isrc row")
        return { suggestions: Object.assign(shown, { holds: arrival, rowsFor: trimmed }), ask: null, picks: false };
      const note: Holds = trimmed === "" ? "songSearchEmpty" : "songSearchShort";
      if (words === null)
        return { suggestions: Object.assign(shown, { holds: note, rowsFor: null }), ask: null, picks: false };
      if (suggestions.holds === "songSearchNone" && suggestions.rowsFor === words)
        return { suggestions: Object.assign({}, suggestions, { open: true }), ask: null, picks: false };
      const asked = suggestions.asking === words && !suggestions.pausing;
      return {
        suggestions: Object.assign(shown, { holds: "songSearchFinding", rowsFor: null, asking: words }),
        ask: asked ? null : words,
        picks: false,
      };
    },
  };
}

/** Whether the panel shows what it holds. */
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

const PARTS = { suggestionArrivals, suggestionAnswers, suggestionEnter, suggestionPanel };

function suggestionRules(pasteBox: PasteBoxRules, parts: typeof PARTS): SuggestionRules {
  return Object.assign(
    parts.suggestionArrivals(pasteBox),
    parts.suggestionAnswers(pasteBox),
    parts.suggestionEnter(pasteBox),
    parts.suggestionPanel(),
  );
}

export const SUGGESTION_RULES = suggestionRules(PASTE_BOX_RULES, PARTS);

/** For a page script: a `var` holding the rules, run from the same source on the page's `pasteBoxRules`. */
export function suggestionRulesScript(name: string, pasteBoxRules: string): string {
  return `var ${name} = (${suggestionRules.toString()})(${pasteBoxRules}, ${partsSource(PARTS)});`;
}

import { expect } from "vitest";
import suggestions from "@boppin/paste/cases/suggestions.json";
import { PASTE_BOX_RULES, type Arrived } from "../../src/paste-box-rules";
import { SUGGESTION_RULES, type Holds } from "../../src/suggestion-rules";
import { WAIT_RULES } from "../../src/wait-rules";
import { quoted, eachCase, REASON, type Rule } from "./rule-case";

type SuggestionsStep = { comes: "typed" | "pasted"; text: string } | { comes: Exclude<string, "typed" | "pasted"> };

// A wait runs beside the Suggestions: a case's refusal and its note are the wait's, which a pick or a paste starts.
eachCase(
  "the Suggestions (suggestions.json)",
  suggestions as Rule<{
    then: SuggestionsStep[];
    shows: Holds;
    note: "the reason" | null;
    box: string;
    asked: string[];
  }>,
  ({ then, shows, note }) =>
    `${then.map((step) => ("text" in step ? `${step.comes} ${quoted(step.text)}` : step.comes)).join(", ")} → shows ${shows}${note === null ? "" : ", the note"}`,
  ({ then, ...holds }) => {
    let shown = SUGGESTION_RULES.closed("");
    let wait = WAIT_RULES.atRest("");
    const asked: string[] = [];
    const pick = (): void => {
      const picked = shown.holds === "songs" ? "the first song" : shown.rowsFor;
      if (picked === null) throw new Error("nothing to pick");
      shown = SUGGESTION_RULES.closed(shown.box);
      wait = WAIT_RULES.start(wait, 0, shown.box, picked, null);
    };
    for (const step of then) {
      if ("text" in step) {
        const arrived: Arrived = step.comes === "pasted" ? "pasted" : "typed";
        wait = WAIT_RULES.changed(wait, step.text);
        shown = SUGGESTION_RULES.arrived(shown, step.text, arrived);
        if (PASTE_BOX_RULES.onArrival(step.text, arrived) === "bop") {
          shown = SUGGESTION_RULES.closed(step.text);
          wait = WAIT_RULES.start(wait, 0, step.text, step.text, null);
        }
      } else if (step.comes === "the pause") {
        const paused = SUGGESTION_RULES.paused(shown);
        shown = paused.suggestions;
        if (paused.ask !== null) asked.push(paused.ask);
      } else if (step.comes === "songs" || step.comes === "no songs" || step.comes === "no answer") {
        shown = SUGGESTION_RULES.answered(shown, asked.at(-1) ?? "", step.comes);
      } else if (step.comes === "a pick") pick();
      else if (step.comes === "a refusal")
        wait = WAIT_RULES.answer(wait, wait.wait, 0, { refused: REASON, canRetry: false });
      else if (step.comes === "Enter") {
        const entered = SUGGESTION_RULES.enter(shown, WAIT_RULES.shows(wait).note !== null);
        shown = entered.suggestions;
        if (entered.ask !== null) asked.push(entered.ask);
        if (entered.picks) pick();
      } else if (step.comes === "Escape") shown = SUGGESTION_RULES.escape(shown);
      else if (step.comes === "the clear button") {
        shown = SUGGESTION_RULES.closed("");
        wait = WAIT_RULES.changed(wait, "");
      } else if (step.comes === "getting the focus") shown = SUGGESTION_RULES.focused(shown);
      else if (step.comes !== "losing the focus" && step.comes !== "most of the pause")
        throw new Error(`no step ${step.comes}`);
    }
    expect({
      shows: SUGGESTION_RULES.shows(shown),
      note: WAIT_RULES.shows(wait).note === null ? null : REASON,
      box: shown.box,
      asked,
    }).toEqual(holds);
  },
);

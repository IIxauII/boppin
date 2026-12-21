import { RULES } from "../rules/look";
import { SUGGESTION_RULES, type Holds, type Suggestions } from "../rules/suggestion-rules";
import { pageSays } from "./page-says";
import { refusalSays } from "./refusal-says";
import type { SuggestionPanel } from "./suggestion-panel";
import { revealPanel } from "./suggestion-place";
import { clearRows, highlight, highlightedRow, setLinkRow, suggestionRows } from "./suggestion-rows";

const NOTES: Readonly<Partial<Record<Extract<Holds, string>, string>>> = {
  songSearchFinding: "note-finding",
  songSearchNone: "note-none",
  songSearchEmpty: "note-empty",
};

function noteFor(holds: Holds): string {
  if (typeof holds === "object") return refusalSays(holds);
  if (holds === "songSearchShort")
    return refusalSays({ code: holds, values: { letters: String(RULES.songSearchLetters) }, pasteInstead: null });
  const name = NOTES[holds];
  return name === undefined ? "" : pageSays(name);
}

function drawNote({ note, status }: SuggestionPanel, holds: Holds): void {
  const text = noteFor(holds);
  note.textContent = text;
  note.hidden = text === "";
  note.classList.toggle("finding", holds === "songSearchFinding");
  if (status.textContent.trim() !== text) status.textContent = text;
}

// A status region is read out only when its text changes, so the same note again gets a space.
export function sayNoteAgain({ status }: SuggestionPanel, suggested: Suggestions, before: string): void {
  const text = noteFor(SUGGESTION_RULES.shows(suggested));
  if (text === "" || before.trim() !== text) return;
  status.textContent = before === text ? `${text}\u{A0}` : text;
}

export function drawSuggestions(shown: SuggestionPanel, suggested: Suggestions): void {
  const { holds, rowsFor } = suggested;
  if (holds === "link row" || holds === "isrc row") setLinkRow(shown, rowsFor ?? "", holds);
  else if (holds !== "songs") clearRows(shown);
  drawNote(shown, holds);
  const [first] = suggestionRows(shown);
  const open = SUGGESTION_RULES.shows(suggested) !== "nothing";
  shown.panel.hidden = !open;
  shown.input.setAttribute("aria-expanded", open && first ? "true" : "false");
  if (!open || !first) highlight(shown, null);
  else if (!highlightedRow(shown)) highlight(shown, first);
  if (open) revealPanel(shown);
}

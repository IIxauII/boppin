import { TIMES } from "../rules/look";
import { SUGGESTION_RULES, type Suggestions } from "../rules/suggestion-rules";
import { askForSongs } from "./ask-for-songs";
import { closest } from "./closest";
import { drawSuggestions, sayNoteAgain } from "./draw-suggestions";
import type { Box, PasteBox, SuggestionsByTheBox } from "./paste-box";
import { retrySuggestionCovers } from "./suggestion-covers";
import { addSuggestionPanel, type SuggestionPanel } from "./suggestion-panel";
import { revealPanel } from "./suggestion-place";
import { highlight, highlightedRow, rowByArrow, setRows, suggestionRows } from "./suggestion-rows";

interface Asked {
  readonly words: string;
  readonly call: AbortController;
}

let suggested = SUGGESTION_RULES.closed("");
let pauseTimer = 0;
let pending: Asked | null = null;

function move(shown: SuggestionPanel, next: Suggestions, keystroke = false): void {
  suggested = next;
  if (!suggested.pausing || keystroke) clearTimeout(pauseTimer);
  if (suggested.pausing && keystroke) {
    pauseTimer = setTimeout(() => {
      paused(shown);
    }, TIMES.suggestionsPause);
  }
  if (pending && pending.words !== suggested.asking) {
    pending.call.abort();
    pending = null;
  }
  drawSuggestions(shown, suggested);
}

function paused(shown: SuggestionPanel): void {
  const step = SUGGESTION_RULES.paused(suggested);
  move(shown, step.suggestions);
  if (step.ask !== null) void ask(shown, step.ask);
}

async function ask(shown: SuggestionPanel, words: string): Promise<void> {
  const asked: Asked = { words, call: new AbortController() };
  pending = asked;
  const { kind, markup } = await askForSongs(words, asked.call.signal);
  if (pending !== asked) return;
  pending = null;
  const next = SUGGESTION_RULES.answered(suggested, words, kind);
  if (next.holds === "songs" && next.rowsFor === words) setRows(shown, markup, words);
  move(shown, next);
}

function close(shown: SuggestionPanel): void {
  move(shown, SUGGESTION_RULES.closed(shown.input.value));
}

function pick(shown: SuggestionPanel, pasteBox: PasteBox, row: HTMLElement): void {
  close(shown);
  pasteBox.bop(row.dataset.link ?? "", row.querySelector("img.song-cover")?.getAttribute("src") ?? null);
}

function enter(shown: SuggestionPanel, pasteBox: PasteBox, noteShows: boolean): boolean {
  const { input, status } = shown;
  input.focus();
  // The browser may have put text back on back/forward with no input event.
  if (suggested.box !== input.value) suggested = SUGGESTION_RULES.closed(input.value);
  const before = status.textContent;
  const step = SUGGESTION_RULES.enter(suggested, noteShows);
  if (noteShows && step.bops !== "the box") pasteBox.clearNote();
  move(shown, step.suggestions);
  sayNoteAgain(shown, suggested, before);
  if (step.ask !== null) void ask(shown, step.ask);
  const row = highlightedRow(shown);
  if (step.bops === "the row" && row) pick(shown, pasteBox, row);
  return step.bops !== "the box";
}

function pressKey(shown: SuggestionPanel, event: KeyboardEvent): void {
  const { key } = event;
  const open = shown.panel.hidden === false;
  if (key === "Escape" && open) {
    event.preventDefault();
    move(shown, SUGGESTION_RULES.escape(suggested));
    return;
  }
  if (suggestionRows(shown).length === 0 || (key !== "ArrowDown" && key !== "ArrowUp")) return;
  event.preventDefault();
  if (open) highlight(shown, rowByArrow(shown, key));
  else move(shown, SUGGESTION_RULES.focused(suggested));
}

// On the document, so the Paste box's own listeners for the same events run first.
function listenToTheBox(shown: SuggestionPanel, form: HTMLFormElement): void {
  const { input } = shown;
  document.addEventListener("input", (event) => {
    if (event.target !== input) return;
    if (form.classList.contains("busy")) {
      close(shown);
      return;
    }
    const pasted = event instanceof InputEvent && event.inputType === "insertFromPaste";
    move(shown, SUGGESTION_RULES.arrived(suggested, input.value, pasted ? "pasted" : "typed"), true);
  });
  document.addEventListener("keydown", (event) => {
    if (event.target === input && !event.isComposing) pressKey(shown, event);
  });
  // No focusout on purpose: the Suggestions stay open when the box loses the focus.
  document.addEventListener("focusin", (event: Event) => {
    if (event.target === input) move(shown, SUGGESTION_RULES.focused(suggested));
  });
}

function listenToTheRows(shown: SuggestionPanel, pasteBox: PasteBox): void {
  const { panel } = shown;
  panel.addEventListener("click", (event) => {
    const row = closest(event, "[role=option]");
    if (row) pick(shown, pasteBox, row);
  });
  // Keeps the focus, and a phone's keyboard, in the field when a Suggestion is pressed.
  panel.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
  panel.addEventListener("mouseover", (event) => {
    const row = closest(event, "[role=option]");
    if (row && !row.classList.contains("on")) highlight(shown, row);
  });
}

export function startSuggestions(box: Box, pasteBox: PasteBox): SuggestionsByTheBox {
  const shown = addSuggestionPanel(box);
  suggested = SUGGESTION_RULES.closed(box.input.value);
  listenToTheBox(shown, box.form);
  listenToTheRows(shown, pasteBox);
  retrySuggestionCovers(shown.panel);
  window.visualViewport?.addEventListener("resize", () => {
    if (shown.panel.hidden === false) revealPanel(shown);
  });
  return {
    enter: (noteShows) => enter(shown, pasteBox, noteShows),
    close: () => {
      close(shown);
    },
  };
}

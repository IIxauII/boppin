import { pageSays } from "./page-says";
import type { Box } from "./paste-box";

export interface SuggestionPanel {
  readonly input: HTMLInputElement;
  readonly panel: HTMLElement;
  readonly list: HTMLElement;
  readonly note: HTMLElement;
  readonly status: HTMLElement;
}

// The box's status region reads the note out, as a live region inside the hidden panel might not be read.
export function addSuggestionPanel({ form, input }: Box): SuggestionPanel {
  const panel = document.createElement("div");
  panel.className = "suggest";
  panel.hidden = true;
  const list = document.createElement("ul");
  list.setAttribute("role", "listbox");
  list.id = "suggest";
  list.setAttribute("aria-label", pageSays("list-label"));
  const note = document.createElement("p");
  note.className = "note";
  note.setAttribute("aria-hidden", "true");
  note.hidden = true;
  panel.append(list, note);
  const status = document.createElement("p");
  status.className = "sr-only suggest-status";
  status.setAttribute("role", "status");
  form.append(panel, status);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "suggest");
  input.setAttribute("aria-expanded", "false");
  return { input, panel, list, note, status };
}

import { MUSIC_APP_NOT_ANSWERING } from "../rules/read-answers";
import type { Wait } from "../rules/wait-rules";
import { pageSays } from "./page-says";
import type { Box } from "./paste-box";
import { refusalSays } from "./refusal-says";

type Note = NonNullable<Wait["note"]>;

function reasonOf({ says }: Note): string | null {
  if (says === null) return null;
  return says === "musicAppNotAnswering" ? refusalSays(MUSIC_APP_NOT_ANSWERING) : says.reason;
}

function drawNote(reason: string | null, says: string, tryAgain: boolean): HTMLElement {
  const note = document.createElement("div");
  note.className = reason === null ? "error alone" : "error";
  note.dataset.says = says;
  const told = document.createElement("p");
  told.id = "error";
  told.setAttribute("role", "alert");
  if (reason === null) told.className = "sr-only";
  told.textContent = says;
  note.append(told);
  if (tryAgain) {
    const again = document.createElement("button");
    again.type = "button";
    again.className = "btn ghost try-again";
    again.textContent = pageSays("try-again");
    note.append(again);
  }
  return note;
}

function clearNote(input: HTMLInputElement): void {
  const error = document.querySelector("#error");
  if (!error) return;
  (error.closest(".error") ?? error).remove();
  input.removeAttribute("aria-describedby");
}

export function showNote({ form, input }: Box, note: Wait["note"]): void {
  if (!note) {
    clearNote(input);
    return;
  }
  const { tryAgain } = note;
  const reason = reasonOf(note);
  const says = reason ?? pageSays("try-again");
  const shown = form.querySelector<HTMLElement>(".field + .error");
  // A note already showing stays as it is, so it fades in once.
  if (shown?.dataset.says === says && (shown.querySelector(".try-again") !== null) === tryAgain) return;
  clearNote(input);
  form.querySelector(".field")?.after(drawNote(reason, says, tryAgain));
  input.setAttribute("aria-describedby", "error");
}

import { WAIT_RULES, type Wait } from "../rules/wait-rules";
import { pageSays } from "./page-says";
import type { Box } from "./paste-box";
import { showNote } from "./paste-note";
import { recordLabel } from "./record-label";

const STATUS_LINE = { pasteBoxBopping: "bopping", takingAWhile: "taking-a-while" } as const;

// Enter and the rows by the box do all the bop button did, so a screen reader is told the wait in its place.
function statusLine(form: HTMLFormElement): HTMLElement {
  const told = document.createElement("span");
  told.className = "bopping sr-only";
  told.setAttribute("role", "status");
  form.querySelector("button[type=submit]")?.replaceWith(told);
  return told;
}

/** Returns the function that draws a wait on the page. */
export function waitDrawing(box: Box, recordWaits: (waiting: boolean) => void): (wait: Wait) => void {
  const { form, input } = box;
  const told = statusLine(form);
  const labelRecord = recordLabel();
  return (wait) => {
    const { boxHeld, waiting, statusLine: line, note, clearButton, label } = WAIT_RULES.shows(wait);
    form.classList.toggle("busy", boxHeld);
    input.readOnly = boxHeld;
    told.textContent = line === null ? "" : pageSays(STATUS_LINE[line]);
    form.classList.toggle("clearable", clearButton);
    document.body.classList.toggle("record-waits", boxHeld);
    document.body.classList.toggle("record-lands", wait.is === "landed");
    labelRecord(label);
    recordWaits(waiting);
    showNote(box, note);
  };
}

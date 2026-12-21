import { WAIT_RULES, type Wait } from "../rules/wait-rules";
import { pageSays } from "./page-says";
import type { Box } from "./paste-box";
import { showNote } from "./paste-note";
import { recordLabel } from "./record-label";

const STATUS_LINE = { pasteBoxBopping: "bopping", takingAWhile: "taking-a-while" } as const;

export function waitDrawing(box: Box, recordWaits: (waiting: boolean) => void): (wait: Wait) => void {
  const { form, input } = box;
  const told = form.querySelector(".bopping");
  const labelRecord = recordLabel();
  return (wait) => {
    const { boxHeld, waiting, statusLine: line, note, clearButton, label } = WAIT_RULES.shows(wait);
    form.classList.toggle("busy", boxHeld);
    input.readOnly = boxHeld;
    if (told) told.textContent = line === null ? "" : pageSays(STATUS_LINE[line]);
    form.classList.toggle("clearable", clearButton);
    document.body.classList.toggle("record-waits", boxHeld);
    document.body.classList.toggle("record-lands", wait.is === "landed");
    labelRecord(label);
    recordWaits(waiting);
    showNote(box, note);
  };
}

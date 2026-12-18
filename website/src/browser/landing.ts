import { rideTheKeyboard } from "./keyboard-ride";
import { startPasteBox } from "./paste-box";
import { turnRecords } from "./record";
import { startSuggestions } from "./suggestions";

const record = turnRecords();
const form = document.querySelector<HTMLFormElement>("form.convert");
if (form) {
  const pasteBox = startPasteBox(form, record, {
    enter: (noteShows) => suggestions.enter(noteShows),
    close: () => suggestions.close(),
  });
  const suggestions = startSuggestions(form, pasteBox.convert);
  rideTheKeyboard(form);
}

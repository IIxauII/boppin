import { startKeyboardRide } from "./keyboard-ride";
import { startPasteBox } from "./paste-box";
import { startRecord } from "./record";
import { startSuggestions } from "./suggestions";

const recordWaits = startRecord();
const form = document.querySelector<HTMLFormElement>("form.convert");
const input = document.querySelector<HTMLInputElement>("#url");
if (form && input) {
  const box = { form, input };
  const pasteBox = startPasteBox(box, recordWaits, {
    enter: (noteShows) => suggestions.enter(noteShows),
    close: () => {
      suggestions.close();
    },
  });
  const suggestions = startSuggestions(box, pasteBox);
  startKeyboardRide(box);
}

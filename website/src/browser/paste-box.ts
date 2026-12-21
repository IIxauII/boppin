import { PASTE_BOX_RULES } from "../rules/paste-box-rules";
import { WAIT_RULES } from "../rules/wait-rules";
import { closest } from "./closest";
import { startWait, type PasteWait } from "./wait";
import { waitDrawing } from "./wait-drawing";

export interface Box {
  readonly form: HTMLFormElement;
  readonly input: HTMLInputElement;
}

export interface SuggestionsByTheBox {
  /** Takes Enter, and answers whether the Suggestions did all there was to do. */
  readonly enter: (noteShows: boolean) => boolean;
  readonly close: () => void;
}

export interface PasteBox {
  readonly bop: (link: string, cover: string | null) => void;
  readonly clearNote: () => void;
}

function bop({ input }: Box, wait: PasteWait, asksFor: string, cover: string | null): void {
  if (!wait.begins(WAIT_RULES.start(wait.at(), performance.now(), input.value, asksFor, cover))) return;
  input.blur();
  void wait.post();
}

function bopTheBox(box: Box, wait: PasteWait): void {
  const { input } = box;
  if (input.value.trim() === "") input.focus();
  else bop(box, wait, input.value, null);
}

function takeText(box: Box, wait: PasteWait, suggestions: SuggestionsByTheBox): void {
  const { form, input } = box;
  input.addEventListener("input", () => {
    if (!wait.boxHeld()) wait.move(WAIT_RULES.changed(wait.at(), input.value));
  });
  // A read-only box still takes the focus, and its edge would show it.
  input.addEventListener("focusin", () => {
    if (wait.boxHeld()) input.blur();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (wait.boxHeld() || suggestions.enter(WAIT_RULES.shows(wait.at()).note !== null)) return;
    suggestions.close();
    bopTheBox(box, wait);
  });
  input.addEventListener("paste", () => {
    setTimeout(() => {
      if (PASTE_BOX_RULES.onArrival(input.value, "pasted") !== "bop") return;
      suggestions.close();
      // Not a submit, as that shows a link's row instead.
      bopTheBox(box, wait);
    }, 0);
  });
}

function takePresses({ form, input }: Box, wait: PasteWait, suggestions: SuggestionsByTheBox): void {
  form.addEventListener("click", (event) => {
    if (!closest(event, ".try-again")) return;
    if (wait.begins(WAIT_RULES.tryAgain(wait.at(), performance.now()))) void wait.post();
  });
  const clear = form.querySelector("[data-clear]");
  clear?.addEventListener("click", () => {
    if (wait.boxHeld()) return;
    input.value = "";
    wait.move(WAIT_RULES.changed(wait.at(), ""));
    suggestions.close();
    input.focus();
  });
  // Keeps the focus, and a phone's keyboard, in the field when the clear button is pressed.
  clear?.addEventListener("mousedown", (event) => {
    event.preventDefault();
  });
}

// The bfcache brings a page back as it was left: still waiting, or with its record landing.
function comeBack({ input }: Box, wait: PasteWait, suggestions: SuggestionsByTheBox): void {
  if (!wait.boxHeld()) return;
  const { body } = document;
  body.classList.add("at-once");
  wait.move(WAIT_RULES.back(wait.at()));
  // Works the styles out once with transitions off, so taking .at-once off starts none.
  getComputedStyle(body.querySelector(".deck") ?? body).getPropertyValue("left");
  body.classList.remove("at-once");
  input.value = wait.at().box;
  suggestions.close();
}

export function startPasteBox(
  box: Box,
  recordWaits: (waiting: boolean) => void,
  suggestions: SuggestionsByTheBox,
): PasteBox {
  const { form, input } = box;
  form.classList.add("scripted");
  // maxlength would cut a long paste short, where the box should keep it whole and do nothing.
  input.removeAttribute("maxlength");
  const wait = startWait(form, input.value, waitDrawing(box, recordWaits));
  form.classList.toggle("clearable", WAIT_RULES.shows(wait.at()).clearButton);

  const textChanged = (): void => {
    wait.move(WAIT_RULES.changed(wait.at(), input.value));
  };
  takeText(box, wait, suggestions);
  window.addEventListener("pageshow", ({ persisted }) => {
    if (persisted) comeBack(box, wait, suggestions);
    // On a fresh back/forward load the browser may have put text back in the box, with no input event.
    else if (!wait.boxHeld() && input.value !== wait.at().box) textChanged();
  });
  takePresses(box, wait, suggestions);
  return {
    bop: (link, cover) => {
      bop(box, wait, link, cover);
    },
    clearNote: textChanged,
  };
}

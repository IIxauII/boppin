import { PASTE_BOX_RULES } from "../paste-box-rules";
import { WAIT_RULES, type Answer, type Wait } from "../wait-rules";
import { pageSays } from "./page-says";
import type { Record } from "./record";

export interface PasteBox {
  /** Asks for a bop of the box's text, or of a picked row's link, with that row's cover on the record. */
  readonly convert: (picked?: string, cover?: string | null) => void;
}

/** What the paste box needs of the Suggestions. */
export interface ByTheBox {
  readonly enter: (noteShows: boolean) => void;
  readonly close: () => void;
}

const STATUS_LINE = { pasteBoxBopping: "bopping", takingAWhile: "taking-a-while" } as const;

function labelRecord(ownLabel: Element | null, cover: string | null): void {
  const label = document.querySelector(".deck .disc-label");
  if (!label || !ownLabel) return;
  const shown = label === ownLabel ? null : label.getAttribute("src");
  if (shown === cover) return;
  if (cover === null) {
    label.replaceWith(ownLabel);
    return;
  }
  const image = document.createElement("img");
  image.className = "disc-label";
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.src = cover;
  label.replaceWith(image);
}

function clearError(input: HTMLInputElement): void {
  const error = document.getElementById("error");
  if (!error) return;
  (error.closest(".error") ?? error).remove();
  input.removeAttribute("aria-describedby");
}

function showError(form: HTMLFormElement, input: HTMLInputElement, message: string | null, tryAgain: boolean): void {
  const field = form.querySelector(".field");
  const shown = form.querySelector(".field + .error");
  const says = message ?? pageSays("try-again");
  // A note already showing stays as it is, so it fades in once.
  if (shown?.getAttribute("data-says") === says && (shown.querySelector(".try-again") !== null) === tryAgain) return;
  clearError(input);
  const note = document.createElement("div");
  note.className = message === null ? "error alone" : "error";
  note.setAttribute("data-says", says);
  const reason = document.createElement("p");
  reason.id = "error";
  reason.setAttribute("role", "alert");
  if (message === null) reason.className = "sr-only";
  reason.textContent = says;
  note.append(reason);
  if (tryAgain) {
    const again = document.createElement("button");
    again.type = "button";
    again.className = "btn ghost try-again";
    again.textContent = pageSays("try-again");
    note.append(again);
  }
  field?.after(note);
  input.setAttribute("aria-describedby", "error");
}

function readAnswer(answer: { to?: unknown; error?: unknown; canRetry?: unknown } | null): [Answer, string | null] {
  if (typeof answer?.to === "string" && /^\/[^/\\]/u.test(answer.to)) return [{ bop: true }, answer.to];
  if (typeof answer?.error === "string") return [{ refused: answer.error, canRetry: answer.canRetry === true }, null];
  // Try again shows alone here, where the boppin apps say that a music service isn't answering: on purpose.
  return [{ noAnswer: true }, null];
}

export function startPasteBox(form: HTMLFormElement, record: Record, suggestions: ByTheBox): PasteBox {
  const input = form.elements.namedItem("url") as HTMLInputElement;
  const ownLabel = document.querySelector(".deck .disc-label");
  let wait: Wait = WAIT_RULES.atRest(input.value);
  let timer = 0;
  let call: AbortController | null = null;

  // Enter and the rows by the box do all the bop button did, so a screen reader is told the wait in its place.
  const told = document.createElement("span");
  told.className = "bopping sr-only";
  told.setAttribute("role", "status");
  form.querySelector("button[type=submit]")?.replaceWith(told);
  form.classList.add("scripted");
  // maxlength would cut a long paste short, where the box should keep it whole and do nothing.
  input.removeAttribute("maxlength");
  form.classList.toggle("clearable", WAIT_RULES.shows(wait).clearButton);

  const held = () => WAIT_RULES.shows(wait).boxHeld;

  function draw(): void {
    const shows = WAIT_RULES.shows(wait);
    form.classList.toggle("busy", shows.boxHeld);
    input.readOnly = shows.boxHeld;
    told.textContent = shows.statusLine === null ? "" : pageSays(STATUS_LINE[shows.statusLine]);
    form.classList.toggle("clearable", shows.clearButton);
    document.body.classList.toggle("record-waits", shows.boxHeld);
    document.body.classList.toggle("record-lands", wait.is === "landed");
    labelRecord(ownLabel, shows.label);
    record.wait(shows.waiting);
    if (!shows.note) {
      clearError(input);
      return;
    }
    const { says, tryAgain } = shows.note;
    showError(form, input, says === "musicAppNotAnswering" ? pageSays("give-up") : (says?.reason ?? null), tryAgain);
  }

  function move(next: Wait): void {
    wait = next;
    clearTimeout(timer);
    const due = WAIT_RULES.due(wait);
    if (due !== null)
      timer = window.setTimeout(
        () => move(WAIT_RULES.clock(wait, performance.now())),
        Math.max(0, due - performance.now()),
      );
    if (wait.is !== "waiting") {
      call?.abort();
      call = null;
    }
    draw();
  }

  async function post(): Promise<void> {
    const asked = wait.wait;
    const { signal } = (call = new AbortController());
    const [answer, to] = await fetch(form.action, {
      method: "POST",
      body: new URLSearchParams({ url: wait.asksFor ?? "" }),
      headers: { Accept: "application/json" },
      signal,
    })
      .then(async (response) => readAnswer(await response.json()))
      .catch(() => readAnswer(null));
    if (signal.aborted) return;
    call = null;
    move(WAIT_RULES.answer(wait, asked, performance.now(), answer));
    if (to !== null && wait.is === "landed") location.assign(to);
  }

  function convert(picked?: string, cover: string | null = null): void {
    if (held()) return;
    if (picked === undefined && input.value.trim() === "") {
      input.focus();
      return;
    }
    wait = WAIT_RULES.changed(wait, input.value);
    move(WAIT_RULES.start(wait, performance.now(), input.value, picked ?? input.value, cover));
    input.blur();
    void post();
  }

  input.addEventListener("input", () => {
    if (!held()) move(WAIT_RULES.changed(wait, input.value));
  });
  // A read-only box still takes the focus, and its edge would show it.
  input.addEventListener("focusin", () => {
    if (held()) input.blur();
  });
  input.addEventListener("paste", () => {
    setTimeout(() => {
      if (PASTE_BOX_RULES.onArrival(input.value, "pasted") !== "bop") return;
      suggestions.close();
      // Not a submit, as that shows a link's row instead.
      convert();
    }, 0);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!held()) suggestions.enter(WAIT_RULES.shows(wait).note !== null);
  });
  form.addEventListener("click", (event) => {
    const pressed = event.target as Element;
    if (pressed.closest(".try-again")) {
      const before = wait.wait;
      move(WAIT_RULES.tryAgain(wait, performance.now()));
      if (wait.wait !== before) void post();
    }
    if (pressed.closest("[data-clear]") && !held()) {
      input.value = "";
      move(WAIT_RULES.changed(wait, ""));
      suggestions.close();
      input.focus();
    }
  });
  // Keeps the focus, and a phone's keyboard, in the field when the clear button is pressed.
  form.addEventListener("mousedown", (event) => {
    if ((event.target as Element).closest("[data-clear]")) event.preventDefault();
  });

  // The bfcache brings a page back as it was left: still waiting, or with its record landing.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) {
      // On a fresh back/forward load the browser may have put text back in the box, with no input event.
      if (!held() && input.value !== wait.box) move(WAIT_RULES.changed(wait, input.value));
      return;
    }
    if (wait.is !== "waiting" && wait.is !== "landed") return;
    const { body } = document;
    body.classList.add("at-once");
    move(WAIT_RULES.back(wait));
    // Works the styles out once with transitions off, so taking .at-once off starts none.
    void getComputedStyle(body.querySelector(".deck") ?? body).left;
    body.classList.remove("at-once");
    input.value = wait.box;
    suggestions.close();
  });

  return { convert };
}

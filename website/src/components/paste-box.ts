import { LONGEST_PASTE } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { html, type SafeHtml } from "./html";
import { pasteBoxRulesScript } from "../rules/paste-box-rules";
import { waitRulesScript } from "../rules/wait-rules";
import { PASTE_ENDPOINT } from "../rules/endpoints";
import { WIDE_PAGE } from "../first-screen";
import { MEASURES } from "../rules/look";

export type PasteAnswer = { readonly to: string } | { readonly error: string; readonly canRetry: boolean };

function clearCross(): SafeHtml {
  const { clearGlyph: side, clearGlyphInset: near, clearGlyphStroke } = MEASURES;
  const far = side - near;
  return html`<svg viewBox="0 0 ${side} ${side}" width="${side}" height="${side}" aria-hidden="true"><path d="M${near} ${near}L${far} ${far}M${far} ${near}L${near} ${far}" stroke="currentColor" stroke-width="${clearGlyphStroke}" stroke-linecap="round"/></svg>`;
}

/** No `autofocus`: a touch screen has to open on the first screen whole. */
export function pasteBox({
  language,
  value,
  error,
}: {
  readonly language: Language;
  readonly value: string;
  readonly error: string | null;
}): SafeHtml {
  const texts = TEXTS[language];
  return html`<form class="convert" method="post" action="${PASTE_ENDPOINT}" novalidate>
    <label class="sr-only" for="url">${texts.pasteBoxLabel}</label>
    <div class="field">
      <input id="url" name="url" type="text" maxlength="${LONGEST_PASTE}" enterkeyhint="go" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${texts.pasteBoxPlaceholder}" value="${value}"${error === null ? "" : html` aria-describedby="error"`}>
      <button class="clear" type="button" data-clear aria-label="${texts.pasteBoxClear}">${clearCross()}</button>
      <button class="btn primary" type="submit"><span class="label">${texts.pasteBoxBop}</span></button>
    </div>
    ${error === null ? "" : html`<p class="error" id="error" role="alert">${error}</p>`}
  </form>`;
}

export function pasteBoxData(language: Language): Record<string, string> {
  const texts = TEXTS[language];
  return {
    bopping: texts.pasteBoxBopping,
    "taking-a-while": texts.takingAWhile,
    "give-up": texts.musicAppNotAnswering,
    "try-again": texts.tryAgain,
  };
}

export const PASTE_BOX_SCRIPT = `${pasteBoxRulesScript("pasteBoxRules")}
${waitRulesScript("waitRules")}

var widePage = matchMedia(${JSON.stringify(WIDE_PAGE)});

function pageSays(name) {
  return document.body.getAttribute("data-" + name) || "";
}

var pasteBoxHooks = { setup: [], clear: [], submit: [] };

function setup() {
  var form = document.querySelector("form.convert");
  if (form) scriptPasteBox(form);
  pasteBoxHooks.setup.forEach(function (hook) { hook(form); });
}

function clearHooks() {
  pasteBoxHooks.clear.forEach(function (hook) { hook(); });
}

var wait = waitRules.atRest("");
var waitTimer = 0;
var waitPost = null;
var ownLabel = null;

// Enter and the rows by the box do all the bop button did, so a screen reader is told the wait in its place.
function scriptPasteBox(form) {
  form.classList.add("scripted");
  // maxlength would cut a long paste short, where the box should keep it whole and do nothing.
  form.elements.url.removeAttribute("maxlength");
  var told = document.createElement("span");
  told.className = "bopping sr-only";
  told.setAttribute("role", "status");
  form.querySelector("button[type=submit]").replaceWith(told);
  wait = waitRules.atRest(form.elements.url.value);
  form.classList.toggle("clearable", waitRules.shows(wait).clearButton);
  ownLabel = document.querySelector(".deck .disc-label");
}

function labelRecord(cover) {
  var label = document.querySelector(".deck .disc-label");
  if (!label || !ownLabel) return;
  var shown = label === ownLabel ? null : label.getAttribute("src");
  if (shown === cover) return;
  if (cover === null) return label.replaceWith(ownLabel);
  var image = document.createElement("img");
  image.className = "disc-label";
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.src = cover;
  label.replaceWith(image);
}

var STATUS_LINE = { pasteBoxBopping: "bopping", takingAWhile: "taking-a-while" };

function boxHeld() {
  return waitRules.shows(wait).boxHeld;
}

function drawWait(form) {
  var shows = waitRules.shows(wait), input = form.elements.url;
  form.classList.toggle("busy", shows.boxHeld);
  input.readOnly = shows.boxHeld;
  form.querySelector(".bopping").textContent = shows.statusLine === null ? "" : pageSays(STATUS_LINE[shows.statusLine]);
  form.classList.toggle("clearable", shows.clearButton);
  document.body.classList.toggle("record-waits", shows.boxHeld);
  document.body.classList.toggle("record-lands", wait.is === "landed");
  labelRecord(shows.label);
  turnRecords(shows.waiting);
  if (!shows.note) clearError(input);
  else showError(form, shows.note.says === null ? null : shows.note.says === "musicAppNotAnswering" ? pageSays("give-up") : shows.note.says.reason, shows.note.tryAgain);
}

function moveWait(form, next) {
  wait = next;
  clearTimeout(waitTimer);
  var due = waitRules.due(wait);
  if (due !== null) {
    waitTimer = setTimeout(function () { moveWait(form, waitRules.clock(wait, performance.now())); }, Math.max(0, due - performance.now()));
  }
  if (wait.is !== "waiting" && waitPost) {
    waitPost.abort();
    waitPost = null;
  }
  drawWait(form);
}

function post(form) {
  var asked = wait.wait, call = new AbortController();
  waitPost = call;
  fetch(form.action, { method: "POST", body: new URLSearchParams({ url: wait.asksFor }), headers: { Accept: "application/json" }, signal: call.signal })
    .then(function (response) { return response.json(); })
    .then(function (answer) {
      var bop = answer && typeof answer.to === "string" && /^\\/[^\\/\\\\]/.test(answer.to);
      if (bop) return { bop: true, to: answer.to };
      if (answer && typeof answer.error === "string") return { refused: answer.error, canRetry: answer.canRetry === true };
      // Try again shows alone here, where the boppin apps say that a music service isn't answering: on purpose.
      return { noAnswer: true };
    })
    .catch(function () { return { noAnswer: true }; })
    .then(function (answer) {
      if (call.signal.aborted) return;
      waitPost = null;
      moveWait(form, waitRules.answer(wait, asked, performance.now(), answer));
      if (answer.bop && wait.is === "landed") location.assign(answer.to);
    });
}

function clearError(input) {
  var error = document.getElementById("error");
  if (!error) return;
  (error.closest(".error") || error).remove();
  input.removeAttribute("aria-describedby");
}

function showError(form, message, tryAgain) {
  var shown = form.querySelector(".field + .error");
  var says = message === null ? pageSays("try-again") : message;
  // A note already showing stays as it is, so it fades in once.
  if (shown && shown.getAttribute("data-says") === says && !!shown.querySelector(".try-again") === tryAgain) return;
  clearError(form.elements.url);
  var note = document.createElement("div");
  note.className = message === null ? "error alone" : "error";
  note.setAttribute("data-says", says);
  var reason = document.createElement("p");
  reason.id = "error";
  reason.setAttribute("role", "alert");
  if (message === null) reason.className = "sr-only";
  reason.textContent = says;
  note.appendChild(reason);
  if (tryAgain) {
    var again = document.createElement("button");
    again.type = "button";
    again.className = "btn ghost try-again";
    again.textContent = pageSays("try-again");
    note.appendChild(again);
  }
  form.querySelector(".field").after(note);
  form.elements.url.setAttribute("aria-describedby", "error");
}

document.addEventListener("input", function (event) {
  if (event.target.id !== "url" || boxHeld()) return;
  moveWait(event.target.form, waitRules.changed(wait, event.target.value));
});

// A read-only box still takes the focus, and its edge would show it.
document.addEventListener("focusin", function (event) {
  if (event.target.id === "url" && boxHeld()) event.target.blur();
});

// The bfcache brings a page back as it was left: still waiting, or with its record landing.
window.addEventListener("pageshow", function (event) {
  var input = document.getElementById("url");
  // On a fresh back/forward load the browser may have put text back in the box, with no input event.
  if (input && !event.persisted && !boxHeld() && input.value !== wait.box) moveWait(input.form, waitRules.changed(wait, input.value));
  if (!input || !event.persisted || (wait.is !== "waiting" && wait.is !== "landed")) return;
  var body = document.body;
  body.classList.add("at-once");
  moveWait(input.form, waitRules.back(wait));
  // Works the styles out once with transitions off, so taking .at-once off starts none.
  getComputedStyle(body.querySelector(".deck") || body).left;
  body.classList.remove("at-once");
  input.value = wait.box;
  clearHooks();
});

function convert(form, picked, cover) {
  var input = form.elements.url, before = wait.wait;
  if (!picked && !input.value.trim()) { input.focus(); return; }
  moveWait(form, waitRules.start(wait, performance.now(), input.value, picked || input.value, cover || null));
  if (wait.wait === before) return;
  input.blur();
  post(form);
}

document.addEventListener("click", function (event) {
  if (!event.target.closest("form.convert .try-again")) return;
  var form = document.querySelector("form.convert"), before = wait.wait;
  moveWait(form, waitRules.tryAgain(wait, performance.now()));
  if (wait.wait !== before) post(form);
});

document.addEventListener("submit", function (event) {
  var pasteBox = document.querySelector("form.convert");
  if (!pasteBox || event.target !== pasteBox) return;
  event.preventDefault();
  if (pasteBox.classList.contains("busy")) return;
  var noteShows = waitRules.shows(wait).note !== null;
  if (pasteBoxHooks.submit.some(function (hook) { return hook(pasteBox, noteShows); })) return;
  clearHooks();
  convert(pasteBox);
});

document.addEventListener("paste", function (event) {
  var input = event.target.closest && event.target.closest("#url");
  if (!input) return;
  setTimeout(function () {
    if (pasteBoxRules.onArrival(input.value, "pasted") !== "bop") return;
    clearHooks();
    // Not a submit, as that shows a link's row instead.
    convert(input.form);
  }, 0);
});

document.addEventListener("click", function (event) {
  if (!event.target.closest("[data-clear]") || boxHeld()) return;
  var input = document.getElementById("url");
  input.value = "";
  moveWait(input.form, waitRules.changed(wait, ""));
  clearHooks();
  input.focus();
});

// Keeps the focus, and a phone's keyboard, in the field when the clear button is pressed.
document.addEventListener("mousedown", function (event) {
  if (event.target.closest && event.target.closest("[data-clear]")) event.preventDefault();
});
`;

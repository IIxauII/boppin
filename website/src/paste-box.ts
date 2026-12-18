import { LONGEST_PASTE } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { html, type SafeHtml } from "./html";
import { pasteBoxRulesScript } from "./paste-box-rules";
import { waitRulesScript } from "./wait-rules";
import { PASTE_ENDPOINT } from "./endpoints";
import { WIDE_PAGE } from "./first-screen";
import { MEASURES } from "./look";

/** The paste endpoint's answer to the page's script: where to go, or the message to show in the note, and whether trying again can help. */
export type PasteAnswer = { readonly to: string } | { readonly error: string; readonly canRetry: boolean };

function clearCross(): SafeHtml {
  const { clearGlyph: side, clearGlyphInset: near, clearGlyphStroke } = MEASURES;
  const far = side - near;
  return html`<svg viewBox="0 0 ${side} ${side}" width="${side}" height="${side}" aria-hidden="true"><path d="M${near} ${near}L${far} ${far}M${far} ${near}L${near} ${far}" stroke="currentColor" stroke-width="${clearGlyphStroke}" stroke-linecap="round"/></svg>`;
}

/** No `autofocus`: the script gives the box focus on the wide page alone, so a touch screen opens on the first screen whole. */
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

/** For the `<body>`'s data attributes, which the Paste box's script reads its texts from. */
export function pasteBoxData(language: Language): Record<string, string> {
  const texts = TEXTS[language];
  return {
    bopping: texts.pasteBoxBopping,
    "taking-a-while": texts.takingAWhile,
    "give-up": texts.musicAppNotAnswering,
    "try-again": texts.tryAgain,
  };
}

/**
 * Goes first in a page's own script, which calls `setup()` once its other parts are in. They may
 * call `convert`, `clearHooks`, `pageSays`, `pasteBoxRules` and `widePage`; this names nothing of theirs, so it works without any of them.
 */
export const PASTE_BOX_SCRIPT = `${pasteBoxRulesScript("pasteBoxRules")}
${waitRulesScript("waitRules")}

// The wide page, or the phone's pick (first-screen.ts). Defined here, as the other parts' scripts go after this one.
var widePage = matchMedia(${JSON.stringify(WIDE_PAGE)});

// The Worker writes the page in the reader's language, so the script's texts come with it.
function pageSays(name) {
  return document.body.getAttribute("data-" + name) || "";
}

// The other parts hook in here: each setup hook gets the form once, and the clear hooks run when
// the box is submitted, pasted into or cleared. A submit hook that answers true has taken the
// submit (Enter) itself, and nothing is posted; it is told whether a refusal's note shows.
var pasteBoxHooks = { setup: [], clear: [], submit: [] };

function setup() {
  var form = document.querySelector("form.convert");
  if (form) scriptPasteBox(form);
  pasteBoxHooks.setup.forEach(function (hook) { hook(form); });
}

function clearHooks() {
  pasteBoxHooks.clear.forEach(function (hook) { hook(); });
}

// The wait (../libs/paste/cases/the-wait.json): its state, the timer that moves it on at 2 s and
// at the give-up, and the post that a give-up or Back drops.
var wait = waitRules.atRest("");
var waitTimer = 0;
var waitPost = null;
var ownLabel = null;

// The bop button is only for a page without this script. With it, Enter and the rows by the box
// do all the button did. A screen reader is told the wait in its place, in words shown nowhere.
function scriptPasteBox(form) {
  form.classList.add("scripted");
  // Without this script the box takes no more than the Worker reads, so no page says pasteTooLong. With it, longer
  // text stays in the box and nothing happens (../libs/paste/cases/longest-paste.json).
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

// Moves the box's text only where Back gave the box back.
function drawWait(form) {
  var shows = waitRules.shows(wait), input = form.elements.url;
  form.classList.toggle("busy", shows.boxHeld);
  input.readOnly = shows.boxHeld;
  form.querySelector(".bopping").textContent = shows.statusLine === null ? "" : pageSays(STATUS_LINE[shows.statusLine]);
  form.classList.toggle("clearable", shows.clearButton);
  // The record waits up, by CSS, while the box is held, and stays up for the landing (record-landing.ts).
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

// The answer says where to go rather than being the page, so the bop page is opened once, by a
// plain navigation. An answer to a wait that is over is dropped. No connection, or an answer that is
// none of these, is no answer: Try again shows alone. The boppin apps say of an answer they can't read that a
// music service isn't answering: settled 2026-12-17 by the owner, the difference stays.
function post(form) {
  var asked = wait.wait, call = new AbortController();
  waitPost = call;
  fetch(form.action, { method: "POST", body: new URLSearchParams({ url: wait.asksFor }), headers: { Accept: "application/json" }, signal: call.signal })
    .then(function (response) { return response.json(); })
    .then(function (answer) {
      var bop = answer && typeof answer.to === "string" && /^\\/[^\\/\\\\]/.test(answer.to);
      if (bop) return { bop: true, to: answer.to };
      if (answer && typeof answer.error === "string") return { refused: answer.error, canRetry: answer.canRetry === true };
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

// The server writes a failed plain post's note as one line, with no Try again: a form post can't
// give up. Here the reason has a line of its own, and Try again goes under it, read next. With no
// reason, Try again shows alone, and the alert, hidden from sight, says it. A note already showing
// stays as it is, so it fades in once.
function showError(form, message, tryAgain) {
  var shown = form.querySelector(".field + .error");
  var says = message === null ? pageSays("try-again") : message;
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

// A read-only box still takes the focus, from a tap or a Tab, and its edge would show it.
document.addEventListener("focusin", function (event) {
  if (event.target.id === "url" && boxHeld()) event.target.blur();
});

// A page the bfcache brings back was left during its wait, or for its bop page. Back stops a wait
// as a refusal does, without the note, and the box holds the paste; after the bop the box is empty.
// It shows at rest at once, not the record flying back.
window.addEventListener("pageshow", function (event) {
  var input = document.getElementById("url");
  // On a fresh back/forward load the browser may have put text back in the box, with no input event.
  if (input && !event.persisted && !boxHeld() && input.value !== wait.box) moveWait(input.form, waitRules.changed(wait, input.value));
  if (!input || !event.persisted || (wait.is !== "waiting" && wait.is !== "landed")) return;
  var body = document.body;
  body.classList.add("at-once");
  moveWait(input.form, waitRules.back(wait));
  // Styles are worked out once now, with transitions off, so taking .at-once off starts none.
  getComputedStyle(body.querySelector(".deck") || body).left;
  body.classList.remove("at-once");
  input.value = wait.box;
  clearHooks();
});

function convert(form, picked, cover) {
  var input = form.elements.url;
  if (boxHeld()) return;
  if (!picked && !input.value.trim()) { input.focus(); return; }
  // The box keeps what was typed for a pick, so a refused pick leaves the typed words in it.
  wait = waitRules.changed(wait, input.value);
  moveWait(form, waitRules.start(wait, performance.now(), input.value, picked || input.value, cover || null));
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

// Pasting a link is the whole interaction: convert straight away. Pasted words may be only the
// start of a song search, so they wait for Enter. A paste converts without a submit, as a submit
// (Enter) of a link shows its row.
document.addEventListener("paste", function (event) {
  var input = event.target.closest && event.target.closest("#url");
  if (!input) return;
  setTimeout(function () {
    if (pasteBoxRules.onArrival(input.value, "pasted") !== "bop") return;
    clearHooks();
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

// Keep focus (and a phone's keyboard) in the field when the clear button is pressed.
document.addEventListener("mousedown", function (event) {
  if (event.target.closest && event.target.closest("[data-clear]")) event.preventDefault();
});
`;

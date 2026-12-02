import { TEXTS, type Language } from "@boppin/texts/website";
import { html, type SafeHtml } from "./html";
import { pasteBoxRulesScript } from "./paste-box-rules";
import { PASTE_ENDPOINT } from "./endpoints";

/** The paste endpoint's answer to the page's script: where to go, or the message to show under the box. */
export type PasteAnswer = { to: string } | { error: string };

export function pasteBox({ language, value, error, autofocus }: { language: Language; value: string; error: string | null; autofocus: boolean }): SafeHtml {
  const texts = TEXTS[language];
  return html`<form class="convert" method="post" action="${PASTE_ENDPOINT}" novalidate>
    <label class="sr-only" for="url">${texts.pasteBoxLabel}</label>
    <div class="field">
      <input id="url" name="url" type="text" enterkeyhint="go" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${texts.pasteBoxPlaceholder}" value="${value}"${error === null ? "" : html` aria-describedby="error"`}${autofocus ? html` autofocus` : ""}>
      <button class="clear" type="button" data-clear aria-label="${texts.pasteBoxClear}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></button>
      <button class="btn primary" type="submit"><span class="label">${texts.pasteBoxBop}</span></button>
    </div>
    ${error === null ? "" : html`<p class="error" id="error" role="alert">${error}</p>`}
  </form>`;
}

/** What the Paste box's script says, in the reader's language: for the `<body>`'s data attributes it reads them from. */
export function pasteBoxData(language: Language): Record<string, string> {
  return { bopping: TEXTS[language].pasteBoxBopping };
}

/**
 * Goes first in a page's own script, which calls `setup()` once its other parts are in. They may
 * call `convert`, `clearHooks`, `pageSays` and `pasteBoxRules`; this names nothing of theirs, so it works without any of them.
 */
export const PASTE_BOX_SCRIPT = `${pasteBoxRulesScript("pasteBoxRules")}

// The Worker writes the page in the reader's language, so the script's texts come with it.
function pageSays(name) {
  return document.body.getAttribute("data-" + name) || "";
}

// The other parts hook in here: each setup hook gets the form once, and the clear hooks run when
// the box is submitted, pasted into or cleared. A submit hook that answers true has taken the
// submit (Enter) itself, and nothing is posted.
var pasteBoxHooks = { setup: [], clear: [], submit: [] };

function setup() {
  var form = document.querySelector("form.convert");
  if (form) scriptPasteBox(form);
  pasteBoxHooks.setup.forEach(function (hook) { hook(form); });
}

function clearHooks() {
  pasteBoxHooks.clear.forEach(function (hook) { hook(); });
}

// The bop button is only for a page without this script. With it, Enter and the rows under the box
// do all the button did, and "bopping" shows in its place while a paste converts. The clear button
// needs this script, so it only shows once the script runs.
function scriptPasteBox(form) {
  form.classList.add("scripted");
  var bopping = document.createElement("span");
  bopping.className = "bopping";
  bopping.setAttribute("role", "status");
  form.querySelector("button[type=submit]").replaceWith(bopping);
}

function setBusy(form, busy) {
  form.classList.toggle("busy", busy);
  form.querySelector(".bopping").textContent = busy ? pageSays("bopping") : "";
  turnRecords(busy);
}

function clearError(input) {
  var error = document.getElementById("error");
  if (!error) return;
  error.remove();
  input.removeAttribute("aria-describedby");
}

// The same line the server writes under the box for a failed plain post.
function showError(form, message) {
  var error = document.getElementById("error");
  if (!error) {
    error = document.createElement("p");
    error.className = "error";
    error.id = "error";
    error.setAttribute("role", "alert");
    form.querySelector(".field").after(error);
  }
  error.textContent = message;
  form.elements.url.setAttribute("aria-describedby", "error");
}

document.addEventListener("input", function (event) {
  if (event.target.id === "url") clearError(event.target);
});

// A page the bfcache brings back is the one left for the bop page, still busy: that paste is
// done, so the box is ready for the next.
window.addEventListener("pageshow", function (event) {
  var input = document.getElementById("url");
  if (!input || !event.persisted) return;
  input.value = "";
  clearError(input);
  clearHooks();
  if (input.form.classList.contains("busy")) setBusy(input.form, false);
});

function convert(form, picked) {
  var input = form.elements.url;
  if (form.classList.contains("busy")) return;
  if (!picked && !input.value.trim()) { input.focus(); return; }
  var pasted = picked || input.value;
  setBusy(form, true);
  // The answer says where to go rather than being the page, so the bop page is opened once, by a
  // plain navigation the box stays busy through. A refused pick leaves the typed words in the box.
  fetch(form.action, { method: "POST", body: new URLSearchParams({ url: pasted }), headers: { Accept: "application/json" } })
    .then(function (response) { return response.json(); })
    .then(function (answer) {
      if (answer && typeof answer.to === "string" && /^\\/[^\\/\\\\]/.test(answer.to)) return location.assign(answer.to);
      if (!answer || typeof answer.error !== "string") throw new Error("unexpected answer");
      setBusy(form, false);
      showError(form, answer.error);
      input.focus();
    })
    .catch(function () {
      if (picked) input.value = picked;
      form.submit();
    });
}

document.addEventListener("submit", function (event) {
  var pasteBox = document.querySelector("form.convert");
  if (!pasteBox || event.target !== pasteBox) return;
  event.preventDefault();
  if (pasteBox.classList.contains("busy")) return;
  if (pasteBoxHooks.submit.some(function (hook) { return hook(pasteBox); })) return;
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
  if (!event.target.closest("[data-clear]")) return;
  var input = document.getElementById("url");
  input.value = "";
  clearHooks();
  input.focus();
});

// Keep focus (and a phone's keyboard) in the field when the clear button is pressed.
document.addEventListener("mousedown", function (event) {
  if (event.target.closest && event.target.closest("[data-clear]")) event.preventDefault();
});
`;

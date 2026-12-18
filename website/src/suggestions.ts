import { SUGGEST_MIN_CHARS, type SongRow, type SuggestRefusal } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { html, trusted, type SafeHtml } from "./html";
import { SUGGESTION_ROWS_ENDPOINT } from "./endpoints";
import { coverRetryScript, coverRulesScript } from "./cover-rules";
import { MEASURES, TIMES } from "./look";
import { suggestionRulesScript } from "./suggestion-rules";

/** A Suggestion with no cover, or whose cover failed: the drawn record. */
const DRAWN_COVER = trusted('<span class="song-cover drawn"></span>');

/**
 * The options of the paste box's combobox, which the landing script puts in its listbox. The
 * script picks a row by its data-link, through the paste path.
 */
function suggestionRows(rows: readonly SongRow[]): SafeHtml {
  return html`${rows.map(
    (row, i) =>
      html`<li class="song" role="option" id="suggest-${i}" aria-selected="false" data-link="${row.link}">${
        row.cover === null
          ? DRAWN_COVER
          : html`<img class="song-cover" src="${row.cover}" alt="" width="${MEASURES.suggestionCover}" height="${MEASURES.suggestionCover}" referrerpolicy="no-referrer">`
      }<span class="song-text"><span class="song-title">${row.title}</span><span class="song-artist">${row.artist}</span>${
        row.album === null ? "" : html`<span class="song-album">${row.album}</span>`
      }</span></li>`,
  )}`;
}

/** The one option for a link that didn't arrive by paste. The script fills in what it says, and the link as its text and data-link. */
const LINK_ROW = html`<li class="song" role="option" id="suggest-link" aria-selected="false"><span class="song-cover link-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><span class="song-text"><span class="song-title"></span><span class="song-artist"></span></span></li>`;

// Only the server can tell a bare host and path that is a link (deezer.com/track/1) from words
// (example.com/song), so its answer says which, and the script gives a link its row.
const PASTE_HEADER = "X-Boppin-Paste";

/**
 * The suggest endpoint's answer: the rows for words, or none and the paste mark for text that is a paste.
 * A refusal gets its own status, so the panel can say which.
 */
export function suggestAnswer(answer: readonly SongRow[] | "paste" | SuggestRefusal): Response {
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  if (answer === "limit" || answer === "down")
    return new Response("", { status: answer === "limit" ? 429 : 503, headers });
  if (answer === "paste") headers.set(PASTE_HEADER, "1");
  return new Response(answer === "paste" ? "" : suggestionRows(answer).value, { headers });
}

/** For the `<body>`'s data attributes, which the Suggestions script reads its texts from. */
export function suggestionsData(language: Language): Record<string, string> {
  const texts = TEXTS[language];
  return {
    "list-label": texts.songSearchListLabel,
    "note-finding": texts.songSearchFinding,
    "note-none": texts.songSearchNone,
    "note-short": texts.songSearchShort({ letters: String(SUGGEST_MIN_CHARS) }),
    "note-empty": texts.songSearchEmpty,
    "note-limit": texts.songSearchLimit,
    "note-down": texts.songSearchDown,
    "link-row": texts.songSearchLinkRow,
    "isrc-row": texts.songSearchIsrcRow,
  };
}

/** Goes after the Paste box's script, which it hooks into and whose `convert`, `pageSays`, `pasteBoxRules` and `widePage` it uses. */
export const SUGGESTIONS_SCRIPT = `// Suggestions as you type (#157): the paste box is a combobox only with this script, and the
// Suggestions are the only list of songs. Words are never posted: a song search needs this script.
// What the panel holds and what is asked for is suggestionRules' (suggestion-rules.ts); this draws it,
// keeps the rows' markup, and asks.
${suggestionRulesScript("suggestionRules", "pasteBoxRules")}
${coverRulesScript("suggestionCovers")}
${coverRetryScript("tryASuggestionCoverAgain", "suggestionCovers")}
var suggested = suggestionRules.closed("");
var pending = { timer: 0, call: null, words: null };
var NOTES = { songSearchFinding: pageSays("note-finding"), songSearchNone: pageSays("note-none"), songSearchShort: pageSays("note-short"), songSearchEmpty: pageSays("note-empty"), songSearchLimit: pageSays("note-limit"), songSearchDown: pageSays("note-down") };
var LINK_ROW = ${JSON.stringify(LINK_ROW.value)};
var DRAWN_COVER = ${JSON.stringify(DRAWN_COVER.value)};
var LINK_ROW_SAYS = { "link row": pageSays("link-row"), "isrc row": pageSays("isrc-row") };

pasteBoxHooks.setup.push(function (form) { if (form) setupSuggestions(form); });
pasteBoxHooks.clear.push(function () { var input = document.getElementById("url"); move(suggestionRules.closed(input ? input.value : "")); });
pasteBoxHooks.submit.push(submitTyped);

// A note in the panel says why no rows show. It is not an option: the box's status region reads
// it out, as a live region inside the hidden panel might not be.
function setupSuggestions(form) {
  var input = form.elements.url;
  var panel = document.createElement("div");
  panel.className = "suggest";
  panel.hidden = true;
  panel.innerHTML = '<ul role="listbox" id="suggest"></ul><p class="note" aria-hidden="true" hidden></p>';
  panel.querySelector("[role=listbox]").setAttribute("aria-label", pageSays("list-label"));
  form.appendChild(panel);
  var status = document.createElement("p");
  status.className = "sr-only suggest-status";
  status.setAttribute("role", "status");
  form.appendChild(status);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", "suggest");
  input.setAttribute("aria-expanded", "false");
  suggested = suggestionRules.closed(input.value);
}

function suggestPanel() { return document.querySelector(".suggest"); }
function suggestRows() { var panel = suggestPanel(); return panel ? Array.prototype.slice.call(panel.querySelectorAll("[role=option]")) : []; }

function move(next, keystroke) {
  suggested = next;
  if (!suggested.pausing || keystroke) clearTimeout(pending.timer);
  if (suggested.pausing && keystroke) pending.timer = setTimeout(paused, ${TIMES.suggestionsPause});
  if (pending.call && pending.words !== suggested.asking) {
    pending.call.abort();
    pending.call = null;
    pending.words = null;
  }
  draw();
}

function paused() {
  var step = suggestionRules.paused(suggested);
  move(step.suggestions);
  if (step.ask !== null) askForSuggestions(step.ask);
}

// The rows' markup stays while the rules hold songs: they are for the words in data-words.
function draw() {
  var panel = suggestPanel(), input = document.getElementById("url");
  if (!panel) return;
  var holds = suggested.holds, list = panel.querySelector("[role=listbox]");
  if (holds === "link row" || holds === "isrc row") {
    if (panel.getAttribute("data-words") !== suggested.rowsFor || !panel.querySelector("#suggest-link")) setLinkRow(suggested.rowsFor, holds);
  } else if (holds !== "songs" && list.firstChild) {
    list.innerHTML = "";
    panel.removeAttribute("data-words");
  }
  setNote(NOTES[holds] || "", holds === "songSearchFinding");
  var hasRows = suggestRows().length > 0, open = suggestionRules.shows(suggested) !== "nothing";
  panel.hidden = !open;
  input.setAttribute("aria-expanded", open && hasRows ? "true" : "false");
  if (!open || !hasRows) highlight(null);
  else if (!panel.querySelector(".on")) highlight(suggestRows()[0]);
  if (open) reveal(panel, input);
}

// The same note again while typing is not read out again.
function setNote(text, finding) {
  var panel = suggestPanel(), note = panel.querySelector(".note");
  note.textContent = text;
  note.hidden = !text;
  note.classList.toggle("finding", !!finding);
  var status = panel.parentNode.querySelector(".suggest-status");
  if (status.textContent.trim() !== text) status.textContent = text;
}

// Enter reads the note out again: a status region is read out only when its text changes, so the same note again gets a space.
function sayNoteAgain(before) {
  var text = NOTES[suggestionRules.shows(suggested)];
  if (!text || before.trim() !== text) return;
  var status = suggestPanel().parentNode.querySelector(".suggest-status");
  status.textContent = before === text ? text + "\\u00a0" : text;
}

function setRows(markup, words) {
  var panel = suggestPanel();
  panel.querySelector("[role=listbox]").innerHTML = markup;
  panel.setAttribute("data-words", words);
  highlight(null);
}

// Also for a bare host and path the server's answer calls a link, which the box itself gives no row.
function setLinkRow(link, holds) {
  setRows(LINK_ROW, link);
  var row = suggestRows()[0];
  row.setAttribute("data-link", link);
  row.querySelector(".song-title").textContent = LINK_ROW_SAYS[holds];
  row.querySelector(".song-artist").textContent = link;
}

function highlight(row) {
  var input = document.getElementById("url");
  suggestRows().forEach(function (each) {
    each.classList.toggle("on", each === row);
    each.setAttribute("aria-selected", each === row ? "true" : "false");
  });
  if (!row) { input.removeAttribute("aria-activedescendant"); return; }
  input.setAttribute("aria-activedescendant", row.id);
  if (row.closest("[hidden]")) return;
  if (widePage.matches) { row.scrollIntoView({ block: "nearest" }); return; }
  // On the phone's pick the page stays put under the keyboard: only the panel scrolls.
  var panel = suggestPanel(), shows = panel.getBoundingClientRect(), at = row.getBoundingClientRect();
  if (at.top < shows.top) panel.scrollTop -= shows.top - at.top + 6;
  else if (at.bottom > shows.bottom) panel.scrollTop += at.bottom - shows.bottom + 6;
}

// On the wide page, in a window too short for the rows under the box: scroll them up into what still
// shows, but never the box out of sight. Rows that still don't fit scroll inside the panel. On the
// phone's pick the styles give the panel the room above the box.
function reveal(panel, input) {
  if (!widePage.matches) return;
  var view = window.visualViewport;
  var top = view ? view.offsetTop : 0, bottom = top + (view ? view.height : window.innerHeight);
  panel.style.removeProperty("max-height");
  var by = Math.min(panel.getBoundingClientRect().bottom + 8 - bottom, input.getBoundingClientRect().top - 8 - top);
  if (by > 0) window.scrollBy(0, by);
  var room = bottom - 8 - panel.getBoundingClientRect().top;
  if (panel.getBoundingClientRect().height > room) panel.style.maxHeight = Math.max(room, 120) + "px";
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", function () {
    var panel = suggestPanel();
    if (panel && !panel.hidden) reveal(panel, document.getElementById("url"));
  });
}

// The visitor's limit (429) and Deezer not answering (503) say so; any other failed call is no answer.
// Text the server calls a paste gets the link's row.
var REFUSED = { 429: "limit", 503: "down" };
function askForSuggestions(words) {
  var call = new AbortController();
  pending.call = call;
  pending.words = words;
  fetch(${JSON.stringify(SUGGESTION_ROWS_ENDPOINT)}, { method: "POST", body: new URLSearchParams({ q: words }), signal: call.signal })
    .then(function (response) {
      if (REFUSED[response.status]) return { kind: REFUSED[response.status] };
      if (!response.ok) return { kind: "no answer" };
      if (response.headers.has(${JSON.stringify(PASTE_HEADER)})) return { kind: "paste" };
      return response.text().then(function (markup) {
        var rows = document.createElement("template");
        rows.innerHTML = markup;
        return { kind: rows.content.querySelector("[role=option]") ? "songs" : "no songs", markup: markup };
      });
    })
    .catch(function () { return { kind: "no answer" }; })
    .then(function (answer) {
      if (pending.call !== call) return;
      pending.call = null;
      pending.words = null;
      if (!suggestPanel()) return;
      var next = suggestionRules.answered(suggested, words, answer.kind);
      if (next.holds === "songs" && next.rowsFor === words) setRows(answer.markup, words);
      move(next);
    });
}

// Enter picks the highlighted row, or shows rows or a note, or does nothing while a refusal's note shows.
function submitTyped(form, noteShows) {
  var input = form.elements.url, panel = suggestPanel();
  if (!panel) return false;
  input.focus();
  // The browser may have put text back on back/forward with no input event: nothing shows or is asked for it yet.
  if (suggested.box !== input.value) suggested = suggestionRules.closed(input.value);
  var before = form.querySelector(".suggest-status").textContent;
  var step = suggestionRules.enter(suggested, noteShows);
  move(step.suggestions);
  sayNoteAgain(before);
  if (step.ask !== null) askForSuggestions(step.ask);
  if (step.picks && panel.querySelector(".on")) pick(panel.querySelector(".on"));
  return true;
}

function pick(row) {
  var form = document.querySelector("form.convert");
  var link = row.getAttribute("data-link");
  var cover = row.querySelector("img.song-cover");
  move(suggestionRules.closed(form.elements.url.value));
  convert(form, link, cover && cover.getAttribute("src"));
}

document.addEventListener("click", function (event) {
  var row = event.target.closest(".suggest [role=option]");
  if (row) pick(row);
});

// Keep focus (and a phone's keyboard) in the field when a suggestion is pressed.
document.addEventListener("mousedown", function (event) {
  if (event.target.closest && event.target.closest(".suggest")) event.preventDefault();
});

// A failed cover with no try left gives its place to the drawn record's own markup; one still to be tried keeps it.
document.addEventListener("error", function (event) {
  var cover = event.target;
  if (!cover.matches || !cover.matches(".suggest img.song-cover")) return;
  cover.tried = suggestionCovers.failed(cover.tried || suggestionCovers.start("Suggestion", true), performance.now());
  var drawn = cover.tried.shows === "the drawn record";
  if (drawn && cover.tried.nextTryAt === null) {
    var record = document.createElement("template");
    record.innerHTML = DRAWN_COVER;
    cover.replaceWith(record.content.firstChild);
    return;
  }
  cover.classList.toggle("drawn", drawn);
  tryASuggestionCoverAgain(cover.tried, function (again) {
    cover.tried = again;
    cover.src = cover.getAttribute("src");
  });
}, true);
document.addEventListener("load", function (event) {
  var cover = event.target;
  if (cover.matches && cover.matches(".suggest img.song-cover")) cover.classList.remove("drawn");
}, true);

document.addEventListener("input", function (event) {
  var input = event.target;
  if (input.id !== "url" || !suggestPanel()) return;
  if (input.form.classList.contains("busy")) { move(suggestionRules.closed(input.value)); return; }
  move(suggestionRules.arrived(suggested, input.value, event.inputType === "insertFromPaste" ? "pasted" : "typed"), true);
});

document.addEventListener("keydown", function (event) {
  var input = event.target;
  if (input.id !== "url" || event.isComposing) return;
  var panel = suggestPanel(), rows = suggestRows();
  if (!panel) return;
  if (event.key === "Escape" && !panel.hidden) {
    event.preventDefault();
    move(suggestionRules.escape(suggested));
    return;
  }
  if (rows.length === 0 || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
  event.preventDefault();
  if (panel.hidden) { move(suggestionRules.focused(suggested)); return; }
  var on = panel.querySelector(".on");
  // The keys follow the screen: on the phone's pick the rows are drawn upward from the box.
  var step = (event.key === "ArrowDown") === widePage.matches ? 1 : -1;
  var at = on ? (rows.indexOf(on) + step + rows.length) % rows.length : step > 0 ? 0 : rows.length - 1;
  highlight(rows[at]);
});

document.addEventListener("mouseover", function (event) {
  var row = event.target.closest && event.target.closest(".suggest [role=option]");
  if (row && !row.classList.contains("on")) highlight(row);
});

// On boppin.de the Suggestions stay open when the box loses the focus: only the clear button and Escape close them.
document.addEventListener("focusin", function (event) {
  if (event.target.id === "url") move(suggestionRules.focused(suggested));
});`;

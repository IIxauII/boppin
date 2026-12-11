import { SUGGEST_MIN_CHARS, type SongRow, type SuggestRefusal } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { html, type SafeHtml } from "./html";
import { SUGGESTION_ROWS_ENDPOINT } from "./endpoints";

/**
 * The options of the paste box's combobox, which the landing script puts in its listbox. The
 * script picks a row by its data-link, through the paste path.
 */
function suggestionRows(rows: readonly SongRow[]): SafeHtml {
  return html`${rows.map((row, i) => html`<li class="song" role="option" id="suggest-${i}" aria-selected="false" data-link="${row.link}">${
    row.cover === null ? html`<span class="song-cover"></span>` : html`<img class="song-cover" src="${row.cover}" alt="" width="44" height="44" referrerpolicy="no-referrer">`
  }<span class="song-text"><span class="song-title">${row.title}</span><span class="song-artist">${row.artist}</span>${
    row.album === null ? "" : html`<span class="song-album">${row.album}</span>`
  }</span></li>`)}`;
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
  if (answer === "limit" || answer === "down") return new Response("", { status: answer === "limit" ? 429 : 503, headers });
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
// A bop is only made from a row the person has seen, so Enter picks the highlighted row only while
// the rows are for the text now in the box; before that it asks for them. A link that didn't arrive
// by paste gets one row of its own, picked the same way: a pasted one bops at once.
var pending = { timer: 0, call: null, words: null };
var NOTES = { finding: pageSays("note-finding"), none: pageSays("note-none"), short: pageSays("note-short"), empty: pageSays("note-empty"), limit: pageSays("note-limit"), down: pageSays("note-down") };
var LINK_ROW = ${JSON.stringify(LINK_ROW.value)};
var LINK_ROW_SAYS = { link: pageSays("link-row"), isrc: pageSays("isrc-row") };

pasteBoxHooks.setup.push(function (form) { if (form) setupSuggestions(form); });
pasteBoxHooks.clear.push(clearSuggestions);
pasteBoxHooks.submit.push(submitTyped);

// A note in the panel says why no rows show. It is not an option: the box's status region reads
// it out, as a live region inside the hidden panel might not be.
function setupSuggestions(form) {
  stopAsking();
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
}

function suggestPanel() { return document.querySelector(".suggest"); }
function suggestRows() { var panel = suggestPanel(); return panel ? Array.prototype.slice.call(panel.querySelectorAll("[role=option]")) : []; }

function getsLinkRow(text, arrived) {
  var arrival = pasteBoxRules.onArrival(text, arrived);
  return arrival === "link row" || arrival === "isrc row";
}

// The panel's data-words are the text its rows are for: the words of a song search, or a link.
function answered(words) {
  var panel = suggestPanel();
  return !!panel && words !== null && panel.getAttribute("data-words") === words;
}
function rowsKey(input) { var text = input.value.trim(); return pasteBoxRules.isLink(text) ? text : pasteBoxRules.songsAskedFor(input.value); }
function rowsFit(input) { return answered(rowsKey(input)) && suggestRows().length > 0; }
function noneFound(words) { return answered(words) && suggestRows().length === 0; }

function stopAsking() {
  clearTimeout(pending.timer);
  if (pending.call) pending.call.abort();
  pending.call = null;
  pending.words = null;
}

function noteText() {
  var note = document.querySelector(".suggest .note");
  return note && !note.hidden ? note.textContent : "";
}

function setNote(text, finding) {
  var panel = suggestPanel();
  if (!panel) return;
  var note = panel.querySelector(".note");
  note.textContent = text;
  note.hidden = !text;
  note.classList.toggle("finding", !!finding);
  // A status region is read out only when its text changes, so the same note again gets a space.
  var status = panel.parentNode.querySelector(".suggest-status");
  status.textContent = text && status.textContent === text ? text + "\\u00a0" : text;
}

function setRows(markup, words) {
  var panel = suggestPanel();
  panel.querySelector("[role=listbox]").innerHTML = markup;
  if (words === null) panel.removeAttribute("data-words"); else panel.setAttribute("data-words", words);
  highlight(null);
}

// Also for a bare host and path the server's answer calls a link, which the box itself gives no row.
function setLinkRow(link) {
  stopAsking();
  setRows(LINK_ROW, link);
  setNote("");
  var row = suggestRows()[0];
  row.setAttribute("data-link", link);
  row.querySelector(".song-title").textContent = pasteBoxRules.onArrival(link, "typed") === "isrc row" ? LINK_ROW_SAYS.isrc : LINK_ROW_SAYS.link;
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

// Open shows the rows, or the note: the panel never shows empty.
function showSuggestions(open) {
  var panel = suggestPanel(), input = document.getElementById("url");
  if (!panel) return;
  var hasRows = suggestRows().length > 0;
  open = open && (hasRows || noteText() !== "");
  panel.hidden = !open;
  input.setAttribute("aria-expanded", open && hasRows ? "true" : "false");
  if (!open || !hasRows) highlight(null);
  else if (!panel.querySelector(".on")) highlight(suggestRows()[0]);
  if (open) reveal(panel, input);
}

function clearSuggestions() {
  stopAsking();
  if (!suggestPanel()) return;
  setRows("", null);
  setNote("");
  showSuggestions(false);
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

// The visitor's limit (429) and Deezer not answering (503) say so. Any other failed call answers
// as none found: a finding note that never went away would be worse.
// Text the server calls a paste gets the link's row.
var REFUSED = { 429: NOTES.limit, 503: NOTES.down };
function refusedNote() { var text = noteText(); return text === REFUSED[429] || text === REFUSED[503]; }
function askForSuggestions(words) {
  var call = new AbortController();
  pending.call = call;
  pending.words = words;
  fetch(${JSON.stringify(SUGGESTION_ROWS_ENDPOINT)}, { method: "POST", body: new URLSearchParams({ q: words }), signal: call.signal })
    .then(function (response) {
      if (REFUSED[response.status]) return { refused: REFUSED[response.status] };
      if (!response.ok) return { markup: "", paste: false };
      return response.text().then(function (markup) { return { markup: markup, paste: response.headers.has(${JSON.stringify(PASTE_HEADER)}) }; });
    })
    .catch(function () { return { markup: "", paste: false }; })
    .then(function (answer) {
      if (pending.call !== call) return;
      pending.call = null;
      pending.words = null;
      if (!suggestPanel()) return;
      // Not an answer for these words: Enter on them asks again. The same note again while typing
      // is not read out again.
      if (answer.refused) {
        setRows("", null);
        if (noteText() !== answer.refused) setNote(answer.refused);
      } else if (answer.paste) setLinkRow(words);
      else {
        setRows(answer.markup, words);
        setNote(suggestRows().length > 0 ? "" : NOTES.none);
      }
      showSuggestions(document.activeElement === document.getElementById("url"));
    });
}

// Enter: it picks the highlighted row, or shows rows or a note, so it never does nothing.
function submitTyped(form) {
  var input = form.elements.url, text = input.value.trim(), panel = suggestPanel();
  if (!panel) return false;
  input.focus();
  if (rowsFit(input)) {
    var on = panel.querySelector(".on");
    if (!panel.hidden && on) pick(on); else showSuggestions(true);
    return true;
  }
  var words = pasteBoxRules.songsAskedFor(input.value);
  if (getsLinkRow(text, "typed")) {
    setLinkRow(text);
  } else if (words === null) {
    stopAsking();
    setRows("", null);
    setNote(text ? NOTES.short : NOTES.empty);
  } else if (noneFound(words)) {
    setNote(NOTES.none);
  } else {
    setRows("", null);
    setNote(NOTES.finding, true);
    if (pending.words !== words) {
      stopAsking();
      askForSuggestions(words);
    }
  }
  showSuggestions(true);
  return true;
}

function pick(row) {
  var form = document.querySelector("form.convert");
  var link = row.getAttribute("data-link");
  var cover = row.querySelector("img.song-cover");
  clearSuggestions();
  convert(form, link, cover && cover.getAttribute("src"));
}

document.addEventListener("click", function (event) {
  var row = event.target.closest(".suggest [role=option]");
  if (row) pick(row);
});

// Keep focus (and a phone's keyboard) in the field when a suggestion is pressed: leaving the box
// would hide the rows and lose the highlighted one.
document.addEventListener("mousedown", function (event) {
  if (event.target.closest && event.target.closest(".suggest")) event.preventDefault();
});

// A note is for the text it was shown for, but the limit's and Deezer's are for the time: they stay
// until the next answer, which may still be the same. Rows for other words stay until new ones come.
// A pasted link gets no row: the paste box bops it at once.
document.addEventListener("input", function (event) {
  var input = event.target, panel = suggestPanel();
  if (input.id !== "url" || !panel) return;
  stopAsking();
  var text = input.value.trim(), words = pasteBoxRules.songsAskedFor(input.value);
  if (getsLinkRow(input.value, event.inputType === "insertFromPaste" ? "pasted" : "typed") && !input.form.classList.contains("busy")) {
    setLinkRow(text);
    showSuggestions(true);
    return;
  }
  if (words === null || input.form.classList.contains("busy")) { clearSuggestions(); return; }
  if (!refusedNote()) setNote("");
  if (rowsFit(input)) { showSuggestions(true); return; }
  showSuggestions(!panel.hidden);
  pending.timer = setTimeout(function () { askForSuggestions(words); }, 300);
});

document.addEventListener("keydown", function (event) {
  var input = event.target;
  if (input.id !== "url" || event.isComposing) return;
  var panel = suggestPanel(), rows = suggestRows();
  if (!panel) return;
  if (event.key === "Escape" && !panel.hidden) {
    event.preventDefault();
    showSuggestions(false);
    return;
  }
  if (rows.length === 0 || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
  event.preventDefault();
  if (panel.hidden) { if (rowsFit(input)) showSuggestions(true); return; }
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

// The wait lets a tap that blurred the box on its way still land on its row.
document.addEventListener("focusout", function (event) {
  if (event.target.id !== "url") return;
  setTimeout(function () {
    if (document.activeElement !== document.getElementById("url")) showSuggestions(false);
  }, 200);
});
document.addEventListener("focusin", function (event) {
  if (event.target.id === "url" && (rowsFit(event.target) || noteText() !== "")) showSuggestions(true);
});`;

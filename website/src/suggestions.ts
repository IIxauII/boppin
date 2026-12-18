import { SUGGEST_MIN_CHARS, type SongRow, type SuggestRefusal } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { html, trusted, type SafeHtml } from "./html";
import { MEASURES } from "./look";

/** A Suggestion with no cover, or whose cover failed: the drawn record. */
export const DRAWN_COVER = trusted('<span class="song-cover drawn"></span>');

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
export const LINK_ROW = html`<li class="song" role="option" id="suggest-link" aria-selected="false"><span class="song-cover link-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><span class="song-text"><span class="song-title"></span><span class="song-artist"></span></span></li>`;

// Only the server can tell a bare host and path that is a link (deezer.com/track/1) from words
// (example.com/song), so its answer says which, and the script gives a link its row.
export const PASTE_HEADER = "X-Boppin-Paste";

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

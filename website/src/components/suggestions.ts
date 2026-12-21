import { SUGGEST_MIN_CHARS, type SongRow, type SuggestRefusal } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { html, trusted, type SafeHtml } from "./html";
import { PASTE_HEADER } from "../rules/endpoints";
import { MEASURES } from "../rules/look";
import { DRAWN_COVER } from "../rules/drawn-cover";

function suggestionRows(rows: readonly SongRow[]): SafeHtml {
  return html`${rows.map(
    (row, i) =>
      html`<li class="song" role="option" id="suggest-${i}" aria-selected="false" data-link="${row.link}">${
        row.cover === null
          ? trusted(DRAWN_COVER)
          : html`<img class="song-cover" src="${row.cover}" alt="" width="${MEASURES.suggestionCover}" height="${MEASURES.suggestionCover}" referrerpolicy="no-referrer">`
      }<span class="song-text"><span class="song-title">${row.title}</span><span class="song-artist">${row.artist}</span>${
        row.album === null ? "" : html`<span class="song-album">${row.album}</span>`
      }</span></li>`,
  )}`;
}

export function suggestAnswer(answer: readonly SongRow[] | "paste" | SuggestRefusal): Response {
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  if (answer === "limit" || answer === "down")
    return new Response("", { status: answer === "limit" ? 429 : 503, headers });
  if (answer === "paste") headers.set(PASTE_HEADER, "1");
  return new Response(answer === "paste" ? "" : suggestionRows(answer).value, { headers });
}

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

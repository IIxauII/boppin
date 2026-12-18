import { SUGGEST_MIN_CHARS, type SongRow, type SuggestRefusal } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { PASTE_HEADER } from "./endpoints";
import { ROWS } from "./rows-as";
import { html, trusted, type SafeHtml } from "./html";
import { MEASURES } from "./look";

export const DRAWN_COVER = trusted('<span class="song-cover drawn"></span>');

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

export const LINK_ROW = html`<li class="song" role="option" id="suggest-link" aria-selected="false"><span class="song-cover link-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><span class="song-text"><span class="song-title"></span><span class="song-artist"></span></span></li>`;

/** The rows the browser clones, empty: their markup is written here alone. */
export const ROW_TEMPLATES = html`<template id="song-row"><li class="song" role="option" aria-selected="false"><img class="song-cover" alt="" width="${MEASURES.suggestionCover}" height="${MEASURES.suggestionCover}" referrerpolicy="no-referrer"><span class="song-text"><span class="song-title"></span><span class="song-artist"></span><span class="song-album"></span></span></li></template><template id="link-row">${LINK_ROW}</template><template id="drawn-cover">${DRAWN_COVER}</template>`;

export function suggestAnswer(answer: readonly SongRow[] | "paste" | SuggestRefusal): Response {
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  if (answer === "limit" || answer === "down")
    return new Response("", { status: answer === "limit" ? 429 : 503, headers });
  if (answer === "paste") headers.set(PASTE_HEADER, "1");
  if (ROWS === "json" && answer !== "paste") return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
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

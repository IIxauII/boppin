import { TEXTS, type Language } from "@boppin/texts/website";
import { html, trusted, type SafeHtml } from "./html";
import { MEASURES } from "../rules/look";

const LINK_MARK = trusted(
  '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
);

/** Empty: the page's script fills them (src/browser/suggestion-rows.ts). */
export function suggestionTemplates(): SafeHtml {
  const side = MEASURES.suggestionCover;
  return html`<template id="song-row"><li class="song" role="option" aria-selected="false"><img class="song-cover" alt="" width="${side}" height="${side}" referrerpolicy="no-referrer"><span class="song-text"><span class="song-title"></span><span class="song-artist"></span><span class="song-album"></span></span></li></template>
  <template id="link-row"><li class="song" role="option" id="suggest-link" aria-selected="false"><span class="song-cover link-mark" aria-hidden="true">${LINK_MARK}</span><span class="song-text"><span class="song-title"></span><span class="song-artist"></span></span></li></template>
  <template id="drawn-cover"><span class="song-cover drawn"></span></template>`;
}

export function suggestionsData(language: Language): Record<string, string> {
  const texts = TEXTS[language];
  return {
    "list-label": texts.songSearchListLabel,
    "note-finding": texts.songSearchFinding,
    "note-none": texts.songSearchNone,
    "note-empty": texts.songSearchEmpty,
    "link-row": texts.songSearchLinkRow,
    "isrc-row": texts.songSearchIsrcRow,
  };
}

import { TEXTS, type Language } from "@boppin/texts/website";
import type { Child } from "hono/jsx";
import { MEASURES } from "../rules/look";
import { drawnOnce } from "./markup";

const SIDE = MEASURES.suggestionCover;

function SongRow({ id, cover, album }: { readonly id?: string; readonly cover: Child; readonly album?: Child }) {
  return (
    <li class="song" role="option" id={id} aria-selected="false">
      {cover}
      <span class="song-text">
        <span class="song-title"></span>
        <span class="song-artist"></span>
        {album}
      </span>
    </li>
  );
}

const LINK_MARK = (
  <span class="song-cover link-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="22" height="22">
      <path
        d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  </span>
);

/** Empty: the page's script fills them (src/browser/suggestion-rows.ts). */
export const SUGGESTION_TEMPLATES = drawnOnce(
  <>
    <template id="song-row">
      <SongRow
        cover={<img class="song-cover" alt="" width={SIDE} height={SIDE} referrerpolicy="no-referrer" />}
        album={<span class="song-album"></span>}
      />
    </template>
    <template id="link-row">
      <SongRow id="suggest-link" cover={LINK_MARK} />
    </template>
    <template id="drawn-cover">
      <span class="song-cover drawn"></span>
    </template>
  </>,
);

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

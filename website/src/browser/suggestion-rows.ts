import { safeArtwork } from "@boppin/catalog";
import type { SongRow } from "@boppin/paste";
import { pageSays } from "./page-says";
import { fromTemplate } from "./page-template";
import type { SuggestionPanel } from "./suggestion-panel";
import { scrollToRow } from "./suggestion-place";
import { widePage } from "./wide-page";

export function suggestionRows({ list }: SuggestionPanel): readonly HTMLElement[] {
  return Array.from(list.querySelectorAll<HTMLElement>("[role=option]"));
}

export function highlightedRow({ list }: SuggestionPanel): HTMLElement | null {
  return list.querySelector<HTMLElement>(".on");
}

export function highlight(shown: SuggestionPanel, row: HTMLElement | null): void {
  const { input, panel } = shown;
  for (const each of suggestionRows(shown)) {
    each.classList.toggle("on", each === row);
    each.setAttribute("aria-selected", each === row ? "true" : "false");
  }
  if (!row) {
    input.removeAttribute("aria-activedescendant");
    return;
  }
  input.setAttribute("aria-activedescendant", row.id);
  if (panel.hidden === false) scrollToRow(shown, row);
}

export function rowByArrow(shown: SuggestionPanel, key: "ArrowDown" | "ArrowUp"): HTMLElement | null {
  const rows = suggestionRows(shown);
  const on = highlightedRow(shown);
  // On the phone's pick the rows are drawn upward from the box, so the keys turn round.
  const forward = (key === "ArrowDown") === widePage.matches;
  if (!on) return rows[forward ? 0 : rows.length - 1] ?? null;
  return rows[(rows.indexOf(on) + (forward ? 1 : -1) + rows.length) % rows.length] ?? null;
}

function setRows(shown: SuggestionPanel, rows: readonly HTMLElement[], words: string): void {
  shown.list.innerHTML = "";
  shown.list.append(...rows);
  shown.panel.dataset.words = words;
  highlight(shown, null);
}

function songRow({ link, title, artist, album, cover }: SongRow, index: number): HTMLElement[] {
  const row = fromTemplate("song-row");
  if (!row) return [];
  row.id = `suggest-${index}`;
  row.dataset.link = link;
  row.querySelector(".song-title")?.append(title);
  row.querySelector(".song-artist")?.append(artist);
  if (album === null) row.querySelector(".song-album")?.remove();
  else row.querySelector(".song-album")?.append(album);
  const picture = row.querySelector("img");
  const safe = safeArtwork(cover);
  if (safe === null) picture?.replaceWith(...drawnCover());
  else picture?.setAttribute("src", safe);
  return [row];
}

export function drawnCover(): HTMLElement[] {
  const drawn = fromTemplate("drawn-cover");
  return drawn ? [drawn] : [];
}

export function setSongRows(shown: SuggestionPanel, songs: readonly SongRow[], words: string): void {
  setRows(
    shown,
    songs.flatMap((song, index) => songRow(song, index)),
    words,
  );
}

export function setLinkRow(shown: SuggestionPanel, link: string, holds: "link row" | "isrc row"): void {
  if (shown.panel.dataset.words === link && shown.list.querySelector("#suggest-link")) return;
  const row = fromTemplate("link-row");
  if (!row) return;
  row.dataset.link = link;
  row.querySelector(".song-title")?.append(pageSays(holds === "link row" ? "link-row" : "isrc-row"));
  row.querySelector(".song-artist")?.append(link);
  setRows(shown, [row], link);
}

export function clearRows({ panel, list }: SuggestionPanel): void {
  if (!list.firstChild) return;
  list.innerHTML = "";
  delete panel.dataset.words;
}

import { pageSays } from "./page-says";
import type { SuggestionPanel } from "./suggestion-panel";
import { scrollToRow } from "./suggestion-place";
import { widePage } from "./wide-page";

const LINK_ROW =
  '<li class="song" role="option" id="suggest-link" aria-selected="false"><span class="song-cover link-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span><span class="song-text"><span class="song-title"></span><span class="song-artist"></span></span></li>';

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

export function setRows(shown: SuggestionPanel, markup: string, words: string): void {
  shown.list.innerHTML = markup;
  shown.panel.dataset.words = words;
  highlight(shown, null);
}

export function setLinkRow(shown: SuggestionPanel, link: string, holds: "link row" | "isrc row"): void {
  if (shown.panel.dataset.words === link && shown.list.querySelector("#suggest-link")) return;
  setRows(shown, LINK_ROW, link);
  const [row] = suggestionRows(shown);
  if (!row) return;
  row.dataset.link = link;
  row.querySelector(".song-title")?.append(pageSays(holds === "link row" ? "link-row" : "isrc-row"));
  row.querySelector(".song-artist")?.append(link);
}

export function clearRows({ panel, list }: SuggestionPanel): void {
  if (!list.firstChild) return;
  list.innerHTML = "";
  delete panel.dataset.words;
}

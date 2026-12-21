import type { SuggestionPanel } from "./suggestion-panel";
import { widePage } from "./wide-page";

export function scrollToRow({ panel }: SuggestionPanel, row: HTMLElement): void {
  if (widePage.matches) {
    row.scrollIntoView({ block: "nearest" });
    return;
  }
  // On the phone's pick scrollIntoView could move the page under the keyboard, so only the panel scrolls.
  const shows = panel.getBoundingClientRect();
  const at = row.getBoundingClientRect();
  if (at.top < shows.top) panel.scrollTop -= shows.top - at.top + 6;
  else if (at.bottom > shows.bottom) panel.scrollTop += at.bottom - shows.bottom + 6;
}

export function revealPanel({ panel, input }: SuggestionPanel): void {
  if (!widePage.matches) return;
  const view = window.visualViewport;
  const top = view ? view.offsetTop : 0;
  const bottom = top + (view ? view.height : window.innerHeight);
  panel.style.removeProperty("max-height");
  const by = Math.min(panel.getBoundingClientRect().bottom + 8 - bottom, input.getBoundingClientRect().top - 8 - top);
  if (by > 0) window.scrollBy(0, by);
  const room = bottom - 8 - panel.getBoundingClientRect().top;
  if (panel.getBoundingClientRect().height > room) panel.style.maxHeight = `${Math.max(room, 120)}px`;
}

import { musicAppName } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import type { Notice } from "./saved-music-app";
import { html, type SafeHtml } from "./html";

export function noticeText(notice: Notice | null, language: Language): SafeHtml | string {
  if (notice === null) return "";
  const texts = TEXTS[language];
  const values = { musicApp: musicAppName(notice.musicApp) };
  switch (notice.kind) {
    case "saved":
      return html`<p class="notice" role="status">${texts.noticeSaved(values)} <a href="${notice.undoUrl}" rel="nofollow">${texts.undo}</a></p>`;
    case "opens-here":
      return html`<p class="notice" role="status">${texts.noticeOpensHere(values)}</p>`;
    case "stopped":
      return html`<p class="notice" role="status">${texts.noticeStopped(values)}</p>`;
    case "switched":
      return html`<p class="notice" role="status">${texts.noticeSwitched(values)}</p>`;
  }
}

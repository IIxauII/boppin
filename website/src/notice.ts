import { musicAppName } from "@boppin/catalog";
import type { Notice } from "./saved-music-app";
import { html, type SafeHtml } from "./html";

export function noticeText(notice: Notice | null): SafeHtml | string {
  if (notice === null) return "";
  const name = musicAppName(notice.musicApp);
  switch (notice.kind) {
    case "saved":
      return html`<p class="notice" role="status">Done. In this browser, boppin links now go straight to ${name}. <a href="${notice.undoUrl}" rel="nofollow">Undo</a></p>`;
    case "opens-here":
      return html`<p class="notice" role="status">Links open in ${name} for you.</p>`;
    case "stopped":
      return html`<p class="notice" role="status">Links won't open in ${name} automatically any more.</p>`;
    case "switched":
      return html`<p class="notice" role="status">Links now open in ${name}.</p>`;
  }
}

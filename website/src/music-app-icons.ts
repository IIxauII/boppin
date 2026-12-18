import { MARKS, type MusicAppId } from "@boppin/catalog";
import { trusted, type SafeHtml } from "./html";

// aria-hidden: the button's text already names the music app.
export function musicAppIcon(musicApp: MusicAppId): SafeHtml {
  const { fill, body } = MARKS[musicApp];
  return trusted(
    `<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="${fill}" aria-hidden="true" focusable="false">${body}</svg>`,
  );
}

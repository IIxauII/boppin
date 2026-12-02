import { MARKS, type AppId } from "@boppin/catalog";
import { trusted, type SafeHtml } from "./html";

// aria-hidden: the button's text already names the App.
export function appIcon(app: AppId): SafeHtml {
  const { fill, body } = MARKS[app];
  return trusted(`<svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill="${fill}" aria-hidden="true" focusable="false">${body}</svg>`);
}

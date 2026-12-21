import { LONGEST_PASTE } from "@boppin/paste";
import { TEXTS, type Language } from "@boppin/texts/website";
import { html, type SafeHtml } from "./html";
import { PASTE_ENDPOINT } from "../rules/endpoints";
import { MEASURES } from "../rules/look";

export type PasteAnswer = { readonly to: string } | { readonly error: string; readonly canRetry: boolean };

function clearCross(): SafeHtml {
  const { clearGlyph: side, clearGlyphInset: near, clearGlyphStroke } = MEASURES;
  const far = side - near;
  return html`<svg viewBox="0 0 ${side} ${side}" width="${side}" height="${side}" aria-hidden="true"><path d="M${near} ${near}L${far} ${far}M${far} ${near}L${near} ${far}" stroke="currentColor" stroke-width="${clearGlyphStroke}" stroke-linecap="round"/></svg>`;
}

/** No `autofocus`: a touch screen has to open on the first screen whole. */
export function pasteBox({
  language,
  value,
  error,
}: {
  readonly language: Language;
  readonly value: string;
  readonly error: string | null;
}): SafeHtml {
  const texts = TEXTS[language];
  return html`<form class="convert" method="post" action="${PASTE_ENDPOINT}" novalidate>
    <label class="sr-only" for="url">${texts.pasteBoxLabel}</label>
    <div class="field">
      <input id="url" name="url" type="text" maxlength="${LONGEST_PASTE}" enterkeyhint="go" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${texts.pasteBoxPlaceholder}" value="${value}"${error === null ? "" : html` aria-describedby="error"`}>
      <button class="clear" type="button" data-clear aria-label="${texts.pasteBoxClear}">${clearCross()}</button>
      <button class="btn primary" type="submit"><span class="label">${texts.pasteBoxBop}</span></button>
    </div>
    ${error === null ? "" : html`<p class="error" id="error" role="alert">${error}</p>`}
  </form>`;
}

export function pasteBoxData(language: Language): Record<string, string> {
  const texts = TEXTS[language];
  return {
    bopping: texts.pasteBoxBopping,
    "taking-a-while": texts.takingAWhile,
    "give-up": texts.musicAppNotAnswering,
    "try-again": texts.tryAgain,
  };
}

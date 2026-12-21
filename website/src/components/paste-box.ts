import { TEXTS, type Language } from "@boppin/texts/website";
import { html, type SafeHtml } from "./html";
import { MEASURES } from "../rules/look";
import { refusalTexts } from "./refusal-texts";

function clearCross(): SafeHtml {
  const { clearGlyph: side, clearGlyphInset: near, clearGlyphStroke } = MEASURES;
  const far = side - near;
  return html`<svg viewBox="0 0 ${side} ${side}" width="${side}" height="${side}" aria-hidden="true"><path d="M${near} ${near}L${far} ${far}M${far} ${near}L${near} ${far}" stroke="currentColor" stroke-width="${clearGlyphStroke}" stroke-linecap="round"/></svg>`;
}

/**
 * No `autofocus`: a touch screen has to open on the first screen whole. The box has no name and the form no action, so
 * without the script nothing typed is sent or put in an address.
 */
export function pasteBox(language: Language): SafeHtml {
  const texts = TEXTS[language];
  return html`<form class="convert" novalidate>
    <label class="sr-only" for="url">${texts.pasteBoxLabel}</label>
    <div class="field">
      <input id="url" type="text" enterkeyhint="go" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${texts.pasteBoxPlaceholder}">
      <button class="clear" type="button" data-clear aria-label="${texts.pasteBoxClear}">${clearCross()}</button>
      <span class="bopping sr-only" role="status"></span>
    </div>
    <noscript><p class="error">${texts.pasteBoxNeedsScript}</p></noscript>
  </form>`;
}

export function pasteBoxData(language: Language): Record<string, string> {
  const texts = TEXTS[language];
  return {
    bopping: texts.pasteBoxBopping,
    "taking-a-while": texts.takingAWhile,
    "try-again": texts.tryAgain,
    refusals: JSON.stringify(refusalTexts(language)),
  };
}

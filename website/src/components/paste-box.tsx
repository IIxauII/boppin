import { TEXTS, type Language } from "@boppin/texts/website";
import { MEASURES } from "../rules/look";
import { drawnOnce } from "./markup";
import { refusalTexts } from "./refusal-texts";

const { clearGlyph: SIDE, clearGlyphInset: NEAR, clearGlyphStroke } = MEASURES;
const FAR = SIDE - NEAR;

const CLEAR_CROSS = drawnOnce(
  <svg viewBox={`0 0 ${SIDE} ${SIDE}`} width={SIDE} height={SIDE} aria-hidden="true">
    <path
      d={`M${NEAR} ${NEAR}L${FAR} ${FAR}M${FAR} ${NEAR}L${NEAR} ${FAR}`}
      stroke="currentColor"
      stroke-width={clearGlyphStroke}
      stroke-linecap="round"
    />
  </svg>,
);

// No `autofocus`, as a touch screen has to open on the first screen whole, and no name or action, as nothing typed may end
// up in an address without the script.
export function PasteBox({ language }: { readonly language: Language }) {
  const texts = TEXTS[language];
  return (
    <form class="convert" novalidate>
      <label class="sr-only" for="url">
        {texts.pasteBoxLabel}
      </label>
      <div class="field">
        <input
          id="url"
          type="text"
          enterkeyhint="go"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck={false}
          placeholder={texts.pasteBoxPlaceholder}
        />
        <button class="clear" type="button" data-clear="" aria-label={texts.pasteBoxClear}>
          {CLEAR_CROSS}
        </button>
        <span class="bopping sr-only" role="status"></span>
      </div>
      <noscript>
        <p class="error">{texts.pasteBoxNeedsScript}</p>
      </noscript>
    </form>
  );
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

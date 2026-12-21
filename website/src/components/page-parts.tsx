import { TEXTS, type Language } from "@boppin/texts/website";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { CONTACT } from "../rules/contact";
import { RECORD } from "../rules/look";
import { drawnOnce } from "./markup";
import { WORDMARK_SHAPES, WORDMARK_VIEW_BOX } from "./wordmark";

type InLanguage = { readonly language: Language };

const LOGO = drawnOnce(
  <svg viewBox={WORDMARK_VIEW_BOX} aria-hidden="true" focusable="false">
    {raw(WORDMARK_SHAPES)}
  </svg>,
);

export function Wordmark({ language }: InLanguage) {
  return (
    <a class="wordmark" href="/" aria-label={TEXTS[language].homeLink}>
      {LOGO}
    </a>
  );
}

// YouTube's Developer Policies III.A.2 ask for the privacy policy to be easy to reach at all times.
export function PrivacyLink({ language }: InLanguage) {
  return <a href="/privacy">{TEXTS[language].privacyTitle}</a>;
}

export function Email() {
  return <a href={`mailto:${CONTACT}`}>{CONTACT}</a>;
}

export function Foot({ language, children }: InLanguage & { readonly children?: Child }) {
  return (
    <footer class="foot">
      <Wordmark language={language} />
      <a href="/">{TEXTS[language].shareBopLink}</a>
      {children}
      <PrivacyLink language={language} />
    </footer>
  );
}

const MIDDLE = RECORD.labelUnits / 2;

export const RECORD_LABEL = drawnOnce(
  <svg class="disc-label" viewBox={`0 0 ${RECORD.labelUnits} ${RECORD.labelUnits}`}>
    <circle class="lbl-bg" cx={MIDDLE} cy={MIDDLE} r={MIDDLE} />
    <circle class="lbl-ring" cx={MIDDLE} cy={MIDDLE} r={RECORD.labelRing} />
    <path
      class="lbl-line"
      d={`M${MIDDLE} ${MIDDLE - RECORD.labelLineFrom}v${RECORD.labelLineFrom - RECORD.labelLineTo}`}
    />
  </svg>,
);

export function Record({ label }: { readonly label: Child }) {
  return (
    <>
      <div class="platter">{label}</div>
      <div class="sheen"></div>
    </>
  );
}

export const DECK = drawnOnce(
  <div class="deck" aria-hidden="true">
    <div class="disc" data-spin="">
      <Record label={RECORD_LABEL} />
    </div>
  </div>,
);

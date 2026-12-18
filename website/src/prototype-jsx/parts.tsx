// PROTOTYPE for #482, not production: the drawn parts of layout.ts and bop-page.ts in Hono's JSX.
import { MARKS, type Mark, type MusicAppId } from "@boppin/catalog";
import { TEXTS, type Language } from "@boppin/texts/website";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { MEASURES, RECORD } from "../look";
import { WORDMARK_SHAPES, WORDMARK_VIEW_BOX } from "../wordmark";

/**
 * A drawing with nothing of the request in it, drawn as the Worker starts: each <svg> Hono renders opens a context of
 * its own (AsyncLocalStorage), which made up half of a Bop page's render time.
 */
const once = (drawing: { readonly toString: () => string | Promise<string> }) => raw(drawing.toString());

const LOGO = once(
  <svg viewBox={WORDMARK_VIEW_BOX} aria-hidden="true" focusable="false">
    {/* Not dangerouslySetInnerHTML: on an <svg>, Hono 5.0.3 throws "Can only set one of children or …". */}
    {raw(WORDMARK_SHAPES)}
  </svg>,
);

export function PrivacyLink({ language }: { readonly language: Language }) {
  return <a href="/privacy">{TEXTS[language].privacyTitle}</a>;
}

export function Wordmark({ language }: { readonly language: Language }) {
  return (
    <a class="wordmark" href="/" aria-label={TEXTS[language].homeLink}>
      {LOGO}
    </a>
  );
}

const MIDDLE = RECORD.labelUnits / 2;

export const RECORD_LABEL = once(
  <svg class="disc-label" viewBox={`0 0 ${RECORD.labelUnits} ${RECORD.labelUnits}`}>
    <circle class="lbl-bg" cx={MIDDLE} cy={MIDDLE} r={MIDDLE} />
    <circle class="lbl-ring" cx={MIDDLE} cy={MIDDLE} r={RECORD.labelRing} />
    <path
      class="lbl-line"
      d={`M${MIDDLE} ${MIDDLE - RECORD.labelLineFrom}v${RECORD.labelLineFrom - RECORD.labelLineTo}`}
    />
  </svg>,
);

export function Record({ children }: { readonly children?: Child }) {
  return (
    <>
      <div class="platter">{children}</div>
      <div class="sheen"></div>
    </>
  );
}

const ICONS = new Map(
  Object.entries(MARKS).map(([musicApp, { fill, body }]: readonly [string, Mark]) => [
    musicApp,
    once(
      <svg class="ic" viewBox="0 0 24 24" width="24" height="24" fill={fill} aria-hidden="true" focusable="false">
        {raw(body)}
      </svg>,
    ),
  ]),
);

export const musicAppIcon = (musicApp: MusicAppId): Child => ICONS.get(musicApp);

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "2",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
} as const;

// Both marks are always there, so a found real link can cross-fade the magnifier into the arrow.
export const END_MARKS = once(
  <span class="end" aria-hidden="true">
    <svg class="go" viewBox="0 0 20 20" {...STROKE}>
      <path d="M6 14 14 6M7 6h7v7" />
    </svg>
    <svg class="find" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
      <circle cx="8.5" cy="8.5" r="5" />
      <path d="m12.5 12.5 4 4" />
    </svg>
  </span>,
);

export const CHEVRON = once(
  <svg class="chev" viewBox="0 0 20 20" {...STROKE} aria-hidden="true">
    <path d="m5 8 5 5 5-5" />
  </svg>,
);

const ROUND_ICON = {
  viewBox: "0 0 24 24",
  width: MEASURES.roundButtonIcon,
  height: MEASURES.roundButtonIcon,
  ...STROKE,
  "aria-hidden": "true",
} as const;

export const COPY_ICON = once(
  <svg {...ROUND_ICON}>
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M15 9V6.5A2.5 2.5 0 0 0 12.5 4h-6A2.5 2.5 0 0 0 4 6.5v6A2.5 2.5 0 0 0 6.5 15H9" />
  </svg>,
);

export const SHARE_ICON = once(
  <svg {...ROUND_ICON}>
    <path d="M12 15V3.5M8 7.5l4-4 4 4" />
    <path d="M7 11.5H6A1.5 1.5 0 0 0 4.5 13v6A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5h-1" />
  </svg>,
);

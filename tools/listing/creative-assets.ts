// The App Store's two creative assets as HTML pages, for Chromium to take: the header at the top of the product
// page, and the search results image, which takes the screenshots' place in the app's row in Search (iOS and
// iPadOS 27 on). Pure, like poster.ts. Nothing uploads them: fastlane's deliver sends screenshots and texts only,
// so they go into App Store Connect by hand, under the product page's Header and Search Results tab, per language.
import { TEXTS, type Language, type Texts } from "@boppin/texts/listing";
import { recordShapes } from "../icons.ts";
import { escape, type Ingredients, type Size } from "./poster.ts";

/** A rectangle in an image's pixels, from its top left corner. */
export interface Box extends Size {
  x: number;
  y: number;
}

/**
 * Each image's size, and its Art Safe Area: the store crops an image to the screen and its orientation, and only
 * this rectangle in the middle stays in view on all of them. Apple's figures, from "Image specifications for
 * product page header and search results" in
 * https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications/
 * read on 2026-12-13. The search results image is taken at the largest size Apple allows, whose safe area this is.
 */
export const CREATIVE_ASSETS = {
  header: { size: { width: 3840, height: 1646 }, safe: { x: 1097, y: 493, width: 1646, height: 661 } },
  "search-results": { size: { width: 3840, height: 2560 }, safe: { x: 836, y: 765, width: 2168, height: 1030 } },
} as const satisfies Record<string, { size: Size; safe: Box }>;
export type CreativeAsset = keyof typeof CREATIVE_ASSETS;

/** The white the record lies on in the favicon. It fills the image: outside the safe area there is nothing else. */
const GROUND = "#fff";

/** How far inside the safe area's edges the record and the headline stay, so no screen's crop touches them. */
const INSET = 30;

/**
 * What each image holds, in its own pixels: how far across the record is, and the headline under it. The header
 * has no words. The search results image is the one picture that says what boppin is where the first three
 * posters showed before, so it carries their first headline.
 */
const LAYOUTS: Record<CreativeAsset, { recordAcross: number; headline?: { text: (texts: Texts) => string; size: number; gap: number } }> = {
  header: { recordAcross: 600 },
  "search-results": { recordAcross: 520, headline: { text: (texts) => texts.listingShareHeadline, size: 320, gap: 56 } },
};

/**
 * A page that is one image, laid out in the image's own pixels for a viewport of its size over `scale`, at a
 * device pixel ratio of `scale`: Chromium's screenshot of it is the image itself. The record and the headline
 * are centred as one in a box inside the safe area.
 */
export function creativeAssetPage({ asset, scale, language, ingredients }: { asset: CreativeAsset; scale: number; language: Language; ingredients: Pick<Ingredients, "favicon" | "font"> }): string {
  const { size, safe } = CREATIVE_ASSETS[asset];
  const layout = LAYOUTS[asset];
  const art = { x: safe.x + INSET, y: safe.y + INSET, width: safe.width - 2 * INSET, height: safe.height - 2 * INSET };
  const headline = layout.headline;
  // On one line whatever its length: a wrapped headline's box is as wide as it may get, not as its words, so the
  // two would sit off centre. One too long for the safe area fails the check on the taken image instead.
  const headlineStyle =
    headline === undefined
      ? ""
      : `.art{gap:${headline.gap}px}
.headline{flex:none;white-space:nowrap;font:800 ${headline.size}px/.96 Poster,sans-serif;letter-spacing:-.05em}
`;
  const words = headline === undefined ? "" : `<div class="headline">${escape(headline.text(TEXTS[language]))}</div>`;
  return `<!DOCTYPE html>
<html lang="${language}"><head><meta charset="utf-8"><style>
@font-face{font-family:Poster;src:url(${ingredients.font}) format("woff2-variations");font-weight:100 900}
*{box-sizing:border-box;margin:0}
html,body{background:${GROUND}}
.asset{position:relative;width:${size.width}px;height:${size.height}px;overflow:hidden;zoom:${1 / scale};background:${GROUND};color:#0b0b0b;-webkit-font-smoothing:antialiased}
.art{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center}
.record{display:block;flex:none}
${headlineStyle}</style></head><body>
<div class="asset"><div class="art" style="left:${art.x}px;top:${art.y}px;width:${art.width}px;height:${art.height}px">${record(ingredients.favicon, layout.recordAcross)}${words}</div></div>
</body></html>
`;
}

/** The record without the favicon's ground, `across` wide. */
function record(favicon: string, across: number): string {
  // The favicon's record is 52 of its 64 units across: the margin takes the empty edge off, so the box is the record's.
  const drawn = (across * 64) / 52;
  return recordShapes(favicon).replace("<svg ", `<svg class="record" width="${drawn}" height="${drawn}" style="margin:${(across - drawn) / 2}px" `);
}

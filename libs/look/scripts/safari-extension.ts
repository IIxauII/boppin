import { MEASURES } from "../src/look.ts";
import { RULES } from "../src/rules.ts";
import { valueFor } from "../src/values.ts";
import { header } from "./common.ts";
import { RECORD_DRAWING, RECORD_LABEL } from "./record-css.ts";
import { colourProperties } from "./website.ts";

export const SAFARI_EXTENSION_LOOK = "ios/SafariExtension/look.js";

const LOOK = {
  giveUp: RULES.giveUp.value,
  closeButton: valueFor(MEASURES.shareCardClose, "ios"),
  closeGlyph: valueFor(MEASURES.shareCardCloseGlyph, "ios"),
  label: RECORD_LABEL,
  styles: `:host{${colourProperties("light")}}
@media (prefers-color-scheme:dark){:host{${colourProperties("dark")}}}
${RECORD_DRAWING}
.platter{animation-duration:${60 / RULES.turnsWaiting.value}s}`,
};

/** A `var`, which the content script that runs after this file can read. */
export function safariExtensionLook(): string {
  return `${header("//")}
var boppinLook = ${JSON.stringify(LOOK, null, 2)};
`;
}

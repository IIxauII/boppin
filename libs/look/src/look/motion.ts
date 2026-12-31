import { differs, time, type Curve, type Value } from "../values.ts";

export const TIMES = {
  launch: time("The record sliding in when the first screen opens.", 1000),
  launchDelay: time("Before the record slides in.", 100),
  rise: time("The record rising to the wait, and going back after a refusal.", 650),
  reduceMotionFade: time(
    "With Reduce Motion: out where it is and in where it goes, each, in place of a move.",
    differs(
      { website: 0, apps: 150 },
      "With Reduce Motion boppin.de puts at once what would move where it goes; the boppin apps fade in place of a move.",
    ),
  ),
  wordmarkMove: time("The wordmark moving between its rest and the top row.", 450),
  noteFadeIn: time("A refusal's note fading in, with Reduce Motion too: a fade moves nothing.", 220),
  noteAfterClaimedLink: time("Before a refusal's note fades in after a Claimed link's screen.", 250),
  slideOut: time("The Bop page's record sliding half out of the sleeve.", 900),
  slideOutDelay: time("Before the Bop page's record slides out.", 150),
  tap: time("The record coming further out after a tap on the cover, and going back.", 500),
  qrMorph: time("The sleeve turning into its QR code, and back.", 620),
  landing: time(
    "The record landing in the Bop page's sleeve, from where it waited to half out.",
    differs({ website: 600, apps: 700 }, "boppin.de's landing is a view transition between two pages (#305)."),
  ),
  landingBounceFrom: time(
    "When the record's bounce as it lands starts.",
    differs({ website: 330, apps: 385 }, "boppin.de's landing is a view transition between two pages (#305)."),
  ),
  landingBounce: time("The record's bounce as it lands: a little further into the sleeve and back out.", 650),
  realLinkFade: time("A real link's mark fading in where its search link's was.", 300),
  suggestionsPause: time("After the last letter typed, before the Suggestions are asked for.", 300),
  secondShareSheetCover: time(
    "How long the Second share sheet waits for the bop's cover, from the hand-over: it then opens without one. In the boppin apps alone.",
    600,
  ),
  copied: time("How long Copied shows.", 1600),
  copiedIn: time("Copied rising as it shows.", 200),
  moreAppsChevron: time("More apps' chevron turning.", 200),
} satisfies Record<string, Value>;

export const CURVES = {
  move: {
    about: "How boppin's moves run, the record's and the wordmark's among them: off at once, then settling into place.",
    x1: 0.2,
    y1: 0.8,
    x2: 0.2,
    y2: 1,
  },
} satisfies Record<string, Curve>;

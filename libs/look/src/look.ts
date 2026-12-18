// boppin's look, the one place it is stated: boppin.de and both boppin apps draw from here. A change here is
// written into each build by `mise run //libs/look:write`, and `mise run check` fails until it is.
//
// Each value says what it is for. A value that differs between the builds on purpose is written with `differs`,
// with why; every other value is the same in all three. The look holds the numbers the builds use, the waits and
// limits in src/rules.ts too, and the rule cases in libs/*/cases/ pin how the builds behave with them.
import {
  black,
  differs,
  hex,
  over,
  white,
  type Colour,
  type Curve,
  type Kind,
  type Ring,
  type Role,
  type SheenStop,
  type Value,
} from "./values.ts";

// Each keeps its value's own type, so the scripts read a value that is the same in every build as a number.
type Accepted<Of extends Kind> = Of extends "number" | "count" | "angle" ? number : Value["value"];
const kind =
  <Of extends Kind>(kind: Of) =>
  <Own extends Accepted<Of>>(about: string, value: Own) => ({ kind, about, value });
const length = kind("length");
const text = kind("text");
const share = kind("share");
const time = kind("time");
const number = kind("number");
const count = kind("count");
const angle = kind("angle");

const SCALES_WITH_THE_WINDOW =
  "boppin.de's song title, record and wordmark scale with the window; the boppin apps' sizes are fixed.";
const WORDMARK_EMS = 3.03;
const IOS_LINE_HEIGHTS = "The iOS boppin app keeps its font's own.";
const ANDROID_TOUCH_TARGETS = "Android's accessibility checks in its Screens run ask for 48 dp to touch.";

const BASE = {
  bg: { about: "The page and each screen, under the paper grain.", light: hex("#ffffff"), dark: hex("#000000") },
  fg: { about: "The ink: text, the wordmark, marks drawn in the ink.", light: hex("#000000"), dark: hex("#ffffff") },
  muted: {
    about:
      "Text that steps back: the album, a Suggestion's artist and album, a placeholder, the end marks. #5c5c5c in light, so it reads at 4.5:1 or more on the highlighted row and on the paper grain's darkest dots (#646464 read 4.44:1 there).",
    light: hex("#5c5c5c"),
    dark: hex("#9a9a9a"),
  },
  line: { about: "Hairlines.", light: black(0.12), dark: white(0.14) },
  lineStrong: { about: "Edges that hold something: buttons, rows, panels.", light: black(0.28), dark: white(0.32) },
  fill: { about: "A faint fill over the page.", light: black(0.04), dark: white(0.06) },
  fillStrong: { about: "A stronger fill: a pressed or highlighted row, hover.", light: black(0.08), dark: white(0.11) },
  sleeve: {
    about: "Behind a cover, and around the drawn record where there is none.",
    light: hex("#f2f2f2"),
    dark: hex("#161616"),
  },
  vinyl: { about: "The record's black, in light and dark.", light: hex("#0b0b0b"), dark: hex("#0b0b0b") },
  groove: { about: "The record's grooves.", light: white(0.07), dark: white(0.08) },
  rim: { about: "The ring around the record's edge, in dark alone.", light: black(0), dark: white(0.2) },
  label: { about: "The record's label.", light: hex("#ffffff"), dark: hex("#ffffff") },
  labelInk: { about: "What is drawn on the label.", light: hex("#0b0b0b"), dark: hex("#0b0b0b") },
  dust: { about: "The dust on the record, at each speck's own opacity.", light: white(1), dark: white(1) },
  scrim: { about: "Over what is behind the Share card.", light: black(0.25), dark: black(0.25) },
  shadow: { about: "The Share card's shadow.", light: black(0.2), dark: black(0.2) },
} satisfies Record<string, Colour>;

export const COLOURS = {
  ...BASE,
  fillSolid: {
    about: "fill over bg as one opaque colour, for whatever the record can pass under; the grain goes over it.",
    light: over(BASE.fill.light, BASE.bg.light),
    dark: over(BASE.fill.dark, BASE.bg.dark),
  },
} satisfies Record<string, Colour>;

export type ColourName = keyof typeof COLOURS;

/** What each thing is drawn in, by the colours' names: the same grey wherever the same thing shows. */
export const ROLES = {
  pasteBoxEdge: { about: "The Paste box's edge.", light: "line", dark: "line" },
  pasteBoxFocusedEdge: { about: "The Paste box's edge while it has the focus: full ink.", light: "fg", dark: "fg" },
  pasteBoxFill: { about: "The Paste box's fill.", light: "fillSolid", dark: "fillSolid" },
  clearGlyph: { about: "The clear button's cross.", light: "muted", dark: "muted" },
  suggestionsEdge: { about: "The Suggestions panel's edge.", light: "lineStrong", dark: "lineStrong" },
  highlightedRow: { about: "The highlighted Suggestion.", light: "fillStrong", dark: "fillStrong" },
  pressedRow: {
    about: "A tapped row, the same in every build: a Suggestion, a music app, a row in Settings.",
    light: "fillStrong",
    dark: "fillStrong",
  },
  coverSleeve: { about: "Behind a cover while it loads, a Suggestion's too.", light: "sleeve", dark: "sleeve" },
  refusalNoteEdge: { about: "A refusal's note's edge.", light: "fg", dark: "fg" },
  tryAgainEdge: { about: "Try again's edge.", light: "lineStrong", dark: "lineStrong" },
  metaRule: { about: "The line above a Bop page's music apps.", light: "line", dark: "line" },
  roundButtonEdge: { about: "Copy's and Share's ring.", light: "lineStrong", dark: "lineStrong" },
  musicAppEdge: { about: "A music app's row.", light: "lineStrong", dark: "lineStrong" },
  unknownMark: {
    about: "The mark of a music app the boppin app has no mark for.",
    light: "fillStrong",
    dark: "fillStrong",
  },
  shareCardGround: {
    about: "The Share card: in dark the sleeve's grey, so it stands off the dimmed music app behind it.",
    light: "bg",
    dark: "sleeve",
  },
  shareCardClose: { about: "The Share card's Close.", light: "fillStrong", dark: "fillStrong" },
  shareCardCloseEdge: {
    about: "The refused Share card's Close button's edge.",
    light: "lineStrong",
    dark: "lineStrong",
  },
  emptySleeveGround: { about: "The empty sleeve around its drawn record.", light: "sleeve", dark: "sleeve" },
  emptySleeveRecord: { about: "The empty sleeve's drawn record and spindle.", light: "vinyl", dark: "vinyl" },
  emptySleeveLabel: { about: "The empty sleeve's drawn label.", light: "label", dark: "label" },
} satisfies Record<string, Role<ColourName>>;

export const MEASURES = {
  // The first screen.
  column: length("The first screen's column at its widest.", 600),
  columnPadding: length("The first screen's column's sides.", 20),
  pasteBoxHeight: length(
    "The Paste box at the default text size, its edge drawn inside it: the field and its padding.",
    64,
  ),
  pasteBoxField: length("The Paste box's text field.", 52),
  pasteBoxPadding: length("Around the Paste box's text field.", 6),
  pasteBoxRadius: length("The Paste box's corners.", 16),
  pasteBoxEdge: length("The Paste box's edge.", 1),
  pasteBoxText: text("The Paste box's text.", 17),
  clearButton: length(
    "The clear button's touch area, around its cross.",
    differs({ website: 40, ios: 44, android: 48 }, `Apple asks for 44 pt to touch. ${ANDROID_TOUCH_TARGETS}`),
  ),
  clearGlyph: length("The square the clear button's cross is drawn in.", 18),
  clearGlyphInset: length("From that square's edges to the ends of the cross's strokes.", 4.5),
  clearGlyphStroke: length("The cross's strokes, their ends round.", 1.8),
  pasteBoxTextInset: length("From the Paste box's leading edge to its text.", 14),
  restGap: length("From the bottom of the safe area to the Paste box at rest.", 12),
  keyboardGap: length("From the keyboard to the Paste box it carries.", 8),
  suggestionsGap: length("Between the Paste box and the Suggestions or a note.", 8),
  topRow: length(
    "The top row with the Settings button, below the top of the safe area.",
    differs(
      { website: 52, apps: 56 },
      "A browser's page has no safe area under its own bar, so boppin.de keeps the row max(16px, the safe area's top) down and counts 52 px from there.",
    ),
  ),
  settingsButton: length("The Settings button.", differs({ website: 44, ios: 44, android: 48 }, ANDROID_TOUCH_TARGETS)),
  recordAtRestMost: length("The record at rest at its widest.", 480),
  recordAtRestLeast: length(
    "The record at rest at its narrowest.",
    differs({ website: 280, apps: 240 }, SCALES_WITH_THE_WINDOW),
  ),
  recordAtRestClearAbove: length(
    "How much of the screen above the record at rest stays clear for the wordmark.",
    differs(
      { website: "var(--h)*.36", apps: 300 },
      `${SCALES_WITH_THE_WINDOW} boppin.de keeps 36% of the window's height clear, and the record within 130vw.`,
    ),
  ),
  recordUnderBox: length("How far the record at rest runs under the Paste box.", 24),
  recordAtRestShown: share("The share of the record at rest left of the screen's right edge.", 0.7),
  wordmarkAtRest: length(
    "The wordmark's width at rest.",
    differs({ website: `calc(${WORDMARK_EMS}*clamp(64px,19vw,112px))`, apps: 220 }, SCALES_WITH_THE_WINDOW),
  ),
  wordmarkEms: number("The wordmark's width in ems of its letters, as it is drawn.", WORDMARK_EMS),
  wordmarkHeightEms: number("The wordmark's height in ems of its letters, as it is drawn.", 0.988),
  wordmarkAtRestPlace: length(
    "Below the top of the safe area: the wordmark's middle at rest.",
    differs(
      { website: "max(24px,calc(var(--h)*.19))", apps: 142 },
      `${SCALES_WITH_THE_WINDOW} boppin.de's is the hero's top margin, a share of the window's height.`,
    ),
  ),
  wordmarkInTopRow: length("The wordmark's width in the top row.", 110),

  // The Suggestions.
  suggestionsPadding: length("Inside the Suggestions panel.", 6),
  suggestionsRadius: length("The Suggestions panel's corners.", 16),
  suggestionsEdge: length("The Suggestions panel's edge.", 1),
  suggestionRow: length("A Suggestion's row at its lowest.", 56),
  suggestionRowPaddingVertical: length("Above and below a Suggestion's row's content.", 6),
  suggestionRowPaddingHorizontal: length("Beside a Suggestion's row's content.", 8),
  suggestionRowRadius: length("A Suggestion's row's corners.", 10),
  suggestionRowGap: length("Between a Suggestion's cover and its words.", 12),
  suggestionCover: length("A Suggestion's cover.", 44),
  suggestionCoverRadius: length("A Suggestion's cover's corners.", 4),
  suggestionTitle: text("A Suggestion's title, semibold.", 16),
  suggestionTitleTracking: share("A Suggestion's title's letter spacing, a share of its size.", -0.01),
  suggestionTitleLineHeight: share(`A Suggestion's title's line height, a share of its size. ${IOS_LINE_HEIGHTS}`, 1.3),
  suggestionArtist: text("A Suggestion's artist.", 14),
  suggestionAlbum: text("A Suggestion's album, italic.", 13),
  suggestionArtistLineHeight: share(
    `A Suggestion's artist's and album's line height, a share of their size. ${IOS_LINE_HEIGHTS}`,
    1.35,
  ),
  suggestionsNotePaddingVertical: length("Above and below the Suggestions' note.", 16),
  suggestionsNotePaddingHorizontal: length("Beside the Suggestions' note.", 10),
  suggestionsNote: text("The Suggestions' note.", 15),
  suggestionsNoteLineHeight: share(
    `The Suggestions' note's line height, a share of its size. ${IOS_LINE_HEIGHTS}`,
    1.4,
  ),
  spinner: length("The Suggestions' spinner.", 14),
  spinnerStroke: length("The Suggestions' spinner's stroke.", 2),

  // A refusal's note.
  notePaddingVertical: length("Above and below a refusal's note's words.", 12),
  notePaddingHorizontal: length("Beside a refusal's note's words.", 16),
  noteRadius: length("A refusal's note's corners.", 12),
  noteEdge: length("A refusal's note's edge.", 1),
  noteText: text("A refusal's note's words.", 15),
  tryAgain: length("Try again's height, wherever it shows.", 48),
  tryAgainGap: length("Between a note's words and Try again.", 12),
  tryAgainText: text("Try again's words.", 15),
  tryAgainEdge: length("Try again's edge.", 1),
  tryAgainPaddingHorizontal: length("Beside Try again's words.", 20),
  buttonRadius: length("A button's corners: Try again, the Share card's buttons.", 12),

  // The Bop page.
  bopPage: length("The Bop page's column at its widest.", 468),
  bopPagePaddingTop: length("Above the Bop page's sleeve.", 28),
  bopPagePaddingHorizontal: length("The Bop page's sides.", 20),
  bopPagePaddingBottom: length("Below the Bop page's footer.", 8),
  bopPageGap: length("Between the Bop page's sleeve and its words.", 28),
  twoColumnsFrom: length(
    "The window's width from which the Bop page has two columns. The iOS boppin app has one column.",
    880,
  ),
  twoColumns: length("The Bop page in two columns at its widest.", 1040),
  twoColumnsColumn: length("Each of the two columns at its widest, the sleeve's side at most.", 400),
  twoColumnsGap: length("Between the two columns.", 150),
  twoColumnsPaddingTop: length("Above the two columns.", 48),
  twoColumnsPaddingHorizontal: length("Beside the two columns.", 32),
  twoColumnsPaddingBottom: length("Below the two columns.", 16),
  sleeveShare: share("The sleeve's side, a share of the column inside its padding.", 0.76),
  sleeveMost: length("The sleeve's side at its widest in one column.", 300),
  sleeveLeftOfMiddle: share("How far the sleeve sits left of the middle in one column, a share of its side.", 0.1),
  sleeveRadius: length("The sleeve's corners, the empty sleeve's too.", 4),
  recordInSleeveInset: share(
    "The record in the sleeve: its edge inside the sleeve's, a share of the sleeve's side.",
    0.03,
  ),
  recordInSleeve: share("The record in the sleeve: its diameter, a share of the sleeve's side.", 0.94),
  recordOut: share("How far the record rests out of the sleeve, a share of its diameter.", 0.26),
  recordOutTapped: share("How far the record comes out after a tap on the cover, a share of its diameter.", 0.42),
  landingBounceDepth: share("How far into the sleeve the record goes as it lands, a share of its diameter.", 0.06),
  title: text(
    "The song's title, bold.",
    differs({ website: "clamp(30px,8.4vw,40px)", apps: 34 }, SCALES_WITH_THE_WINDOW),
  ),
  titleWide: text("The song's title in two columns. The iOS boppin app has one column.", 42),
  titleLineHeight: share("The title's line height, a share of its size.", 1.08),
  titleTracking: share("The title's letter spacing, a share of its size.", -0.035),
  artist: text("The artist.", 19),
  artistGap: length("Between the title and the artist.", 8),
  album: text("The album.", 15),
  albumGap: length("Between the artist and the album.", 4),
  metaRulePadding: length("Between the album and the line above the music apps.", 20),
  metaRule: length("The line above the music apps.", 1),
  roundButton: length("Copy and Share.", 48),
  roundButtonEdge: length("Copy's and Share's ring.", 1),
  roundButtonIcon: length("Copy's and Share's glyph.", 22),
  roundButtonGap: length("Between Copy and Share.", 8),
  roundButtonsLeading: length("Between the artist and album and Copy and Share.", 14),
  musicAppRow: length("A music app's row at its lowest.", 56),
  musicAppPaddingLeading: length("Before a music app's mark.", 14),
  musicAppPaddingTrailing: length("After a music app's end mark.", 16),
  musicAppRadius: length("A music app's row's corners, and More apps'.", 12),
  musicAppGap: length("Between a music app's mark and its name.", 14),
  musicAppText: text("A music app's name, semibold.", 17),
  musicAppMark: length("A music app's mark.", 24),
  endMark: length("A music app's end mark: the arrow, or the magnifier for a search link.", 18),
  endMarkFadeScale: share("A music app's end mark at the start of its fade in, a share of its size.", 0.6),
  musicAppsGap: length("Between the music apps' rows.", 8),
  musicAppsTop: length("Between the line and the first music app.", 20),
  moreApps: length("More apps' row at its lowest.", 52),
  moreAppsDash: length("More apps' dashed edge: each dash.", 4),
  moreAppsDashGap: length("More apps' dashed edge: each gap.", 3),
  moreAppsText: text("More apps' words, medium.", 16),
  moreAppsGap: length("Between More apps' marks and its words.", 12),
  moreAppsStackInset: length(
    "Before the first mark in More apps' stack, inside the row's own padding: none, so it lines up with the music apps' marks.",
    0,
  ),
  moreAppsMark: length("Each mark in More apps' stack.", 22),
  moreAppsMarkOverlap: length("How far each mark in the stack overlaps the one before, their rings left out.", 6),
  moreAppsMarkRing: length("The ring of the page's colour around each mark in the stack. It takes no room.", 2),
  moreAppsCount: text("How many more apps.", 14),
  moreAppsChevron: length("More apps' chevron.", 18),
  footerText: text("The footer.", 13),
  footerLink: length("A footer link's height.", differs({ website: 44, ios: 44, android: 48 }, ANDROID_TOUCH_TARGETS)),
  footerLinkPadding: length("Beside a footer link.", 8),
  footerBottom: length("Below the footer, above the safe area's bottom.", 14),
  copiedText: text("Copied, semibold.", 14),
  copiedPaddingHorizontal: length("Beside Copied's word.", 14),
  copiedPaddingVertical: length("Above and below Copied's word.", 7),
  copiedAboveSleeve: length("Copied over the sleeve: from the sleeve's bottom.", 14),
  copiedAboveCopy: length("Copied over Copy: from Copy's top.", 8),
  copiedRise: length("How far Copied rises as it shows.", 6),

  // The first-open slides.
  slideStepMark: length(
    "A step's mark on the How to share slide, the turning record or a share screen's button in its ring: in the Android boppin app alone, as the iOS boppin app's slides show no steps.",
    44,
  ),

  // The Share card, in the boppin apps alone.
  shareCardCorner: length("The Share card's corners.", 38),
  shareCardMost: length("The Share card at its widest.", 520),
  shareCardMargin: length("Around the Share card, inside the safe area.", 10),
  shareCardPaddingTop: length("Above the waiting Share card's record.", 20),
  shareCardPaddingLeading: length("Before the waiting Share card's record.", 22),
  shareCardPaddingBottom: length("Below the waiting Share card's record.", 20),
  shareCardPaddingTrailing: length("After the waiting Share card's Close.", 16),
  shareCardRecord: length("The waiting Share card's record.", 56),
  shareCardClose: length("The waiting Share card's Close.", 48),
  shareCardCloseGlyph: length("The waiting Share card's Close's cross.", 14),
  shareCardRefusedPaddingTop: length("Above the refused Share card's words.", 26),
  shareCardRefusedPadding: length("Beside and below the refused Share card's words.", 22),
  shareCardRefusedGap: length("Between the refused Share card's words and its buttons.", 20),
  shareCardText: text("The refused Share card's words.", 17),
  shareCardButtonsGap: length("Between the refused Share card's buttons.", 10),
  shareCardButtonText: text("The refused Share card's buttons' words, medium.", 15),
  shareCardShadow: length("The Share card's shadow's blur.", 20),
  shareCardShadowDrop: length("How far down the Share card's shadow falls.", 10),
} satisfies Record<string, Value>;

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

/**
 * The turning record, as boppin.de draws it in CSS and the boppin apps in code. Fractions of the radius, unless
 * a value says otherwise.
 */
export const RECORD = {
  grooveBands: [
    { fadeIn: 0.42, from: 0.424, to: 0.61, fadeOut: 0.613 },
    { fadeIn: 0.624, from: 0.627, to: 0.79, fadeOut: 0.793 },
    { fadeIn: 0.801, from: 0.804, to: 0.955, fadeOut: 0.96 },
  ] satisfies Ring[],
  sheenRing: { fadeIn: 0.37, from: 0.38, to: 0.955, fadeOut: 0.96 } satisfies Ring,
  sheenStops: [
    { at: 0.02, grey: 0, a: 0 },
    { at: 0.08, grey: 170, a: 1 },
    { at: 0.15, grey: 0, a: 0 },
    { at: 0.49, grey: 0, a: 0 },
    { at: 0.58, grey: 150, a: 1 },
    { at: 0.66, grey: 0, a: 0 },
  ] satisfies SheenStop[],
  values: {
    grooveEvery: length("From one groove to the next.", 3),
    grooveWidth: length("A groove's line.", 1),
    sheenStart: angle(
      "Where the sheen's turn starts, clockwise from the top. It is blended by colour dodge, and still while the record turns.",
      -35,
    ),
    label: share("The label's diameter, a share of the record's.", 0.36),
    labelUnits: number("The label is drawn in a square this many units wide, as boppin.de's SVG is.", 200),
    labelRing: number("The label's ring's radius, in label units.", 84),
    labelRingStroke: number("The label's ring's stroke, in label units.", 1),
    labelRingOpacity: number("The label's ring's opacity.", 0.25),
    labelLineFrom: number("The label's line, from this far above the middle, in label units.", 70),
    labelLineTo: number("The label's line, to this far above the middle, in label units. Round caps.", 36),
    labelLineStroke: number("The label's line's stroke, in label units.", 2),
    spindle: share("The spindle's diameter, a share of the record's.", 0.028),
    rim: length("The rim's line, in dark alone.", 1),
    dustSeed: count("The dust's seed: the same dust every time.", 7),
    dustInner: number("Where the dust starts, a share of the radius.", 0.4),
    dustOuter: number("Where the dust ends, a share of the radius.", 0.95),
    dustArea: number("One speck for each this many square units of the ring.", 4400),
    speckOpacity: number("A speck's opacity at least.", 0.1),
    speckOpacityRange: number("Up to this much more.", 0.22),
    speckRadius: number("A speck's radius at least.", 0.3),
    speckRadiusRange: number("Up to this much more, by a random number to speckRadiusPower.", 0.7),
    speckRadiusPower: number("The power of that random number: the higher, the fewer specks are large.", 5),
    scratchOpacity: number("The scratch's opacity.", 0.12),
    scratchWidth: length("The scratch's line.", 0.5),
    scratchPlace: number("The scratch's radius: this far across the dust's ring at least.", 0.25),
    scratchPlaceRange: number("Up to this much further.", 0.6),
    scratchLength: number("The scratch's length in radians at least.", 0.05),
    scratchLengthRange: number("Up to this much longer.", 0.05),
    speedUp: time("How fast the record's speed eases towards a faster one: the time constant.", 600),
    speedDown: time("How fast the record's speed eases towards a slower one: the time constant.", 1200),
    speedStepMost: time(
      "The longest frame the speed eases over, so a frame after a pause moves no more than a normal one.",
      50,
    ),
  } satisfies Record<string, Value>,
};

/** The record drawn where a sleeve has no cover: diameters, shares of the sleeve's side. Colours: the empty sleeve's roles. */
export const EMPTY_SLEEVE = {
  record: share("The drawn record's diameter.", 0.84),
  label: share("The drawn label's diameter.", 0.6),
  spindle: share("The drawn spindle's diameter.", 0.052),
} satisfies Record<string, Value>;

/**
 * The paper grain behind every page and screen: SVG's feTurbulence, fractal noise, stitched into a square tile.
 * Each pixel is the ink at an opacity of strength × the noise's red − strength / offsetDivisor. The script draws
 * the tile for the boppin apps.
 */
export const GRAIN = {
  ink: { about: "The grain's ink.", light: black(1), dark: white(1) } satisfies Colour,
  values: {
    tile: length("The tile's side.", 220),
    baseFrequency: number("The noise's base frequency.", 0.9),
    octaves: count("The noise's octaves.", 3),
    lightStrength: number("The grain's strength in light.", 0.2),
    darkStrength: number("The grain's strength in dark.", 0.16),
    offsetDivisor: number(
      "The grain's offset is the strength over this: taken off each pixel's opacity, it leaves the fainter ones clear.",
      3,
    ),
  } satisfies Record<string, Value>,
};

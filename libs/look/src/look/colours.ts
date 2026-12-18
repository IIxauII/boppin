import { black, hex, over, white, type Colour, type Role } from "../values.ts";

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

// Written by ../libs/look/scripts/write.ts from ../libs/look/src/look.ts: change the look there and run
// `mise run //libs/look:write`, never here. `mise run check` fails while this file is stale.

/**
 * The colours in light and dark, the roles by what they colour beside them. Each also as CSS custom properties, the
 * name in kebab case: a role's refers to its colour's.
 */
export const COLOURS = {
  light: {
    bg: "#ffffff",
    fg: "#000000",
    muted: "#5c5c5c",
    line: "rgba(0,0,0,0.12)",
    lineStrong: "rgba(0,0,0,0.28)",
    fill: "rgba(0,0,0,0.04)",
    fillStrong: "rgba(0,0,0,0.08)",
    sleeve: "#f2f2f2",
    vinyl: "#0b0b0b",
    groove: "rgba(255,255,255,0.07)",
    rim: "transparent",
    label: "#ffffff",
    labelInk: "#0b0b0b",
    dust: "#ffffff",
    scrim: "rgba(0,0,0,0.25)",
    shadow: "rgba(0,0,0,0.2)",
    fillSolid: "#f5f5f5",
    pasteBoxEdge: "rgba(0,0,0,0.12)",
    pasteBoxFocusedEdge: "#000000",
    pasteBoxFill: "#f5f5f5",
    clearGlyph: "#5c5c5c",
    suggestionsEdge: "rgba(0,0,0,0.28)",
    highlightedRow: "rgba(0,0,0,0.08)",
    pressedRow: "rgba(0,0,0,0.08)",
    coverSleeve: "#f2f2f2",
    refusalNoteEdge: "#000000",
    tryAgainEdge: "rgba(0,0,0,0.28)",
    metaRule: "rgba(0,0,0,0.12)",
    roundButtonEdge: "rgba(0,0,0,0.28)",
    musicAppEdge: "rgba(0,0,0,0.28)",
    unknownMark: "rgba(0,0,0,0.08)",
    shareCardGround: "#ffffff",
    shareCardClose: "rgba(0,0,0,0.08)",
    shareCardCloseEdge: "rgba(0,0,0,0.28)",
    emptySleeveGround: "#f2f2f2",
    emptySleeveRecord: "#0b0b0b",
    emptySleeveLabel: "#ffffff",
  },
  dark: {
    bg: "#000000",
    fg: "#ffffff",
    muted: "#9a9a9a",
    line: "rgba(255,255,255,0.14)",
    lineStrong: "rgba(255,255,255,0.32)",
    fill: "rgba(255,255,255,0.06)",
    fillStrong: "rgba(255,255,255,0.11)",
    sleeve: "#161616",
    vinyl: "#0b0b0b",
    groove: "rgba(255,255,255,0.08)",
    rim: "rgba(255,255,255,0.2)",
    label: "#ffffff",
    labelInk: "#0b0b0b",
    dust: "#ffffff",
    scrim: "rgba(0,0,0,0.25)",
    shadow: "rgba(0,0,0,0.2)",
    fillSolid: "#0f0f0f",
    pasteBoxEdge: "rgba(255,255,255,0.14)",
    pasteBoxFocusedEdge: "#ffffff",
    pasteBoxFill: "#0f0f0f",
    clearGlyph: "#9a9a9a",
    suggestionsEdge: "rgba(255,255,255,0.32)",
    highlightedRow: "rgba(255,255,255,0.11)",
    pressedRow: "rgba(255,255,255,0.11)",
    coverSleeve: "#161616",
    refusalNoteEdge: "#ffffff",
    tryAgainEdge: "rgba(255,255,255,0.32)",
    metaRule: "rgba(255,255,255,0.14)",
    roundButtonEdge: "rgba(255,255,255,0.32)",
    musicAppEdge: "rgba(255,255,255,0.32)",
    unknownMark: "rgba(255,255,255,0.11)",
    shareCardGround: "#161616",
    shareCardClose: "rgba(255,255,255,0.11)",
    shareCardCloseEdge: "rgba(255,255,255,0.32)",
    emptySleeveGround: "#161616",
    emptySleeveRecord: "#0b0b0b",
    emptySleeveLabel: "#ffffff",
  },
} as const;

export const COLOUR_PROPERTIES = {
  light: "--bg:#ffffff;--fg:#000000;--muted:#5c5c5c;--line:rgba(0,0,0,0.12);--line-strong:rgba(0,0,0,0.28);--fill:rgba(0,0,0,0.04);--fill-strong:rgba(0,0,0,0.08);--sleeve:#f2f2f2;--vinyl:#0b0b0b;--groove:rgba(255,255,255,0.07);--rim:transparent;--label:#ffffff;--label-ink:#0b0b0b;--dust:#ffffff;--scrim:rgba(0,0,0,0.25);--shadow:rgba(0,0,0,0.2);--fill-solid:#f5f5f5;--paste-box-edge:var(--line);--paste-box-focused-edge:var(--fg);--paste-box-fill:var(--fill-solid);--clear-glyph:var(--muted);--suggestions-edge:var(--line-strong);--highlighted-row:var(--fill-strong);--pressed-row:var(--fill-strong);--cover-sleeve:var(--sleeve);--refusal-note-edge:var(--fg);--try-again-edge:var(--line-strong);--meta-rule:var(--line);--round-button-edge:var(--line-strong);--music-app-edge:var(--line-strong);--unknown-mark:var(--fill-strong);--share-card-ground:var(--bg);--share-card-close:var(--fill-strong);--share-card-close-edge:var(--line-strong);--empty-sleeve-ground:var(--sleeve);--empty-sleeve-record:var(--vinyl);--empty-sleeve-label:var(--label)",
  dark: "--bg:#000000;--fg:#ffffff;--muted:#9a9a9a;--line:rgba(255,255,255,0.14);--line-strong:rgba(255,255,255,0.32);--fill:rgba(255,255,255,0.06);--fill-strong:rgba(255,255,255,0.11);--sleeve:#161616;--vinyl:#0b0b0b;--groove:rgba(255,255,255,0.08);--rim:rgba(255,255,255,0.2);--label:#ffffff;--label-ink:#0b0b0b;--dust:#ffffff;--scrim:rgba(0,0,0,0.25);--shadow:rgba(0,0,0,0.2);--fill-solid:#0f0f0f;--paste-box-edge:var(--line);--paste-box-focused-edge:var(--fg);--paste-box-fill:var(--fill-solid);--clear-glyph:var(--muted);--suggestions-edge:var(--line-strong);--highlighted-row:var(--fill-strong);--pressed-row:var(--fill-strong);--cover-sleeve:var(--sleeve);--refusal-note-edge:var(--fg);--try-again-edge:var(--line-strong);--meta-rule:var(--line);--round-button-edge:var(--line-strong);--music-app-edge:var(--line-strong);--unknown-mark:var(--fill-strong);--share-card-ground:var(--sleeve);--share-card-close:var(--fill-strong);--share-card-close-edge:var(--line-strong);--empty-sleeve-ground:var(--sleeve);--empty-sleeve-record:var(--vinyl);--empty-sleeve-label:var(--label)",
} as const;

/** Sizes in CSS pixels, shares as fractions. A string is CSS, where boppin.de's size scales with the window. */
export const MEASURES = {
  /** The first screen's column at its widest. */
  column: 600,
  /** The first screen's column's sides. */
  columnPadding: 20,
  /** The Paste box at the default text size, its edge drawn inside it: the field and its padding. */
  pasteBoxHeight: 64,
  /** The Paste box's text field. */
  pasteBoxField: 52,
  /** Around the Paste box's text field. */
  pasteBoxPadding: 6,
  /** The Paste box's corners. */
  pasteBoxRadius: 16,
  /** The Paste box's edge. */
  pasteBoxEdge: 1,
  /** The Paste box's text. */
  pasteBoxText: 17,
  /**
   * The clear button's touch area, around its cross. Differs on purpose: Apple asks for 44 pt to touch. Android's
   * accessibility checks in its Screens run ask for 48 dp to touch. Elsewhere: the iOS boppin app 44 pt, the Android
   * boppin app 48 dp.
   */
  clearButton: 40,
  /** The square the clear button's cross is drawn in. */
  clearGlyph: 18,
  /** From that square's edges to the ends of the cross's strokes. */
  clearGlyphInset: 4.5,
  /** The cross's strokes, their ends round. */
  clearGlyphStroke: 1.8,
  /** From the Paste box's leading edge to its text. */
  pasteBoxTextInset: 14,
  /** From the bottom of the safe area to the Paste box at rest. */
  restGap: 12,
  /** From the keyboard to the Paste box it carries. */
  keyboardGap: 8,
  /** Between the Paste box and the Suggestions or a note. */
  suggestionsGap: 8,
  /**
   * The top row with the Settings button, below the top of the safe area. Differs on purpose: A browser's page has no
   * safe area under its own bar, so boppin.de keeps the row max(16px, the safe area's top) down and counts 52 px from
   * there. Elsewhere: the iOS boppin app 56 pt, the Android boppin app 56 dp.
   */
  topRow: 52,
  /**
   * The Settings button. Differs on purpose: Android's accessibility checks in its Screens run ask for 48 dp to touch.
   * Elsewhere: the iOS boppin app 44 pt, the Android boppin app 48 dp.
   */
  settingsButton: 44,
  /** The record at rest at its widest. */
  recordAtRestMost: 480,
  /**
   * The record at rest at its narrowest. Differs on purpose: boppin.de's song title, record and wordmark scale with the
   * window; the boppin apps' sizes are fixed. Elsewhere: the iOS boppin app 240 pt, the Android boppin app 240 dp.
   */
  recordAtRestLeast: 280,
  /**
   * How much of the screen above the record at rest stays clear for the wordmark. Differs on purpose: boppin.de's song
   * title, record and wordmark scale with the window; the boppin apps' sizes are fixed. boppin.de keeps 36% of the
   * window's height clear, and the record within 130vw. Elsewhere: the iOS boppin app 300 pt, the Android boppin app
   * 300 dp.
   */
  recordAtRestClearAbove: "var(--h)*.36",
  /** How far the record at rest runs under the Paste box. */
  recordUnderBox: 24,
  /** The share of the record at rest left of the screen's right edge. */
  recordAtRestShown: 0.7,
  /**
   * The wordmark's width at rest. Differs on purpose: boppin.de's song title, record and wordmark scale with the
   * window; the boppin apps' sizes are fixed. Elsewhere: the iOS boppin app 220 pt, the Android boppin app 220 dp.
   */
  wordmarkAtRest: "calc(3.03*clamp(64px,19vw,112px))",
  /** The wordmark's width in ems of its letters, as it is drawn. */
  wordmarkEms: 3.03,
  /** The wordmark's height in ems of its letters, as it is drawn. */
  wordmarkHeightEms: 0.988,
  /**
   * Below the top of the safe area: the wordmark's middle at rest. Differs on purpose: boppin.de's song title, record
   * and wordmark scale with the window; the boppin apps' sizes are fixed. boppin.de's is the hero's top margin, a share
   * of the window's height. Elsewhere: the iOS boppin app 142 pt, the Android boppin app 142 dp.
   */
  wordmarkAtRestPlace: "max(24px,calc(var(--h)*.19))",
  /** The wordmark's width in the top row. */
  wordmarkInTopRow: 110,
  /** Inside the Suggestions panel. */
  suggestionsPadding: 6,
  /** The Suggestions panel's corners. */
  suggestionsRadius: 16,
  /** The Suggestions panel's edge. */
  suggestionsEdge: 1,
  /** A Suggestion's row at its lowest. */
  suggestionRow: 56,
  /** Above and below a Suggestion's row's content. */
  suggestionRowPaddingVertical: 6,
  /** Beside a Suggestion's row's content. */
  suggestionRowPaddingHorizontal: 8,
  /** A Suggestion's row's corners. */
  suggestionRowRadius: 10,
  /** Between a Suggestion's cover and its words. */
  suggestionRowGap: 12,
  /** A Suggestion's cover. */
  suggestionCover: 44,
  /** A Suggestion's cover's corners. */
  suggestionCoverRadius: 4,
  /** A Suggestion's title, semibold. */
  suggestionTitle: 16,
  /** A Suggestion's title's letter spacing, a share of its size. */
  suggestionTitleTracking: -0.01,
  /** A Suggestion's title's line height, a share of its size. The iOS boppin app keeps its font's own. */
  suggestionTitleLineHeight: 1.3,
  /** A Suggestion's artist. */
  suggestionArtist: 14,
  /** A Suggestion's album, italic. */
  suggestionAlbum: 13,
  /**
   * A Suggestion's artist's and album's line height, a share of their size. The iOS boppin app keeps its font's own.
   */
  suggestionArtistLineHeight: 1.35,
  /** Above and below the Suggestions' note. */
  suggestionsNotePaddingVertical: 16,
  /** Beside the Suggestions' note. */
  suggestionsNotePaddingHorizontal: 10,
  /** The Suggestions' note. */
  suggestionsNote: 15,
  /** The Suggestions' note's line height, a share of its size. The iOS boppin app keeps its font's own. */
  suggestionsNoteLineHeight: 1.4,
  /** The Suggestions' spinner. */
  spinner: 14,
  /** The Suggestions' spinner's stroke. */
  spinnerStroke: 2,
  /** Above and below a refusal's note's words. */
  notePaddingVertical: 12,
  /** Beside a refusal's note's words. */
  notePaddingHorizontal: 16,
  /** A refusal's note's corners. */
  noteRadius: 12,
  /** A refusal's note's edge. */
  noteEdge: 1,
  /** A refusal's note's words. */
  noteText: 15,
  /** Try again's height, wherever it shows. */
  tryAgain: 48,
  /** Between a note's words and Try again. */
  tryAgainGap: 12,
  /** Try again's words. */
  tryAgainText: 15,
  /** Try again's edge. */
  tryAgainEdge: 1,
  /** Beside Try again's words. */
  tryAgainPaddingHorizontal: 20,
  /** A button's corners: Try again, the Share card's buttons. */
  buttonRadius: 12,
  /** The Bop page's column at its widest. */
  bopPage: 468,
  /** Above the Bop page's sleeve. */
  bopPagePaddingTop: 28,
  /** The Bop page's sides. */
  bopPagePaddingHorizontal: 20,
  /** Below the Bop page's footer. */
  bopPagePaddingBottom: 8,
  /** Between the Bop page's sleeve and its words. */
  bopPageGap: 28,
  /** The window's width from which the Bop page has two columns. The iOS boppin app has one column. */
  twoColumnsFrom: 880,
  /** The Bop page in two columns at its widest. */
  twoColumns: 1040,
  /** Each of the two columns at its widest, the sleeve's side at most. */
  twoColumnsColumn: 400,
  /** Between the two columns. */
  twoColumnsGap: 150,
  /** Above the two columns. */
  twoColumnsPaddingTop: 48,
  /** Beside the two columns. */
  twoColumnsPaddingHorizontal: 32,
  /** Below the two columns. */
  twoColumnsPaddingBottom: 16,
  /** The sleeve's side, a share of the column inside its padding. */
  sleeveShare: 0.76,
  /** The sleeve's side at its widest in one column. */
  sleeveMost: 300,
  /** How far the sleeve sits left of the middle in one column, a share of its side. */
  sleeveLeftOfMiddle: 0.1,
  /** The sleeve's corners, the empty sleeve's too. */
  sleeveRadius: 4,
  /** The record in the sleeve: its edge inside the sleeve's, a share of the sleeve's side. */
  recordInSleeveInset: 0.03,
  /** The record in the sleeve: its diameter, a share of the sleeve's side. */
  recordInSleeve: 0.94,
  /** How far the record rests out of the sleeve, a share of its diameter. */
  recordOut: 0.26,
  /** How far the record comes out after a tap on the cover, a share of its diameter. */
  recordOutTapped: 0.42,
  /** How far into the sleeve the record goes as it lands, a share of its diameter. */
  landingBounceDepth: 0.06,
  /**
   * The song's title, bold. Differs on purpose: boppin.de's song title, record and wordmark scale with the window; the
   * boppin apps' sizes are fixed. Elsewhere: the iOS boppin app 34 pt, the Android boppin app 34 sp.
   */
  title: "clamp(30px,8.4vw,40px)",
  /** The song's title in two columns. The iOS boppin app has one column. */
  titleWide: 42,
  /** The title's line height, a share of its size. */
  titleLineHeight: 1.08,
  /** The title's letter spacing, a share of its size. */
  titleTracking: -0.035,
  /** The artist. */
  artist: 19,
  /** Between the title and the artist. */
  artistGap: 8,
  /** The album. */
  album: 15,
  /** Between the artist and the album. */
  albumGap: 4,
  /** Between the album and the line above the music apps. */
  metaRulePadding: 20,
  /** The line above the music apps. */
  metaRule: 1,
  /** Copy and Share. */
  roundButton: 48,
  /** Copy's and Share's ring. */
  roundButtonEdge: 1,
  /** Copy's and Share's glyph. */
  roundButtonIcon: 22,
  /** Between Copy and Share. */
  roundButtonGap: 8,
  /** Between the artist and album and Copy and Share. */
  roundButtonsLeading: 14,
  /** A music app's row at its lowest. */
  musicAppRow: 56,
  /** Before a music app's mark. */
  musicAppPaddingLeading: 14,
  /** After a music app's end mark. */
  musicAppPaddingTrailing: 16,
  /** A music app's row's corners, and More apps'. */
  musicAppRadius: 12,
  /** Between a music app's mark and its name. */
  musicAppGap: 14,
  /** A music app's name, semibold. */
  musicAppText: 17,
  /** A music app's mark. */
  musicAppMark: 24,
  /** A music app's end mark: the arrow, or the magnifier for a search link. */
  endMark: 18,
  /** A music app's end mark at the start of its fade in, a share of its size. */
  endMarkFadeScale: 0.6,
  /** Between the music apps' rows. */
  musicAppsGap: 8,
  /** Between the line and the first music app. */
  musicAppsTop: 20,
  /** More apps' row at its lowest. */
  moreApps: 52,
  /** More apps' dashed edge: each dash. */
  moreAppsDash: 4,
  /** More apps' dashed edge: each gap. */
  moreAppsDashGap: 3,
  /** More apps' words, medium. */
  moreAppsText: 16,
  /** Between More apps' marks and its words. */
  moreAppsGap: 12,
  /**
   * Before the first mark in More apps' stack, inside the row's own padding: none, so it lines up with the music apps'
   * marks.
   */
  moreAppsStackInset: 0,
  /** Each mark in More apps' stack. */
  moreAppsMark: 22,
  /** How far each mark in the stack overlaps the one before, their rings left out. */
  moreAppsMarkOverlap: 6,
  /** The ring of the page's colour around each mark in the stack. It takes no room. */
  moreAppsMarkRing: 2,
  /** How many more apps. */
  moreAppsCount: 14,
  /** More apps' chevron. */
  moreAppsChevron: 18,
  /** The footer. */
  footerText: 13,
  /**
   * A footer link's height. Differs on purpose: Android's accessibility checks in its Screens run ask for 48 dp to
   * touch. Elsewhere: the iOS boppin app 44 pt, the Android boppin app 48 dp.
   */
  footerLink: 44,
  /** Beside a footer link. */
  footerLinkPadding: 8,
  /** Below the footer, above the safe area's bottom. */
  footerBottom: 14,
  /** Copied, semibold. */
  copiedText: 14,
  /** Beside Copied's word. */
  copiedPaddingHorizontal: 14,
  /** Above and below Copied's word. */
  copiedPaddingVertical: 7,
  /** Copied over the sleeve: from the sleeve's bottom. */
  copiedAboveSleeve: 14,
  /** Copied over Copy: from Copy's top. */
  copiedAboveCopy: 8,
  /** How far Copied rises as it shows. */
  copiedRise: 6,
  /**
   * A step's mark on the How to share slide, the turning record or a share screen's button in its ring: in the Android
   * boppin app alone, as the iOS boppin app's slides show no steps.
   */
  slideStepMark: 44,
  /** The Share card's corners. */
  shareCardCorner: 38,
  /** The Share card at its widest. */
  shareCardMost: 520,
  /** Around the Share card, inside the safe area. */
  shareCardMargin: 10,
  /** Above the waiting Share card's record. */
  shareCardPaddingTop: 20,
  /** Before the waiting Share card's record. */
  shareCardPaddingLeading: 22,
  /** Below the waiting Share card's record. */
  shareCardPaddingBottom: 20,
  /** After the waiting Share card's Close. */
  shareCardPaddingTrailing: 16,
  /** The waiting Share card's record. */
  shareCardRecord: 56,
  /** The waiting Share card's Close. */
  shareCardClose: 48,
  /** The waiting Share card's Close's cross. */
  shareCardCloseGlyph: 14,
  /** Above the refused Share card's words. */
  shareCardRefusedPaddingTop: 26,
  /** Beside and below the refused Share card's words. */
  shareCardRefusedPadding: 22,
  /** Between the refused Share card's words and its buttons. */
  shareCardRefusedGap: 20,
  /** The refused Share card's words. */
  shareCardText: 17,
  /** Between the refused Share card's buttons. */
  shareCardButtonsGap: 10,
  /** The refused Share card's buttons' words, medium. */
  shareCardButtonText: 15,
  /** The Share card's shadow's blur. */
  shareCardShadow: 20,
  /** How far down the Share card's shadow falls. */
  shareCardShadowDrop: 10,
} as const;

/** Times in milliseconds. */
export const TIMES = {
  /** The record sliding in when the first screen opens. */
  launch: 1000,
  /** Before the record slides in. */
  launchDelay: 100,
  /** The record rising to the wait, and going back after a refusal. */
  rise: 650,
  /**
   * With Reduce Motion: out where it is and in where it goes, each, in place of a move. Differs on purpose: With Reduce
   * Motion boppin.de puts at once what would move where it goes; the boppin apps fade in place of a move. Elsewhere:
   * the iOS boppin app 150 ms, the Android boppin app 150 ms.
   */
  reduceMotionFade: 0,
  /** The wordmark moving between its rest and the top row. */
  wordmarkMove: 450,
  /** A refusal's note fading in, with Reduce Motion too: a fade moves nothing. */
  noteFadeIn: 220,
  /** Before a refusal's note fades in after a Claimed link's screen. */
  noteAfterClaimedLink: 250,
  /** The Bop page's record sliding half out of the sleeve. */
  slideOut: 900,
  /** Before the Bop page's record slides out. */
  slideOutDelay: 150,
  /** The record coming further out after a tap on the cover, and going back. */
  tap: 500,
  /**
   * The record landing in the Bop page's sleeve, from where it waited to half out. Differs on purpose: boppin.de's
   * landing is a view transition between two pages (#305). Elsewhere: the iOS boppin app 700 ms, the Android boppin app
   * 700 ms.
   */
  landing: 600,
  /**
   * When the record's bounce as it lands starts. Differs on purpose: boppin.de's landing is a view transition between
   * two pages (#305). Elsewhere: the iOS boppin app 385 ms, the Android boppin app 385 ms.
   */
  landingBounceFrom: 330,
  /** The record's bounce as it lands: a little further into the sleeve and back out. */
  landingBounce: 650,
  /** A real link's mark fading in where its search link's was. */
  realLinkFade: 300,
  /** After the last letter typed, before the Suggestions are asked for. */
  suggestionsPause: 300,
  /**
   * How long the Second share sheet waits for the bop's cover, from the hand-over: it then opens without one. In the
   * boppin apps alone.
   */
  secondShareSheetCover: 600,
  /** How long Copied shows. */
  copied: 1600,
  /** Copied rising as it shows. */
  copiedIn: 200,
  /** More apps' chevron turning. */
  moreAppsChevron: 200,
} as const;

/** The curves the moves follow, as CSS reads them. */
export const CURVES = {
  /** How boppin's moves run, the record's and the wordmark's among them: off at once, then settling into place. */
  move: "cubic-bezier(0.2,0.8,0.2,1)",
} as const;

/** The numbers the rule cases pin: times in milliseconds, turns a minute. */
export const RULES = {
  /** Into a wait, when a screen reader is told it is taking a while (`libs/paste/cases/the-wait.json`). */
  takingAWhile: 2000,
  /**
   * Into a wait, when it gives up as a music app not answering, which can be tried again
   * (`libs/paste/cases/the-wait.json`). The request's own limit is longer.
   */
  giveUp: 10000,
  /**
   * A Saved music app's real link found later than this after the Bop page started loading is not Auto-opened
   * (`libs/bop/cases/auto-open.json`): later, a phone may no longer open a music app without a tap (Android Chrome: 15
   * s).
   */
  autoOpenWithin: 10000,
  /**
   * How long a Bop page takes Live links, since its bop was asked for (`libs/bop/cases/live-links.json`), and the
   * Worker's look lock: a paste's request lives up to 30 s after its answer, and the lock outlasts it a little.
   */
  liveLinksFor: 35000,
  /** The record's turns a minute at rest and on the Bop page (`libs/paste/cases/the-wait.json`). */
  turnsAtRest: 2,
  /** The record's turns a minute after a tap: a tap means play. */
  turnsTapped: 16,
  /** The record's turns a minute while a wait runs. */
  turnsWaiting: 25,
  /** The record's turns a minute under a mouse pointer, on boppin.de alone. */
  turnsHovered: 5,
  /** How many times the sleeve's cover is tried (`libs/bop/cases/covers.json`). */
  sleeveCoverTries: 2,
  /** Between two tries of the sleeve's cover. */
  sleeveCoverApart: 2000,
  /** How many times a Suggestion's cover is tried. */
  suggestionCoverTries: 1,
  /**
   * The longest text boppin takes, in UTF-16 code units counted before any trimming
   * (`libs/paste/cases/longest-paste.json`).
   */
  longestPaste: 2048,
  /**
   * How many letters a Song search needs, in Unicode code points counted after trimming
   * (`libs/paste/cases/song-search-letters.json`).
   */
  songSearchLetters: 3,
} as const;

/** The turning record: fractions of its radius unless a value says otherwise. */
export const RECORD = {
  /** Where the grooves show: plain vinyl inside fadeIn, grooves from from to to, plain again after fadeOut. */
  grooveBands: [
    { fadeIn: 0.42, from: 0.424, to: 0.61, fadeOut: 0.613 },
    { fadeIn: 0.624, from: 0.627, to: 0.79, fadeOut: 0.793 },
    { fadeIn: 0.801, from: 0.804, to: 0.955, fadeOut: 0.96 },
  ],
  /** The ring the sheen shows in. */
  sheenRing: { fadeIn: 0.37, from: 0.38, to: 0.955, fadeOut: 0.96 },
  /** The sheen's stops around its turn, clear before the first and after the last. */
  sheenStops: [
    { at: 0.02, colour: "transparent" },
    { at: 0.08, colour: "#aaaaaa" },
    { at: 0.15, colour: "transparent" },
    { at: 0.49, colour: "transparent" },
    { at: 0.58, colour: "#969696" },
    { at: 0.66, colour: "transparent" },
  ],
  /** From one groove to the next. */
  grooveEvery: 3,
  /** A groove's line. */
  grooveWidth: 1,
  /**
   * Where the sheen's turn starts, clockwise from the top. It is blended by colour dodge, and still while the record
   * turns.
   */
  sheenStart: -35,
  /** The label's diameter, a share of the record's. */
  label: 0.36,
  /** The label is drawn in a square this many units wide, as boppin.de's SVG is. */
  labelUnits: 200,
  /** The label's ring's radius, in label units. */
  labelRing: 84,
  /** The label's ring's stroke, in label units. */
  labelRingStroke: 1,
  /** The label's ring's opacity. */
  labelRingOpacity: 0.25,
  /** The label's line, from this far above the middle, in label units. */
  labelLineFrom: 70,
  /** The label's line, to this far above the middle, in label units. Round caps. */
  labelLineTo: 36,
  /** The label's line's stroke, in label units. */
  labelLineStroke: 2,
  /** The spindle's diameter, a share of the record's. */
  spindle: 0.028,
  /** The rim's line, in dark alone. */
  rim: 1,
  /** The dust's seed: the same dust every time. */
  dustSeed: 7,
  /** Where the dust starts, a share of the radius. */
  dustInner: 0.4,
  /** Where the dust ends, a share of the radius. */
  dustOuter: 0.95,
  /** One speck for each this many square units of the ring. */
  dustArea: 4400,
  /** A speck's opacity at least. */
  speckOpacity: 0.1,
  /** Up to this much more. */
  speckOpacityRange: 0.22,
  /** A speck's radius at least. */
  speckRadius: 0.3,
  /** Up to this much more, by a random number to speckRadiusPower. */
  speckRadiusRange: 0.7,
  /** The power of that random number: the higher, the fewer specks are large. */
  speckRadiusPower: 5,
  /** The scratch's opacity. */
  scratchOpacity: 0.12,
  /** The scratch's line. */
  scratchWidth: 0.5,
  /** The scratch's radius: this far across the dust's ring at least. */
  scratchPlace: 0.25,
  /** Up to this much further. */
  scratchPlaceRange: 0.6,
  /** The scratch's length in radians at least. */
  scratchLength: 0.05,
  /** Up to this much longer. */
  scratchLengthRange: 0.05,
  /** How fast the record's speed eases towards a faster one: the time constant. */
  speedUp: 600,
  /** How fast the record's speed eases towards a slower one: the time constant. */
  speedDown: 1200,
  /** The longest frame the speed eases over, so a frame after a pause moves no more than a normal one. */
  speedStepMost: 50,
} as const;

/**
 * The record drawn where a sleeve has no cover: diameters as shares of the sleeve's side, which a CSS radial gradient
 * at closest-side reads as the same percentages.
 */
export const EMPTY_SLEEVE = {
  /** The drawn record's diameter. */
  record: 0.84,
  /** The drawn label's diameter. */
  label: 0.6,
  /** The drawn spindle's diameter. */
  spindle: 0.052,
} as const;

/**
 * The paper grain: an feTurbulence tile. Each pixel is the ink at an opacity of strength × the noise's red − strength /
 * offsetDivisor.
 */
export const GRAIN = {
  ink: { light: "#000000", dark: "#ffffff" },
  /** The tile's side. */
  tile: 220,
  /** The noise's base frequency. */
  baseFrequency: 0.9,
  /** The noise's octaves. */
  octaves: 3,
  /** The grain's strength in light. */
  lightStrength: 0.2,
  /** The grain's strength in dark. */
  darkStrength: 0.16,
  /** The grain's offset is the strength over this: taken off each pixel's opacity, it leaves the fainter ones clear. */
  offsetDivisor: 3,
} as const;

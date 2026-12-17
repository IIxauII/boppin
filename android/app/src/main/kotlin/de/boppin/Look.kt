// Written by ../libs/look/scripts/write.ts from ../libs/look/src/look.ts: change the look there and run
// `mise run //libs/look:write`, never here. `mise run check` fails while this file is stale.

package de.boppin

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** boppin's look, the same as boppin.de's and the iOS boppin app's. */
object Look {
    /** The colours in light or in dark: [current] picks by the system's theme. */
    class Colours private constructor(
        /** The page and each screen, under the paper grain. */
        val bg: Color,
        /** The ink: text, the wordmark, marks drawn in the ink. */
        val fg: Color,
        /**
         * Text that steps back: the album, a Suggestion's artist and album, a placeholder, the end marks. #5c5c5c in
         * light, so it reads at 4.5:1 or more on the highlighted row and on the paper grain's darkest dots (#646464
         * read 4.44:1 there).
         */
        val muted: Color,
        /** Hairlines. */
        val line: Color,
        /** Edges that hold something: buttons, rows, panels. */
        val lineStrong: Color,
        /** A faint fill over the page. */
        val fill: Color,
        /** A stronger fill: a pressed or highlighted row, hover. */
        val fillStrong: Color,
        /** Behind a cover, and around the drawn record where there is none. */
        val sleeve: Color,
        /** The record's black, in light and dark. */
        val vinyl: Color,
        /** The record's grooves. */
        val groove: Color,
        /** The ring around the record's edge, in dark alone. */
        val rim: Color,
        /** The record's label. */
        val label: Color,
        /** What is drawn on the label. */
        val labelInk: Color,
        /** The dust on the record, at each speck's own opacity. */
        val dust: Color,
        /** Over what is behind the Share card. */
        val scrim: Color,
        /** The Share card's shadow. */
        val shadow: Color,
        /** fill over bg as one opaque colour, for whatever the record can pass under; the grain goes over it. */
        val fillSolid: Color,
        /** The grain's ink. */
        val grain: Color,
        private val isDark: Boolean,
    ) {
        /** The Paste box's edge. */
        val pasteBoxEdge: Color get() = line
        /** The Paste box's edge while it has the focus: full ink. */
        val pasteBoxFocusedEdge: Color get() = fg
        /** The Paste box's fill. */
        val pasteBoxFill: Color get() = fillSolid
        /** The clear button's cross. */
        val clearGlyph: Color get() = muted
        /** The Suggestions panel's edge. */
        val suggestionsEdge: Color get() = lineStrong
        /** The highlighted Suggestion. */
        val highlightedRow: Color get() = fillStrong
        /** A tapped row, the same in every build: a Suggestion, a music app, a row in Settings. */
        val pressedRow: Color get() = fillStrong
        /** Behind a cover while it loads, a Suggestion's too. */
        val coverSleeve: Color get() = sleeve
        /** A refusal's note's edge. */
        val refusalNoteEdge: Color get() = fg
        /** Try again's edge. */
        val tryAgainEdge: Color get() = lineStrong
        /** The line above a Bop page's music apps. */
        val metaRule: Color get() = line
        /** Copy's and Share's ring. */
        val roundButtonEdge: Color get() = lineStrong
        /** A music app's row. */
        val musicAppEdge: Color get() = lineStrong
        /** The mark of a music app the boppin app has no mark for. */
        val unknownMark: Color get() = fillStrong
        /** The Share card: in dark the sleeve's grey, so it stands off the dimmed music app behind it. */
        val shareCardGround: Color get() = if (isDark) sleeve else bg
        /** The Share card's Close. */
        val shareCardClose: Color get() = fillStrong
        /** The refused Share card's Close button's edge. */
        val shareCardCloseEdge: Color get() = lineStrong
        /** The empty sleeve around its drawn record. */
        val emptySleeveGround: Color get() = sleeve
        /** The empty sleeve's drawn record and spindle. */
        val emptySleeveRecord: Color get() = vinyl
        /** The empty sleeve's drawn label. */
        val emptySleeveLabel: Color get() = label

        companion object {
            val light =
                Colours(
                    bg = Color(0xFFFFFFFF),
                    fg = Color(0xFF000000),
                    muted = Color(0xFF5C5C5C),
                    line = Color(0xFF000000).copy(alpha = 0.12f),
                    lineStrong = Color(0xFF000000).copy(alpha = 0.28f),
                    fill = Color(0xFF000000).copy(alpha = 0.04f),
                    fillStrong = Color(0xFF000000).copy(alpha = 0.08f),
                    sleeve = Color(0xFFF2F2F2),
                    vinyl = Color(0xFF0B0B0B),
                    groove = Color(0xFFFFFFFF).copy(alpha = 0.07f),
                    rim = Color(0x00000000),
                    label = Color(0xFFFFFFFF),
                    labelInk = Color(0xFF0B0B0B),
                    dust = Color(0xFFFFFFFF),
                    scrim = Color(0xFF000000).copy(alpha = 0.25f),
                    shadow = Color(0xFF000000).copy(alpha = 0.2f),
                    fillSolid = Color(0xFFF5F5F5),
                    grain = Color(0xFF000000),
                    isDark = false,
                )
            val dark =
                Colours(
                    bg = Color(0xFF000000),
                    fg = Color(0xFFFFFFFF),
                    muted = Color(0xFF9A9A9A),
                    line = Color(0xFFFFFFFF).copy(alpha = 0.14f),
                    lineStrong = Color(0xFFFFFFFF).copy(alpha = 0.32f),
                    fill = Color(0xFFFFFFFF).copy(alpha = 0.06f),
                    fillStrong = Color(0xFFFFFFFF).copy(alpha = 0.11f),
                    sleeve = Color(0xFF161616),
                    vinyl = Color(0xFF0B0B0B),
                    groove = Color(0xFFFFFFFF).copy(alpha = 0.08f),
                    rim = Color(0xFFFFFFFF).copy(alpha = 0.2f),
                    label = Color(0xFFFFFFFF),
                    labelInk = Color(0xFF0B0B0B),
                    dust = Color(0xFFFFFFFF),
                    scrim = Color(0xFF000000).copy(alpha = 0.25f),
                    shadow = Color(0xFF000000).copy(alpha = 0.2f),
                    fillSolid = Color(0xFF0F0F0F),
                    grain = Color(0xFFFFFFFF),
                    isDark = true,
                )

            /** The system's theme's colours. */
            val current: Colours
                @Composable get() = if (isSystemInDarkTheme()) dark else light
        }
    }

    /** Sizes in dp, text sizes in sp, shares as fractions. */
    object Measures {
        /** The first screen's column at its widest. */
        val column = 600.dp
        /** The first screen's column's sides. */
        val columnPadding = 20.dp
        /** The Paste box at the default text size, its edge drawn inside it: the field and its padding. */
        val pasteBoxHeight = 64.dp
        /** The Paste box's text field. */
        val pasteBoxField = 52.dp
        /** Around the Paste box's text field. */
        val pasteBoxPadding = 6.dp
        /** The Paste box's corners. */
        val pasteBoxRadius = 16.dp
        /** The Paste box's edge. */
        val pasteBoxEdge = 1.dp
        /** The Paste box's text. */
        val pasteBoxText = 17.sp
        /**
         * The clear button's touch area, around its cross. Differs on purpose: Apple asks for 44 pt to touch. Android's
         * accessibility checks in its Screens run ask for 48 dp to touch. Elsewhere: boppin.de 40 px, the iOS boppin
         * app 44 pt.
         */
        val clearButton = 48.dp
        /** The square the clear button's cross is drawn in. */
        val clearGlyph = 18.dp
        /** From that square's edges to the ends of the cross's strokes. */
        val clearGlyphInset = 4.5.dp
        /** The cross's strokes, their ends round. */
        val clearGlyphStroke = 1.8.dp
        /** From the Paste box's leading edge to its text. */
        val pasteBoxTextInset = 14.dp
        /** From the bottom of the safe area to the Paste box at rest. */
        val restGap = 12.dp
        /** From the keyboard to the Paste box it carries. */
        val keyboardGap = 8.dp
        /** Between the Paste box and the Suggestions or a note. */
        val suggestionsGap = 8.dp
        /**
         * The top row with the Settings button, below the top of the safe area. Differs on purpose: A browser's page
         * has no safe area under its own bar, so boppin.de keeps the row max(16px, the safe area's top) down and counts
         * 52 px from there. Elsewhere: boppin.de 52 px, the iOS boppin app 56 pt.
         */
        val topRow = 56.dp
        /**
         * The Settings button. Differs on purpose: Android's accessibility checks in its Screens run ask for 48 dp to
         * touch. Elsewhere: boppin.de 44 px, the iOS boppin app 44 pt.
         */
        val settingsButton = 48.dp
        /** The record at rest at its widest. */
        val recordAtRestMost = 480.dp
        /**
         * The record at rest at its narrowest. Differs on purpose: boppin.de's song title, record and wordmark scale
         * with the window; the boppin apps' sizes are fixed. Elsewhere: boppin.de 280 px, the iOS boppin app 240 pt.
         */
        val recordAtRestLeast = 240.dp
        /**
         * How much of the screen above the record at rest stays clear for the wordmark. Differs on purpose: boppin.de's
         * song title, record and wordmark scale with the window; the boppin apps' sizes are fixed. boppin.de keeps 36%
         * of the window's height clear, and the record within 130vw. Elsewhere: boppin.de `var(--h)*.36`, the iOS
         * boppin app 300 pt.
         */
        val recordAtRestClearAbove = 300.dp
        /** How far the record at rest runs under the Paste box. */
        val recordUnderBox = 24.dp
        /** The share of the record at rest left of the screen's right edge. */
        val recordAtRestShown = 0.7f
        /**
         * The wordmark's width at rest. Differs on purpose: boppin.de's song title, record and wordmark scale with the
         * window; the boppin apps' sizes are fixed. Elsewhere: boppin.de `calc(3.03*clamp(64px,19vw,112px))`, the iOS
         * boppin app 220 pt.
         */
        val wordmarkAtRest = 220.dp
        /** The wordmark's width in ems of its letters, as it is drawn. */
        val wordmarkEms = 3.03
        /** The wordmark's height in ems of its letters, as it is drawn. */
        val wordmarkHeightEms = 0.988
        /**
         * Below the top of the safe area: the wordmark's middle at rest. Differs on purpose: boppin.de's song title,
         * record and wordmark scale with the window; the boppin apps' sizes are fixed. boppin.de's is the hero's top
         * margin, a share of the window's height. Elsewhere: boppin.de `max(24px,calc(var(--h)*.19))`, the iOS boppin
         * app 142 pt.
         */
        val wordmarkAtRestPlace = 142.dp
        /** The wordmark's width in the top row. */
        val wordmarkInTopRow = 110.dp
        /** Inside the Suggestions panel. */
        val suggestionsPadding = 6.dp
        /** The Suggestions panel's corners. */
        val suggestionsRadius = 16.dp
        /** The Suggestions panel's edge. */
        val suggestionsEdge = 1.dp
        /** A Suggestion's row at its lowest. */
        val suggestionRow = 56.dp
        /** Above and below a Suggestion's row's content. */
        val suggestionRowPaddingVertical = 6.dp
        /** Beside a Suggestion's row's content. */
        val suggestionRowPaddingHorizontal = 8.dp
        /** A Suggestion's row's corners. */
        val suggestionRowRadius = 10.dp
        /** Between a Suggestion's cover and its words. */
        val suggestionRowGap = 12.dp
        /** A Suggestion's cover. */
        val suggestionCover = 44.dp
        /** A Suggestion's cover's corners. */
        val suggestionCoverRadius = 4.dp
        /** A Suggestion's title, semibold. */
        val suggestionTitle = 16.sp
        /** A Suggestion's title's letter spacing, a share of its size. */
        val suggestionTitleTracking = -0.01f
        /** A Suggestion's title's line height, a share of its size. The iOS boppin app keeps its font's own. */
        val suggestionTitleLineHeight = 1.3f
        /** A Suggestion's artist. */
        val suggestionArtist = 14.sp
        /** A Suggestion's album, italic. */
        val suggestionAlbum = 13.sp
        /**
         * A Suggestion's artist's and album's line height, a share of their size. The iOS boppin app keeps its font's
         * own.
         */
        val suggestionArtistLineHeight = 1.35f
        /** Above and below the Suggestions' note. */
        val suggestionsNotePaddingVertical = 16.dp
        /** Beside the Suggestions' note. */
        val suggestionsNotePaddingHorizontal = 10.dp
        /** The Suggestions' note. */
        val suggestionsNote = 15.sp
        /** The Suggestions' note's line height, a share of its size. The iOS boppin app keeps its font's own. */
        val suggestionsNoteLineHeight = 1.4f
        /** The Suggestions' spinner. */
        val spinner = 14.dp
        /** The Suggestions' spinner's stroke. */
        val spinnerStroke = 2.dp
        /** Above and below a refusal's note's words. */
        val notePaddingVertical = 12.dp
        /** Beside a refusal's note's words. */
        val notePaddingHorizontal = 16.dp
        /** A refusal's note's corners. */
        val noteRadius = 12.dp
        /** A refusal's note's edge. */
        val noteEdge = 1.dp
        /** A refusal's note's words. */
        val noteText = 15.sp
        /** Try again's height, wherever it shows. */
        val tryAgain = 48.dp
        /** Between a note's words and Try again. */
        val tryAgainGap = 12.dp
        /** Try again's words. */
        val tryAgainText = 15.sp
        /** Try again's edge. */
        val tryAgainEdge = 1.dp
        /** Beside Try again's words. */
        val tryAgainPaddingHorizontal = 20.dp
        /** A button's corners: Try again, the Share card's buttons. */
        val buttonRadius = 12.dp
        /** The Bop page's column at its widest. */
        val bopPage = 468.dp
        /** Above the Bop page's sleeve. */
        val bopPagePaddingTop = 28.dp
        /** The Bop page's sides. */
        val bopPagePaddingHorizontal = 20.dp
        /** Below the Bop page's footer. */
        val bopPagePaddingBottom = 8.dp
        /** Between the Bop page's sleeve and its words. */
        val bopPageGap = 28.dp
        /** The window's width from which the Bop page has two columns. The iOS boppin app has one column. */
        val twoColumnsFrom = 880.dp
        /** The Bop page in two columns at its widest. */
        val twoColumns = 1040.dp
        /** Each of the two columns at its widest, the sleeve's side at most. */
        val twoColumnsColumn = 400.dp
        /** Between the two columns. */
        val twoColumnsGap = 150.dp
        /** Above the two columns. */
        val twoColumnsPaddingTop = 48.dp
        /** Beside the two columns. */
        val twoColumnsPaddingHorizontal = 32.dp
        /** Below the two columns. */
        val twoColumnsPaddingBottom = 16.dp
        /** The sleeve's side, a share of the column inside its padding. */
        val sleeveShare = 0.76f
        /** The sleeve's side at its widest in one column. */
        val sleeveMost = 300.dp
        /** How far the sleeve sits left of the middle in one column, a share of its side. */
        val sleeveLeftOfMiddle = 0.1f
        /** The sleeve's corners, the empty sleeve's too. */
        val sleeveRadius = 4.dp
        /** The record in the sleeve: its edge inside the sleeve's, a share of the sleeve's side. */
        val recordInSleeveInset = 0.03f
        /** The record in the sleeve: its diameter, a share of the sleeve's side. */
        val recordInSleeve = 0.94f
        /** How far the record rests out of the sleeve, a share of its diameter. */
        val recordOut = 0.26f
        /** How far the record comes out after a tap on the cover, a share of its diameter. */
        val recordOutTapped = 0.42f
        /** How far into the sleeve the record goes as it lands, a share of its diameter. */
        val landingBounceDepth = 0.06f
        /**
         * The song's title, bold. Differs on purpose: boppin.de's song title, record and wordmark scale with the
         * window; the boppin apps' sizes are fixed. Elsewhere: boppin.de `clamp(30px,8.4vw,40px)`, the iOS boppin app
         * 34 pt.
         */
        val title = 34.sp
        /** The song's title in two columns. The iOS boppin app has one column. */
        val titleWide = 42.sp
        /** The title's line height, a share of its size. */
        val titleLineHeight = 1.08f
        /** The title's letter spacing, a share of its size. */
        val titleTracking = -0.035f
        /** The artist. */
        val artist = 19.sp
        /** Between the title and the artist. */
        val artistGap = 8.dp
        /** The album. */
        val album = 15.sp
        /** Between the artist and the album. */
        val albumGap = 4.dp
        /** Between the album and the line above the music apps. */
        val metaRulePadding = 20.dp
        /** The line above the music apps. */
        val metaRule = 1.dp
        /** Copy and Share. */
        val roundButton = 48.dp
        /** Copy's and Share's ring. */
        val roundButtonEdge = 1.dp
        /** Copy's and Share's glyph. */
        val roundButtonIcon = 22.dp
        /** Between Copy and Share. */
        val roundButtonGap = 8.dp
        /** Between the artist and album and Copy and Share. */
        val roundButtonsLeading = 14.dp
        /** A music app's row at its lowest. */
        val musicAppRow = 56.dp
        /** Before a music app's mark. */
        val musicAppPaddingLeading = 14.dp
        /** After a music app's end mark. */
        val musicAppPaddingTrailing = 16.dp
        /** A music app's row's corners, and More apps'. */
        val musicAppRadius = 12.dp
        /** Between a music app's mark and its name. */
        val musicAppGap = 14.dp
        /** A music app's name, semibold. */
        val musicAppText = 17.sp
        /** A music app's mark. */
        val musicAppMark = 24.dp
        /** A music app's end mark: the arrow, or the magnifier for a search link. */
        val endMark = 18.dp
        /** A music app's end mark at the start of its fade in, a share of its size. */
        val endMarkFadeScale = 0.6f
        /** Between the music apps' rows. */
        val musicAppsGap = 8.dp
        /** Between the line and the first music app. */
        val musicAppsTop = 20.dp
        /** More apps' row at its lowest. */
        val moreApps = 52.dp
        /** More apps' dashed edge: each dash. */
        val moreAppsDash = 4.dp
        /** More apps' dashed edge: each gap. */
        val moreAppsDashGap = 3.dp
        /** More apps' words, medium. */
        val moreAppsText = 16.sp
        /** Between More apps' marks and its words. */
        val moreAppsGap = 12.dp
        /**
         * Before the first mark in More apps' stack, inside the row's own padding: none, so it lines up with the music
         * apps' marks.
         */
        val moreAppsStackInset = 0.dp
        /** Each mark in More apps' stack. */
        val moreAppsMark = 22.dp
        /** How far each mark in the stack overlaps the one before, their rings left out. */
        val moreAppsMarkOverlap = 6.dp
        /** The ring of the page's colour around each mark in the stack. It takes no room. */
        val moreAppsMarkRing = 2.dp
        /** How many more apps. */
        val moreAppsCount = 14.sp
        /** More apps' chevron. */
        val moreAppsChevron = 18.dp
        /** The footer. */
        val footerText = 13.sp
        /**
         * A footer link's height. Differs on purpose: Android's accessibility checks in its Screens run ask for 48 dp
         * to touch. Elsewhere: boppin.de 44 px, the iOS boppin app 44 pt.
         */
        val footerLink = 48.dp
        /** Beside a footer link. */
        val footerLinkPadding = 8.dp
        /** Below the footer, above the safe area's bottom. */
        val footerBottom = 14.dp
        /** Copied, semibold. */
        val copiedText = 14.sp
        /** Beside Copied's word. */
        val copiedPaddingHorizontal = 14.dp
        /** Above and below Copied's word. */
        val copiedPaddingVertical = 7.dp
        /** Copied over the sleeve: from the sleeve's bottom. */
        val copiedAboveSleeve = 14.dp
        /** Copied over Copy: from Copy's top. */
        val copiedAboveCopy = 8.dp
        /** How far Copied rises as it shows. */
        val copiedRise = 6.dp
        /**
         * A step's mark on the How to share slide, the turning record or a share screen's button in its ring: in the
         * Android boppin app alone, as the iOS boppin app's slides show no steps.
         */
        val slideStepMark = 44.dp
        /** The Share card's corners. */
        val shareCardCorner = 38.dp
        /** The Share card at its widest. */
        val shareCardMost = 520.dp
        /** Around the Share card, inside the safe area. */
        val shareCardMargin = 10.dp
        /** Above the waiting Share card's record. */
        val shareCardPaddingTop = 20.dp
        /** Before the waiting Share card's record. */
        val shareCardPaddingLeading = 22.dp
        /** Below the waiting Share card's record. */
        val shareCardPaddingBottom = 20.dp
        /** After the waiting Share card's Close. */
        val shareCardPaddingTrailing = 16.dp
        /** The waiting Share card's record. */
        val shareCardRecord = 56.dp
        /** The waiting Share card's Close. */
        val shareCardClose = 48.dp
        /** The waiting Share card's Close's cross. */
        val shareCardCloseGlyph = 14.dp
        /** Above the refused Share card's words. */
        val shareCardRefusedPaddingTop = 26.dp
        /** Beside and below the refused Share card's words. */
        val shareCardRefusedPadding = 22.dp
        /** Between the refused Share card's words and its buttons. */
        val shareCardRefusedGap = 20.dp
        /** The refused Share card's words. */
        val shareCardText = 17.sp
        /** Between the refused Share card's buttons. */
        val shareCardButtonsGap = 10.dp
        /** The refused Share card's buttons' words, medium. */
        val shareCardButtonText = 15.sp
        /** The Share card's shadow's blur. */
        val shareCardShadow = 20.dp
        /** How far down the Share card's shadow falls. */
        val shareCardShadowDrop = 10.dp
    }

    /** Times in milliseconds. */
    object Times {
        /** The record sliding in when the first screen opens. */
        val launch = 1000
        /** Before the record slides in. */
        val launchDelay = 100
        /** The record rising to the wait, and going back after a refusal. */
        val rise = 650
        /**
         * With Reduce Motion: out where it is and in where it goes, each, in place of a move. Differs on purpose: With
         * Reduce Motion boppin.de puts at once what would move where it goes; the boppin apps fade in place of a move.
         * Elsewhere: boppin.de 0 ms, the iOS boppin app 150 ms.
         */
        val reduceMotionFade = 150
        /** The wordmark moving between its rest and the top row. */
        val wordmarkMove = 450
        /** A refusal's note fading in, with Reduce Motion too: a fade moves nothing. */
        val noteFadeIn = 220
        /** Before a refusal's note fades in after a Claimed link's screen. */
        val noteAfterClaimedLink = 250
        /** The Bop page's record sliding half out of the sleeve. */
        val slideOut = 900
        /** Before the Bop page's record slides out. */
        val slideOutDelay = 150
        /** The record coming further out after a tap on the cover, and going back. */
        val tap = 500
        /**
         * The record landing in the Bop page's sleeve, from where it waited to half out. Differs on purpose:
         * boppin.de's landing is a view transition between two pages (#305). Elsewhere: boppin.de 600 ms, the iOS
         * boppin app 700 ms.
         */
        val landing = 700
        /**
         * When the record's bounce as it lands starts. Differs on purpose: boppin.de's landing is a view transition
         * between two pages (#305). Elsewhere: boppin.de 330 ms, the iOS boppin app 385 ms.
         */
        val landingBounceFrom = 385
        /** The record's bounce as it lands: a little further into the sleeve and back out. */
        val landingBounce = 650
        /** A real link's mark fading in where its search link's was. */
        val realLinkFade = 300
        /** After the last letter typed, before the Suggestions are asked for. */
        val suggestionsPause = 300
        /**
         * How long the Second share sheet waits for the bop's cover, from the hand-over: it then opens without one. In
         * the boppin apps alone.
         */
        val secondShareSheetCover = 600
        /** How long Copied shows. */
        val copied = 1600
        /** Copied rising as it shows. */
        val copiedIn = 200
        /** More apps' chevron turning. */
        val moreAppsChevron = 200
    }

    /** The curves the moves follow. */
    object Curves {
        /**
         * How boppin's moves run, the record's and the wordmark's among them: off at once, then settling into place.
         */
        val move = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)
    }

    /** The numbers the rule cases pin: times in milliseconds, turns a minute. */
    object Rules {
        /** Into a wait, when a screen reader is told it is taking a while (`libs/paste/cases/the-wait.json`). */
        val takingAWhile = 2000
        /**
         * Into a wait, when it gives up as a music app not answering, which can be tried again
         * (`libs/paste/cases/the-wait.json`). The request's own limit is longer.
         */
        val giveUp = 10000
        /**
         * A Saved music app's real link found later than this after the Bop page started loading is not Auto-opened
         * (`libs/bop/cases/auto-open.json`): later, a phone may no longer open a music app without a tap (Android
         * Chrome: 15 s).
         */
        val autoOpenWithin = 10000
        /**
         * How long a Bop page takes Live links, since its bop was asked for (`libs/bop/cases/live-links.json`), and the
         * Worker's look lock: a paste's request lives up to 30 s after its answer, and the lock outlasts it a little.
         */
        val liveLinksFor = 35000
        /** The record's turns a minute at rest and on the Bop page (`libs/paste/cases/the-wait.json`). */
        val turnsAtRest = 2.0
        /** The record's turns a minute after a tap: a tap means play. */
        val turnsTapped = 16.0
        /** The record's turns a minute while a wait runs. */
        val turnsWaiting = 25.0
        /** The record's turns a minute under a mouse pointer, on boppin.de alone. */
        val turnsHovered = 5.0
        /** How many times the sleeve's cover is tried (`libs/bop/cases/covers.json`). */
        val sleeveCoverTries = 2
        /** Between two tries of the sleeve's cover. */
        val sleeveCoverApart = 2000
        /** How many times a Suggestion's cover is tried. */
        val suggestionCoverTries = 1
        /**
         * The longest text boppin takes, in UTF-16 code units counted before any trimming
         * (`libs/paste/cases/longest-paste.json`).
         */
        val longestPaste = 2048
        /**
         * How many letters a Song search needs, in Unicode code points counted after trimming
         * (`libs/paste/cases/song-search-letters.json`).
         */
        val songSearchLetters = 3
    }

    /** The turning record: fractions of its radius unless a value says otherwise. */
    object Record {
        /**
         * A ring of the record: plain inside [fadeIn], whole from [from] to [to], gone after [fadeOut]. boppin.de draws
         * the fades; a boppin app draws [from] to [to].
         */
        data class Ring(val fadeIn: Float, val from: Float, val to: Float, val fadeOut: Float)

        /** A stop of the sheen: [at] a fraction of its turn. */
        data class SheenStop(val at: Float, val color: Color)

        /** Where the grooves show; the vinyl between them is plain. */
        val grooveBands =
            listOf(
                Ring(0.42f, 0.424f, 0.61f, 0.613f),
                Ring(0.624f, 0.627f, 0.79f, 0.793f),
                Ring(0.801f, 0.804f, 0.955f, 0.96f),
            )

        /** The ring the sheen shows in. */
        val sheenRing = Ring(0.37f, 0.38f, 0.955f, 0.96f)

        /** The sheen's stops around its turn, clear before the first and after the last. */
        val sheenStops =
            listOf(
                SheenStop(0.02f, Color(0x00000000)),
                SheenStop(0.08f, Color(0xFFAAAAAA)),
                SheenStop(0.15f, Color(0x00000000)),
                SheenStop(0.49f, Color(0x00000000)),
                SheenStop(0.58f, Color(0xFF969696)),
                SheenStop(0.66f, Color(0x00000000)),
            )

        /** From one groove to the next. */
        val grooveEvery = 3.dp
        /** A groove's line. */
        val grooveWidth = 1.dp
        /**
         * Where the sheen's turn starts, clockwise from the top. It is blended by colour dodge, and still while the
         * record turns.
         */
        val sheenStart = -35f
        /** The label's diameter, a share of the record's. */
        val label = 0.36f
        /** The label is drawn in a square this many units wide, as boppin.de's SVG is. */
        val labelUnits = 200.0
        /** The label's ring's radius, in label units. */
        val labelRing = 84.0
        /** The label's ring's stroke, in label units. */
        val labelRingStroke = 1.0
        /** The label's ring's opacity. */
        val labelRingOpacity = 0.25
        /** The label's line, from this far above the middle, in label units. */
        val labelLineFrom = 70.0
        /** The label's line, to this far above the middle, in label units. Round caps. */
        val labelLineTo = 36.0
        /** The label's line's stroke, in label units. */
        val labelLineStroke = 2.0
        /** The spindle's diameter, a share of the record's. */
        val spindle = 0.028f
        /** The rim's line, in dark alone. */
        val rim = 1.dp
        /** The dust's seed: the same dust every time. */
        val dustSeed = 7
        /** Where the dust starts, a share of the radius. */
        val dustInner = 0.4
        /** Where the dust ends, a share of the radius. */
        val dustOuter = 0.95
        /** One speck for each this many square units of the ring. */
        val dustArea = 4400.0
        /** A speck's opacity at least. */
        val speckOpacity = 0.1
        /** Up to this much more. */
        val speckOpacityRange = 0.22
        /** A speck's radius at least. */
        val speckRadius = 0.3
        /** Up to this much more, by a random number to speckRadiusPower. */
        val speckRadiusRange = 0.7
        /** The power of that random number: the higher, the fewer specks are large. */
        val speckRadiusPower = 5.0
        /** The scratch's opacity. */
        val scratchOpacity = 0.12
        /** The scratch's line. */
        val scratchWidth = 0.5.dp
        /** The scratch's radius: this far across the dust's ring at least. */
        val scratchPlace = 0.25
        /** Up to this much further. */
        val scratchPlaceRange = 0.6
        /** The scratch's length in radians at least. */
        val scratchLength = 0.05
        /** Up to this much longer. */
        val scratchLengthRange = 0.05
        /** How fast the record's speed eases towards a faster one: the time constant. */
        val speedUp = 600
        /** How fast the record's speed eases towards a slower one: the time constant. */
        val speedDown = 1200
        /** The longest frame the speed eases over, so a frame after a pause moves no more than a normal one. */
        val speedStepMost = 50
    }

    /** The record drawn where a sleeve has no cover: diameters as shares of the sleeve's side. */
    object EmptySleeve {
        /** The drawn record's diameter. */
        val record = 0.84f
        /** The drawn label's diameter. */
        val label = 0.6f
        /** The drawn spindle's diameter. */
        val spindle = 0.052f
    }

    /**
     * The paper grain behind every screen: R.drawable.paper_grain, a tile the script draws in light and dark, repeated
     * at its size in dp.
     */
    object Grain {
        val drawable = R.drawable.paper_grain
        /** The tile's side. */
        val tile = 220.dp
        /** The noise's base frequency. */
        val baseFrequency = 0.9
        /** The noise's octaves. */
        val octaves = 3
        /** The grain's strength in light. */
        val lightStrength = 0.2
        /** The grain's strength in dark. */
        val darkStrength = 0.16
        /**
         * The grain's offset is the strength over this: taken off each pixel's opacity, it leaves the fainter ones
         * clear.
         */
        val offsetDivisor = 3.0
    }
}

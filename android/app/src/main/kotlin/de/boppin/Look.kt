// Written by libs/look/scripts/write.ts from libs/look/src/look.ts: change the look there and run
// `mise run //libs/look:write`, never here. `mise run check` fails while this file is stale.

package de.boppin

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object Look {
    class Colours private constructor(
        val bg: Color,
        val fg: Color,
        val muted: Color,
        val line: Color,
        val lineStrong: Color,
        val fill: Color,
        val fillStrong: Color,
        val sleeve: Color,
        val vinyl: Color,
        val groove: Color,
        val rim: Color,
        val label: Color,
        val labelInk: Color,
        val dust: Color,
        val scrim: Color,
        val shadow: Color,
        val fillSolid: Color,
        val grain: Color,
        private val isDark: Boolean,
    ) {
        val pasteBoxEdge: Color get() = line
        val pasteBoxFocusedEdge: Color get() = fg
        val pasteBoxFill: Color get() = fillSolid
        val clearGlyph: Color get() = muted
        val suggestionsEdge: Color get() = lineStrong
        val highlightedRow: Color get() = fillStrong
        val pressedRow: Color get() = fillStrong
        val coverSleeve: Color get() = sleeve
        val refusalNoteEdge: Color get() = fg
        val tryAgainEdge: Color get() = lineStrong
        val metaRule: Color get() = line
        val roundButtonEdge: Color get() = lineStrong
        val musicAppEdge: Color get() = lineStrong
        val unknownMark: Color get() = fillStrong
        val shareCardGround: Color get() = if (isDark) sleeve else bg
        val shareCardClose: Color get() = fillStrong
        val shareCardCloseEdge: Color get() = lineStrong
        val emptySleeveGround: Color get() = sleeve
        val emptySleeveRecord: Color get() = vinyl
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

            val current: Colours
                @Composable get() = if (isSystemInDarkTheme()) dark else light
        }
    }

    object Measures {
        val column = 600.dp
        val columnPadding = 20.dp
        val pasteBoxHeight = 64.dp
        val pasteBoxField = 52.dp
        val pasteBoxPadding = 6.dp
        val pasteBoxRadius = 16.dp
        val pasteBoxEdge = 1.dp
        val pasteBoxText = 17.sp
        val clearButton = 48.dp
        val clearGlyph = 18.dp
        val clearGlyphInset = 4.5.dp
        val clearGlyphStroke = 1.8.dp
        val pasteBoxTextInset = 14.dp
        val restGap = 12.dp
        val keyboardGap = 8.dp
        val suggestionsGap = 8.dp
        val topRow = 56.dp
        val settingsButton = 48.dp
        val recordAtRestMost = 480.dp
        val recordAtRestLeast = 240.dp
        val recordAtRestClearAbove = 300.dp
        val recordUnderBox = 24.dp
        val recordAtRestShown = 0.7f
        val wordmarkAtRest = 220.dp
        val wordmarkEms = 3.03
        val wordmarkHeightEms = 0.988
        val wordmarkAtRestPlace = 142.dp
        val wordmarkInTopRow = 110.dp
        val suggestionsPadding = 6.dp
        val suggestionsRadius = 16.dp
        val suggestionsEdge = 1.dp
        val suggestionRow = 56.dp
        val suggestionRowPaddingVertical = 6.dp
        val suggestionRowPaddingHorizontal = 8.dp
        val suggestionRowRadius = 10.dp
        val suggestionRowGap = 12.dp
        val suggestionCover = 44.dp
        val suggestionCoverRadius = 4.dp
        val suggestionTitle = 16.sp
        val suggestionTitleTracking = -0.01f
        val suggestionTitleLineHeight = 1.3f
        val suggestionArtist = 14.sp
        val suggestionAlbum = 13.sp
        val suggestionArtistLineHeight = 1.35f
        val suggestionsNotePaddingVertical = 16.dp
        val suggestionsNotePaddingHorizontal = 10.dp
        val suggestionsNote = 15.sp
        val suggestionsNoteLineHeight = 1.4f
        val spinner = 14.dp
        val spinnerStroke = 2.dp
        val notePaddingVertical = 12.dp
        val notePaddingHorizontal = 16.dp
        val noteRadius = 12.dp
        val noteEdge = 1.dp
        val noteText = 15.sp
        val tryAgain = 48.dp
        val tryAgainGap = 12.dp
        val tryAgainText = 15.sp
        val tryAgainEdge = 1.dp
        val tryAgainPaddingHorizontal = 20.dp
        val buttonRadius = 12.dp
        val bopPage = 468.dp
        val bopPagePaddingTop = 28.dp
        val bopPagePaddingHorizontal = 20.dp
        val bopPagePaddingBottom = 8.dp
        val bopPageGap = 28.dp
        val twoColumnsFrom = 880.dp
        val twoColumns = 1040.dp
        val twoColumnsColumn = 400.dp
        val twoColumnsGap = 150.dp
        val twoColumnsPaddingTop = 48.dp
        val twoColumnsPaddingHorizontal = 32.dp
        val twoColumnsPaddingBottom = 16.dp
        val sleeveShare = 0.76f
        val sleeveMost = 300.dp
        val sleeveLeftOfMiddle = 0.1f
        val sleeveRadius = 4.dp
        val recordInSleeveInset = 0.03f
        val recordInSleeve = 0.94f
        val recordOut = 0.26f
        val recordOutTapped = 0.42f
        val landingBounceDepth = 0.06f
        val title = 34.sp
        val titleWide = 42.sp
        val titleLineHeight = 1.08f
        val titleTracking = -0.035f
        val artist = 19.sp
        val artistGap = 8.dp
        val album = 15.sp
        val albumGap = 4.dp
        val metaRulePadding = 20.dp
        val metaRule = 1.dp
        val roundButton = 48.dp
        val roundButtonEdge = 1.dp
        val roundButtonIcon = 22.dp
        val roundButtonGap = 8.dp
        val roundButtonsLeading = 14.dp
        val musicAppRow = 56.dp
        val musicAppPaddingLeading = 14.dp
        val musicAppPaddingTrailing = 16.dp
        val musicAppRadius = 12.dp
        val musicAppGap = 14.dp
        val musicAppText = 17.sp
        val musicAppMark = 24.dp
        val endMark = 18.dp
        val endMarkFadeScale = 0.6f
        val musicAppsGap = 8.dp
        val musicAppsTop = 20.dp
        val moreApps = 52.dp
        val moreAppsDash = 4.dp
        val moreAppsDashGap = 3.dp
        val moreAppsText = 16.sp
        val moreAppsGap = 12.dp
        val moreAppsStackInset = 0.dp
        val moreAppsMark = 22.dp
        val moreAppsMarkOverlap = 6.dp
        val moreAppsMarkRing = 2.dp
        val moreAppsCount = 14.sp
        val moreAppsChevron = 18.dp
        val footerText = 13.sp
        val footerLink = 48.dp
        val footerLinkPadding = 8.dp
        val footerBottom = 14.dp
        val copiedText = 14.sp
        val copiedPaddingHorizontal = 14.dp
        val copiedPaddingVertical = 7.dp
        val copiedBelowSleeve = 10.dp
        val copiedAboveCopy = 8.dp
        val copiedRise = 6.dp
        val slideStepMark = 44.dp
        val shareCardCorner = 38.dp
        val shareCardMost = 520.dp
        val shareCardMargin = 10.dp
        val shareCardPaddingTop = 20.dp
        val shareCardPaddingLeading = 22.dp
        val shareCardPaddingBottom = 20.dp
        val shareCardPaddingTrailing = 16.dp
        val shareCardRecord = 56.dp
        val shareCardClose = 48.dp
        val shareCardCloseGlyph = 14.dp
        val shareCardRefusedPaddingTop = 26.dp
        val shareCardRefusedPadding = 22.dp
        val shareCardRefusedGap = 20.dp
        val shareCardText = 17.sp
        val shareCardButtonsGap = 10.dp
        val shareCardButtonText = 15.sp
        val shareCardShadow = 20.dp
        val shareCardShadowDrop = 10.dp
    }

    /** In milliseconds. */
    object Times {
        val launch = 1000
        val launchDelay = 100
        val rise = 650
        val reduceMotionFade = 150
        val wordmarkMove = 450
        val noteFadeIn = 220
        val noteAfterClaimedLink = 250
        val slideOut = 900
        val slideOutDelay = 150
        val tap = 500
        val qrMorph = 620
        val landing = 700
        val landingBounceFrom = 385
        val landingBounce = 650
        val realLinkFade = 300
        val suggestionsPause = 300
        val secondShareSheetCover = 600
        val copied = 1600
        val copiedIn = 200
        val moreAppsChevron = 200
    }

    object Curves {
        val move = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)
    }

    /** Times in milliseconds, speeds in turns a minute. */
    object Rules {
        val takingAWhile = 2000
        val giveUp = 10000
        val autoOpenWithin = 10000
        val liveLinksFor = 35000
        val turnsAtRest = 2.0
        val turnsTapped = 16.0
        val turnsWaiting = 25.0
        val turnsHovered = 5.0
        val sleeveCoverTries = 2
        val sleeveCoverApart = 2000
        val suggestionCoverTries = 1
        val longestPaste = 2048
        val songSearchLetters = 3
    }

    /** Rings in shares of the radius, times in ms, sheenStart in degrees, scratchLength in radians. */
    object Record {
        data class Ring(val fadeIn: Float, val from: Float, val to: Float, val fadeOut: Float)

        data class SheenStop(val at: Float, val color: Color)

        val grooveBands =
            listOf(
                Ring(0.42f, 0.424f, 0.61f, 0.613f),
                Ring(0.624f, 0.627f, 0.79f, 0.793f),
                Ring(0.801f, 0.804f, 0.955f, 0.96f),
            )

        val sheenRing = Ring(0.37f, 0.38f, 0.955f, 0.96f)

        val sheenStops =
            listOf(
                SheenStop(0.02f, Color(0x00000000)),
                SheenStop(0.08f, Color(0xFFAAAAAA)),
                SheenStop(0.15f, Color(0x00000000)),
                SheenStop(0.49f, Color(0x00000000)),
                SheenStop(0.58f, Color(0xFF969696)),
                SheenStop(0.66f, Color(0x00000000)),
            )

        val grooveEvery = 3.dp
        val grooveWidth = 1.dp
        val sheenStart = -35f
        val label = 0.36f
        val labelUnits = 200.0
        val labelRing = 84.0
        val labelRingStroke = 1.0
        val labelRingOpacity = 0.25
        val labelLineFrom = 70.0
        val labelLineTo = 36.0
        val labelLineStroke = 2.0
        val spindle = 0.028f
        val rim = 1.dp
        val dustSeed = 7
        val dustInner = 0.4
        val dustOuter = 0.95
        val dustArea = 4400.0
        val speckOpacity = 0.1
        val speckOpacityRange = 0.22
        val speckRadius = 0.3
        val speckRadiusRange = 0.7
        val speckRadiusPower = 5.0
        val scratchOpacity = 0.12
        val scratchWidth = 0.5.dp
        val scratchPlace = 0.25
        val scratchPlaceRange = 0.6
        val scratchLength = 0.05
        val scratchLengthRange = 0.05
        val speedUp = 600
        val speedDown = 1200
        val speedStepMost = 50
    }

    /** Diameters in shares of the sleeve's side. */
    object EmptySleeve {
        val record = 0.84f
        val label = 0.6f
        val spindle = 0.052f
    }

    object Grain {
        val drawable = R.drawable.paper_grain
        val tile = 220.dp
        val baseFrequency = 0.9
        val octaves = 3
        val lightStrength = 0.2
        val darkStrength = 0.16
        val offsetDivisor = 3.0
    }
}

// Written by libs/look/scripts/write.ts from libs/look/src/look.ts: change the look there and run
// `mise run //libs/look:write`, never here. `mise run check` fails while this file is stale.

// swift-format-ignore-file

import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// boppin's look, the same as boppin.de's and the Android boppin app's. The colours are in Look.Colours, where UIKit
/// is.
public enum Look {
    /// Sizes in points, text sizes in points at the default text size, shares as fractions.
    public enum Measures {
        /// The first screen's column at its widest.
        public static let column: CGFloat = 600
        /// The first screen's column's sides.
        public static let columnPadding: CGFloat = 20
        /// The Paste box at the default text size, its edge drawn inside it: the field and its padding.
        public static let pasteBoxHeight: CGFloat = 64
        /// The Paste box's text field.
        public static let pasteBoxField: CGFloat = 52
        /// Around the Paste box's text field.
        public static let pasteBoxPadding: CGFloat = 6
        /// The Paste box's corners.
        public static let pasteBoxRadius: CGFloat = 16
        /// The Paste box's edge.
        public static let pasteBoxEdge: CGFloat = 1
        /// The Paste box's text.
        public static let pasteBoxText: CGFloat = 17
        /// The clear button's touch area, around its cross. Differs on purpose: Apple asks for 44 pt to touch.
        /// Android's accessibility checks in its Screens run ask for 48 dp to touch. Elsewhere: boppin.de 40 px, the
        /// Android boppin app 48 dp.
        public static let clearButton: CGFloat = 44
        /// The square the clear button's cross is drawn in.
        public static let clearGlyph: CGFloat = 18
        /// From that square's edges to the ends of the cross's strokes.
        public static let clearGlyphInset: CGFloat = 4.5
        /// The cross's strokes, their ends round.
        public static let clearGlyphStroke: CGFloat = 1.8
        /// From the Paste box's leading edge to its text.
        public static let pasteBoxTextInset: CGFloat = 14
        /// From the bottom of the safe area to the Paste box at rest.
        public static let restGap: CGFloat = 12
        /// From the keyboard to the Paste box it carries.
        public static let keyboardGap: CGFloat = 8
        /// Between the Paste box and the Suggestions or a note.
        public static let suggestionsGap: CGFloat = 8
        /// The top row with the Settings button, below the top of the safe area. Differs on purpose: A browser's page
        /// has no safe area under its own bar, so boppin.de keeps the row max(16px, the safe area's top) down and
        /// counts 52 px from there. Elsewhere: boppin.de 52 px, the Android boppin app 56 dp.
        public static let topRow: CGFloat = 56
        /// The Settings button. Differs on purpose: Android's accessibility checks in its Screens run ask for 48 dp to
        /// touch. Elsewhere: boppin.de 44 px, the Android boppin app 48 dp.
        public static let settingsButton: CGFloat = 44
        /// The record at rest at its widest.
        public static let recordAtRestMost: CGFloat = 480
        /// The record at rest at its narrowest. Differs on purpose: boppin.de's song title, record and wordmark scale
        /// with the window; the boppin apps' sizes are fixed. Elsewhere: boppin.de 280 px, the Android boppin app 240
        /// dp.
        public static let recordAtRestLeast: CGFloat = 240
        /// How much of the screen above the record at rest stays clear for the wordmark. Differs on purpose:
        /// boppin.de's song title, record and wordmark scale with the window; the boppin apps' sizes are fixed.
        /// boppin.de keeps 36% of the window's height clear, and the record within 130vw. Elsewhere: boppin.de
        /// `var(--h)*.36`, the Android boppin app 300 dp.
        public static let recordAtRestClearAbove: CGFloat = 300
        /// How far the record at rest runs under the Paste box.
        public static let recordUnderBox: CGFloat = 24
        /// The share of the record at rest left of the screen's right edge.
        public static let recordAtRestShown: Double = 0.7
        /// The wordmark's width at rest. Differs on purpose: boppin.de's song title, record and wordmark scale with the
        /// window; the boppin apps' sizes are fixed. Elsewhere: boppin.de `calc(3.03*clamp(64px,19vw,112px))`, the
        /// Android boppin app 220 dp.
        public static let wordmarkAtRest: CGFloat = 220
        /// The wordmark's width in ems of its letters, as it is drawn.
        public static let wordmarkEms: Double = 3.03
        /// The wordmark's height in ems of its letters, as it is drawn.
        public static let wordmarkHeightEms: Double = 0.988
        /// Below the top of the safe area: the wordmark's middle at rest. Differs on purpose: boppin.de's song title,
        /// record and wordmark scale with the window; the boppin apps' sizes are fixed. boppin.de's is the hero's top
        /// margin, a share of the window's height. Elsewhere: boppin.de `max(24px,calc(var(--h)*.19))`, the Android
        /// boppin app 142 dp.
        public static let wordmarkAtRestPlace: CGFloat = 142
        /// The wordmark's width in the top row.
        public static let wordmarkInTopRow: CGFloat = 110
        /// Inside the Suggestions panel.
        public static let suggestionsPadding: CGFloat = 6
        /// The Suggestions panel's corners.
        public static let suggestionsRadius: CGFloat = 16
        /// The Suggestions panel's edge.
        public static let suggestionsEdge: CGFloat = 1
        /// A Suggestion's row at its lowest.
        public static let suggestionRow: CGFloat = 56
        /// Above and below a Suggestion's row's content.
        public static let suggestionRowPaddingVertical: CGFloat = 6
        /// Beside a Suggestion's row's content.
        public static let suggestionRowPaddingHorizontal: CGFloat = 8
        /// A Suggestion's row's corners.
        public static let suggestionRowRadius: CGFloat = 10
        /// Between a Suggestion's cover and its words.
        public static let suggestionRowGap: CGFloat = 12
        /// A Suggestion's cover.
        public static let suggestionCover: CGFloat = 44
        /// A Suggestion's cover's corners.
        public static let suggestionCoverRadius: CGFloat = 4
        /// A Suggestion's title, semibold.
        public static let suggestionTitle: CGFloat = 16
        /// A Suggestion's title's letter spacing, a share of its size.
        public static let suggestionTitleTracking: Double = -0.01
        /// A Suggestion's title's line height, a share of its size. The iOS boppin app keeps its font's own.
        public static let suggestionTitleLineHeight: Double = 1.3
        /// A Suggestion's artist.
        public static let suggestionArtist: CGFloat = 14
        /// A Suggestion's album, italic.
        public static let suggestionAlbum: CGFloat = 13
        /// A Suggestion's artist's and album's line height, a share of their size. The iOS boppin app keeps its font's
        /// own.
        public static let suggestionArtistLineHeight: Double = 1.35
        /// Above and below the Suggestions' note.
        public static let suggestionsNotePaddingVertical: CGFloat = 16
        /// Beside the Suggestions' note.
        public static let suggestionsNotePaddingHorizontal: CGFloat = 10
        /// The Suggestions' note.
        public static let suggestionsNote: CGFloat = 15
        /// The Suggestions' note's line height, a share of its size. The iOS boppin app keeps its font's own.
        public static let suggestionsNoteLineHeight: Double = 1.4
        /// The Suggestions' spinner.
        public static let spinner: CGFloat = 14
        /// The Suggestions' spinner's stroke.
        public static let spinnerStroke: CGFloat = 2
        /// Above and below a refusal's note's words.
        public static let notePaddingVertical: CGFloat = 12
        /// Beside a refusal's note's words.
        public static let notePaddingHorizontal: CGFloat = 16
        /// A refusal's note's corners.
        public static let noteRadius: CGFloat = 12
        /// A refusal's note's edge.
        public static let noteEdge: CGFloat = 1
        /// A refusal's note's words.
        public static let noteText: CGFloat = 15
        /// Try again's height, wherever it shows.
        public static let tryAgain: CGFloat = 48
        /// Between a note's words and Try again.
        public static let tryAgainGap: CGFloat = 12
        /// Try again's words.
        public static let tryAgainText: CGFloat = 15
        /// Try again's edge.
        public static let tryAgainEdge: CGFloat = 1
        /// Beside Try again's words.
        public static let tryAgainPaddingHorizontal: CGFloat = 20
        /// A button's corners: Try again, the Share card's buttons.
        public static let buttonRadius: CGFloat = 12
        /// The Bop page's column at its widest.
        public static let bopPage: CGFloat = 468
        /// Above the Bop page's sleeve.
        public static let bopPagePaddingTop: CGFloat = 28
        /// The Bop page's sides.
        public static let bopPagePaddingHorizontal: CGFloat = 20
        /// Below the Bop page's footer.
        public static let bopPagePaddingBottom: CGFloat = 8
        /// Between the Bop page's sleeve and its words.
        public static let bopPageGap: CGFloat = 28
        /// The window's width from which the Bop page has two columns. The iOS boppin app has one column.
        public static let twoColumnsFrom: CGFloat = 880
        /// The Bop page in two columns at its widest.
        public static let twoColumns: CGFloat = 1040
        /// Each of the two columns at its widest, the sleeve's side at most.
        public static let twoColumnsColumn: CGFloat = 400
        /// Between the two columns.
        public static let twoColumnsGap: CGFloat = 150
        /// Above the two columns.
        public static let twoColumnsPaddingTop: CGFloat = 48
        /// Beside the two columns.
        public static let twoColumnsPaddingHorizontal: CGFloat = 32
        /// Below the two columns.
        public static let twoColumnsPaddingBottom: CGFloat = 16
        /// The sleeve's side, a share of the column inside its padding.
        public static let sleeveShare: Double = 0.76
        /// The sleeve's side at its widest in one column.
        public static let sleeveMost: CGFloat = 300
        /// How far the sleeve sits left of the middle in one column, a share of its side.
        public static let sleeveLeftOfMiddle: Double = 0.1
        /// The sleeve's corners, the empty sleeve's too.
        public static let sleeveRadius: CGFloat = 4
        /// The record in the sleeve: its edge inside the sleeve's, a share of the sleeve's side.
        public static let recordInSleeveInset: Double = 0.03
        /// The record in the sleeve: its diameter, a share of the sleeve's side.
        public static let recordInSleeve: Double = 0.94
        /// How far the record rests out of the sleeve, a share of its diameter.
        public static let recordOut: Double = 0.26
        /// How far the record comes out after a tap on the cover, a share of its diameter.
        public static let recordOutTapped: Double = 0.42
        /// How far into the sleeve the record goes as it lands, a share of its diameter.
        public static let landingBounceDepth: Double = 0.06
        /// The song's title, bold. Differs on purpose: boppin.de's song title, record and wordmark scale with the
        /// window; the boppin apps' sizes are fixed. Elsewhere: boppin.de `clamp(30px,8.4vw,40px)`, the Android boppin
        /// app 34 sp.
        public static let title: CGFloat = 34
        /// The song's title in two columns. The iOS boppin app has one column.
        public static let titleWide: CGFloat = 42
        /// The title's line height, a share of its size.
        public static let titleLineHeight: Double = 1.08
        /// The title's letter spacing, a share of its size.
        public static let titleTracking: Double = -0.035
        /// The artist.
        public static let artist: CGFloat = 19
        /// Between the title and the artist.
        public static let artistGap: CGFloat = 8
        /// The album.
        public static let album: CGFloat = 15
        /// Between the artist and the album.
        public static let albumGap: CGFloat = 4
        /// Between the album and the line above the music apps.
        public static let metaRulePadding: CGFloat = 20
        /// The line above the music apps.
        public static let metaRule: CGFloat = 1
        /// Copy and Share.
        public static let roundButton: CGFloat = 48
        /// Copy's and Share's ring.
        public static let roundButtonEdge: CGFloat = 1
        /// Copy's and Share's glyph.
        public static let roundButtonIcon: CGFloat = 22
        /// Between Copy and Share.
        public static let roundButtonGap: CGFloat = 8
        /// Between the artist and album and Copy and Share.
        public static let roundButtonsLeading: CGFloat = 14
        /// A music app's row at its lowest.
        public static let musicAppRow: CGFloat = 56
        /// Before a music app's mark.
        public static let musicAppPaddingLeading: CGFloat = 14
        /// After a music app's end mark.
        public static let musicAppPaddingTrailing: CGFloat = 16
        /// A music app's row's corners, and More apps'.
        public static let musicAppRadius: CGFloat = 12
        /// Between a music app's mark and its name.
        public static let musicAppGap: CGFloat = 14
        /// A music app's name, semibold.
        public static let musicAppText: CGFloat = 17
        /// A music app's mark.
        public static let musicAppMark: CGFloat = 24
        /// A music app's end mark: the arrow, or the magnifier for a search link.
        public static let endMark: CGFloat = 18
        /// A music app's end mark at the start of its fade in, a share of its size.
        public static let endMarkFadeScale: Double = 0.6
        /// Between the music apps' rows.
        public static let musicAppsGap: CGFloat = 8
        /// Between the line and the first music app.
        public static let musicAppsTop: CGFloat = 20
        /// More apps' row at its lowest.
        public static let moreApps: CGFloat = 52
        /// More apps' dashed edge: each dash.
        public static let moreAppsDash: CGFloat = 4
        /// More apps' dashed edge: each gap.
        public static let moreAppsDashGap: CGFloat = 3
        /// More apps' words, medium.
        public static let moreAppsText: CGFloat = 16
        /// Between More apps' marks and its words.
        public static let moreAppsGap: CGFloat = 12
        /// Before the first mark in More apps' stack, inside the row's own padding: none, so it lines up with the music
        /// apps' marks.
        public static let moreAppsStackInset: CGFloat = 0
        /// Each mark in More apps' stack.
        public static let moreAppsMark: CGFloat = 22
        /// How far each mark in the stack overlaps the one before, their rings left out.
        public static let moreAppsMarkOverlap: CGFloat = 6
        /// The ring of the page's colour around each mark in the stack. It takes no room.
        public static let moreAppsMarkRing: CGFloat = 2
        /// How many more apps.
        public static let moreAppsCount: CGFloat = 14
        /// More apps' chevron.
        public static let moreAppsChevron: CGFloat = 18
        /// The footer.
        public static let footerText: CGFloat = 13
        /// A footer link's height. Differs on purpose: Android's accessibility checks in its Screens run ask for 48 dp
        /// to touch. Elsewhere: boppin.de 44 px, the Android boppin app 48 dp.
        public static let footerLink: CGFloat = 44
        /// Beside a footer link.
        public static let footerLinkPadding: CGFloat = 8
        /// Below the footer, above the safe area's bottom.
        public static let footerBottom: CGFloat = 14
        /// Copied, semibold.
        public static let copiedText: CGFloat = 14
        /// Beside Copied's word.
        public static let copiedPaddingHorizontal: CGFloat = 14
        /// Above and below Copied's word.
        public static let copiedPaddingVertical: CGFloat = 7
        /// Copied over the sleeve: from the sleeve's bottom.
        public static let copiedAboveSleeve: CGFloat = 14
        /// Copied over Copy: from Copy's top.
        public static let copiedAboveCopy: CGFloat = 8
        /// How far Copied rises as it shows.
        public static let copiedRise: CGFloat = 6
        /// A step's mark on the How to share slide, the turning record or a share screen's button in its ring: in the
        /// Android boppin app alone, as the iOS boppin app's slides show no steps.
        public static let slideStepMark: CGFloat = 44
        /// The Share card's corners.
        public static let shareCardCorner: CGFloat = 38
        /// The Share card at its widest.
        public static let shareCardMost: CGFloat = 520
        /// Around the Share card, inside the safe area.
        public static let shareCardMargin: CGFloat = 10
        /// Above the waiting Share card's record.
        public static let shareCardPaddingTop: CGFloat = 20
        /// Before the waiting Share card's record.
        public static let shareCardPaddingLeading: CGFloat = 22
        /// Below the waiting Share card's record.
        public static let shareCardPaddingBottom: CGFloat = 20
        /// After the waiting Share card's Close.
        public static let shareCardPaddingTrailing: CGFloat = 16
        /// The waiting Share card's record.
        public static let shareCardRecord: CGFloat = 56
        /// The waiting Share card's Close.
        public static let shareCardClose: CGFloat = 48
        /// The waiting Share card's Close's cross.
        public static let shareCardCloseGlyph: CGFloat = 14
        /// Above the refused Share card's words.
        public static let shareCardRefusedPaddingTop: CGFloat = 26
        /// Beside and below the refused Share card's words.
        public static let shareCardRefusedPadding: CGFloat = 22
        /// Between the refused Share card's words and its buttons.
        public static let shareCardRefusedGap: CGFloat = 20
        /// The refused Share card's words.
        public static let shareCardText: CGFloat = 17
        /// Between the refused Share card's buttons.
        public static let shareCardButtonsGap: CGFloat = 10
        /// The refused Share card's buttons' words, medium.
        public static let shareCardButtonText: CGFloat = 15
        /// The Share card's shadow's blur.
        public static let shareCardShadow: CGFloat = 20
        /// How far down the Share card's shadow falls.
        public static let shareCardShadowDrop: CGFloat = 10
    }

    /// Times in seconds.
    public enum Times {
        /// The record sliding in when the first screen opens.
        public static let launch: Double = 1
        /// Before the record slides in.
        public static let launchDelay: Double = 0.1
        /// The record rising to the wait, and going back after a refusal.
        public static let rise: Double = 0.65
        /// With Reduce Motion: out where it is and in where it goes, each, in place of a move. Differs on purpose: With
        /// Reduce Motion boppin.de puts at once what would move where it goes; the boppin apps fade in place of a move.
        /// Elsewhere: boppin.de 0 ms, the Android boppin app 150 ms.
        public static let reduceMotionFade: Double = 0.15
        /// The wordmark moving between its rest and the top row.
        public static let wordmarkMove: Double = 0.45
        /// A refusal's note fading in, with Reduce Motion too: a fade moves nothing.
        public static let noteFadeIn: Double = 0.22
        /// Before a refusal's note fades in after a Claimed link's screen.
        public static let noteAfterClaimedLink: Double = 0.25
        /// The Bop page's record sliding half out of the sleeve.
        public static let slideOut: Double = 0.9
        /// Before the Bop page's record slides out.
        public static let slideOutDelay: Double = 0.15
        /// The record coming further out after a tap on the cover, and going back.
        public static let tap: Double = 0.5
        /// The record landing in the Bop page's sleeve, from where it waited to half out. Differs on purpose:
        /// boppin.de's landing is a view transition between two pages (#305). Elsewhere: boppin.de 600 ms, the Android
        /// boppin app 700 ms.
        public static let landing: Double = 0.7
        /// When the record's bounce as it lands starts. Differs on purpose: boppin.de's landing is a view transition
        /// between two pages (#305). Elsewhere: boppin.de 330 ms, the Android boppin app 385 ms.
        public static let landingBounceFrom: Double = 0.385
        /// The record's bounce as it lands: a little further into the sleeve and back out.
        public static let landingBounce: Double = 0.65
        /// A real link's mark fading in where its search link's was.
        public static let realLinkFade: Double = 0.3
        /// After the last letter typed, before the Suggestions are asked for.
        public static let suggestionsPause: Double = 0.3
        /// How long the Second share sheet waits for the bop's cover, from the hand-over: it then opens without one. In
        /// the boppin apps alone.
        public static let secondShareSheetCover: Double = 0.6
        /// How long Copied shows.
        public static let copied: Double = 1.6
        /// Copied rising as it shows.
        public static let copiedIn: Double = 0.2
        /// More apps' chevron turning.
        public static let moreAppsChevron: Double = 0.2
    }

    /// A cubic Bézier from (0, 0) to (1, 1) by two control points: how far a move is at each moment of its time.
    public struct Curve: Equatable, Sendable {
        public let x1: Double
        public let y1: Double
        public let x2: Double
        public let y2: Double

        /// A move along the curve in `duration` seconds.
        public func animation(duration: Double) -> Animation {
            .timingCurve(x1, y1, x2, y2, duration: duration)
        }
    }

    /// The curves the moves follow.
    public enum Curves {
        /// How boppin's moves run, the record's and the wordmark's among them: off at once, then settling into place.
        public static let move = Curve(x1: 0.2, y1: 0.8, x2: 0.2, y2: 1)
    }

    /// The numbers the rule cases pin: times in seconds, turns a minute.
    public enum Rules {
        /// Into a wait, when a screen reader is told it is taking a while (`libs/paste/cases/the-wait.json`).
        public static let takingAWhile: Double = 2
        /// Into a wait, when it gives up as a music app not answering, which can be tried again
        /// (`libs/paste/cases/the-wait.json`). The request's own limit is longer.
        public static let giveUp: Double = 10
        /// A Saved music app's real link found later than this after the Bop page started loading is not Auto-opened
        /// (`libs/bop/cases/auto-open.json`): later, a phone may no longer open a music app without a tap (Android
        /// Chrome: 15 s).
        public static let autoOpenWithin: Double = 10
        /// How long a Bop page takes Live links, since its bop was asked for (`libs/bop/cases/live-links.json`), and
        /// the Worker's look lock: a paste's request lives up to 30 s after its answer, and the lock outlasts it a
        /// little.
        public static let liveLinksFor: Double = 35
        /// The record's turns a minute at rest and on the Bop page (`libs/paste/cases/the-wait.json`).
        public static let turnsAtRest: Double = 2
        /// The record's turns a minute after a tap: a tap means play.
        public static let turnsTapped: Double = 16
        /// The record's turns a minute while a wait runs.
        public static let turnsWaiting: Double = 25
        /// The record's turns a minute under a mouse pointer, on boppin.de alone.
        public static let turnsHovered: Double = 5
        /// How many times the sleeve's cover is tried (`libs/bop/cases/covers.json`).
        public static let sleeveCoverTries: Int = 2
        /// Between two tries of the sleeve's cover.
        public static let sleeveCoverApart: Double = 2
        /// How many times a Suggestion's cover is tried.
        public static let suggestionCoverTries: Int = 1
        /// The longest text boppin takes, in UTF-16 code units counted before any trimming
        /// (`libs/paste/cases/longest-paste.json`).
        public static let longestPaste: Int = 2048
        /// How many letters a Song search needs, in Unicode code points counted after trimming
        /// (`libs/paste/cases/song-search-letters.json`).
        public static let songSearchLetters: Int = 3
    }

    /// The turning record: fractions of its radius unless a value says otherwise.
    public enum Record {
        /// A ring of the record: plain inside `fadeIn`, whole from `from` to `to`, gone after `fadeOut`. boppin.de
        /// draws the fades; a boppin app draws `from` to `to`.
        public struct Ring: Equatable, Sendable {
            public let fadeIn: Double
            public let from: Double
            public let to: Double
            public let fadeOut: Double
        }

        /// A stop of the sheen: `location` a fraction of its turn, a grey from 0 to 1 at an opacity.
        public struct SheenStop: Equatable, Sendable {
            public let location: Double
            public let white: Double
            public let opacity: Double
        }

        /// Where the grooves show; the vinyl between them is plain.
        public static let grooveBands: [Ring] = [Ring(fadeIn: 0.42, from: 0.424, to: 0.61, fadeOut: 0.613), Ring(fadeIn: 0.624, from: 0.627, to: 0.79, fadeOut: 0.793), Ring(fadeIn: 0.801, from: 0.804, to: 0.955, fadeOut: 0.96)]
        /// The ring the sheen shows in.
        public static let sheenRing = Ring(fadeIn: 0.37, from: 0.38, to: 0.955, fadeOut: 0.96)
        /// The sheen's stops around its turn, clear before the first and after the last.
        public static let sheenStops: [SheenStop] = [
            SheenStop(location: 0.02, white: 0 / 255, opacity: 0),
            SheenStop(location: 0.08, white: 170 / 255, opacity: 1),
            SheenStop(location: 0.15, white: 0 / 255, opacity: 0),
            SheenStop(location: 0.49, white: 0 / 255, opacity: 0),
            SheenStop(location: 0.58, white: 150 / 255, opacity: 1),
            SheenStop(location: 0.66, white: 0 / 255, opacity: 0),
        ]
        /// From one groove to the next.
        public static let grooveEvery: CGFloat = 3
        /// A groove's line.
        public static let grooveWidth: CGFloat = 1
        /// Where the sheen's turn starts, clockwise from the top. It is blended by colour dodge, and still while the
        /// record turns.
        public static let sheenStart: Double = -35
        /// The label's diameter, a share of the record's.
        public static let label: Double = 0.36
        /// The label is drawn in a square this many units wide, as boppin.de's SVG is.
        public static let labelUnits: Double = 200
        /// The label's ring's radius, in label units.
        public static let labelRing: Double = 84
        /// The label's ring's stroke, in label units.
        public static let labelRingStroke: Double = 1
        /// The label's ring's opacity.
        public static let labelRingOpacity: Double = 0.25
        /// The label's line, from this far above the middle, in label units.
        public static let labelLineFrom: Double = 70
        /// The label's line, to this far above the middle, in label units. Round caps.
        public static let labelLineTo: Double = 36
        /// The label's line's stroke, in label units.
        public static let labelLineStroke: Double = 2
        /// The spindle's diameter, a share of the record's.
        public static let spindle: Double = 0.028
        /// The rim's line, in dark alone.
        public static let rim: CGFloat = 1
        /// The dust's seed: the same dust every time.
        public static let dustSeed: Int = 7
        /// Where the dust starts, a share of the radius.
        public static let dustInner: Double = 0.4
        /// Where the dust ends, a share of the radius.
        public static let dustOuter: Double = 0.95
        /// One speck for each this many square units of the ring.
        public static let dustArea: Double = 4400
        /// A speck's opacity at least.
        public static let speckOpacity: Double = 0.1
        /// Up to this much more.
        public static let speckOpacityRange: Double = 0.22
        /// A speck's radius at least.
        public static let speckRadius: Double = 0.3
        /// Up to this much more, by a random number to speckRadiusPower.
        public static let speckRadiusRange: Double = 0.7
        /// The power of that random number: the higher, the fewer specks are large.
        public static let speckRadiusPower: Double = 5
        /// The scratch's opacity.
        public static let scratchOpacity: Double = 0.12
        /// The scratch's line.
        public static let scratchWidth: CGFloat = 0.5
        /// The scratch's radius: this far across the dust's ring at least.
        public static let scratchPlace: Double = 0.25
        /// Up to this much further.
        public static let scratchPlaceRange: Double = 0.6
        /// The scratch's length in radians at least.
        public static let scratchLength: Double = 0.05
        /// Up to this much longer.
        public static let scratchLengthRange: Double = 0.05
        /// How fast the record's speed eases towards a faster one: the time constant.
        public static let speedUp: Double = 0.6
        /// How fast the record's speed eases towards a slower one: the time constant.
        public static let speedDown: Double = 1.2
        /// The longest frame the speed eases over, so a frame after a pause moves no more than a normal one.
        public static let speedStepMost: Double = 0.05
    }

    /// The record drawn where a sleeve has no cover: diameters as shares of the sleeve's side.
    public enum EmptySleeve {
        /// The drawn record's diameter.
        public static let record: Double = 0.84
        /// The drawn label's diameter.
        public static let label: Double = 0.6
        /// The drawn spindle's diameter.
        public static let spindle: Double = 0.052
    }

    /// The paper grain behind every screen: the image set PaperGrain, a tile the script draws in light and dark,
    /// repeated at its size in points.
    public enum Grain {
        public static let imageName = "PaperGrain"
        /// The tile's side.
        public static let tile: CGFloat = 220
        /// The noise's base frequency.
        public static let baseFrequency: Double = 0.9
        /// The noise's octaves.
        public static let octaves: Int = 3
        /// The grain's strength in light.
        public static let lightStrength: Double = 0.2
        /// The grain's strength in dark.
        public static let darkStrength: Double = 0.16
        /// The grain's offset is the strength over this: taken off each pixel's opacity, it leaves the fainter ones
        /// clear.
        public static let offsetDivisor: Double = 3
    }
}

#if canImport(UIKit)
extension Look {
    /// The colours, each in light and dark as the system's appearance picks.
    public enum Colours {
        /// The page and each screen, under the paper grain.
        public static var bg: Color { adaptive((255, 255, 255, 1), (0, 0, 0, 1)) }
        /// The ink: text, the wordmark, marks drawn in the ink.
        public static var fg: Color { adaptive((0, 0, 0, 1), (255, 255, 255, 1)) }
        /// Text that steps back: the album, a Suggestion's artist and album, a placeholder, the end marks. #5c5c5c in
        /// light, so it reads at 4.5:1 or more on the highlighted row and on the paper grain's darkest dots (#646464
        /// read 4.44:1 there).
        public static var muted: Color { adaptive((92, 92, 92, 1), (154, 154, 154, 1)) }
        /// Hairlines.
        public static var line: Color { adaptive((0, 0, 0, 0.12), (255, 255, 255, 0.14)) }
        /// Edges that hold something: buttons, rows, panels.
        public static var lineStrong: Color { adaptive((0, 0, 0, 0.28), (255, 255, 255, 0.32)) }
        /// A faint fill over the page.
        public static var fill: Color { adaptive((0, 0, 0, 0.04), (255, 255, 255, 0.06)) }
        /// A stronger fill: a pressed or highlighted row, hover.
        public static var fillStrong: Color { adaptive((0, 0, 0, 0.08), (255, 255, 255, 0.11)) }
        /// Behind a cover, and around the drawn record where there is none.
        public static var sleeve: Color { adaptive((242, 242, 242, 1), (22, 22, 22, 1)) }
        /// The record's black, in light and dark.
        public static var vinyl: Color { adaptive((11, 11, 11, 1), (11, 11, 11, 1)) }
        /// The record's grooves.
        public static var groove: Color { adaptive((255, 255, 255, 0.07), (255, 255, 255, 0.08)) }
        /// The ring around the record's edge, in dark alone.
        public static var rim: Color { adaptive((0, 0, 0, 0), (255, 255, 255, 0.2)) }
        /// The record's label.
        public static var label: Color { adaptive((255, 255, 255, 1), (255, 255, 255, 1)) }
        /// What is drawn on the label.
        public static var labelInk: Color { adaptive((11, 11, 11, 1), (11, 11, 11, 1)) }
        /// The dust on the record, at each speck's own opacity.
        public static var dust: Color { adaptive((255, 255, 255, 1), (255, 255, 255, 1)) }
        /// Over what is behind the Share card.
        public static var scrim: Color { adaptive((0, 0, 0, 0.25), (0, 0, 0, 0.25)) }
        /// The Share card's shadow.
        public static var shadow: Color { adaptive((0, 0, 0, 0.2), (0, 0, 0, 0.2)) }
        /// fill over bg as one opaque colour, for whatever the record can pass under; the grain goes over it.
        public static var fillSolid: Color { adaptive((245, 245, 245, 1), (15, 15, 15, 1)) }
        /// The Paste box's edge.
        public static var pasteBoxEdge: Color { line }
        /// The Paste box's edge while it has the focus: full ink.
        public static var pasteBoxFocusedEdge: Color { fg }
        /// The Paste box's fill.
        public static var pasteBoxFill: Color { fillSolid }
        /// The clear button's cross.
        public static var clearGlyph: Color { muted }
        /// The Suggestions panel's edge.
        public static var suggestionsEdge: Color { lineStrong }
        /// The highlighted Suggestion.
        public static var highlightedRow: Color { fillStrong }
        /// A tapped row, the same in every build: a Suggestion, a music app, a row in Settings.
        public static var pressedRow: Color { fillStrong }
        /// Behind a cover while it loads, a Suggestion's too.
        public static var coverSleeve: Color { sleeve }
        /// A refusal's note's edge.
        public static var refusalNoteEdge: Color { fg }
        /// Try again's edge.
        public static var tryAgainEdge: Color { lineStrong }
        /// The line above a Bop page's music apps.
        public static var metaRule: Color { line }
        /// Copy's and Share's ring.
        public static var roundButtonEdge: Color { lineStrong }
        /// A music app's row.
        public static var musicAppEdge: Color { lineStrong }
        /// The mark of a music app the boppin app has no mark for.
        public static var unknownMark: Color { fillStrong }
        /// The Share card: in dark the sleeve's grey, so it stands off the dimmed music app behind it. bg in light,
        /// sleeve in dark.
        public static var shareCardGround: Color { adaptive((255, 255, 255, 1), (22, 22, 22, 1)) }
        /// The Share card's Close.
        public static var shareCardClose: Color { fillStrong }
        /// The refused Share card's Close button's edge.
        public static var shareCardCloseEdge: Color { lineStrong }
        /// The empty sleeve around its drawn record.
        public static var emptySleeveGround: Color { sleeve }
        /// The empty sleeve's drawn record and spindle.
        public static var emptySleeveRecord: Color { vinyl }
        /// The empty sleeve's drawn label.
        public static var emptySleeveLabel: Color { label }
        /// The grain's ink.
        public static var grain: Color { adaptive((0, 0, 0, 1), (255, 255, 255, 1)) }

        /// Channels from 0 to 255, opacity from 0 to 1.
        private static func adaptive(
            _ light: (Double, Double, Double, Double),
            _ dark: (Double, Double, Double, Double)
        ) -> Color {
            Color(uiColor: UIColor { traits in
                let c = traits.userInterfaceStyle == .dark ? dark : light
                return UIColor(red: c.0 / 255, green: c.1 / 255, blue: c.2 / 255, alpha: c.3)
            })
        }
    }
}
#endif

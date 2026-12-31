// Written by libs/look/scripts/write.ts from libs/look/src/look.ts: change the look there and run
// `mise run //libs/look:write`, never here. `mise run check` fails while this file is stale.

// swift-format-ignore-file

import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

public enum Look {
    /// Sizes in points, text sizes in points at the default text size.
    public enum Measures {
        public static let column: CGFloat = 600
        public static let columnPadding: CGFloat = 20
        public static let pasteBoxHeight: CGFloat = 64
        public static let pasteBoxField: CGFloat = 52
        public static let pasteBoxPadding: CGFloat = 6
        public static let pasteBoxRadius: CGFloat = 16
        public static let pasteBoxEdge: CGFloat = 1
        public static let pasteBoxText: CGFloat = 17
        public static let clearButton: CGFloat = 44
        public static let clearGlyph: CGFloat = 18
        public static let clearGlyphInset: CGFloat = 4.5
        public static let clearGlyphStroke: CGFloat = 1.8
        public static let pasteBoxTextInset: CGFloat = 14
        public static let restGap: CGFloat = 12
        public static let keyboardGap: CGFloat = 8
        public static let suggestionsGap: CGFloat = 8
        public static let topRow: CGFloat = 56
        public static let settingsButton: CGFloat = 44
        public static let recordAtRestMost: CGFloat = 480
        public static let recordAtRestLeast: CGFloat = 240
        public static let recordAtRestClearAbove: CGFloat = 300
        public static let recordUnderBox: CGFloat = 24
        public static let recordAtRestShown: Double = 0.7
        public static let wordmarkAtRest: CGFloat = 220
        public static let wordmarkEms: Double = 3.03
        public static let wordmarkHeightEms: Double = 0.988
        public static let wordmarkAtRestPlace: CGFloat = 142
        public static let wordmarkInTopRow: CGFloat = 110
        public static let suggestionsPadding: CGFloat = 6
        public static let suggestionsRadius: CGFloat = 16
        public static let suggestionsEdge: CGFloat = 1
        public static let suggestionRow: CGFloat = 56
        public static let suggestionRowPaddingVertical: CGFloat = 6
        public static let suggestionRowPaddingHorizontal: CGFloat = 8
        public static let suggestionRowRadius: CGFloat = 10
        public static let suggestionRowGap: CGFloat = 12
        public static let suggestionCover: CGFloat = 44
        public static let suggestionCoverRadius: CGFloat = 4
        public static let suggestionTitle: CGFloat = 16
        public static let suggestionTitleTracking: Double = -0.01
        public static let suggestionTitleLineHeight: Double = 1.3
        public static let suggestionArtist: CGFloat = 14
        public static let suggestionAlbum: CGFloat = 13
        public static let suggestionArtistLineHeight: Double = 1.35
        public static let suggestionsNotePaddingVertical: CGFloat = 16
        public static let suggestionsNotePaddingHorizontal: CGFloat = 10
        public static let suggestionsNote: CGFloat = 15
        public static let suggestionsNoteLineHeight: Double = 1.4
        public static let spinner: CGFloat = 14
        public static let spinnerStroke: CGFloat = 2
        public static let notePaddingVertical: CGFloat = 12
        public static let notePaddingHorizontal: CGFloat = 16
        public static let noteRadius: CGFloat = 12
        public static let noteEdge: CGFloat = 1
        public static let noteText: CGFloat = 15
        public static let tryAgain: CGFloat = 48
        public static let tryAgainGap: CGFloat = 12
        public static let tryAgainText: CGFloat = 15
        public static let tryAgainEdge: CGFloat = 1
        public static let tryAgainPaddingHorizontal: CGFloat = 20
        public static let buttonRadius: CGFloat = 12
        public static let bopPage: CGFloat = 468
        public static let bopPagePaddingTop: CGFloat = 28
        public static let bopPagePaddingHorizontal: CGFloat = 20
        public static let bopPagePaddingBottom: CGFloat = 8
        public static let bopPageGap: CGFloat = 28
        public static let twoColumnsFrom: CGFloat = 880
        public static let twoColumns: CGFloat = 1040
        public static let twoColumnsColumn: CGFloat = 400
        public static let twoColumnsGap: CGFloat = 150
        public static let twoColumnsPaddingTop: CGFloat = 48
        public static let twoColumnsPaddingHorizontal: CGFloat = 32
        public static let twoColumnsPaddingBottom: CGFloat = 16
        public static let sleeveShare: Double = 0.76
        public static let sleeveMost: CGFloat = 300
        public static let sleeveLeftOfMiddle: Double = 0.1
        public static let sleeveRadius: CGFloat = 4
        public static let recordInSleeveInset: Double = 0.03
        public static let recordInSleeve: Double = 0.94
        public static let recordOut: Double = 0.26
        public static let recordOutTapped: Double = 0.42
        public static let landingBounceDepth: Double = 0.06
        public static let title: CGFloat = 34
        public static let titleWide: CGFloat = 42
        public static let titleLineHeight: Double = 1.08
        public static let titleTracking: Double = -0.035
        public static let artist: CGFloat = 19
        public static let artistGap: CGFloat = 8
        public static let album: CGFloat = 15
        public static let albumGap: CGFloat = 4
        public static let metaRulePadding: CGFloat = 20
        public static let metaRule: CGFloat = 1
        public static let roundButton: CGFloat = 48
        public static let roundButtonEdge: CGFloat = 1
        public static let roundButtonIcon: CGFloat = 22
        public static let roundButtonGap: CGFloat = 8
        public static let roundButtonsLeading: CGFloat = 14
        public static let musicAppRow: CGFloat = 56
        public static let musicAppPaddingLeading: CGFloat = 14
        public static let musicAppPaddingTrailing: CGFloat = 16
        public static let musicAppRadius: CGFloat = 12
        public static let musicAppGap: CGFloat = 14
        public static let musicAppText: CGFloat = 17
        public static let musicAppMark: CGFloat = 24
        public static let endMark: CGFloat = 18
        public static let endMarkFadeScale: Double = 0.6
        public static let musicAppsGap: CGFloat = 8
        public static let musicAppsTop: CGFloat = 20
        public static let moreApps: CGFloat = 52
        public static let moreAppsDash: CGFloat = 4
        public static let moreAppsDashGap: CGFloat = 3
        public static let moreAppsText: CGFloat = 16
        public static let moreAppsGap: CGFloat = 12
        public static let moreAppsStackInset: CGFloat = 0
        public static let moreAppsMark: CGFloat = 22
        public static let moreAppsMarkOverlap: CGFloat = 6
        public static let moreAppsMarkRing: CGFloat = 2
        public static let moreAppsCount: CGFloat = 14
        public static let moreAppsChevron: CGFloat = 18
        public static let footerText: CGFloat = 13
        public static let footerLink: CGFloat = 44
        public static let footerLinkPadding: CGFloat = 8
        public static let footerBottom: CGFloat = 14
        public static let copiedText: CGFloat = 14
        public static let copiedPaddingHorizontal: CGFloat = 14
        public static let copiedPaddingVertical: CGFloat = 7
        public static let copiedBelowSleeve: CGFloat = 10
        public static let copiedAboveCopy: CGFloat = 8
        public static let copiedRise: CGFloat = 6
        public static let slideStepMark: CGFloat = 44
        public static let shareCardCorner: CGFloat = 38
        public static let shareCardMost: CGFloat = 520
        public static let shareCardMargin: CGFloat = 10
        public static let shareCardPaddingTop: CGFloat = 20
        public static let shareCardPaddingLeading: CGFloat = 22
        public static let shareCardPaddingBottom: CGFloat = 20
        public static let shareCardPaddingTrailing: CGFloat = 16
        public static let shareCardRecord: CGFloat = 56
        public static let shareCardClose: CGFloat = 48
        public static let shareCardCloseGlyph: CGFloat = 14
        public static let shareCardRefusedPaddingTop: CGFloat = 26
        public static let shareCardRefusedPadding: CGFloat = 22
        public static let shareCardRefusedGap: CGFloat = 20
        public static let shareCardText: CGFloat = 17
        public static let shareCardButtonsGap: CGFloat = 10
        public static let shareCardButtonText: CGFloat = 15
        public static let shareCardShadow: CGFloat = 20
        public static let shareCardShadowDrop: CGFloat = 10
    }

    /// In seconds.
    public enum Times {
        public static let launch: Double = 1
        public static let launchDelay: Double = 0.1
        public static let rise: Double = 0.65
        public static let reduceMotionFade: Double = 0.15
        public static let wordmarkMove: Double = 0.45
        public static let noteFadeIn: Double = 0.22
        public static let noteAfterClaimedLink: Double = 0.25
        public static let slideOut: Double = 0.9
        public static let slideOutDelay: Double = 0.15
        public static let tap: Double = 0.5
        public static let qrMorph: Double = 0.62
        public static let landing: Double = 0.7
        public static let landingBounceFrom: Double = 0.385
        public static let landingBounce: Double = 0.65
        public static let realLinkFade: Double = 0.3
        public static let suggestionsPause: Double = 0.3
        public static let secondShareSheetCover: Double = 0.6
        public static let copied: Double = 1.6
        public static let copiedIn: Double = 0.2
        public static let moreAppsChevron: Double = 0.2
    }

    public struct Curve: Equatable, Sendable {
        public let x1: Double
        public let y1: Double
        public let x2: Double
        public let y2: Double

        public func animation(duration: Double) -> Animation {
            .timingCurve(x1, y1, x2, y2, duration: duration)
        }
    }

    public enum Curves {
        public static let move = Curve(x1: 0.2, y1: 0.8, x2: 0.2, y2: 1)
    }

    /// Times in seconds, speeds in turns a minute.
    public enum Rules {
        public static let takingAWhile: Double = 2
        public static let giveUp: Double = 10
        public static let autoOpenWithin: Double = 10
        public static let liveLinksFor: Double = 35
        public static let turnsAtRest: Double = 2
        public static let turnsTapped: Double = 16
        public static let turnsWaiting: Double = 25
        public static let turnsHovered: Double = 5
        public static let sleeveCoverTries: Int = 2
        public static let sleeveCoverApart: Double = 2
        public static let suggestionCoverTries: Int = 1
        public static let longestPaste: Int = 2048
        public static let songSearchLetters: Int = 3
    }

    /// Rings in shares of the radius, lengths in points, times in s, sheenStart in degrees, scratchLength in radians.
    public enum Record {
        public struct Ring: Equatable, Sendable {
            public let fadeIn: Double
            public let from: Double
            public let to: Double
            public let fadeOut: Double
        }

        public struct SheenStop: Equatable, Sendable {
            public let location: Double
            public let white: Double
            public let opacity: Double
        }

        public static let grooveBands: [Ring] = [Ring(fadeIn: 0.42, from: 0.424, to: 0.61, fadeOut: 0.613), Ring(fadeIn: 0.624, from: 0.627, to: 0.79, fadeOut: 0.793), Ring(fadeIn: 0.801, from: 0.804, to: 0.955, fadeOut: 0.96)]
        public static let sheenRing = Ring(fadeIn: 0.37, from: 0.38, to: 0.955, fadeOut: 0.96)
        public static let sheenStops: [SheenStop] = [
            SheenStop(location: 0.02, white: 0 / 255, opacity: 0),
            SheenStop(location: 0.08, white: 170 / 255, opacity: 1),
            SheenStop(location: 0.15, white: 0 / 255, opacity: 0),
            SheenStop(location: 0.49, white: 0 / 255, opacity: 0),
            SheenStop(location: 0.58, white: 150 / 255, opacity: 1),
            SheenStop(location: 0.66, white: 0 / 255, opacity: 0),
        ]
        public static let grooveEvery: CGFloat = 3
        public static let grooveWidth: CGFloat = 1
        public static let sheenStart: Double = -35
        public static let label: Double = 0.36
        public static let labelUnits: Double = 200
        public static let labelRing: Double = 84
        public static let labelRingStroke: Double = 1
        public static let labelRingOpacity: Double = 0.25
        public static let labelLineFrom: Double = 70
        public static let labelLineTo: Double = 36
        public static let labelLineStroke: Double = 2
        public static let spindle: Double = 0.028
        public static let rim: CGFloat = 1
        public static let dustSeed: Int = 7
        public static let dustInner: Double = 0.4
        public static let dustOuter: Double = 0.95
        public static let dustArea: Double = 4400
        public static let speckOpacity: Double = 0.1
        public static let speckOpacityRange: Double = 0.22
        public static let speckRadius: Double = 0.3
        public static let speckRadiusRange: Double = 0.7
        public static let speckRadiusPower: Double = 5
        public static let scratchOpacity: Double = 0.12
        public static let scratchWidth: CGFloat = 0.5
        public static let scratchPlace: Double = 0.25
        public static let scratchPlaceRange: Double = 0.6
        public static let scratchLength: Double = 0.05
        public static let scratchLengthRange: Double = 0.05
        public static let speedUp: Double = 0.6
        public static let speedDown: Double = 1.2
        public static let speedStepMost: Double = 0.05
    }

    /// Diameters in shares of the sleeve's side.
    public enum EmptySleeve {
        public static let record: Double = 0.84
        public static let label: Double = 0.6
        public static let spindle: Double = 0.052
    }

    public enum Grain {
        public static let imageName = "PaperGrain"
        public static let tile: CGFloat = 220
        public static let baseFrequency: Double = 0.9
        public static let octaves: Int = 3
        public static let lightStrength: Double = 0.2
        public static let darkStrength: Double = 0.16
        public static let offsetDivisor: Double = 3
    }
}

#if canImport(UIKit)
extension Look {
    public enum Colours {
        public static var bg: Color { adaptive((255, 255, 255, 1), (0, 0, 0, 1)) }
        public static var fg: Color { adaptive((0, 0, 0, 1), (255, 255, 255, 1)) }
        public static var muted: Color { adaptive((92, 92, 92, 1), (154, 154, 154, 1)) }
        public static var line: Color { adaptive((0, 0, 0, 0.12), (255, 255, 255, 0.14)) }
        public static var lineStrong: Color { adaptive((0, 0, 0, 0.28), (255, 255, 255, 0.32)) }
        public static var fill: Color { adaptive((0, 0, 0, 0.04), (255, 255, 255, 0.06)) }
        public static var fillStrong: Color { adaptive((0, 0, 0, 0.08), (255, 255, 255, 0.11)) }
        public static var sleeve: Color { adaptive((242, 242, 242, 1), (22, 22, 22, 1)) }
        public static var vinyl: Color { adaptive((11, 11, 11, 1), (11, 11, 11, 1)) }
        public static var groove: Color { adaptive((255, 255, 255, 0.07), (255, 255, 255, 0.08)) }
        public static var rim: Color { adaptive((0, 0, 0, 0), (255, 255, 255, 0.2)) }
        public static var label: Color { adaptive((255, 255, 255, 1), (255, 255, 255, 1)) }
        public static var labelInk: Color { adaptive((11, 11, 11, 1), (11, 11, 11, 1)) }
        public static var dust: Color { adaptive((255, 255, 255, 1), (255, 255, 255, 1)) }
        public static var scrim: Color { adaptive((0, 0, 0, 0.25), (0, 0, 0, 0.25)) }
        public static var shadow: Color { adaptive((0, 0, 0, 0.2), (0, 0, 0, 0.2)) }
        public static var fillSolid: Color { adaptive((245, 245, 245, 1), (15, 15, 15, 1)) }
        public static var pasteBoxEdge: Color { line }
        public static var pasteBoxFocusedEdge: Color { fg }
        public static var pasteBoxFill: Color { fillSolid }
        public static var clearGlyph: Color { muted }
        public static var suggestionsEdge: Color { lineStrong }
        public static var highlightedRow: Color { fillStrong }
        public static var pressedRow: Color { fillStrong }
        public static var coverSleeve: Color { sleeve }
        public static var refusalNoteEdge: Color { fg }
        public static var tryAgainEdge: Color { lineStrong }
        public static var metaRule: Color { line }
        public static var roundButtonEdge: Color { lineStrong }
        public static var musicAppEdge: Color { lineStrong }
        public static var unknownMark: Color { fillStrong }
        public static var shareCardGround: Color { adaptive((255, 255, 255, 1), (22, 22, 22, 1)) }
        public static var shareCardClose: Color { fillStrong }
        public static var shareCardCloseEdge: Color { lineStrong }
        public static var emptySleeveGround: Color { sleeve }
        public static var emptySleeveRecord: Color { vinyl }
        public static var emptySleeveLabel: Color { label }
        public static var grain: Color { adaptive((0, 0, 0, 1), (255, 255, 255, 1)) }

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

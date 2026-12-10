import Foundation

/// Where the first screen puts the Paste box, the wordmark, the record and the Suggestions, for the keyboard on the
/// screen, a hardware keyboard or none. Places are in points down from the screen's top.
///
/// At rest the box sits at the bottom across the record's lower edge. A keyboard on the screen carries the box, whole,
/// just above it, and the wordmark shrinks into the top row beside the Settings gear, or with the phone on its side
/// hides with the top row. The record stays at its rest. The Suggestions, a Song search's note or a refusal's note
/// get the room between the top row and the box, and scroll there where they don't fit.
public struct PasteScreenLayout: Equatable, Sendable {
    /// The screen and its safe area with no keyboard.
    public struct Screen: Equatable, Sendable {
        public let width: Double
        public let height: Double
        public let top: Double
        /// The home indicator's space, or none on an iPhone with a home button.
        public let bottom: Double

        public init(width: Double, height: Double, top: Double, bottom: Double) {
            self.width = width
            self.height = height
            self.top = top
            self.bottom = bottom
        }
    }

    public enum Wordmark: Equatable, Sendable {
        /// 220 pt wide above the record.
        case rest
        /// 110 pt wide beside the gear.
        case topRow
        case hidden
    }

    public struct Record: Equatable, Sendable {
        public let x: Double
        public let y: Double
        public let diameter: Double

        public init(x: Double, y: Double, diameter: Double) {
            self.x = x
            self.y = y
            self.diameter = diameter
        }
    }

    /// The box at the default text size; it grows with the text.
    public static let boxHeight = 64.0
    /// The Settings gear's side.
    public static let gear = 44.0
    /// The gear and the gap under it.
    public static let topRowHeight = 56.0
    static let restGap = 12.0
    static let keyboardGap = 8.0
    static let suggestionsGap = 8.0

    public let keyboardUp: Bool
    public let wordmark: Wordmark
    /// The middle of the wordmark, wherever it is.
    public let wordmarkCenter: Double
    /// The box's lower edge.
    public let boxBottom: Double
    /// From the safe area's bottom, the keyboard's top while it is up, to the box: what the box is padded by when the
    /// keyboard's safe area carries it.
    public let boxPadding: Double
    /// Where the room for the Suggestions starts: under the top row, or under the screen's top where it hides.
    public let suggestionsTop: Double
    /// Where it ends, a gap above the box.
    public let suggestionsBottom: Double
    public let record: Record

    public var topRowShown: Bool { wordmark != .hidden }
    public var room: Double { suggestionsBottom - suggestionsTop }

    /// `bottomInset` is the safe area's bottom inset as the keyboard leaves it: the keyboard's height over the screen's
    /// bottom while it shows, a hardware keyboard's bar, or the home indicator's space.
    public init(screen: Screen, bottomInset: Double) {
        let keyboard = bottomInset > screen.bottom ? bottomInset : 0
        let restingBox = screen.bottom + Self.restGap
        // Only a keyboard that would cover the box at rest counts as up: a hardware keyboard's bar is lower, and moves
        // the box no more than to keep it whole.
        keyboardUp = keyboard > restingBox + Self.boxHeight
        let fromBottom = max(restingBox, keyboard > 0 ? keyboard + Self.keyboardGap : 0)
        boxBottom = screen.height - fromBottom
        boxPadding = fromBottom - bottomInset

        // Landscape keeps the box and a Suggestion in what the keyboard leaves.
        wordmark = keyboardUp ? (screen.width > screen.height ? .hidden : .topRow) : .rest
        wordmarkCenter = screen.top + (wordmark == .rest ? 142 : Self.gear / 2)
        suggestionsTop = screen.top + (wordmark == .hidden ? Self.suggestionsGap : Self.topRowHeight)
        suggestionsBottom = boxBottom - Self.boxHeight - Self.suggestionsGap

        // The box across the record's lower edge, a third of the record past the right edge.
        let boxRestTop = screen.height - restingBox - Self.boxHeight
        let diameter = max(240, min(480, boxRestTop + 24 - 300))
        record = Record(x: screen.width - diameter * 0.7, y: boxRestTop + 24 - diameter, diameter: diameter)
    }

    /// The Suggestions as they are drawn, top to bottom: the best match last, next to the box.
    public static func drawnUpward<Row>(_ bestFirst: [Row]) -> [Row] {
        bestFirst.reversed()
    }

    /// VoiceOver's sort priority for the row drawn at `index` in `drawnUpward`'s order, higher read first: best match
    /// first, going up from the box.
    public static func readingPriority(drawnAt index: Int) -> Double {
        Double(index)
    }
}

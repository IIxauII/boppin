import Foundation

/// Where the first screen puts the Paste box, the wordmark, the record and the Suggestions, for the keyboard on the
/// screen, a hardware keyboard or none. Places are in points down from the screen's top.
///
/// At rest the box sits at the bottom across the record's lower edge. A keyboard on the screen carries the box, whole,
/// just above it, and the wordmark shrinks into the top row beside the Settings button, or with the phone on its side
/// hides with the top row. The record stays at its rest. The Suggestions, a Song search's note or a refusal's note
/// get the room between the top row and the box, and scroll there where they don't fit. While a wait runs the
/// wordmark is in the top row and the record in the middle of the screen, where the Bop page's sleeve will take it.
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
        /// Above the record.
        case rest
        /// Beside the Settings button.
        case topRow
        case hidden

        public var width: Double {
            Double(self == .rest ? Look.Measures.wordmarkAtRest : Look.Measures.wordmarkInTopRow)
        }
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

        /// `p` of the way from here to `other`.
        public func mixed(with other: Record, _ p: Double) -> Record {
            Record(
                x: x + (other.x - x) * p, y: y + (other.y - y) * p, diameter: diameter + (other.diameter - diameter) * p
            )
        }
    }

    /// The Bop page's sleeve.
    public struct Square: Equatable, Sendable {
        public let x: Double
        public let y: Double
        public let side: Double

        public init(x: Double, y: Double, side: Double) {
            self.x = x
            self.y = y
            self.side = side
        }
    }

    /// The box at the default text size; it grows with the text.
    public static let boxHeight = Double(Look.Measures.pasteBoxHeight)
    public static let settingsButton = Double(Look.Measures.settingsButton)
    /// The Settings button and a gap under it.
    public static let topRowHeight = Double(Look.Measures.topRow)
    static let restGap = Double(Look.Measures.restGap)
    static let keyboardGap = Double(Look.Measures.keyboardGap)
    static let suggestionsGap = Double(Look.Measures.suggestionsGap)
    /// Below the safe area's top: where the wordmark rests over the record, at a fixed height whatever the screen.
    static let wordmarkAtRest = Double(Look.Measures.wordmarkAtRestPlace)
    /// The record's widest and narrowest, and how much of the screen above it stays clear for the wordmark.
    static let recordAtMost = Double(Look.Measures.recordAtRestMost)
    static let recordAtLeast = Double(Look.Measures.recordAtRestLeast)
    static let clearAboveRecord = Double(Look.Measures.recordAtRestClearAbove)
    /// How far the record runs under the box at rest.
    static let recordUnderBox = Double(Look.Measures.recordUnderBox)
    /// From the safe area's top to the Bop page's sleeve: its navigation bar and the page's own 28 pt, measured on a
    /// Screens picture of the Bop page.
    static let sleeveBelowTop = 82.0

    public let keyboardUp: Bool
    public let wordmark: Wordmark
    public let wordmarkCenter: Double
    public let boxBottom: Double
    /// From the safe area's bottom to the box's, what the box is padded by while the keyboard's safe area carries it.
    /// Less than nothing under a hardware keyboard's bar that reaches over the box's rest: the box stays there.
    public let boxPadding: Double
    /// Under the top row, or under the screen's top where it hides.
    public let suggestionsTop: Double
    public let suggestionsBottom: Double
    public let record: Record

    public var topRowShown: Bool { wordmark != .hidden }
    public var room: Double { suggestionsBottom - suggestionsTop }

    /// `bottomInset` is the safe area's bottom inset as the keyboard leaves it: the keyboard's height over the screen's
    /// bottom while it shows, a hardware keyboard's bar, or the home indicator's space.
    public init(screen: Screen, bottomInset: Double, waiting: Bool = false) {
        let keyboard = bottomInset > screen.bottom ? bottomInset : 0
        let restingBox = screen.bottom + Self.restGap
        // Only a keyboard that would cover the box at rest counts as up: a hardware keyboard's bar is lower, and moves
        // nothing.
        keyboardUp = keyboard > restingBox + Self.boxHeight
        let fromBottom = keyboardUp ? keyboard + Self.keyboardGap : restingBox
        boxBottom = screen.height - fromBottom
        boxPadding = fromBottom - bottomInset

        // Landscape keeps the box and a Suggestion in what the keyboard leaves.
        wordmark = keyboardUp ? (screen.width > screen.height ? .hidden : .topRow) : waiting ? .topRow : .rest
        wordmarkCenter = screen.top + (wordmark == .rest ? Self.wordmarkAtRest : Self.settingsButton / 2)
        suggestionsTop = screen.top + (wordmark == .hidden ? Self.suggestionsGap : Self.topRowHeight)
        suggestionsBottom = boxBottom - Self.boxHeight - Self.suggestionsGap
        record = Self.record(on: screen)
    }

    /// The record at rest, which no keyboard moves: the box across its lower edge, part of it past the right edge.
    public static func record(on screen: Screen) -> Record {
        let boxRestTop = screen.height - screen.bottom - restGap - boxHeight
        let bottom = boxRestTop + recordUnderBox
        let diameter = max(recordAtLeast, min(recordAtMost, bottom - clearAboveRecord))
        return Record(
            x: screen.width - diameter * Look.Measures.recordAtRestShown, y: bottom - diameter, diameter: diameter)
    }

    /// The record at `place`: at its rest, where it waits, or half out of the Bop page's sleeve.
    public static func record(_ place: FirstScreenRecord.Place, on screen: Screen) -> Record {
        switch place {
        case .rest:
            return record(on: screen)
        case .waiting:
            let inSleeve = fullyIn(sleeve(on: screen))
            return Record(x: (screen.width - inSleeve.diameter) / 2, y: inSleeve.y, diameter: inSleeve.diameter)
        case .sleeve:
            return halfOut(of: sleeve(on: screen))
        }
    }

    /// How far out of the sleeve the Bop page's record rests, a share of its width.
    public static let halfOutShare = Look.Measures.recordOut

    /// boppin.de's `min(76%, 300px)` of the Bop page's column, on a screen `width` wide with the page's margins.
    public static func sleeveSide(width: Double) -> Double {
        let column = max(width - 2 * Double(Look.Measures.bopPagePaddingHorizontal), 0)
        return min(column * Look.Measures.sleeveShare, Double(Look.Measures.sleeveMost))
    }

    /// Where the Bop page puts its sleeve (`CoverAndRecord` in App/BopPage.swift): a little left of the middle.
    public static func sleeve(on screen: Screen) -> Square {
        let side = sleeveSide(width: screen.width)
        return Square(
            x: (screen.width - side) / 2 - side * Look.Measures.sleeveLeftOfMiddle, y: screen.top + sleeveBelowTop,
            side: side)
    }

    /// The record all the way into `sleeve`, as the Bop page draws it before it slides out.
    public static func fullyIn(_ sleeve: Square) -> Record {
        let inset = sleeve.side * Look.Measures.recordInSleeveInset
        return Record(x: sleeve.x + inset, y: sleeve.y + inset, diameter: sleeve.side * Look.Measures.recordInSleeve)
    }

    /// The record half out of `sleeve`, where the Bop page's rests.
    public static func halfOut(of sleeve: Square) -> Record {
        let inside = fullyIn(sleeve)
        return Record(x: inside.x + inside.diameter * halfOutShare, y: inside.y, diameter: inside.diameter)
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

import Foundation

public struct PasteScreenLayout: Equatable, Sendable {
    /// `top` and `bottom` are the safe area with no keyboard up.
    public struct Screen: Equatable, Sendable {
        public let width: Double
        public let height: Double
        public let top: Double
        public let bottom: Double

        public init(width: Double, height: Double, top: Double, bottom: Double) {
            self.width = width
            self.height = height
            self.top = top
            self.bottom = bottom
        }
    }

    public enum Wordmark: Equatable, Sendable {
        case rest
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

        public func mixed(with other: Record, _ p: Double) -> Record {
            Record(
                x: x + (other.x - x) * p, y: y + (other.y - y) * p, diameter: diameter + (other.diameter - diameter) * p
            )
        }
    }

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

    /// At the default text size: the box grows with the text.
    public static let boxHeight = Double(Look.Measures.pasteBoxHeight)
    public static let settingsButton = Double(Look.Measures.settingsButton)
    public static let topRowHeight = Double(Look.Measures.topRow)
    static let restGap = Double(Look.Measures.restGap)
    static let keyboardGap = Double(Look.Measures.keyboardGap)
    static let suggestionsGap = Double(Look.Measures.suggestionsGap)
    static let wordmarkAtRest = Double(Look.Measures.wordmarkAtRestPlace)
    static let recordAtMost = Double(Look.Measures.recordAtRestMost)
    static let recordAtLeast = Double(Look.Measures.recordAtRestLeast)
    static let clearAboveRecord = Double(Look.Measures.recordAtRestClearAbove)
    static let recordUnderBox = Double(Look.Measures.recordUnderBox)
    /// The Bop page's navigation bar and the page's own 28 pt, measured on a Screens picture.
    static let sleeveBelowTop = 82.0

    public let keyboardUp: Bool
    public let wordmark: Wordmark
    public let wordmarkCenter: Double
    public let boxBottom: Double
    /// Negative under a hardware keyboard's bar that reaches over the box's rest, so the box stays there.
    public let boxPadding: Double
    public let suggestionsTop: Double
    public let suggestionsBottom: Double
    public let record: Record

    public var topRowShown: Bool { wordmark != .hidden }
    public var room: Double { suggestionsBottom - suggestionsTop }

    public init(screen: Screen, bottomInset: Double, waiting: Bool = false) {
        let keyboard = bottomInset > screen.bottom ? bottomInset : 0
        let restingBox = screen.bottom + Self.restGap
        // A hardware keyboard's bar raises the inset too, but is too low to cover the box at rest, so it moves nothing.
        keyboardUp = keyboard > restingBox + Self.boxHeight
        let fromBottom = keyboardUp ? keyboard + Self.keyboardGap : restingBox
        boxBottom = screen.height - fromBottom
        boxPadding = fromBottom - bottomInset

        // In landscape the keyboard leaves room only for the box and a Suggestion.
        wordmark = keyboardUp ? (screen.width > screen.height ? .hidden : .topRow) : waiting ? .topRow : .rest
        wordmarkCenter = screen.top + (wordmark == .rest ? Self.wordmarkAtRest : Self.settingsButton / 2)
        suggestionsTop = screen.top + (wordmark == .hidden ? Self.suggestionsGap : Self.topRowHeight)
        suggestionsBottom = boxBottom - Self.boxHeight - Self.suggestionsGap
        record = Self.record(on: screen)
    }

    public static func record(on screen: Screen) -> Record {
        let boxRestTop = screen.height - screen.bottom - restGap - boxHeight
        let bottom = boxRestTop + recordUnderBox
        let diameter = max(recordAtLeast, min(recordAtMost, bottom - clearAboveRecord))
        return Record(
            x: screen.width - diameter * Look.Measures.recordAtRestShown, y: bottom - diameter, diameter: diameter)
    }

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

    public static let halfOutShare = Look.Measures.recordOut

    public static func sleeveSide(width: Double) -> Double {
        let column = max(width - 2 * Double(Look.Measures.bopPagePaddingHorizontal), 0)
        return min(column * Look.Measures.sleeveShare, Double(Look.Measures.sleeveMost))
    }

    /// Has to match where `CoverAndRecord` in App/BopPage.swift draws it.
    public static func sleeve(on screen: Screen) -> Square {
        let side = sleeveSide(width: screen.width)
        return Square(
            x: (screen.width - side) / 2 - side * Look.Measures.sleeveLeftOfMiddle, y: screen.top + sleeveBelowTop,
            side: side)
    }

    public static func fullyIn(_ sleeve: Square) -> Record {
        let inset = sleeve.side * Look.Measures.recordInSleeveInset
        return Record(x: sleeve.x + inset, y: sleeve.y + inset, diameter: sleeve.side * Look.Measures.recordInSleeve)
    }

    public static func halfOut(of sleeve: Square) -> Record {
        let inside = fullyIn(sleeve)
        return Record(x: inside.x + inside.diameter * halfOutShare, y: inside.y, diameter: inside.diameter)
    }

    public static func drawnUpward<Row>(_ bestFirst: [Row]) -> [Row] {
        bestFirst.reversed()
    }

    /// VoiceOver reads a higher priority first, so the best match, drawn last, is read first.
    public static func readingPriority(drawnAt index: Int) -> Double {
        Double(index)
    }
}

import Foundation

/// The record on the first screen through a wait: at its rest turning slowly; while a wait runs in the middle of the
/// screen, at the height and the size it has in the Bop page's sleeve, turning fast; landed, the Bop page's record half
/// out of the sleeve, slowed to the page's turning; refused back at its rest. With Reduce Motion it never turns. Its
/// label is `PasteBox.label`.
public struct FirstScreenRecord: Equatable, Sendable {
    public enum Place: Equatable, Sendable {
        case rest
        case waiting
        /// The Bop page's record, half out of its sleeve.
        case sleeve
    }

    public let place: Place
    public let turnsPerMinute: Double

    public init(_ state: PasteBox.State, tapped: Bool, reduceMotion: Bool) {
        switch state {
        case .bopping: place = .waiting
        case .made, .received: place = .sleeve
        case .ready, .refused: place = .rest
        }
        turnsPerMinute = Turntable.turnsPerMinute(
            waiting: state == .bopping, tapped: tapped, reduceMotion: reduceMotion)
    }
}

/// The record's moves (`Look.Times`, boppin.de's too): the rise to where it waits and the way back, the Bop page's
/// record slipping half out of the sleeve with its bounce at the landing, and Reduce Motion's fade in place of a move.
/// Times in seconds.
public enum RecordMotion {
    /// The rise, and the way back after a refusal.
    public static let rise = Look.Times.rise
    /// With Reduce Motion, out where it is and in where it goes, each.
    public static let fade = Look.Times.reduceMotionFade
    /// From all the way into the sleeve to half out.
    public static let landing = Look.Times.landing
    /// The bounce: a little further into the sleeve and back out, starting this far into the landing.
    public static let bounceStarts = Look.Times.landingBounceFrom
    public static let bounce = Look.Times.landingBounce
    /// How far in the bounce goes, a share of the record's width.
    public static let bounceDepth = Look.Measures.landingBounceDepth
    public static var landingLasts: Double { bounceStarts + bounce }

    /// How far a move along `Look.Curves.move` is at `x`, both from 0 to 1.
    public static func curve(_ x: Double) -> Double {
        guard x > 0 else { return 0 }
        guard x < 1 else { return 1 }
        let move = Look.Curves.move
        // The bezier's x or y at parameter s, for its control points' x's or y's.
        func bezier(_ s: Double, _ p1: Double, _ p2: Double) -> Double {
            3 * (1 - s) * (1 - s) * s * p1 + 3 * (1 - s) * s * s * p2 + s * s * s
        }
        // x grows with s, so halving finds the s whose x is `x`.
        var low = 0.0
        var high = 1.0
        for _ in 0..<40 {
            let s = (low + high) / 2
            if bezier(s, move.x1, move.x2) < x { low = s } else { high = s }
        }
        return bezier((low + high) / 2, move.y1, move.y2)
    }

    /// How far right of its place half out of the sleeve the Bop page's record is `t` seconds into the landing, for a
    /// record `diameter` wide: from all the way in, going in by `bounceDepth` of its width and back out once it is
    /// nearly there.
    public static func slip(at t: Double, diameter: Double) -> Double {
        let allTheWayIn = -PasteScreenLayout.halfOutShare * diameter
        let bounced = min(1, max(0, (t - bounceStarts) / bounce))
        return allTheWayIn * (1 - curve(t / landing)) - bounceDepth * diameter * sin(.pi * bounced)
    }
}

/// One move of the first screen's record, as a function of time, so where it is is known at any moment: a refusal
/// turns it round from there, and the record that lands takes over from there.
public struct RecordGlide: Equatable, Sendable {
    public enum Kind: Equatable, Sendable {
        case move
        /// Reduce Motion: out where it is, then in where it goes.
        case fade
    }

    public let kind: Kind
    public let from: PasteScreenLayout.Record
    public let to: PasteScreenLayout.Record
    public let start: Date
    /// A move's length, the rise's unless said: the first screen's record slides in at launch over a second.
    private let moving: Double

    public init(
        _ kind: Kind, from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, start: Date,
        moving: Double = RecordMotion.rise
    ) {
        self.kind = kind
        self.from = from
        self.to = to
        self.start = start
        self.moving = moving
    }

    /// Where it is, and stays.
    public static func still(_ record: PasteScreenLayout.Record) -> RecordGlide {
        RecordGlide(.move, from: record, to: record, start: .distantPast)
    }

    public var duration: Double {
        from == to ? 0 : kind == .move ? moving : 2 * RecordMotion.fade
    }

    public func place(at now: Date) -> PasteScreenLayout.Record {
        let t = now.timeIntervalSince(start)
        guard duration > 0, t < duration else { return t < 0 ? from : to }
        switch kind {
        case .move: return from.mixed(with: to, RecordMotion.curve(t / duration))
        case .fade: return t < RecordMotion.fade ? from : to
        }
    }

    public func opacity(at now: Date) -> Double {
        guard kind == .fade, duration > 0 else { return 1 }
        let t = now.timeIntervalSince(start)
        guard t > 0, t < duration else { return 1 }
        return abs(t - RecordMotion.fade) / RecordMotion.fade
    }

    public func ended(at now: Date) -> Bool {
        now.timeIntervalSince(start) >= duration
    }

    /// From wherever this one has the record at `now` to `record`: moved, or with Reduce Motion faded.
    public func turned(to record: PasteScreenLayout.Record, at now: Date, reduceMotion: Bool) -> RecordGlide {
        let here = place(at: now)
        guard here != record else { return .still(record) }
        return RecordGlide(reduceMotion ? .fade : .move, from: here, to: record, start: now)
    }
}

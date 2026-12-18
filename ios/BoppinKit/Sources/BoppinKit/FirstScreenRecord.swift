import Foundation

public struct FirstScreenRecord: Equatable, Sendable {
    public enum Place: Equatable, Sendable {
        case rest
        case waiting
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

public enum RecordMotion {
    public static let rise = Look.Times.rise
    public static let fade = Look.Times.reduceMotionFade
    public static let landing = Look.Times.landing
    public static let bounceStarts = Look.Times.landingBounceFrom
    public static let bounce = Look.Times.landingBounce
    public static let bounceDepth = Look.Measures.landingBounceDepth
    public static var landingLasts: Double { bounceStarts + bounce }

    public static func curve(_ x: Double) -> Double {
        guard x > 0 else { return 0 }
        guard x < 1 else { return 1 }
        let move = Look.Curves.move
        func bezier(_ s: Double, _ p1: Double, _ p2: Double) -> Double {
            3 * (1 - s) * (1 - s) * s * p1 + 3 * (1 - s) * s * s * p2 + s * s * s
        }
        var low = 0.0
        var high = 1.0
        for _ in 0..<40 {
            let s = (low + high) / 2
            if bezier(s, move.x1, move.x2) < x { low = s } else { high = s }
        }
        return bezier((low + high) / 2, move.y1, move.y2)
    }

    public static func slip(at t: Double, diameter: Double) -> Double {
        let allTheWayIn = -PasteScreenLayout.halfOutShare * diameter
        let bounced = min(1, max(0, (t - bounceStarts) / bounce))
        return allTheWayIn * (1 - curve(t / landing)) - bounceDepth * diameter * sin(.pi * bounced)
    }
}

/// A function of time, not a SwiftUI animation, so where the record is is known when a refusal turns it round midway.
public struct RecordGlide: Equatable, Sendable {
    public enum Kind: Equatable, Sendable {
        case move
        case fade
    }

    public let kind: Kind
    public let from: PasteScreenLayout.Record
    public let to: PasteScreenLayout.Record
    public let start: Date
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

    public func turned(to record: PasteScreenLayout.Record, at now: Date, reduceMotion: Bool) -> RecordGlide {
        let here = place(at: now)
        guard here != record else { return .still(record) }
        return RecordGlide(reduceMotion ? .fade : .move, from: here, to: record, start: now)
    }
}

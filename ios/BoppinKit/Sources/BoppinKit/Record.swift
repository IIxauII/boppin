import Foundation

/// The dust on boppin.de's record (`drawDust` in ../website/src/scripts.ts): what shows the black vinyl turning
/// as each speck glints under the still sheen. The same seed every time, so the dust never moves between visits.
/// Places are in points from the record's centre, the way a page lays them out in CSS pixels.
public struct Dust: Equatable, Sendable {
    public struct Scratch: Equatable, Sendable {
        public let radius: Double
        /// Radians, clockwise from the right, as a canvas draws an arc.
        public let start: Double
        public let length: Double
    }

    public struct Speck: Equatable, Sendable {
        public let x: Double
        public let y: Double
        public let radius: Double
        public let opacity: Double
    }

    public let scratch: Scratch
    public let specks: [Speck]

    public init(diameter: Double) {
        var random = SeededRandom()
        let r = diameter / 2, inner = r * 0.4, outer = r * 0.95
        let radius = inner + (0.25 + random.next() * 0.6) * (outer - inner)
        let start = random.next() * .pi * 2
        scratch = Scratch(radius: radius, start: start, length: 0.05 + random.next() * 0.05)
        let count = Int((Double.pi * (outer * outer - inner * inner) / 4400).rounded())
        specks = (0..<count).map { _ in
            let d = (inner * inner + random.next() * (outer * outer - inner * inner)).squareRoot()
            let a = random.next() * .pi * 2
            let opacity = 0.1 + random.next() * 0.22
            return Speck(x: d * cos(a), y: d * sin(a), radius: 0.3 + pow(random.next(), 5) * 0.7, opacity: opacity)
        }
    }

    /// The page's `rand`, bit for bit: JavaScript's int32 sums and `Math.imul` are UInt32's wrapping ones.
    private struct SeededRandom {
        var seed: UInt32 = 7

        mutating func next() -> Double {
            seed = seed &+ 0x6D2B_79F5
            var t = (seed ^ (seed >> 15)) &* (1 | seed)
            t = (t &+ ((t ^ (t >> 7)) &* (61 | t))) ^ t
            return Double(t ^ (t >> 14)) / 4_294_967_296
        }
    }
}

/// PROTOTYPE #262: Reduce Motion as a UI test asks for it, where the simulator's own setting can't be switched.
public enum PrototypeMotion {
    public static let reduced = ProcessInfo.processInfo.environment["PROTOTYPE_REDUCE_MOTION"] == "YES"
    /// The record moves although the simulator reduces motion: to film it over the system's dissolving push.
    public static let ignored = ProcessInfo.processInfo.environment["PROTOTYPE_IGNORE_REDUCE_MOTION"] == "YES"

    public static func reduces(_ system: Bool) -> Bool {
        reduced || (system && !ignored)
    }
}

/// How fast boppin.de's record turns (`RECORD` in ../website/src/scripts.ts): slowly while idle, fast while a
/// paste converts or after a tap, easing between the two. Ask it for the angle once a frame.
public final class Turntable {
    /// In turns a minute.
    public static let idle = 2.0
    public static let playing = 16.0

    private var speed = Turntable.idle
    private var degrees = 0.0
    private var last: Date?

    public init() {}

    /// PROTOTYPE #262: carries on where `other` is, for the record that takes over from another's.
    public func take(from other: Turntable) {
        speed = other.speed
        degrees = other.degrees
        last = other.last
    }

    /// The angle at `now` in degrees, the speed eased towards `goal` since the frame before.
    public func angle(at now: Date, goal: Double) -> Double {
        // A frame after a pause, such as the app coming back, moves no more than a normal one.
        let dt = min(0.05, max(0, last.map { now.timeIntervalSince($0) } ?? 0))
        last = now
        let tau = goal > speed ? 0.6 : 1.2
        speed += (goal - speed) * (1 - exp(-dt / tau))
        degrees = (degrees + speed * 6 * dt).truncatingRemainder(dividingBy: 360)
        return degrees
    }
}

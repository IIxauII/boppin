#if canImport(UIKit)
import SwiftUI

/// boppin.de's record (`.disc` in ../website/src/styles.ts): black vinyl with its grooves, the label, and dust that
/// glints under a still sheen as it turns. It turns slowly, fast while `playing`, fastest while `waiting`, and a tap
/// sets it turning fast or back. It stands still in a Screens run, so its pictures compare, and for Reduce Motion. On
/// a Bop page its label is the cover. Here, not in the boppin app, because the Share card shows it too. Given a
/// `turntable`, it turns on that one, so a record that takes over from another keeps its angle.
public struct TurningRecord: View {
    let playing: Bool
    let waiting: Bool
    var label: Image?
    private let shared: Turntable?
    @State private var own = Turntable()
    @State private var tapped = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    public init(playing: Bool, waiting: Bool = false, label: Image? = nil, turntable: Turntable? = nil) {
        self.playing = playing
        self.waiting = waiting
        self.label = label
        shared = turntable
    }

    private var turntable: Turntable { shared ?? own }

    public var body: some View {
        Group {
            let goal = Turntable.turnsPerMinute(waiting: waiting, tapped: playing || tapped, reduceMotion: reduceMotion)
            if BuildSettings.main.screensRun || goal == 0 {
                RecordFace(degrees: 0, label: label)
            } else {
                TimelineView(.animation(minimumInterval: 1.0 / 30)) { timeline in
                    RecordFace(degrees: turntable.angle(at: timeline.date, goal: goal), label: label)
                }
            }
        }
        .contentShape(Circle())
        .onTapGesture { tapped.toggle() }
        .accessibilityHidden(true)
    }
}

/// The record standing still with its own label: the Second share sheet's picture, and boppin's tile in How to share's.
public struct StillRecord: View {
    public init() {}

    public var body: some View {
        RecordFace(degrees: 0, label: nil)
    }
}

private struct RecordFace: View {
    let degrees: Double
    let label: Image?

    private static let sheen = Gradient(
        stops: Look.Record.sheenStops.map { stop in
            .init(color: Color(white: stop.white).opacity(stop.opacity), location: stop.location)
        })

    var body: some View {
        Canvas { context, size in
            let diameter = Double(min(size.width, size.height))
            let r = diameter / 2
            let center = CGPoint(x: size.width / 2, y: size.height / 2)
            func circle(_ radius: Double) -> Path {
                Path(
                    ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2)
                )
            }

            context.fill(circle(r), with: .color(Look.Colours.vinyl))
            let grooveEvery = Double(Look.Record.grooveEvery)
            let grooveWidth = Double(Look.Record.grooveWidth)
            for radius in stride(from: 0.0, to: r, by: grooveEvery)
            where Look.Record.grooveBands.contains(where: { $0.from...$0.to ~= radius / r }) {
                context.stroke(
                    circle(radius + grooveWidth / 2), with: .color(Look.Colours.groove), lineWidth: grooveWidth)
            }

            var platter = context
            platter.translateBy(x: center.x, y: center.y)
            platter.rotate(by: .degrees(degrees))
            let dust = Dust(diameter: diameter)
            let scratch = Path { path in
                let steps = 8
                path.addLines(
                    (0...steps).map { step in
                        let a = dust.scratch.start + dust.scratch.length * Double(step) / Double(steps)
                        return CGPoint(x: dust.scratch.radius * cos(a), y: dust.scratch.radius * sin(a))
                    })
            }
            platter.stroke(
                scratch, with: .color(Look.Colours.dust.opacity(Look.Record.scratchOpacity)),
                lineWidth: Look.Record.scratchWidth)
            for speck in dust.specks {
                let dot = CGRect(
                    x: speck.x - speck.radius, y: speck.y - speck.radius, width: speck.radius * 2,
                    height: speck.radius * 2)
                platter.fill(Path(ellipseIn: dot), with: .color(Look.Colours.dust.opacity(speck.opacity)))
            }
            // The label, drawn in its own square of label units as boppin.de's SVG is.
            let unit = diameter * Look.Record.label / Look.Record.labelUnits
            let half = Look.Record.labelUnits / 2 * unit
            let labelSquare = CGRect(x: -half, y: -half, width: 2 * half, height: 2 * half)
            platter.fill(Path(ellipseIn: labelSquare), with: .color(Look.Colours.label))
            if let label {
                var cover = platter
                cover.clip(to: Path(ellipseIn: labelSquare))
                let image = cover.resolve(label)
                // Filling the square, cropped as the sleeve crops it, never squashed.
                let scale = max(
                    labelSquare.width / max(image.size.width, 1), labelSquare.height / max(image.size.height, 1))
                let drawn = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                cover.draw(
                    image,
                    in: CGRect(x: -drawn.width / 2, y: -drawn.height / 2, width: drawn.width, height: drawn.height))
            } else {
                let ring = Look.Record.labelRing * unit
                platter.stroke(
                    Path(ellipseIn: CGRect(x: -ring, y: -ring, width: 2 * ring, height: 2 * ring)),
                    with: .color(Look.Colours.labelInk.opacity(Look.Record.labelRingOpacity)),
                    lineWidth: Look.Record.labelRingStroke * unit
                )
                platter.stroke(
                    Path { path in
                        path.move(to: CGPoint(x: 0, y: -Look.Record.labelLineFrom * unit))
                        path.addLine(to: CGPoint(x: 0, y: -Look.Record.labelLineTo * unit))
                    }, with: .color(Look.Colours.labelInk),
                    style: StrokeStyle(lineWidth: Look.Record.labelLineStroke * unit, lineCap: .round))
            }

            var sheen = context
            sheen.blendMode = .colorDodge
            var ring = circle(r * Look.Record.sheenRing.to)
            ring.addPath(circle(r * Look.Record.sheenRing.from))
            // CSS's conic gradient starts at the top; Core Graphics' at the right.
            sheen.fill(
                ring, with: .conicGradient(Self.sheen, center: center, angle: .degrees(Look.Record.sheenStart - 90)),
                style: FillStyle(eoFill: true))

            context.fill(circle(diameter * Look.Record.spindle / 2), with: .color(Look.Colours.vinyl))
            // Clear in light: the rim shows in dark alone.
            let rim = Double(Look.Record.rim)
            context.stroke(circle(r - rim / 2), with: .color(Look.Colours.rim), lineWidth: rim)
        }
    }
}
#endif

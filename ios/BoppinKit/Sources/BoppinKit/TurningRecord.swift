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
    @Environment(\.colorScheme) private var colorScheme

    /// Where the grooves show, as fractions of the radius; the vinyl between them is plain.
    private static let grooveBands: [ClosedRange<Double>] = [0.424...0.61, 0.627...0.79, 0.804...0.955]
    private static let sheen = Gradient(stops: [
        .init(color: .clear, location: 0.02),
        .init(color: Color(white: 170 / 255), location: 0.08),
        .init(color: .clear, location: 0.15),
        .init(color: .clear, location: 0.49),
        .init(color: Color(white: 150 / 255), location: 0.58),
        .init(color: .clear, location: 0.66),
    ])

    var body: some View {
        let dark = colorScheme == .dark
        Canvas { context, size in
            let diameter = min(size.width, size.height)
            let r = diameter / 2
            let center = CGPoint(x: size.width / 2, y: size.height / 2)
            func circle(_ radius: Double) -> Path {
                Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
            }

            context.fill(circle(r), with: .color(Color.vinyl))
            let groove = Color.white.opacity(dark ? 0.08 : 0.07)
            for radius in stride(from: 0.0, to: r, by: 3) where Self.grooveBands.contains(where: { $0.contains(radius / r) }) {
                context.stroke(circle(radius + 0.5), with: .color(groove), lineWidth: 1)
            }

            var platter = context
            platter.translateBy(x: center.x, y: center.y)
            platter.rotate(by: .degrees(degrees))
            let dust = Dust(diameter: diameter)
            let scratch = Path { path in
                let steps = 8
                path.addLines((0...steps).map { step in
                    let a = dust.scratch.start + dust.scratch.length * Double(step) / Double(steps)
                    return CGPoint(x: dust.scratch.radius * cos(a), y: dust.scratch.radius * sin(a))
                })
            }
            platter.stroke(scratch, with: .color(.white.opacity(0.12)), lineWidth: 0.5)
            for speck in dust.specks {
                let dot = CGRect(x: speck.x - speck.radius, y: speck.y - speck.radius, width: speck.radius * 2, height: speck.radius * 2)
                platter.fill(Path(ellipseIn: dot), with: .color(.white.opacity(speck.opacity)))
            }
            // The label, drawn in its own 200-unit square as boppin.de's SVG is.
            let unit = diameter * 0.36 / 200
            let labelSquare = CGRect(x: -100 * unit, y: -100 * unit, width: 200 * unit, height: 200 * unit)
            platter.fill(Path(ellipseIn: labelSquare), with: .color(.white))
            if let label {
                var cover = platter
                cover.clip(to: Path(ellipseIn: labelSquare))
                let image = cover.resolve(label)
                // Filling the square, cropped as the sleeve crops it, never squashed.
                let scale = max(labelSquare.width / max(image.size.width, 1), labelSquare.height / max(image.size.height, 1))
                let drawn = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                cover.draw(image, in: CGRect(x: -drawn.width / 2, y: -drawn.height / 2, width: drawn.width, height: drawn.height))
            } else {
                platter.stroke(Path(ellipseIn: CGRect(x: -84 * unit, y: -84 * unit, width: 168 * unit, height: 168 * unit)), with: .color(Color.vinyl.opacity(0.25)), lineWidth: unit)
                platter.stroke(Path { path in
                    path.move(to: CGPoint(x: 0, y: -70 * unit))
                    path.addLine(to: CGPoint(x: 0, y: -36 * unit))
                }, with: .color(Color.vinyl), style: StrokeStyle(lineWidth: 2 * unit, lineCap: .round))
            }

            var sheen = context
            sheen.blendMode = .colorDodge
            var ring = circle(r * 0.955)
            ring.addPath(circle(r * 0.38))
            // CSS's conic gradient starts at the top; Core Graphics' at the right.
            sheen.fill(ring, with: .conicGradient(Self.sheen, center: center, angle: .degrees(-35 - 90)), style: FillStyle(eoFill: true))

            context.fill(circle(diameter * 0.014), with: .color(Color.vinyl))
            if dark {
                context.stroke(circle(r - 0.5), with: .color(.white.opacity(0.2)), lineWidth: 1)
            }
        }
    }
}

extension Color {
    /// boppin.de's `--vinyl`.
    public static let vinyl = Color(red: 11 / 255, green: 11 / 255, blue: 11 / 255)
}
#endif

import BoppinKit
import Foundation
import Testing

// The expected numbers are what boppin.de's drawDust (../website/src/scripts.ts) places for a 438-pixel record,
// run in Node.
@Test func theDustLiesWhereBoppinDesDoesOnARecordOfTheSameSize() throws {
    let dust = Dust(diameter: 438)
    #expect(abs(dust.scratch.radius - 118.5584025103692) < 1e-9)
    #expect(abs(dust.scratch.start - 0.3892952136511) < 1e-9)
    #expect(abs(dust.scratch.length - 0.0988453816389665) < 1e-9)
    #expect(dust.specks.count == 25)
    let first = try #require(dust.specks.first)
    #expect(abs(first.x - -178.8272425578199) < 1e-9)
    #expect(abs(first.y - -24.24290137362261) < 1e-9)
    #expect(abs(first.radius - 0.3154209587973126) < 1e-9)
    #expect(abs(first.opacity - 0.1892147713713348) < 1e-9)
    let last = try #require(dust.specks.last)
    #expect(abs(last.x - -35.12851780743515) < 1e-9)
    #expect(abs(last.y - -166.20660829202913) < 1e-9)
}

/// Frames a sixtieth of a second apart, for `seconds`, returning the last angle.
private func turn(_ turntable: Turntable, from start: Date, for seconds: Double, goal: Double) -> (
    angle: Double, end: Date
) {
    var now = start
    var angle = turntable.angle(at: now, goal: goal)
    for _ in 0..<Int(seconds * 60) {
        now += 1.0 / 60
        angle = turntable.angle(at: now, goal: goal)
    }
    return (angle, now)
}

@Test func idleTheRecordTurnsTwiceAMinute() {
    let (angle, _) = turn(Turntable(), from: Date(timeIntervalSinceReferenceDate: 0), for: 1, goal: Turntable.idle)
    #expect(abs(angle - 12) < 0.01)
}

@Test func whilePlayingTheRecordSpeedsUpToSixteenTurnsAMinute() {
    let turntable = Turntable()
    let (before, then) = turn(turntable, from: Date(timeIntervalSinceReferenceDate: 0), for: 4, goal: Turntable.playing)
    let (after, _) = turn(turntable, from: then, for: 1, goal: Turntable.playing)
    let degreesASecond = (after - before + 360).truncatingRemainder(dividingBy: 360)
    #expect(abs(degreesASecond - 96) < 1)
}

// The speeds are pinned by ../libs/paste/cases/the-wait.json, whose tests read them through `turnsPerMinute`.
@Test(arguments: [(false, false, 2.0), (false, true, 16.0), (true, false, 25.0), (true, true, 25.0)])
func theRecordTurnsTwiceAMinuteAtRest16TimesAfterATapAnd25WhileItWaits(waiting: Bool, tapped: Bool, turns: Double) {
    #expect(Turntable.turnsPerMinute(waiting: waiting, tapped: tapped) == turns)
}

@Test func whileItWaitsTheRecordSpeedsUpTo25TurnsAMinute() {
    let turntable = Turntable()
    let (before, then) = turn(turntable, from: Date(timeIntervalSinceReferenceDate: 0), for: 4, goal: Turntable.waiting)
    let (after, _) = turn(turntable, from: then, for: 1, goal: Turntable.waiting)
    let degreesASecond = (after - before + 360).truncatingRemainder(dividingBy: 360)
    #expect(abs(degreesASecond - 150) < 1.5)
}

@Test func aLongPauseMovesTheRecordNoMoreThanOneFrame() {
    let turntable = Turntable()
    let start = Date(timeIntervalSinceReferenceDate: 0)
    _ = turntable.angle(at: start, goal: Turntable.idle)
    let angle = turntable.angle(at: start + 600, goal: Turntable.idle)
    #expect(abs(angle - 0.6) < 0.001)
}

@Test func aRecordThatTakesOverCarriesOnAtTheAngleAndSpeedItWasHandedAt() {
    let first = Turntable()
    let (angle, then) = turn(first, from: Date(timeIntervalSinceReferenceDate: 0), for: 4, goal: Turntable.waiting)
    let second = Turntable()
    second.take(from: first)
    #expect(abs(second.angle(at: then, goal: Turntable.waiting) - angle) < 1e-9)
    let (onFirst, _) = turn(first, from: then, for: 1, goal: Turntable.idle)
    let (onSecond, _) = turn(second, from: then, for: 1, goal: Turntable.idle)
    #expect(abs(onFirst - onSecond) < 1e-9)
}

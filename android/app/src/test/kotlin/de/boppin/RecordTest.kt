package de.boppin

import org.junit.Assert.assertEquals
import org.junit.Test

class RecordTest {
    // The expected numbers are what boppin.de's drawDust (../website/src/scripts.ts) places for a 438-pixel record,
    // run in Node.
    @Test
    fun theDustLiesWhereBoppinDesDoesOnARecordOfTheSameSize() {
        val dust = Dust(diameter = 438.0)
        assertEquals(118.5584025103692, dust.scratch.radius, 1e-9)
        assertEquals(0.3892952136511, dust.scratch.start, 1e-9)
        assertEquals(0.0988453816389665, dust.scratch.length, 1e-9)
        assertEquals(25, dust.specks.size)
        val first = dust.specks.first()
        assertEquals(-178.8272425578199, first.x, 1e-9)
        assertEquals(-24.24290137362261, first.y, 1e-9)
        assertEquals(0.3154209587973126, first.radius, 1e-9)
        assertEquals(0.1892147713713348, first.opacity, 1e-9)
        val last = dust.specks.last()
        assertEquals(-35.12851780743515, last.x, 1e-9)
        assertEquals(-166.20660829202913, last.y, 1e-9)
    }

    private fun Turntable.turn(start: Double, seconds: Double, goal: Double): Pair<Double, Double> {
        var now = start
        var angle = angle(now, goal)
        repeat((seconds * 60).toInt()) {
            now += 1.0 / 60
            angle = angle(now, goal)
        }
        return angle to now
    }

    /** Degrees a second once the record has eased to the speed it turns at. */
    private fun degreesASecond(waiting: Boolean, tapped: Boolean): Double {
        val turntable = Turntable()
        val goal = Turntable.turnsPerMinute(waiting = waiting, tapped = tapped)
        val (before, then) = turntable.turn(start = 0.0, seconds = 8.0, goal = goal)
        val (after, _) = turntable.turn(start = then, seconds = 1.0, goal = goal)
        return (after - before + 360) % 360
    }

    @Test
    fun atRestTheRecordTurnsTwiceAMinute() = assertEquals(12.0, degreesASecond(waiting = false, tapped = false), 0.5)

    @Test
    fun afterATapTheRecordTurnsSixteenTimesAMinute() =
        assertEquals(96.0, degreesASecond(waiting = false, tapped = true), 0.5)

    @Test
    fun whileItWaitsTheRecordTurnsTwentyFiveTimesAMinuteTappedOrNot() {
        assertEquals(150.0, degreesASecond(waiting = true, tapped = false), 0.5)
        assertEquals(150.0, degreesASecond(waiting = true, tapped = true), 0.5)
    }

    @Test
    fun aLongPauseMovesTheRecordNoMoreThanOneFrame() {
        val turntable = Turntable()
        turntable.angle(0.0, Turntable.REST)
        assertEquals(0.6, turntable.angle(600.0, Turntable.REST), 0.001)
    }
}

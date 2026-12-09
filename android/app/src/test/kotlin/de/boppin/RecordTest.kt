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

    /** Frames a sixtieth of a second apart, for `seconds` from `start`, returning the last angle and when it was. */
    private fun Turntable.turn(start: Double, seconds: Double, goal: Double): Pair<Double, Double> {
        var now = start
        var angle = angle(now, goal)
        repeat((seconds * 60).toInt()) {
            now += 1.0 / 60
            angle = angle(now, goal)
        }
        return angle to now
    }

    @Test
    fun idleTheRecordTurnsTwiceAMinute() {
        val (angle, _) = Turntable().turn(start = 0.0, seconds = 1.0, goal = Turntable.IDLE)
        assertEquals(12.0, angle, 0.01)
    }

    @Test
    fun whilePlayingTheRecordSpeedsUpToSixteenTurnsAMinute() {
        val turntable = Turntable()
        val (before, then) = turntable.turn(start = 0.0, seconds = 4.0, goal = Turntable.PLAYING)
        val (after, _) = turntable.turn(start = then, seconds = 1.0, goal = Turntable.PLAYING)
        assertEquals(96.0, (after - before + 360) % 360, 1.0)
    }

    @Test
    fun aLongPauseMovesTheRecordNoMoreThanOneFrame() {
        val turntable = Turntable()
        turntable.angle(0.0, Turntable.IDLE)
        assertEquals(0.6, turntable.angle(600.0, Turntable.IDLE), 0.001)
    }
}

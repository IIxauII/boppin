package de.boppin

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The dust on boppin.de's record (`drawDust` in ../website/src/scripts.ts): what shows the black vinyl turning as
 * each speck glints under the still sheen. The same seed every time, so the dust never moves between visits. Places
 * are from the record's centre, in the units its diameter is given in.
 */
class Dust(diameter: Double) {
    /** `start` is in radians, clockwise from the right, as a canvas draws an arc. */
    data class Scratch(val radius: Double, val start: Double, val length: Double)

    data class Speck(val x: Double, val y: Double, val radius: Double, val opacity: Double)

    val scratch: Scratch
    val specks: List<Speck>

    init {
        val random = SeededRandom()
        val r = diameter / 2
        val inner = r * Look.Record.dustInner
        val outer = r * Look.Record.dustOuter
        val radius =
            inner + (Look.Record.scratchPlace + random.next() * Look.Record.scratchPlaceRange) * (outer - inner)
        val start = random.next() * PI * 2
        scratch = Scratch(radius, start, Look.Record.scratchLength + random.next() * Look.Record.scratchLengthRange)
        val count = (PI * (outer * outer - inner * inner) / Look.Record.dustArea).roundToInt()
        specks =
            List(count) {
                val d = sqrt(inner * inner + random.next() * (outer * outer - inner * inner))
                val a = random.next() * PI * 2
                val opacity = Look.Record.speckOpacity + random.next() * Look.Record.speckOpacityRange
                Speck(
                    d * cos(a),
                    d * sin(a),
                    Look.Record.speckRadius +
                        random.next().pow(Look.Record.speckRadiusPower) * Look.Record.speckRadiusRange,
                    opacity
                )
            }
    }

    /** The page's `rand`, bit for bit: JavaScript's int32 sums and `Math.imul` are Int's wrapping ones. */
    private class SeededRandom {
        private var seed = Look.Record.dustSeed

        fun next(): Double {
            seed += 0x6D2B79F5
            var t = (seed xor (seed ushr 15)) * (1 or seed)
            t = (t + ((t xor (t ushr 7)) * (61 or t))) xor t
            return (t xor (t ushr 14)).toUInt().toDouble() / 4_294_967_296
        }
    }
}

/**
 * How fast the record turns, as on boppin.de (`../website/src/turntable.ts`): slowly at rest, faster after a tap, fastest
 * while a paste's wait runs (`../libs/paste/cases/the-wait.json`), easing between them. Ask it for the angle once a frame.
 */
class Turntable {
    private var speed = REST

    /** The angle it was last asked for, so a record that takes over from another starts where that one was. */
    var degrees = 0.0
        private set
    private var last: Double? = null

    /** The angle in degrees at `now`, in seconds, the speed eased towards `goal` since the frame before. */
    fun angle(now: Double, goal: Double): Double {
        // A frame after a pause, such as the app coming back, moves no more than a normal one.
        val dt = (now - (last ?: now)).coerceIn(0.0, Look.Record.speedStepMost / 1000.0)
        last = now
        val tau = (if (goal > speed) Look.Record.speedUp else Look.Record.speedDown) / 1000.0
        speed += (goal - speed) * (1 - exp(-dt / tau))
        degrees = (degrees + speed * 6 * dt) % 360
        return degrees
    }

    companion object {
        /** In turns a minute: at rest and on the Bop page. */
        val REST = Look.Rules.turnsAtRest

        /** A tap means play. */
        val TAP = Look.Rules.turnsTapped

        val WAIT = Look.Rules.turnsWaiting

        /** The speed the record eases towards. A tap during a wait shows once the wait has ended. */
        fun turnsPerMinute(waiting: Boolean, tapped: Boolean): Double = when {
            waiting -> WAIT
            tapped -> TAP
            else -> REST
        }
    }
}

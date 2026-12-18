package de.boppin

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

class Dust(diameter: Double) {
    /** `start` is in radians, clockwise from the right. */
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

    /** The website's `rand` bit for bit: Int wraps as JavaScript's int32 sums and `Math.imul` do. */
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

class Turntable {
    private var speed = REST

    var degrees = 0.0
        private set
    private var last: Double? = null

    /** `now` is in seconds. */
    fun angle(now: Double, goal: Double): Double {
        // Or the record would jump in the first frame after a pause, such as the app coming back.
        val dt = (now - (last ?: now)).coerceIn(0.0, Look.Record.speedStepMost / 1000.0)
        last = now
        val tau = (if (goal > speed) Look.Record.speedUp else Look.Record.speedDown) / 1000.0
        speed += (goal - speed) * (1 - exp(-dt / tau))
        degrees = (degrees + speed * 6 * dt) % 360
        return degrees
    }

    companion object {
        val REST = Look.Rules.turnsAtRest

        val TAP = Look.Rules.turnsTapped

        val WAIT = Look.Rules.turnsWaiting

        fun turnsPerMinute(waiting: Boolean, tapped: Boolean): Double = when {
            waiting -> WAIT
            tapped -> TAP
            else -> REST
        }
    }
}

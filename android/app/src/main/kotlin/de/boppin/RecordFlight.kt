package de.boppin

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.sin

/**
 * The record's way from the first screen into the Bop page's sleeve (#305, "The record"): it rises from its rest to wait
 * in the middle of the screen, at the height and the size it has in the sleeve, and when the bop lands it slides into
 * its half-out place there with a small bounce. A refusal or Back takes it from wherever it is back to its rest. With
 * animations off it doesn't fly: it fades out where it was and in where it goes. Places are in dp in the safe area, as
 * [PasteScreenLayout]'s are; the Bop page's sleeve is drawn in the same area while the keyboard is down.
 */
object RecordFlight {
    /** Where the record waits: centred sideways, at the height and the size it has in the sleeve. */
    fun waiting(screen: PasteScreenLayout.Screen): PasteScreenLayout.Record {
        val sleeve = sleeve(screen)
        val diameter = SleeveSizes.record(sleeve.side)
        return PasteScreenLayout.Record(x = (screen.width - diameter) / 2, y = sleeve.top + SleeveSizes.inset(sleeve.side), diameter = diameter)
    }

    /**
     * Where the Bop page draws its sleeve, as [BopPage] lays it out. In two columns the cover is centred beside the rest,
     * whose height comes with the bop: until then it is taken as no taller than the cover, and the landing makes up the
     * difference.
     */
    fun sleeve(screen: PasteScreenLayout.Screen): SleeveSizes.Place {
        if (screen.width < TWO_COLUMNS_FROM) {
            val column = SleeveSizes.oneColumn(screen.width)
            val side = SleeveSizes.side(column, twoColumns = false)
            return SleeveSizes.Place(left = (screen.width - column) / 2 + (column - side) / 2 - side * SleeveSizes.LEFT_OF_MIDDLE, top = SleeveSizes.ONE_COLUMN_TOP, side = side)
        }
        val column = SleeveSizes.twoColumns(screen.width)
        val page = maxOf(screen.height, SleeveSizes.TWO_COLUMNS_TOP + column + SleeveSizes.TWO_COLUMNS_BOTTOM + SleeveSizes.FOOTER)
        val top = SleeveSizes.TWO_COLUMNS_TOP + (page - SleeveSizes.FOOTER - SleeveSizes.TWO_COLUMNS_TOP - SleeveSizes.TWO_COLUMNS_BOTTOM - column) / 2
        return SleeveSizes.Place(left = (screen.width - column * 2 - SleeveSizes.TWO_COLUMNS_GAP) / 2, top = top, side = column)
    }

    /** The record half out of [sleeve], where the Bop page's record rests. */
    fun halfOut(sleeve: SleeveSizes.Place): PasteScreenLayout.Record =
        SleeveSizes.record(sleeve.side).let { PasteScreenLayout.Record(x = sleeve.left + SleeveSizes.inset(sleeve.side) + it * SleeveSizes.OUT, y = sleeve.top + SleeveSizes.inset(sleeve.side), diameter = it) }

    /** The record as drawn on one frame: where, and how opaque. */
    data class Frame(val place: PasteScreenLayout.Record, val alpha: Float)

    /** A flight from one place to another, by the milliseconds since it started. */
    sealed class Flight {
        protected abstract fun flown(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int): PasteScreenLayout.Record

        protected abstract val flying: Int

        /** How long it takes. With animations off ([still]) it is the fade's, out and in. */
        fun millis(still: Boolean): Int = if (still) 2 * FADE else flying

        fun at(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int, still: Boolean): Frame =
            when {
                millis >= millis(still) -> Frame(to, 1f)
                still -> if (millis < FADE) Frame(from, 1f - millis.toFloat() / FADE) else Frame(to, (millis - FADE).toFloat() / FADE)
                else -> Frame(flown(from, to, millis), 1f)
            }
    }

    /** The rise to the wait, and the way back to the rest. */
    data object Move : Flight() {
        override val flying = 650

        override fun flown(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int) = between(from, to, slideEasing.transform(millis.toFloat() / flying))
    }

    /** The landing: about 0.7 s into the half-out place, and the bounce starting as it nears it. */
    data object Land : Flight() {
        private const val SLIDE = 700
        private const val BOUNCE_FROM = SLIDE * 55 / 100
        private const val BOUNCE = 650

        /** How far the bounce takes the record further in, in record widths. */
        private const val BOUNCE_DEPTH = 0.06f

        override val flying = BOUNCE_FROM + BOUNCE

        override fun flown(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int): PasteScreenLayout.Record {
            val slid = between(from, to, slideEasing.transform((millis.toFloat() / SLIDE).coerceAtMost(1f)))
            val bounce = ((millis - BOUNCE_FROM).toFloat() / BOUNCE).coerceIn(0f, 1f)
            return slid.copy(x = slid.x - to.diameter * BOUNCE_DEPTH * sin(PI * bounce).toFloat())
        }
    }

    private const val FADE = 150

    private fun between(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, fraction: Float) =
        PasteScreenLayout.Record(
            x = from.x + (to.x - from.x) * fraction,
            y = from.y + (to.y - from.y) * fraction,
            diameter = from.diameter + (to.diameter - from.diameter) * fraction,
        )
}

/**
 * boppin.de's `.cover` on the Bop page: the sleeve, and the record half out of it. [BopPage] draws them by these sizes,
 * and the record waits and lands by them ([RecordFlight]).
 */
object SleeveSizes {
    data class Place(val left: Dp, val top: Dp, val side: Dp)

    /** `min(76%, 300px)` of the page's column; in two columns the whole column. */
    fun side(column: Dp, twoColumns: Boolean): Dp = if (twoColumns) minOf(column, 400.dp) else minOf(column * 0.76f, 300.dp)

    fun record(side: Dp): Dp = side * 0.94f

    /** From the sleeve's top and left edges to the record when it is all the way in. */
    fun inset(side: Dp): Dp = side * 0.03f

    /** In one column the sleeve is moved left of the middle by a tenth of its width, so the record has room. */
    const val LEFT_OF_MIDDLE = 0.1f

    /** How far the record is out from behind the sleeve, in record widths: at rest, and turning fast after a tap. */
    const val OUT = 0.26f
    const val OUT_SPINNING = 0.42f

    /** The page's column: 468 dp wide at most, 20 dp in from each side. */
    fun oneColumn(width: Dp): Dp = minOf(width, 468.dp) - 20.dp * 2

    /** Each of the two columns: 400 dp wide at most, 150 dp apart, 32 dp in from each side of at most 1040 dp. */
    fun twoColumns(width: Dp): Dp = minOf(400.dp, (minOf(width, 1040.dp) - 32.dp * 2 - TWO_COLUMNS_GAP) / 2)

    val ONE_COLUMN_TOP = 28.dp
    val TWO_COLUMNS_GAP = 150.dp
    val TWO_COLUMNS_TOP = 48.dp
    val TWO_COLUMNS_BOTTOM = 16.dp

    /** The footer at the default text size: its 44 dp links, and 14 dp under them. */
    val FOOTER = 58.dp
}

/**
 * Where the record goes for what the Paste box is doing, and the cover it carries as its label there: a picked
 * Suggestion's from the pick, a pasted link's once the bop lands, none at rest. A refusal or Back takes it back to its
 * rest with its own label.
 */
data class RecordGoal(val place: Place, val label: String?) {
    enum class Place { Rest, Waiting, Sleeve }

    companion object {
        fun of(state: PasteBox.State): RecordGoal =
            when (state) {
                PasteBox.State.Ready, is PasteBox.State.Refused -> RecordGoal(Place.Rest, label = null)
                is PasteBox.State.Waiting -> RecordGoal(Place.Waiting, label = state.cover)
                is PasteBox.State.Made -> RecordGoal(Place.Sleeve, label = state.bop.cover)
            }
    }
}

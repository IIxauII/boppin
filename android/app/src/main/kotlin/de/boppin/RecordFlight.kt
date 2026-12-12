package de.boppin

import androidx.compose.ui.unit.DpOffset
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.sin

/**
 * The record's way from the first screen into the Bop page's sleeve (#305, "The record"): it rises from its rest to wait
 * in the middle of the screen, at the size it has in the sleeve and no higher, and when the bop lands it slides into
 * its half-out place there with a small bounce. A refusal or Back takes it from wherever it is back to its rest. With
 * animations off it doesn't fly: it fades out where it was and in where it goes. Places are in dp in the safe area, as
 * [PasteScreenLayout]'s are; the Bop page's sleeve is drawn in the same area while the keyboard is down.
 */
object RecordFlight {
    /**
     * Where the record waits: centred sideways, at the size it has in the sleeve, and at its height there where that
     * clears the first screen's top row. On a phone the sleeve is higher, where the record would cover the row's small
     * wordmark: it waits just under the row, as on boppin.de, and the landing takes it up into the sleeve. A Claimed
     * link's wait in two columns has "Opening in …" where the title will come ([title]), which the middle would cover:
     * there the record waits in the sleeve itself, as iOS's does.
     */
    fun waiting(screen: PasteScreenLayout.Screen, claimedLink: Boolean = false): PasteScreenLayout.Record {
        val sleeve = sleeve(screen)
        val diameter = SleeveSizes.record(sleeve.side)
        if (claimedLink && screen.width >= TWO_COLUMNS_FROM) {
            return PasteScreenLayout.Record(x = sleeve.left + SleeveSizes.inset(sleeve.side), y = sleeve.top + SleeveSizes.inset(sleeve.side), diameter = diameter)
        }
        val y = maxOf(sleeve.top + SleeveSizes.inset(sleeve.side), PasteScreenLayout.TOP_ROW + UNDER_THE_TOP_ROW)
        return PasteScreenLayout.Record(x = (screen.width - diameter) / 2, y = y, diameter = diameter)
    }

    private val UNDER_THE_TOP_ROW = 8.dp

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

    /**
     * Where the Bop page's title starts, as [BopPage] lays it out: under the cover in one column, and in two beside it
     * at the cover's middle, the height of the rest being unknown until the bop comes. A Claimed link's "Opening in …"
     * waits there.
     */
    fun title(screen: PasteScreenLayout.Screen): DpOffset {
        val sleeve = sleeve(screen)
        if (screen.width < TWO_COLUMNS_FROM) return DpOffset((screen.width - SleeveSizes.oneColumn(screen.width)) / 2, SleeveSizes.ONE_COLUMN_TOP * 2 + sleeve.side)
        return DpOffset(sleeve.left + sleeve.side + SleeveSizes.TWO_COLUMNS_GAP, sleeve.top + sleeve.side / 2)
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

        /** With animations off, whether it fades in where it goes after fading out where it was. */
        protected abstract val fadesIn: Boolean

        /** How long it takes. With animations off ([still]) it is the fade's. */
        fun millis(still: Boolean): Int =
            when {
                !still -> flying
                fadesIn -> 2 * FADE
                else -> FADE
            }

        fun at(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int, still: Boolean): Frame =
            when {
                still && !fadesIn -> Frame(from, 1f - (millis.toFloat() / FADE).coerceAtMost(1f))
                millis >= millis(still) -> Frame(to, 1f)
                still -> if (millis < FADE) Frame(from, 1f - millis.toFloat() / FADE) else Frame(to, (millis - FADE).toFloat() / FADE)
                else -> Frame(flown(from, to, millis), 1f)
            }
    }

    /** The rise to the wait, and the way back to the rest. */
    data object Move : Flight() {
        override val flying = 650
        override val fadesIn = true

        override fun flown(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int) = between(from, to, slideEasing.transform(millis.toFloat() / flying))
    }

    /**
     * The landing: about 0.7 s into the half-out place, and the bounce starting as it nears it. With animations off the
     * Bop page comes with its own record half out, and this one only fades out where it waited.
     */
    data object Land : Flight() {
        override val fadesIn = false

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

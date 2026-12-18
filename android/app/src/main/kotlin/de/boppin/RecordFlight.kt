package de.boppin

import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.sin

object RecordFlight {
    fun waiting(screen: PasteScreenLayout.Screen): PasteScreenLayout.Record {
        val sleeve = sleeve(screen)
        val diameter = SleeveSizes.record(sleeve.side)
        // On a phone the sleeve is so high that the record would cover the top row's small wordmark.
        val y = maxOf(sleeve.top + SleeveSizes.inset(sleeve.side), PasteScreenLayout.TOP_ROW + UNDER_THE_TOP_ROW)
        return PasteScreenLayout.Record(x = (screen.width - diameter) / 2, y = y, diameter = diameter)
    }

    private val UNDER_THE_TOP_ROW = 8.dp

    /**
     * In two columns the cover is centred beside the rest, whose height comes with the bop: until then it is taken as
     * no taller than the cover, and the landing makes up the difference.
     */
    fun sleeve(screen: PasteScreenLayout.Screen): SleeveSizes.Place {
        if (screen.width < TWO_COLUMNS_FROM) {
            val column = SleeveSizes.oneColumn(screen.width)
            val side = SleeveSizes.side(column, twoColumns = false)
            return SleeveSizes.Place(
                left = (screen.width - column) / 2 + (column - side) / 2 - side * SleeveSizes.LEFT_OF_MIDDLE,
                top = SleeveSizes.ONE_COLUMN_TOP,
                side = side
            )
        }
        val column = SleeveSizes.twoColumns(screen.width)
        val page =
            maxOf(
                screen.height,
                SleeveSizes.TWO_COLUMNS_TOP + column + SleeveSizes.TWO_COLUMNS_BOTTOM + SleeveSizes.FOOTER
            )
        val top =
            SleeveSizes.TWO_COLUMNS_TOP +
                (page - SleeveSizes.FOOTER - SleeveSizes.TWO_COLUMNS_TOP - SleeveSizes.TWO_COLUMNS_BOTTOM - column) / 2
        return SleeveSizes.Place(
            left = (screen.width - column * 2 - SleeveSizes.TWO_COLUMNS_GAP) / 2,
            top = top,
            side = column
        )
    }

    fun halfOut(sleeve: SleeveSizes.Place): PasteScreenLayout.Record = SleeveSizes.record(sleeve.side).let {
        PasteScreenLayout.Record(
            x = sleeve.left + SleeveSizes.inset(sleeve.side) + it * SleeveSizes.OUT,
            y = sleeve.top + SleeveSizes.inset(sleeve.side),
            diameter = it
        )
    }

    data class Frame(val place: PasteScreenLayout.Record, val alpha: Float)

    sealed class Flight {
        protected abstract fun flown(
            from: PasteScreenLayout.Record,
            to: PasteScreenLayout.Record,
            millis: Int
        ): PasteScreenLayout.Record

        protected abstract val flying: Int

        protected abstract val fadesIn: Boolean

        fun millis(still: Boolean): Int = when {
            !still -> flying
            fadesIn -> 2 * FADE
            else -> FADE
        }

        fun at(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int, still: Boolean): Frame =
            when {
                still && !fadesIn -> Frame(from, 1f - (millis.toFloat() / FADE).coerceAtMost(1f))

                millis >= millis(still) -> Frame(to, 1f)

                still ->
                    if (millis <
                        FADE
                    ) {
                        Frame(from, 1f - millis.toFloat() / FADE)
                    } else {
                        Frame(to, (millis - FADE).toFloat() / FADE)
                    }

                else -> Frame(flown(from, to, millis), 1f)
            }
    }

    data object Move : Flight() {
        override val flying = Look.Times.rise
        override val fadesIn = true

        override fun flown(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, millis: Int) =
            between(from, to, Look.Curves.move.transform(millis.toFloat() / flying))
    }

    data object Land : Flight() {
        /** The Bop page comes with its own record already half out. */
        override val fadesIn = false

        private val SLIDE = Look.Times.landing
        private val BOUNCE_FROM = Look.Times.landingBounceFrom
        private val BOUNCE = Look.Times.landingBounce
        private val BOUNCE_DEPTH = Look.Measures.landingBounceDepth

        override val flying = BOUNCE_FROM + BOUNCE

        override fun flown(
            from: PasteScreenLayout.Record,
            to: PasteScreenLayout.Record,
            millis: Int
        ): PasteScreenLayout.Record {
            val slid = between(from, to, Look.Curves.move.transform((millis.toFloat() / SLIDE).coerceAtMost(1f)))
            val bounce = ((millis - BOUNCE_FROM).toFloat() / BOUNCE).coerceIn(0f, 1f)
            return slid.copy(x = slid.x - to.diameter * BOUNCE_DEPTH * sin(PI * bounce).toFloat())
        }
    }

    private val FADE = Look.Times.reduceMotionFade

    private fun between(from: PasteScreenLayout.Record, to: PasteScreenLayout.Record, fraction: Float) =
        PasteScreenLayout.Record(
            x = from.x + (to.x - from.x) * fraction,
            y = from.y + (to.y - from.y) * fraction,
            diameter = from.diameter + (to.diameter - from.diameter) * fraction
        )
}

data class RecordGoal(val place: Place, val label: String?, val labelFrom: CoverTries.Place = CoverTries.Place.Sleeve) {
    enum class Place { Rest, Waiting, Sleeve }

    companion object {
        fun of(state: PasteBox.State): RecordGoal = when (state) {
            PasteBox.State.Ready, is PasteBox.State.Refused -> RecordGoal(Place.Rest, label = null)
            is PasteBox.State.Waiting -> carrying(Place.Waiting, picked = state.cover)
            is PasteBox.State.Made -> carrying(Place.Sleeve, picked = state.picked, bops = state.bop.cover)
        }

        private fun carrying(place: Place, picked: String?, bops: String? = null): RecordGoal =
            if (picked != null) RecordGoal(place, picked, CoverTries.Place.Suggestion) else RecordGoal(place, bops)
    }
}

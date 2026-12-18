package de.boppin

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The expected places are worked out by hand from #305's "Sizes and times" and the Bop page's sleeve. */
class RecordFlightTest {
    private fun assertNear(expected: Dp, actual: Dp, what: String) =
        assertTrue("$what: $actual, expected $expected", (expected - actual).value in -0.5f..0.5f)

    private fun assertNear(expected: PasteScreenLayout.Record, actual: PasteScreenLayout.Record) {
        assertNear(expected.x, actual.x, "x")
        assertNear(expected.y, actual.y, "y")
        assertNear(expected.diameter, actual.diameter, "diameter")
    }

    @Test
    fun onAPhoneTheRecordWaitsInTheMiddleJustUnderTheTopRow() {
        val waiting = RecordFlight.waiting(PasteScreenLayout.Screen(402.dp, 800.dp))
        assertNear(PasteScreenLayout.Record(x = 71.69.dp, y = 64.dp, diameter = 258.61.dp), waiting)
    }

    @Test
    fun onAPhoneTheRecordLandsHalfOutOfTheSleeveToItsLeft() {
        val screen = PasteScreenLayout.Screen(402.dp, 800.dp)
        val sleeve = RecordFlight.sleeve(screen)
        assertNear(35.93.dp, sleeve.left, "the sleeve's left")
        assertNear(28.dp, sleeve.top, "the sleeve's top")
        assertNear(275.12.dp, sleeve.side, "the sleeve's side")
        val waiting = RecordFlight.waiting(screen)
        assertNear(
            19.26.dp,
            waiting.x + waiting.diameter - (sleeve.left + sleeve.side),
            "out of the sleeve while it waits"
        )
        val landed = RecordFlight.halfOut(sleeve)
        assertNear(PasteScreenLayout.Record(x = 111.42.dp, y = 36.25.dp, diameter = 258.61.dp), landed)
        assertNear(39.73.dp, landed.x - waiting.x, "the slide")
        assertNear(27.75.dp, waiting.y - landed.y, "the rise into the sleeve")
    }

    @Test
    fun inTwoColumnsTheRecordWaitsInTheMiddleOfTheWindowAndLandsToTheLeft() {
        val screen = PasteScreenLayout.Screen(1280.dp, 800.dp)
        val waiting = RecordFlight.waiting(screen)
        assertNear(452.dp, waiting.x, "x")
        assertNear(376.dp, waiting.diameter, "diameter")
        val sleeve = RecordFlight.sleeve(screen)
        assertNear(165.dp, sleeve.left, "the sleeve's left")
        assertNear(400.dp, sleeve.side, "the sleeve's side")
        assertNear(185.dp, sleeve.top, "the sleeve's top")
        assertNear(sleeve.top + 12.dp, waiting.y, "at the sleeve's height")
        assertNear(177.24.dp, waiting.x - RecordFlight.halfOut(sleeve).x, "the slide to the left")
    }

    @Test
    fun theRiseTakesTheRecordToWhereItWaitsIn650Ms() {
        val rest = PasteScreenLayout.Record(200.dp, 300.dp, 480.dp)
        val waiting = PasteScreenLayout.Record(72.dp, 36.dp, 258.dp)
        assertEquals(RecordFlight.Frame(rest, 1f), RecordFlight.Move.at(rest, waiting, 0, still = false))
        val halfway = RecordFlight.Move.at(rest, waiting, 325, still = false).place
        assertTrue(
            "past halfway on boppin.de's curve, which starts fast: $halfway",
            halfway.y < 100.dp && halfway.diameter < 300.dp
        )
        assertEquals(RecordFlight.Frame(waiting, 1f), RecordFlight.Move.at(rest, waiting, 650, still = false))
        assertEquals(650, RecordFlight.Move.millis(still = false))
    }

    @Test
    fun theLandingSettlesHalfOutWithASmallBounce() {
        val waiting = PasteScreenLayout.Record(72.dp, 36.dp, 258.dp)
        val halfOut = PasteScreenLayout.Record(131.dp, 36.dp, 258.dp)
        val path =
            (0..RecordFlight.Land.millis(still = false) step 5).map {
                RecordFlight.Land.at(waiting, halfOut, it, still = false).place
            }
        assertEquals(waiting, path.first())
        assertEquals(halfOut, path.last())
        val bounce = path.drop(path.indexOfFirst { it.x > 125.dp })
        assertNear(131.dp - 15.48.dp, bounce.minOf { it.x }, "furthest into the sleeve")
        assertTrue("about a second in all", RecordFlight.Land.millis(still = false) in 950..1100)
    }

    @Test
    fun withAnimationsOffTheRecordFadesOutWhereItWasAndInWhereItGoes() {
        val rest = PasteScreenLayout.Record(200.dp, 300.dp, 480.dp)
        val waiting = PasteScreenLayout.Record(72.dp, 36.dp, 258.dp)
        assertEquals(300, RecordFlight.Move.millis(still = true))
        assertEquals(RecordFlight.Frame(rest, 1f), RecordFlight.Move.at(rest, waiting, 0, still = true))
        assertEquals(RecordFlight.Frame(rest, 0.5f), RecordFlight.Move.at(rest, waiting, 75, still = true))
        assertEquals(RecordFlight.Frame(waiting, 0.5f), RecordFlight.Move.at(rest, waiting, 225, still = true))
        assertEquals(RecordFlight.Frame(waiting, 1f), RecordFlight.Move.at(rest, waiting, 300, still = true))
    }

    @Test
    fun withAnimationsOffTheLandingOnlyFadesTheWaitingRecordOut() {
        val waiting = PasteScreenLayout.Record(72.dp, 36.dp, 258.dp)
        val halfOut = PasteScreenLayout.Record(131.dp, 36.dp, 258.dp)
        assertEquals(150, RecordFlight.Land.millis(still = true))
        assertEquals(RecordFlight.Frame(waiting, 1f), RecordFlight.Land.at(waiting, halfOut, 0, still = true))
        assertEquals(RecordFlight.Frame(waiting, 0.5f), RecordFlight.Land.at(waiting, halfOut, 75, still = true))
        assertEquals(RecordFlight.Frame(waiting, 0f), RecordFlight.Land.at(waiting, halfOut, 150, still = true))
    }
}

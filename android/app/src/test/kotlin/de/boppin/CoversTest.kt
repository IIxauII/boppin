package de.boppin

import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** How the sleeve and a Suggestion try their cover ([CoverTries]), on the test's own clock from the first try. */
class CoversTest {
    @Test
    fun coversAreTriedAsTheRuleCasesSay() {
        val cases = RuleCases.android("bop/cases/covers.json")
        assertTrue(cases.size >= 15)
        for (case in cases) {
            runTest {
                val place =
                    when (val place = case.getValue("for").jsonPrimitive.content) {
                        "Suggestion" -> CoverTries.Place.Suggestion
                        "sleeve" -> CoverTries.Place.Sleeve
                        else -> error("no place $place")
                    }
                val cover = CoverTries(place, address = case.getValue("address").jsonPrimitive.boolean)
                for (step in case.getValue("then").jsonArray.map { it.jsonObject }) {
                    launch {
                        delay(step.getValue("atS").jsonPrimitive.double.seconds)
                        when (val comes = step.getValue("comes").jsonPrimitive.content) {
                            "the cover" -> cover.loaded()
                            "a failure" -> cover.failed()
                            else -> error("no answer $comes")
                        }
                    }
                }
                advanceTimeBy(case.getValue("atS").jsonPrimitive.double.seconds)
                runCurrent()
                val name = case.toString()
                val said =
                    mapOf(
                        CoverShows.EmptySleeve to "the empty sleeve",
                        CoverShows.DrawnRecord to "the drawn record",
                        CoverShows.Cover to "the cover"
                    )
                assertEquals(name, case.getValue("shows").jsonPrimitive.content, said.getValue(cover.shows()))
                assertEquals(name, case.getValue("tries").jsonPrimitive.int, cover.tries)
            }
        }
    }
}

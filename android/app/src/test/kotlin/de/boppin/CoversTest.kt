package de.boppin

import androidx.compose.ui.test.junit4.v2.createComposeRule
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
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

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

@RunWith(RobolectricTestRunner::class)
class CoverLoadSchemeTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun nonHttpsCoverUrlsReturnMissingWithoutInvokingCoil() {
        val rejected = listOf(
            "file:///etc/passwd",
            "content://de.boppin.covers/Ab3dE9xZ.jpg",
            "data:image/png;base64,iVBORw0KGgo=",
            "http://i.scdn.co/image/1",
            "android.resource://de.boppin/drawable/stand_in_cover"
        )
        val loads = mutableListOf<CoverLoad>()
        compose.setContent {
            for (url in rejected) loads += coverLoad(url, CoverTries.Place.Suggestion)
        }
        compose.waitForIdle()
        assertEquals(List(rejected.size) { CoverLoad.Missing }, loads)
    }
}

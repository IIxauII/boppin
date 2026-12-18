package de.boppin

import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.performClick
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class SuggestionsPanelTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createComposeRule()

    private val server = MockWebServer()

    @Before
    fun start() = server.start()

    @After
    fun stop() = server.close()

    /** `../libs/bop/cases/covers.json`: a cover that failed as a Suggestion's isn't tried again as the record's label. */
    @Test
    fun aSongWhoseCoverFailedIsPickedWithoutIt() {
        repeat(3) { server.enqueue(MockResponse.Builder().code(404).build()) }
        val song =
            (Answers.suggestions("words.json") as SuggestionsOutcome.Songs).songs.first().copy(
                cover = server.url("/cover").toString()
            )
        var picked = song
        compose.setContent {
            BoppinTheme { SuggestionsPanel(PasteBox.Panel.Songs(listOf(song)), pick = { picked = it }, pickLink = {}) }
        }
        compose.waitUntil(5_000) {
            compose.onNode(hasText(song.title, substring = true)).performClick()
            picked.cover == null
        }
        assertEquals(song.copy(cover = null), picked)
        assertEquals(Look.Rules.suggestionCoverTries, server.requestCount)
    }
}

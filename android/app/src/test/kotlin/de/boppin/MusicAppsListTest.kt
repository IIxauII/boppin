package de.boppin

import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

private val listed = MusicAppsOutcome.Listed(MusicApps(5, listOf(MusicApp("spotify", "Spotify"))))
private val offline = MusicAppsOutcome.Refused(Refusal.noConnection)
private val refused = MusicAppsOutcome.Refused(Refusal(code = "notBoppinsCountry", canRetry = false))

@RunWith(RobolectricTestRunner::class)
class MusicAppsListTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createComposeRule()

    private val app = RuntimeEnvironment.getApplication()

    @Test
    fun theMusicAppsAreAskedForOnceHoweverOftenTheyAreOpened() =
        runTest {
            var asked = 0
            val list = MusicAppsList(this) {
                asked++
                listed
            }
            list.loadOnce()
            advanceUntilIdle()
            list.loadOnce()
            advanceUntilIdle()
            assertEquals(1, asked)
            assertEquals(listed, list.listed.value)
        }

    @Test
    fun tryAgainAsksAgainAndShowsNothingUntilItIsAnswered() =
        runTest {
            val answers = ArrayDeque(listOf(offline, listed))
            val list = MusicAppsList(this) { answers.removeFirst() }
            list.loadOnce()
            advanceUntilIdle()
            assertEquals(offline, list.listed.value)
            list.load()
            assertNull(list.listed.value)
            advanceUntilIdle()
            assertEquals(listed, list.listed.value)
        }

    private val reads = mutableListOf<CompletableDeferred<MusicAppsOutcome>>()

    private fun heldList() = MusicAppsList(CoroutineScope(Dispatchers.Unconfined)) { CompletableDeferred<MusicAppsOutcome>().also { reads += it }.await() }

    private var list by mutableStateOf(heldList())
    private var settingsOpen by mutableStateOf(false)

    private fun settings() =
        compose.setContent {
            BoppinTheme { key(list) { if (settingsOpen) SettingsScreen(SavedMusicApp(app), list, onBack = {}) } }
        }

    private fun opens(open: Boolean) {
        settingsOpen = open
        compose.waitForIdle()
    }

    private fun answers(read: CompletableDeferred<MusicAppsOutcome>, outcome: MusicAppsOutcome) {
        compose.runOnIdle { read.complete(outcome) }
        compose.waitForIdle()
    }

    private fun shows(matcher: SemanticsMatcher): Boolean = compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty()

    /** To the list itself, on its own page of Settings. */
    private fun goToTheList() {
        if (!shows(hasText("Open links in") and isHeading())) compose.onNodeWithText("Open links in").performClick()
    }

    private fun whatTheListShows(): String {
        goToTheList()
        return when {
            shows(hasText("Spotify")) -> "the list"
            shows(hasText(Texts.says(refused.refusal, app.resources))) -> "the reason"
            shows(SemanticsMatcher.keyIsDefined(SemanticsProperties.ProgressBarRangeInfo)) -> "being read"
            else -> "nothing"
        }
    }

    /** Each case on the real Settings, which opens, closes and opens again over the list the boppin app keeps. */
    @Test
    fun settingsShowsTheListAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/music-app-list.json")
        assertTrue(cases.size >= 11)
        settings()
        for (case in cases) {
            opens(false)
            reads.clear()
            list = heldList()
            for (step in case.getValue("then").jsonArray) {
                when (val comes = step.jsonObject.getValue("comes").jsonPrimitive.content) {
                    "opens" -> opens(true)
                    "closes" -> opens(false)
                    "Try again" -> {
                        goToTheList()
                        compose.onNodeWithText("Try again").performClick()
                    }
                    "the list" -> answers(reads.last(), listed)
                    "no answer" -> answers(reads.last(), offline)
                    "a refusal" -> answers(reads.last(), refused)
                    else -> error("no step $comes")
                }
            }
            val name = case.toString()
            assertEquals(name, case.getValue("shows").jsonPrimitive.content, whatTheListShows())
            assertEquals(name, case.getValue("tryAgain").jsonPrimitive.boolean, shows(hasText("Try again")))
            assertEquals(name, case.getValue("reads").jsonPrimitive.int, reads.size)
        }
    }

    @Test
    fun openedAgainWhileTheListIsBeingReadSettingsReadsItAnewAndDropsTheEarlierAnswer() {
        settings()
        opens(true)
        opens(false)
        opens(true)
        assertEquals(2, reads.size)
        answers(reads.first(), offline)
        assertEquals("being read", whatTheListShows())
        answers(reads.last(), listed)
        assertEquals("the list", whatTheListShows())
    }

    @Test
    fun backFromHowToShareSettingsKeepsItsListAndReadsNoOther() {
        settings()
        opens(true)
        answers(reads.single(), listed)
        compose.onNodeWithText("How to share").performClick()
        compose.onNodeWithText("Done").performClick()
        assertEquals("the list", whatTheListShows())
        assertEquals(1, reads.size)
    }

    @Test
    fun theLastListReadIsKeptWhileTheNextIsReadAndAfterOneThatCouldntBe() =
        runTest {
            val answers = ArrayDeque(listOf(listed, offline))
            val list = MusicAppsList(this) { answers.removeFirst() }
            assertNull(list.lastListed)
            list.load()
            advanceUntilIdle()
            list.load()
            assertEquals(listed.musicApps, list.lastListed)
            advanceUntilIdle()
            assertEquals(offline, list.listed.value)
            assertEquals(listed.musicApps, list.lastListed)
        }
}

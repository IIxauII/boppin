package de.boppin

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private val listed = MusicAppsOutcome.Listed(MusicApps(5, listOf(MusicApp("spotify", "Spotify"))))
private val offline = MusicAppsOutcome.Refused(Refusal.noConnection)
private val refused = MusicAppsOutcome.Refused(Refusal(code = "notBoppinsCountry", canRetry = false))

class MusicAppsListTest {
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

    /** Each case as Settings drives the list: it reads anew as it opens (`SettingsScreen`), and Try again reads again. */
    @Test
    fun settingsShowsTheListAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/music-app-list.json")
        assertTrue(cases.size >= 11)
        for (case in cases) {
            runTest {
                val reads = mutableListOf<CompletableDeferred<MusicAppsOutcome>>()
                val list = MusicAppsList(backgroundScope) { CompletableDeferred<MusicAppsOutcome>().also { reads += it }.await() }
                for (step in case.getValue("then").jsonArray) {
                    when (val comes = step.jsonObject.getValue("comes").jsonPrimitive.content) {
                        "opens", "Try again" -> list.load()
                        "closes" -> Unit
                        "the list" -> reads.last().complete(listed)
                        "no answer" -> reads.last().complete(offline)
                        "a refusal" -> reads.last().complete(refused)
                        else -> error("no step $comes")
                    }
                    runCurrent()
                }
                val name = case.toString()
                val shows = mapOf(ListShown.BeingRead to "being read", ListShown.TheList to "the list", ListShown.TheReason to "the reason", ListShown.Nothing to "nothing")
                assertEquals(name, case.getValue("shows").jsonPrimitive.content, shows.getValue(list.listed.value.shown()))
                assertEquals(name, case.getValue("tryAgain").jsonPrimitive.boolean, list.listed.value.offersTryAgain)
                assertEquals(name, case.getValue("reads").jsonPrimitive.int, reads.size)
            }
        }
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

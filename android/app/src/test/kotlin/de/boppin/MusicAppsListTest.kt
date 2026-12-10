package de.boppin

import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private val listed = MusicAppsOutcome.Listed(MusicApps(5, listOf(MusicApp("spotify", "Spotify"))))
private val offline = MusicAppsOutcome.Refused(Refusal.noConnection)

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
}

package de.boppin

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.emptyFlow
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class PickAMusicAppTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createComposeRule()

    private val app = RuntimeEnvironment.getApplication()
    private val openLinksIn = hasText("Open links in") and isHeading()
    private var listed: MusicAppsOutcome = Answers.musicApps()
    private val settings by lazy { SettingsModel(app) { listed } }
    private val box =
        PasteBox(
            CoroutineScope(Dispatchers.Unconfined),
            makeBop = { awaitCancellation() },
            liveBop = { _, _ -> emptyFlow() }
        )

    private fun askedForAMusicApp() {
        settings.pickAMusicApp()
        compose.setContent { BoppinTheme { PasteScreen(box, settings) } }
        compose.waitForIdle()
    }

    @Test
    fun theMusicAppIsPickedUnderOpenLinksIn() {
        FirstOpen(app, SavedMusicApp(app)).slidesOpened()
        askedForAMusicApp()
        compose.onNode(openLinksIn).assertIsDisplayed()
        compose.onNodeWithText("Deezer").performScrollTo().performClick()
        assertEquals(MusicApp("deezer", "Deezer"), settings.saved.musicApp.value)
        compose.onNodeWithText("Sent a song from another music app?").assertDoesNotExist()
    }

    @Test
    fun setUpOnSlide3OpensSettingsWithTheCardForAndroidsSettingsOpen() {
        askedForAMusicApp()
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Deezer").performScrollTo().performClick()
        compose.onNodeWithText("Set up").performClick()
        compose.onNodeWithText("Links from other music apps").assertIsDisplayed()
        compose.onNodeWithText("Allow it in Android's settings").performScrollTo().assertIsDisplayed()

        compose.onNodeWithText("Open links in").performClick()
        compose.onNodeWithText("Tidal").performScrollTo().performClick()
        compose.onNodeWithText("Allow it in Android's settings").assertDoesNotExist()
        compose.onNodeWithContentDescription("Back").performClick()
        compose.onNodeWithTag("paste-box").assertIsDisplayed()
    }

    /** Android can end the boppin app while slide 3 shows, and there may be no connection when it comes back. */
    @Test
    fun pickedOnSlide2ItIsNotAskedForAgainAfterSlide3ComesBackOffline() {
        val restoration = StateRestorationTester(compose)
        var shown by mutableStateOf(settings)
        settings.pickAMusicApp()
        restoration.setContent { BoppinTheme { PasteScreen(box, shown) } }
        compose.waitForIdle()
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Deezer").performScrollTo().performClick()

        shown = SettingsModel(app) { MusicAppsOutcome.Refused(Refusal.noConnection) }
        restoration.emulateSavedInstanceStateRestore()
        compose.onNodeWithText("Sent a song from another music app?").assertIsDisplayed()
        compose.onNodeWithText("Not now").performClick()
        compose.onNode(openLinksIn).assertDoesNotExist()
        compose.onNodeWithTag("paste-box").assertIsDisplayed()
    }

    @Test
    fun onAFirstOpenItIsPickedOnTheSlidesAndNotAskedForAgain() {
        askedForAMusicApp()
        compose.onNode(openLinksIn).assertDoesNotExist()
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Where should boppin links open?").assertIsDisplayed()
        compose.onNodeWithText("Not now").performClick()
        compose.onNodeWithTag("paste-box").assertIsDisplayed()
        compose.onNode(openLinksIn).assertDoesNotExist()
    }

    @Test
    fun onAFirstOpenWhoseSlidesCantListTheMusicAppsItIsPickedAfterThem() {
        listed = MusicAppsOutcome.Refused(Refusal.noConnection)
        askedForAMusicApp()
        compose.onNodeWithText("Next").performClick()
        compose.onNode(openLinksIn).assertIsDisplayed()
    }

    @Test
    fun aSongOpenedWhileTheSlidesShowIsNotCoveredByThePick() {
        listed = MusicAppsOutcome.Refused(Refusal.noConnection)
        askedForAMusicApp()
        box.arrived("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
        compose.waitForIdle()
        compose.onNodeWithText("Next").performClick()
        compose.onNode(openLinksIn).assertDoesNotExist()
    }
}

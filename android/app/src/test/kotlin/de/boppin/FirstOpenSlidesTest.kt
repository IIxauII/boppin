package de.boppin

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.emptyFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

private val offline = MusicAppsOutcome.Refused(Refusal.noConnection)

/** The first-open slides and "next time?" as a person sees them, on a new install. */
@RunWith(RobolectricTestRunner::class)
class FirstOpenSlidesTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createComposeRule()

    private val app = RuntimeEnvironment.getApplication()
    private val saved = SavedMusicApp(app)
    private val firstOpen = FirstOpen(app, saved)
    private var done = false

    private fun listed(): MusicAppsOutcome = musicAppsOutcome(Answers.file("catalog/answers/saved/v1/music-apps/DE.json").getValue("body").toString())

    private fun slides(ask: suspend () -> MusicAppsOutcome) {
        val musicApps = MusicAppsList(CoroutineScope(Dispatchers.Unconfined), saved, ask)
        compose.setContent { BoppinTheme { FirstOpenSlides(firstOpen, musicApps, done = { done = true }) } }
        compose.onNodeWithText("How to share").assertIsDisplayed()
        compose.onNodeWithText("Tap boppin, and send the link it gives you.").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun offlineSlide2IsSkippedAsIfNotNowWasTapped() {
        slides { offline }
        compose.onNodeWithText("Next").performClick()
        assertTrue(done)
        compose.onNodeWithText("Where should boppin links open?").assertDoesNotExist()
        assertNull(saved.musicApp.value)
    }

    @Test
    fun slide2ListsTheMusicAppsAndAChoiceSavesIt() {
        slides { listed() }
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Where should boppin links open?").assertIsDisplayed()
        assertFalse(done)
        compose.onNodeWithText("Deezer").performScrollTo().performClick()
        assertTrue(done)
        assertEquals(MusicApp("deezer", "Deezer"), saved.musicApp.value)
    }

    @Test
    fun notNowOnSlide2SavesNothing() {
        slides { listed() }
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Not now").performClick()
        assertTrue(done)
        assertNull(saved.musicApp.value)
    }

    /** Next before the music apps are read opens slide 2 on its wait; the connection failing then skips it. */
    @Test
    fun slide2WaitingForTheMusicAppsIsSkippedWhenTheyCantBeRead() {
        val answer = CompletableDeferred<MusicAppsOutcome>()
        slides { answer.await() }
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Where should boppin links open?").assertIsDisplayed()
        assertFalse(done)
        answer.complete(offline)
        compose.waitForIdle()
        assertTrue(done)
    }

    /**
     * The system ending the boppin app during the slides keeps their saved state, as the saved-state restore here does:
     * the person comes back to the slide they were on, not slide 1. The music apps are still being read.
     */
    @Test
    fun theSlidesComeBackOnTheSlideTheSystemEndedThemOn() {
        val restoration = StateRestorationTester(compose)
        val musicApps = MusicAppsList(CoroutineScope(Dispatchers.Unconfined), saved) { awaitCancellation() }
        restoration.setContent { BoppinTheme { FirstOpenSlides(firstOpen, musicApps, done = { done = true }) } }
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Where should boppin links open?").assertIsDisplayed()
        restoration.emulateSavedInstanceStateRestore()
        compose.onNodeWithText("Where should boppin links open?").assertIsDisplayed()
        compose.onNodeWithText("How to share").assertDoesNotExist()
        assertFalse(done)
    }

    @Test
    fun howToShareNamesOpenInBoppin() {
        slides { listed() }
        compose.onNodeWithText("To see the song in boppin first, tap Open in boppin.").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun theMusicAppsOnSlide2HaveANameForAScreenReader() {
        slides { listed() }
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithContentDescription("Music apps").assertExists()
    }

    @Test
    fun nextTimeNamesTheMusicAppAndYesSavesIt() {
        firstOpen.opened(MusicApp("deezer", "Deezer"))
        firstOpen.wentAway()
        firstOpen.cameBack()
        compose.setContent { BoppinTheme { NextTimeCard(firstOpen) } }
        compose.onNodeWithText("Go straight to Deezer next time?").assertIsDisplayed()
        compose.onNodeWithText("Yes, skip it").performClick()
        compose.onNodeWithText("Go straight to Deezer next time?").assertDoesNotExist()
        assertEquals(MusicApp("deezer", "Deezer"), saved.musicApp.value)
    }
}

/** "next time?" under the Maker's Bop page, past the slides. */
@RunWith(RobolectricTestRunner::class)
class NextTimeOnTheBopPageTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val question = "Go straight to Deezer next time?"

    /** Not before [pastTheSlides] has run. */
    private val settings by lazy { SettingsModel(RuntimeEnvironment.getApplication()) }
    private val made = PasteOutcome.Made(Answers.bop("bop/answers/saved/v1/bops/new-song.json"), looking = false)
    private val box = PasteBox(CoroutineScope(Dispatchers.Unconfined), makeBop = { made }, liveBop = { _, _ -> emptyFlow() }, readBop = { made })

    private fun askedOnTheBopPage() {
        compose.setContent { BoppinTheme { PasteScreen(box, settings) } }
        compose.onNodeWithTag("paste-box").performTextInput("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
        compose.waitForIdle()
        settings.firstOpen.opened(MusicApp("deezer", "Deezer"))
        settings.firstOpen.wentAway()
        settings.firstOpen.cameBack()
        compose.onNodeWithText(question).assertIsDisplayed()
    }

    /** Back from the Bop page with the question up dismisses it: the next bop isn't asked about the last one's music app. */
    @Test
    fun leavingTheBopPageDismissesNextTime() {
        askedOnTheBopPage()

        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.onNodeWithTag("paste-box").performTextInput("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")

        compose.onNodeWithText("Never Gonna Give You Up").assertExists()
        compose.onNodeWithText(question).assertDoesNotExist()
        assertNull(settings.saved.musicApp.value)
    }

    @Test
    fun aClaimedLinkToTheSameSongDismissesNextTime() {
        askedOnTheBopPage()

        compose.runOnIdle { box.open(ClaimedLink(made.bop.id, browserOnly = false), savedMusicApp = null) }

        compose.onNodeWithText("Never Gonna Give You Up").assertExists()
        compose.onNodeWithText(question).assertDoesNotExist()
    }
}

package de.boppin

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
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
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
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

    private fun listed(): MusicAppsOutcome = Answers.musicApps()

    private fun slides(ask: suspend () -> MusicAppsOutcome) {
        val musicApps = MusicAppsList(CoroutineScope(Dispatchers.Unconfined), saved, ask)
        compose.setContent {
            BoppinTheme { FirstOpenSlides(firstOpen, musicApps, setUpCatching = {}, done = { done = true }) }
        }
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
        assertEquals(MusicApp("deezer", "Deezer"), saved.musicApp.value)
    }

    @Test
    fun slide3NamesBothWaysToOpenASongInTheMusicAppPickedOnSlide2() {
        slides { listed() }
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Deezer").performScrollTo().performClick()
        compose.onNodeWithText("Sent a song from another music app?").assertIsDisplayed()
        assertFalse(done)
        compose.onNodeWithText("Open in my music app").performScrollTo().assertIsDisplayed()
        compose
            .onNodeWithText("Share the song you were sent, then tap this. It opens in Deezer.")
            .performScrollTo()
            .assertIsDisplayed()
        compose.onNodeWithText("Links from other music apps").performScrollTo().assertIsDisplayed()
        compose.onNode(hasText("opens in Deezer by itself.", substring = true)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Not now").performClick()
        assertTrue(done)
    }

    @Test
    fun notNowOnSlide2SavesNothing() {
        slides { listed() }
        compose.onNodeWithText("Next").performClick()
        compose.onNodeWithText("Not now").performClick()
        assertTrue(done)
        compose.onNodeWithText("Sent a song from another music app?").assertDoesNotExist()
        assertNull(saved.musicApp.value)
    }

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

    /** Android keeps the saved state of an app it ends, and drops it when the person closes the app. */
    @Test
    fun theFirstOpenSlidesOpenAndComeBackAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/first-open-slides.json")
        assertTrue(cases.size >= 10)
        val restoration = StateRestorationTester(compose)
        val box =
            PasteBox(
                CoroutineScope(Dispatchers.Unconfined),
                makeBop = { awaitCancellation() },
                liveBop = { _, _ -> emptyFlow() }
            )
        var settings: SettingsModel? by mutableStateOf(null)
        var task by mutableIntStateOf(0)
        restoration.setContent { settings?.let { key(task) { BoppinTheme { PasteScreen(box, it) } } } }
        for (case in cases) {
            for (file in listOf("first-open", "saved-music-app")) {
                app.getSharedPreferences(file, Context.MODE_PRIVATE).edit().clear().commit()
            }
            var endedByTheSystem = false
            for (step in case.getValue("then").jsonArray) {
                when (val comes = step.jsonObject.getValue("comes").jsonPrimitive.content) {
                    "opens" -> {
                        if (!endedByTheSystem) task++
                        settings = SettingsModel(app) { listed() }
                        if (endedByTheSystem) restoration.emulateSavedInstanceStateRestore()
                    }

                    "Next" -> compose.onNodeWithText("Next").performClick()

                    "Not now" -> compose.onNodeWithText("Not now").performClick()

                    "a music app" -> compose.onNodeWithText("Deezer").performScrollTo().performClick()

                    "the system ends boppin" -> endedByTheSystem = true

                    "the person closes boppin" -> endedByTheSystem = false

                    else -> error("no step $comes")
                }
                compose.waitForIdle()
            }
            val shows =
                when {
                    shows(hasText("How to share")) -> "slide 1"
                    shows(hasText("Where should boppin links open?")) -> "slide 2"
                    shows(hasText("Sent a song from another music app?")) -> "slide 3"
                    shows(hasTestTag("paste-box")) -> "the first screen"
                    else -> "nothing"
                }
            assertEquals(case.toString(), case.getValue("shows").jsonPrimitive.content, shows)
        }
    }

    private fun shows(matcher: SemanticsMatcher): Boolean =
        compose.onAllNodes(matcher).fetchSemanticsNodes().isNotEmpty()

    @Test
    fun howToShareNamesOpenInBoppin() {
        slides { listed() }
        compose
            .onNodeWithText("To see the song in boppin first, tap Open in boppin.")
            .performScrollTo()
            .assertIsDisplayed()
    }

    @Test
    fun onSlide1TheSetupIsNamedButNoLinkLeavesTheSlides() {
        slides { listed() }
        val sent = compose.onNode(hasText("set it up once: Links from other music apps.", substring = true))
        sent.performScrollTo().assertIsDisplayed()
        val links = sent.fetchSemanticsNode().config[SemanticsProperties.Text].flatMap {
            it.getLinkAnnotations(0, it.length)
        }
        assertTrue(links.isEmpty())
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

@RunWith(RobolectricTestRunner::class)
class NextTimeOnTheBopPageTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val question = "Go straight to Deezer next time?"

    /** Lazy, as [pastTheSlides] has to run first. */
    private val settings by lazy { SettingsModel(RuntimeEnvironment.getApplication()) }
    private val made = PasteOutcome.Made(Answers.bop("bop/answers/saved/v1/bops/new-song.json"), looking = false)
    private val box =
        PasteBox(
            CoroutineScope(Dispatchers.Unconfined),
            makeBop = { made },
            liveBop = { _, _ -> emptyFlow() },
            readBop = { made }
        )

    private fun askedOnTheBopPage() {
        compose.setContent { BoppinTheme { PasteScreen(box, settings) } }
        compose.onNodeWithTag("paste-box").performTextInput("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")
        compose.waitForIdle()
        settings.firstOpen.opened(MusicApp("deezer", "Deezer"))
        settings.firstOpen.wentAway()
        settings.firstOpen.cameBack()
        compose.onNodeWithText(question).assertIsDisplayed()
    }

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

        compose.runOnIdle { box.open(ClaimedLink(made.bop.id, neverAutoOpens = false), savedMusicApp = null) }

        compose.onNodeWithText("Never Gonna Give You Up").assertExists()
        compose.onNodeWithText(question).assertDoesNotExist()
    }
}

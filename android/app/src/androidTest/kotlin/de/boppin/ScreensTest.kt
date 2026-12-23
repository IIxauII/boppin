package de.boppin

import android.os.SystemClock
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performFirstLinkClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import okhttp3.OkHttpClient
import okhttp3.Request
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestRule
import org.junit.runner.Description
import org.junit.runner.RunWith
import org.junit.runners.model.Statement

@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class ScreensTest {
    @get:Rule(order = 0)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 1)
    val language = TheTestsLanguage()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<MainActivity>()

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    @Before
    fun theEmulatorIsAtTheLargestText() {
        if (!largestText) return
        val fontScale = InstrumentationRegistry.getInstrumentation().targetContext.resources.configuration.fontScale
        check(fontScale >= 2f) { "the pass at the largest text size runs at font scale $fontScale, not 2" }
    }

    @Test
    fun theStandInServesTheSavedAnswers() {
        if (picturesOnly) return
        val request = Request.Builder().url("${BuildConfig.API_BASE}/api/v1/music-apps").build()
        OkHttpClient().newCall(request).execute().use { assertEquals(200, it.code) }
    }

    @Test
    @LargestText
    @WideWindow
    fun thePasteBoxEmpty() {
        compose.onNodeWithContentDescription(Boppin.NAME).assertIsDisplayed()
        compose.capture("paste-box")
    }

    @Test
    @LargestText
    @WideWindow
    fun aWaitWithThePasteBoxHoldingThePaste() {
        compose.paste("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(waitSaying("bopping"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasText("bopping", substring = true)).assertDoesNotExist()
        compose.capture("paste-box-wait")
        if (picturesOnly) return

        shell("input keyevent KEYCODE_BACK")
        compose.waitUntilDoesNotExist(waitSaying("bopping"), 5_000)
        compose.onNodeWithTag("paste-box").assert(hasText("https://stand-in.test/bop/v1/bops/answers-after-20-s"))
        assertTrue("boppin was left", !compose.activity.isFinishing)
    }

    @Test
    @LargestText
    @WideWindow
    fun aWaitWithAPickedSuggestionsCoverAsTheLabel() {
        val box = compose.onNodeWithTag("paste-box")
        box.performClick()
        compose.waitForTheKeyboard()
        box.performTextInput("stand-in.test/paste/v1/suggestions/slow")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), ANSWER_TIMEOUT_MILLIS)
        compose.onNodeWithText("Never Gonna Give You Up").performClick()
        compose.waitUntilAtLeastOneExists(waitSaying("bopping"), ANSWER_TIMEOUT_MILLIS)
        compose.waitForTheKeyboardToGo()
        compose.capture("paste-box-wait-pick")
        if (picturesOnly) return

        shell("input keyevent KEYCODE_BACK")
        compose.waitUntilDoesNotExist(waitSaying("bopping"), 5_000)
    }

    @Test
    @LargestText
    fun aRefusalAboveThePasteBox() {
        compose.paste("paste/v1/bops/not-a-source-music-app")
        compose.waitUntilAtLeastOneExists(hasText("Tidal links", substring = true), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasText("Try again")).assertDoesNotExist()
        compose.capture("paste-box-refusal")
    }

    @Test
    @LargestText
    fun aRefusalWithTryAgain() {
        compose.paste("paste/v1/bops/look-failed")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("paste-box-refusal-try-again")
    }

    @Test
    @LargestText
    @WideWindow
    fun theMakersBopPage() {
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), ANSWER_TIMEOUT_MILLIS)
        compose.waitUntilDoesNotExist(hasTestTag("paste-box"), 5_000)
        compose.onNode(hasContentDescription("Copy link")).assertIsDisplayed()
        compose.onNode(hasContentDescription("Share")).assertIsDisplayed()
        assertEquals("records on the Bop page", 1, compose.onAllNodesWithTag("record").fetchSemanticsNodes().size)
        compose.capture("bop-page-maker")
    }

    @Test
    @LargestText
    @WideWindow
    fun aClaimedLinksWaitWithoutASavedMusicApp() {
        compose.openClaimedLink("HeldRead")
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasText("Opening in", substring = true)).assertDoesNotExist()
        compose.capture("claimed-link-waiting")
    }

    @Test
    @LargestText
    fun theFirstScreenAfterAClaimedLinkFoundNoConnection() {
        compose.openClaimedLink("NoAnswer")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        compose.onNodeWithTag("paste-box").assert(hasText(""))
        compose.capture("claimed-link-refused-no-connection")
    }

    @Test
    @LargestText
    fun theFirstScreenAfterAClaimedLinksBopIsMissing() {
        compose.openClaimedLink("AAAAAAAA")
        compose.waitUntilAtLeastOneExists(
            hasText("That boppin link doesn't exist any more.", substring = true),
            ANSWER_TIMEOUT_MILLIS
        )
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        compose.onNode(hasText("Try again")).assertDoesNotExist()
        compose.capture("claimed-link-refused-missing-bop")
    }

    @Test
    @LargestText
    @WideWindow
    fun theReceiversBopPage() {
        compose.openClaimedLink("Ab3dE9xZ")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), ANSWER_TIMEOUT_MILLIS)
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        compose.onNode(hasContentDescription("Copy link")).assertIsDisplayed()
        assertEquals("records on the Bop page", 1, compose.onAllNodesWithTag("record").fetchSemanticsNodes().size)
        compose.capture("bop-page-receiver")
    }

    @Test
    @LargestText
    fun thePasteBoxWithSuggestions() {
        val box = compose.onNodeWithTag("paste-box")
        box.performClick()
        compose.waitForTheKeyboard()
        box.performTextInput("vangelis blade")
        compose.waitUntilAtLeastOneExists(hasText("Blade Runner Blues"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("paste-box-suggestions")
        if (picturesOnly) return

        compose.onNodeWithText("Love Theme").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription("Copy link"), ANSWER_TIMEOUT_MILLIS)
    }

    @Test
    @LargestText
    fun theBopPageWithMoreAppsOpen() {
        compose.paste("bop/v1/bops/unknown-music-app")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Napster"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasContentDescription("Deezer", substring = true)).assertDoesNotExist()
        compose.onNodeWithText("More apps").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Deezer"), 5_000)
        compose.onNodeWithText("Privacy and terms").performScrollTo()
        // To the very end, so the picture is the same however far a scroll carries.
        compose.onNode(hasScrollAction()).performTouchInput { swipeUp() }
        compose.capture("bop-page-more-apps")
    }

    @Test
    fun settingsSetsAndClearsTheSavedMusicApp() {
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasContentDescription("Open in Deezer")).assertExists()
        compose.onNode(hasContentDescription("Tidal search")).assertDoesNotExist()

        backToTheFirstScreen()
        compose.openSettings()
        compose.onNode(hasText("Open links in")).assertIsDisplayed()
        compose.onNode(hasText("Ask each time")).assertIsDisplayed()
        compose.onNode(hasText("Privacy and terms")).assertIsDisplayed()
        compose.capture("settings")

        compose.onNodeWithText("Open links in").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Tidal"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("settings-open-links-in")
        if (picturesOnly) return
        compose.onNodeWithText("Tidal").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
        compose.onNode(hasText("Tidal")).assertIsDisplayed()
        compose.onNode(hasText("Ask each time")).assertDoesNotExist()

        compose.onNodeWithContentDescription("Back").performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription(Boppin.NAME), 5_000)
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Tidal search"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasContentDescription("Open in Deezer")).assertDoesNotExist()

        backToTheFirstScreen()
        compose.openSettings()
        compose.onNodeWithText("Open links in").performClick()
        compose.onNodeWithText("Ask each time").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
        compose.onNode(hasText("Ask each time")).assertIsDisplayed()
        compose.onNodeWithContentDescription("Back").performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription(Boppin.NAME), 5_000)
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Deezer"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasContentDescription("Tidal search")).assertDoesNotExist()
    }

    @Test
    fun settingsFromThePasteScreen() {
        if (picturesOnly) return
        compose.openSettings()
        compose.onNodeWithText("Open links in").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Tidal"), ANSWER_TIMEOUT_MILLIS)
        compose.onNodeWithText("Tidal").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
        compose.onNodeWithContentDescription("Back").performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription(Boppin.NAME), 5_000)

        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Tidal search"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasContentDescription("Open in Deezer")).assertDoesNotExist()
    }

    @Test
    @LargestText
    @NewPerson
    fun theFirstOpenSlides() = capturesTheFirstOpenSlides()

    @Test
    @LargestText
    @NewPerson
    @InGerman
    fun theFirstOpenSlidesInGerman() = capturesTheFirstOpenSlides()

    private fun capturesTheFirstOpenSlides() {
        checkShownIn(language.language, compose.activity)
        compose.waitUntilAtLeastOneExists(hasText(compose.text(R.string.howToShare)), 5_000)
        compose.onNodeWithText(compose.text(R.string.howToShareTapBoppin)).assertExists()
        compose.capture("first-open-how-to-share-${language.language}")
        compose.onNodeWithText(compose.text(R.string.next)).performClick()
        compose.waitUntilAtLeastOneExists(hasText(compose.text(R.string.whereLinksOpen)), 5_000)
        compose.waitUntilAtLeastOneExists(hasText("Deezer"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("first-open-where-links-open-${language.language}")
        compose.onNodeWithText("Deezer").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasText(compose.text(R.string.sentASongTitle)), 5_000)
        compose.capture("first-open-sent-a-song-${language.language}")
        if (picturesOnly) return

        compose.onNodeWithText(compose.text(R.string.setUp)).performClick()
        compose.waitUntilAtLeastOneExists(hasText(compose.text(R.string.catchingAllowInSettings)), 5_000)
        compose.onNodeWithText(compose.text(R.string.catchingOpenSettings)).performScrollTo().assertIsDisplayed()
    }

    @Test
    @LargestText
    fun howToShare() = capturesHowToShare()

    @Test
    @LargestText
    @InGerman
    fun howToShareInGerman() = capturesHowToShare()

    private fun capturesHowToShare() {
        checkShownIn(language.language, compose.activity)
        compose.openSettings()
        compose.onNodeWithText(compose.text(R.string.howToShare)).performClick()
        compose.waitUntilAtLeastOneExists(hasText(compose.text(R.string.done)), 5_000)
        val sentASong = compose.onNode(hasText(compose.text(R.string.catchingTitle), substring = true))
        sentASong.performScrollTo()
        compose.capture("how-to-share-${language.language}")
        if (picturesOnly) return

        sentASong.performFirstLinkClick()
        compose.waitUntilAtLeastOneExists(hasText(compose.text(R.string.catchingTitle)) and isToggleable(), 5_000)
    }

    @Test
    fun howToShareFromTheBopPageAndSettings() {
        if (picturesOnly) return
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), ANSWER_TIMEOUT_MILLIS)
        compose.onNodeWithText("How to share").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasText("Tap boppin, and send the link it gives you."), 5_000)
        compose.onNodeWithText("Done").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)
        compose.onNode(hasText("Settings")).assertDoesNotExist()

        backToTheFirstScreen()
        compose.openSettings()
        compose.onNodeWithText("How to share").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Tap boppin, and send the link it gives you."), 5_000)
        compose.onNodeWithText("Done").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
    }

    @Test
    @LargestText
    fun nextTimeIsAskedOnceOnComingBackFromAMusicApp() {
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Deezer"), ANSWER_TIMEOUT_MILLIS)
        val question = hasText("Go straight to Deezer next time?")

        compose.onNode(hasContentDescription("Open in Deezer")).performScrollTo().performClick()
        leaveAndComeBack()
        compose.waitUntilAtLeastOneExists(question, 10_000)
        compose.capture("next-time")
        if (picturesOnly) return
        compose.onNodeWithText("Not now").performClick()
        compose.waitUntilDoesNotExist(question, 5_000)

        compose.onNode(hasContentDescription("Open in Deezer")).performScrollTo().performClick()
        leaveAndComeBack()
        compose.waitForIdle()
        compose.onNode(question).assertDoesNotExist()
    }

    private fun leaveAndComeBack() {
        val activity = compose.activity
        // The emulator has no internet, so the music app's link may open nothing and leave boppin on the screen.
        shell("input keyevent KEYCODE_HOME")
        waitFor(activity, Lifecycle.State.CREATED)
        val app = InstrumentationRegistry.getInstrumentation().targetContext.packageName
        shell(
            "am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $app/de.boppin.MainActivity"
        )
        waitFor(activity, Lifecycle.State.RESUMED)
    }

    /** `ActivityScenario`'s state isn't used, as reading it throws while a stop or a start is under way. */
    private fun waitFor(activity: MainActivity, state: Lifecycle.State) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        var current = Lifecycle.State.INITIALIZED
        val deadline = SystemClock.uptimeMillis() + 30_000
        while (SystemClock.uptimeMillis() < deadline) {
            instrumentation.runOnMainSync { current = activity.lifecycle.currentState }
            if (current == state) return
            Thread.sleep(100)
        }
        assertTrue("the activity is $current, not $state", current == state)
    }

    private fun backToTheFirstScreen() {
        shell("input keyevent KEYCODE_BACK")
        compose.waitUntilAtLeastOneExists(hasContentDescription(Boppin.NAME), 5_000)
    }
}

@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class DeezerSaved

@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class NewPerson

/** A rule, as a `@Before` would run only once the activity rule has started the boppin app. */
class PastTheSlides : TestRule {
    override fun apply(base: Statement, description: Description): Statement = object : Statement() {
        override fun evaluate() {
            if (description.getAnnotation(NewPerson::class.java) == null) {
                val app = InstrumentationRegistry.getInstrumentation().targetContext
                FirstOpen(app, SavedMusicApp(app)).slidesOpened()
            }
            if (description.getAnnotation(DeezerSaved::class.java) != null) {
                SavedMusicApp(InstrumentationRegistry.getInstrumentation().targetContext).save(
                    MusicApp("deezer", "Deezer")
                )
            }
            base.evaluate()
        }
    }
}

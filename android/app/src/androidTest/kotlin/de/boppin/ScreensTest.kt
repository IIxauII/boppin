package de.boppin

import android.app.ActivityManager
import android.os.SystemClock
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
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
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestRule
import org.junit.runner.Description
import org.junit.runner.RunWith
import org.junit.runners.model.Statement

/**
 * The boppin app's screens, for the Android Screens workflow to compare with the references
 * `references.txt` names. A screen added to the boppin app gets a `capture` here.
 *
 * On a PR the workflow runs every test light, and once more dark for the pictures alone: a tap does
 * in dark what it does in light, so a test with steps after its last `capture` leaves them with
 * `if (picturesOnly) return`. Each test starts the boppin app as if newly installed (`app/build.gradle.kts`), but
 * past the first-open slides unless it is marked [NewPerson].
 * A third pass, light, on a tablet, runs only the tests marked [WideWindow].
 *
 * A fourth, light at the largest text size, runs only the tests marked [LargestText]: those of the Paste box,
 * the Bop page and the Share entry. Its pictures are looked at, never compared. Every pass checks each screen's
 * accessibility as it is taken (`AccessibilityChecks.kt`).
 *
 * The Android Devices workflow runs them all light on Android 8 (API 26), the oldest the boppin app takes. A step
 * Android 8 can't take is left out by its API level with the reason beside it, as `waitForAFrameOnScreen` in
 * `Capture.kt` does: never silently.
 */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class ScreensTest {
    @get:Rule(order = 0)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<MainActivity>()

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    /**
     * The workflow sets the largest text size on the emulator before the tests: without it, the pass would take and
     * check the screens at the default size and pass.
     */
    @Before
    fun theEmulatorIsAtTheLargestText() {
        if (!largestText) return
        val fontScale = InstrumentationRegistry.getInstrumentation().targetContext.resources.configuration.fontScale
        check(fontScale >= 2f) { "the pass at the largest text size runs at font scale $fontScale, not 2" }
    }

    /** Proves the run's plumbing: a screen that reads the API reads the saved answers from the stand-in. */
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

    /**
     * A wait: the keyboard dropped, the box at its rest holding the paste, greyed, the wordmark small in the top row and
     * no words on the screen; the record waits in the middle, just under the top row, and tells a screen reader
     * "bopping". In a large window it waits in the middle of the window, at the sleeve's height. The stand-in holds the
     * answer 20 s, so the picture is taken well before the give-up at 15 s. The system's Back then stops the wait and
     * stays in boppin, the paste back in full ink.
     */
    @Test
    @LargestText
    @WideWindow
    fun aWaitWithThePasteBoxHoldingThePaste() {
        compose.paste("bop/v1/bops/answers-after-20-s")
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), ANSWER_TIMEOUT_MILLIS)
        compose.waitForTheKeyboardToGo()
        compose.onNode(hasText("bopping", substring = true)).assertDoesNotExist()
        compose.capture("paste-box-wait")
        if (picturesOnly) return

        shell("input keyevent KEYCODE_BACK")
        compose.waitUntilDoesNotExist(hasContentDescription("bopping"), 5_000)
        compose.onNodeWithTag("paste-box").assert(hasText("https://stand-in.test/bop/v1/bops/answers-after-20-s"))
        assertTrue("boppin was left", !compose.activity.isFinishing)
    }

    /**
     * A picked Suggestion's wait: the song's cover is the record's label from the pick, and the box holds the typed
     * words, greyed. They name the stand-in's hand-written Suggestion whose song is held 20 s
     * (`../libs/paste/answers/by-hand/v1/suggestions/slow.json`).
     */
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
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), ANSWER_TIMEOUT_MILLIS)
        compose.waitForTheKeyboardToGo()
        compose.capture("paste-box-wait-pick")
        if (picturesOnly) return

        shell("input keyevent KEYCODE_BACK")
        compose.waitUntilDoesNotExist(hasContentDescription("bopping"), 5_000)
    }

    /** The note just above the box at its rest, the record and the wordmark back at their rest, and no Try again: trying again can't help. */
    @Test
    @LargestText
    fun aRefusalAboveThePasteBox() {
        compose.paste("paste/v1/bops/not-a-source-music-app")
        compose.waitUntilAtLeastOneExists(hasText("Tidal links", substring = true), ANSWER_TIMEOUT_MILLIS)
        compose.waitForTheKeyboardToGo()
        compose.onNode(hasText("Try again")).assertDoesNotExist()
        compose.capture("paste-box-refusal")
    }

    /** A refusal trying again can help with: Try again under the reason. */
    @Test
    @LargestText
    fun aRefusalWithTryAgain() {
        compose.paste("paste/v1/bops/look-failed")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        compose.waitForTheKeyboardToGo()
        compose.capture("paste-box-refusal-try-again")
    }

    /**
     * The Maker's Bop page once the record has landed: one record, half out of the sleeve, the Paste box gone. In a large
     * window, in the left column's sleeve.
     */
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

    /**
     * A Claimed link's wait: its screen over the first screen and the record waiting alone above it, telling a screen
     * reader "bopping". With a Saved music app it looks the same, and says "Opening in …" (#358). The stand-in holds
     * the read 8 s (`../libs/bop/answers/by-hand/v1/bops/read/held.json`).
     */
    @Test
    @LargestText
    @WideWindow
    fun aClaimedLinksWaitWithoutASavedMusicApp() {
        compose.openClaimedLink("HeldRead")
        compose.waitUntilAtLeastOneExists(hasContentDescription("bopping"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasText("Opening in", substring = true)).assertDoesNotExist()
        compose.capture("claimed-link-waiting")
    }

    /**
     * A Claimed link with no answer at all: its screen goes by itself, and the first screen's note says there is no
     * connection, with Try again, above the empty box (`../libs/bop/answers/by-hand/v1/bops/read/no-answer.json`).
     */
    @Test
    @LargestText
    fun theFirstScreenAfterAClaimedLinkFoundNoConnection() {
        compose.openClaimedLink("NoAnswer")
        compose.waitUntilAtLeastOneExists(hasText("Try again"), ANSWER_TIMEOUT_MILLIS)
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        compose.onNodeWithTag("paste-box").assert(hasText(""))
        compose.capture("claimed-link-refused-no-connection")
    }

    /** A missing bop: the reason and what to paste instead, and no Try again, which can't help. */
    @Test
    @LargestText
    fun theFirstScreenAfterAClaimedLinksBopIsMissing() {
        compose.openClaimedLink("AAAAAAAA")
        compose.waitUntilAtLeastOneExists(hasText("That boppin link doesn't exist any more.", substring = true), ANSWER_TIMEOUT_MILLIS)
        compose.waitUntilDoesNotExist(hasTestTag("claimed-link"), 5_000)
        compose.onNode(hasText("Try again")).assertDoesNotExist()
        compose.capture("claimed-link-refused-missing-bop")
    }

    /**
     * The Receiver's Bop page, reached through a Claimed link with no Saved music app, so nothing is Auto-opened: Copy
     * link stands back, as it does for anyone but the Maker.
     */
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

    /**
     * Words get five Suggestions above the box riding the keyboard, and picking the last, at the top, lands on the
     * Maker's Bop page. The words go in as one edit, which the box reads as a paste: words are asked for either way. They
     * name the stand-in's saved answer for
     * `POST /api/v1/suggestions` (`../libs/paste/answers/saved/v1/suggestions/vangelis-blade.json`), so the box shows
     * words a person would type.
     */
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

    /**
     * A music app no boppin app has a mark for shows in its place with the neutral mark and its name, and More apps
     * opens in place to show the rest, the footer under them.
     */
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

    /**
     * Settings from the Bop page's footer: the Saved music app set there moves to the front of the Bop page's music apps
     * once back returns to it, and Ask each time clears it. The bop shows five music apps, Tidal, a search link, sixth
     * behind More apps.
     */
    @Test
    fun settingsSetsAndClearsTheSavedMusicApp() {
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasContentDescription("Open in Deezer")).assertExists()
        compose.onNode(hasContentDescription("Tidal search")).assertDoesNotExist()

        openSettings()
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
        compose.waitUntilAtLeastOneExists(hasContentDescription("Tidal search"), 5_000)
        compose.onNode(hasContentDescription("Open in Deezer")).assertDoesNotExist()

        openSettings()
        compose.onNodeWithText("Open links in").performClick()
        compose.onNodeWithText("Ask each time").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
        compose.onNode(hasText("Ask each time")).assertIsDisplayed()
        compose.onNodeWithContentDescription("Back").performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription("Open in Deezer"), 5_000)
        compose.onNode(hasContentDescription("Tidal search")).assertDoesNotExist()
    }

    /**
     * The gear opens Settings before any paste, back returns to the Paste box, and the Saved music app set there leads
     * the next bop's music apps. Its screens are those of the test above.
     */
    @Test
    fun settingsFromThePasteScreen() {
        if (picturesOnly) return
        compose.onNodeWithContentDescription("Settings").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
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

    /** A new person's first open: how to share, then where boppin links open, left with Not now. */
    @Test
    @NewPerson
    fun theFirstOpenSlides() {
        compose.waitUntilAtLeastOneExists(hasText("How to share"), 5_000)
        compose.onNodeWithText("Tap boppin, and send the link it gives you.").assertExists()
        compose.capture("first-open-how-to-share")
        compose.onNodeWithText("Next").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Where should boppin links open?"), 5_000)
        compose.waitUntilAtLeastOneExists(hasText("Deezer"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("first-open-where-links-open")
        if (picturesOnly) return

        compose.onNodeWithText("Not now").performClick()
        compose.waitUntilAtLeastOneExists(hasContentDescription(Boppin.NAME), 5_000)
        compose.onNodeWithTag("paste-box").assertIsDisplayed()
    }

    /** How to share opens slide 1 alone from the Bop page's footer and from Settings, and Done returns to each. */
    @Test
    fun howToShareFromTheBopPageAndSettings() {
        if (picturesOnly) return
        compose.paste("bop/v1/bops/new-song")
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), ANSWER_TIMEOUT_MILLIS)
        compose.onNodeWithText("How to share").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasText("Tap boppin, and send the link it gives you."), 5_000)
        compose.onNodeWithText("Done").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Never Gonna Give You Up"), 5_000)

        openSettings()
        compose.onNodeWithText("How to share").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Tap boppin, and send the link it gives you."), 5_000)
        compose.onNodeWithText("Done").performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
    }

    /**
     * Coming back from the first music app opened asks "next time?"; coming back from the next one doesn't, after Not
     * now. No real music app is installed, only the test APK's stand-in Deezer, which nothing approves for the link: from
     * Android 12 the link opens the browser, and on Android 11 and lower, where an unapproved link two apps claim asks
     * which one, the system's "Open with" sheet. Home takes boppin off the screen either way, and the launcher's intent
     * brings it back as a person's tap on its icon would.
     */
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

    /**
     * The launcher's intent comes back to boppin's screen because MainActivity is `singleTask`: Android ends what was
     * opened on top of it in its task, such as Android 8's "Open with" sheet. With a standard launch mode it only brings
     * the task forward, the sheet still on top and the screen STARTED under it, never RESUMED.
     */
    private fun leaveAndComeBack() {
        val activity = compose.activity
        shell("input keyevent KEYCODE_HOME")
        waitFor(activity, Lifecycle.State.CREATED)
        val app = InstrumentationRegistry.getInstrumentation().targetContext.packageName
        shell("am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n $app/de.boppin.MainActivity")
        waitFor(activity, Lifecycle.State.RESUMED)
    }

    /** The activity's own state, not `ActivityScenario`'s: that one throws while a stop or a start is under way. */
    private fun waitFor(activity: MainActivity, state: Lifecycle.State) {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        var current = Lifecycle.State.INITIALIZED
        val deadline = SystemClock.uptimeMillis() + 30_000
        while (SystemClock.uptimeMillis() < deadline) {
            instrumentation.runOnMainSync { current = activity.lifecycle.currentState }
            if (current == state) return
            Thread.sleep(100)
        }
        fail("the activity is $current, not $state; on top of its task: ${topOfItsTask(activity)}")
    }

    private fun topOfItsTask(activity: MainActivity): String? =
        activity.getSystemService(ActivityManager::class.java).appTasks.mapNotNull { it.taskInfo }
            .firstOrNull { it.baseActivity?.className == MainActivity::class.java.name }
            ?.topActivity?.flattenToShortString()

    private fun openSettings() {
        compose.onNodeWithText("Settings").performScrollTo().performClick()
        compose.waitUntilAtLeastOneExists(hasText("Source code"), 5_000)
    }
}

/** A test whose person has Deezer as their Saved music app from the start, as Settings keeps it. */
@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class DeezerSaved

/** A test that starts the boppin app as a new person, on the first-open slides. */
@Retention(AnnotationRetention.RUNTIME)
@Target(AnnotationTarget.FUNCTION)
annotation class NewPerson

/**
 * Every test but one marked [NewPerson] starts past the first-open slides, as on every open but the first, and one
 * marked [DeezerSaved] with its Saved music app. A rule, so it runs after the orchestrator cleared the app's data and
 * before the boppin app starts.
 */
class PastTheSlides : TestRule {
    override fun apply(base: Statement, description: Description): Statement =
        object : Statement() {
            override fun evaluate() {
                if (description.getAnnotation(NewPerson::class.java) == null) {
                    val app = InstrumentationRegistry.getInstrumentation().targetContext
                    FirstOpen(app, SavedMusicApp(app)).slidesOpened()
                }
                if (description.getAnnotation(DeezerSaved::class.java) != null) {
                    SavedMusicApp(InstrumentationRegistry.getInstrumentation().targetContext).save(MusicApp("deezer", "Deezer"))
                }
                base.evaluate()
            }
        }
}

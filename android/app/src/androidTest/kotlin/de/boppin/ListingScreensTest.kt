package de.boppin

import android.app.LocaleManager
import android.os.Build
import android.os.LocaleList
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.AndroidComposeTestRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestRule
import org.junit.runner.RunWith

/**
 * The store listing's two screens of the boppin app, Song search and the Bop page for "Blade Runner Blues" by Vangelis,
 * in English and German, for `../tools/listing/` to lay out (spec #54), as iOS's `storeListingsScreens` takes them. The
 * stand-in serves the song from the saved answers, and every cover is boppin's missing-cover drawing
 * ([screensRunShowsNoCover]): the listing may show no album cover. Light, and with no status bar, as every picture
 * `capture` takes is of the boppin app's window alone. Taken and compared as `ScreensTest`'s are, whose head says what
 * a test must do; here, not there, since each test sets the boppin app's language before it starts the app.
 *
 * Only the light pass on the newest Android takes them: the listing's screens are light, and Android 8, which the
 * Android Devices workflow runs, has no language of the app's own (Android 13 brought it).
 */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class ListingScreensTest {
    private var scenario: ActivityScenario<MainActivity>? = null

    @get:Rule
    val compose =
        AndroidComposeTestRule<TestRule, MainActivity>(
            activityRule = TestRule { base, _ -> base },
            activityProvider = {
                var activity: MainActivity? = null
                checkNotNull(scenario) { "the boppin app isn't started yet" }.onActivity { activity = it }
                checkNotNull(activity)
            }
        )

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    /**
     * The language goes with the app's data too, which the orchestrator clears before each test (Android's
     * `PackageConfigPersister.onPackageDataCleared`): a test that ended before this leaves no German to the next.
     */
    @After
    fun backToTheSystemsLanguage() {
        scenario?.close()
        screensRunShowsNoCover = false
        if (Build.VERSION.SDK_INT >=
            Build.VERSION_CODES.TIRAMISU
        ) {
            localeManager().applicationLocales = LocaleList.getEmptyLocaleList()
        }
    }

    @Test
    fun songSearchInEnglish() = songSearch("en")

    @Test
    fun songSearchInGerman() = songSearch("de")

    @Test
    fun bopPageInEnglish() = bopPage("en")

    @Test
    fun bopPageInGerman() = bopPage("de")

    /**
     * Five Suggestions for words a person would type, the stand-in's saved answer for them
     * (`../libs/paste/answers/saved/v1/suggestions/vangelis-blade.json`), with the keyboard dragged away, as a person
     * would to see them all: the Paste box back at its rest, the Suggestions above it.
     */
    private fun songSearch(language: String) {
        start(language)
        val box = compose.onNodeWithTag("paste-box")
        box.performClick()
        compose.waitForTheKeyboard()
        box.performTextInput("vangelis blade")
        compose.waitUntilAtLeastOneExists(hasText("Blade Runner Blues"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasText("Love Theme")).assertExists()
        // Up, so the rows, which open on those next to the box, stay where they are while the drag puts the keyboard away.
        val songs = compose.onNode(hasContentDescription(compose.activity.getString(R.string.songSearchListLabel)))
        var drags = 0
        while (keyboardUp() && drags++ < 3) {
            songs.performTouchInput { swipeUp() }
            compose.waitForTheKeyboardToGo()
        }
        assertFalse("dragging the Suggestions left the keyboard up", keyboardUp())
        compose.onNode(hasText("Blade Runner Blues")).assertExists()
        compose.capture("listing-song-search-$language")
    }

    /**
     * The Maker's Bop page for the song (`../libs/bop/answers/saved/v1/bops/store-listing-song.json`): the sleeve, the
     * title, Copy and Share, its five music apps and More apps, closed, scrolled up just far enough to show all of it.
     */
    private fun bopPage(language: String) {
        start(language)
        compose.paste("bop/v1/bops/store-listing-song")
        compose.waitUntilAtLeastOneExists(hasText("Blade Runner Blues"), ANSWER_TIMEOUT_MILLIS)
        compose.waitUntilDoesNotExist(hasTestTag("paste-box"), 5_000)
        compose.onNodeWithText(compose.activity.getString(R.string.moreMusicApps)).performScrollTo()
        val tidal = compose.activity.getString(R.string.searchIn, "Tidal")
        compose.onNode(hasContentDescription(tidal)).assertDoesNotExist()
        compose.capture("listing-bop-page-$language")
    }

    /** Starts the boppin app past the first-open slides, in [language], drawing no cover. */
    private fun start(language: String) {
        assumeTrue("the store listing's screens are light", theme == "light")
        assumeTrue(
            "Android 13 brought a language of the app's own",
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
        )
        val app = InstrumentationRegistry.getInstrumentation().targetContext
        FirstOpen(app, SavedMusicApp(app)).slidesOpened()
        localeManager().applicationLocales = LocaleList.forLanguageTags(language)
        screensRunShowsNoCover = true
        scenario = ActivityScenario.launch(MainActivity::class.java)
        val shown = compose.activity.resources.configuration.locales[0].language
        check(shown == language) { "the boppin app started in $shown, not $language" }
    }

    private fun localeManager(): LocaleManager =
        InstrumentationRegistry.getInstrumentation().targetContext.getSystemService(LocaleManager::class.java)

    private fun keyboardUp(): Boolean {
        var up = false
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            up =
                ViewCompat.getRootWindowInsets(compose.activity.window.decorView)?.isVisible(
                    WindowInsetsCompat.Type.ime()
                ) ==
                true
        }
        return up
    }
}

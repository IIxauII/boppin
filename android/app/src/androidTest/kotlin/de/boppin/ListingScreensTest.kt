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

    private fun songSearch(language: String) {
        start(language)
        val box = compose.onNodeWithTag("paste-box")
        box.performClick()
        compose.waitForTheKeyboard()
        box.performTextInput("vangelis blade")
        compose.waitUntilAtLeastOneExists(hasText("Blade Runner Blues"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasText("Love Theme")).assertExists()
        // Up, since the rows open on those next to the box: a drag down would move them.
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

    private fun start(language: String) {
        assumeTrue("the store listing's screens are light", theme == "light")
        assumeTrue(
            "Android 13 brought a language of the app's own",
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
        )
        val app = InstrumentationRegistry.getInstrumentation().targetContext
        FirstOpen(app, SavedMusicApp(app)).slidesOpened()
        localeManager().applicationLocales = LocaleList.forLanguageTags(language)
        // The store listing may show no album cover.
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

package de.boppin

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performFirstLinkClick
import androidx.compose.ui.test.performScrollTo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class SettingsScreenTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createComposeRule()

    private val app = RuntimeEnvironment.getApplication()

    private fun settings() {
        val saved = SavedMusicApp(app)
        val musicApps =
            MusicAppsList(CoroutineScope(Dispatchers.Unconfined), saved) {
                MusicAppsOutcome.Refused(Refusal.noConnection)
            }
        compose.setContent { BoppinTheme { SettingsScreen(saved, musicApps, onBack = {}) } }
    }

    @Test
    fun howToShareLeadsToTheSwitchForLinksFromOtherMusicApps() {
        settings()
        compose.onNodeWithText("How to share").performClick()
        compose.onNode(hasText("Tap Open in my music app.", substring = true)).performScrollTo().assertIsDisplayed()
        compose.onNode(hasText("Links from other music apps", substring = true)).performFirstLinkClick()
        compose.onNodeWithText("Done").assertDoesNotExist()
        compose.onNode(hasText("Links from other music apps") and isToggleable()).assertIsDisplayed()
    }

    private fun paneTitled(title: String) = SemanticsMatcher.expectValue(SemanticsProperties.PaneTitle, title)

    @Test
    fun settingsOpensOnItsBackAndItsRowsWithNoTitle() {
        settings()
        compose.onNodeWithContentDescription("Back").assertIsDisplayed()
        compose.onNodeWithText("Open links in").assertIsDisplayed()
        compose.onNode(hasText("Settings")).assertDoesNotExist()
        compose.onNode(isHeading()).assertDoesNotExist()
    }

    @Test
    fun talkBackStillHearsSettings() {
        settings()
        compose.onNode(paneTitled("Settings")).assertExists()
    }

    @Test
    fun openLinksInKeepsItsTitle() {
        settings()
        compose.onNodeWithText("Open links in").performClick()
        compose.onNode(hasText("Open links in") and isHeading()).assertIsDisplayed()
        compose.onNode(paneTitled("Settings")).assertDoesNotExist()
    }

    @Test
    fun theVersionShowsWithItsBuildNumber() {
        settings()
        compose
            .onNodeWithText(versionShown(BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE))
            .performScrollTo()
            .assertIsDisplayed()
    }

    @Test
    fun theVersionIsShownAsTheRuleCasesSay() {
        val cases = RuleCases.android("catalog/cases/version.json")
        assertTrue(cases.size >= 2)
        for (case in cases) {
            val shown =
                versionShown(case.getValue("version").jsonPrimitive.content, case.getValue("build").jsonPrimitive.int)
            assertEquals(case.getValue("shows").jsonPrimitive.content, shown)
        }
    }

    @Test
    fun withNoAnswerTheListShowsTryAgainAlone() {
        settings()
        compose.onNodeWithText("Open links in").performClick()
        compose.onNodeWithText("Try again").assertIsDisplayed()
        compose.onNode(hasText("No connection", substring = true)).assertDoesNotExist()
    }

    @Test
    fun theListOfMusicAppsHasANameForAScreenReader() {
        settings()
        compose.onNodeWithText("Open links in").performClick()
        compose.onNodeWithContentDescription("Music apps").assertExists()
    }
}

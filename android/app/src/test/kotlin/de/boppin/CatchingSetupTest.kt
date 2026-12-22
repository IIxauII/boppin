package de.boppin

import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.lifecycle.Lifecycle
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val ROW = "Links from other music apps"

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port")
class CatchingSetupTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val saved = SavedMusicApp(RuntimeEnvironment.getApplication())
    private var added: Set<String> = emptySet()

    private fun settings(fontScale: Float = 1f, listed: MusicAppsOutcome = Answers.musicApps()) {
        val musicApps = MusicAppsList(CoroutineScope(Dispatchers.Unconfined), saved) { listed }
        compose.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.FontScale(fontScale)) {
                BoppinTheme {
                    SettingsScreen(saved, musicApps, onBack = {}, readOpenByDefault = { openByDefault(added) })
                }
            }
        }
    }

    private fun setupPage(fontScale: Float = 1f, listed: MusicAppsOutcome = Answers.musicApps()) {
        settings(fontScale, listed)
        compose.onNodeWithText(ROW).performScrollTo().performClick()
        compose.onNode(hasText(ROW) and isHeading()).assertIsDisplayed()
    }

    private fun comeBackToTheFront() {
        compose.activityRule.scenario.moveToState(Lifecycle.State.CREATED)
        compose.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)
        compose.waitForIdle()
    }

    /** What a screen reader stops at, top to bottom, each with all it reads. */
    private fun read(): List<String> = compose
        .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.Text))
        .fetchSemanticsNodes()
        .map { node ->
            val said = node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()
            (said + node.config[SemanticsProperties.Text].map { it.text }).joinToString(", ")
        }

    @Test
    fun theRowIsReadWithItsState() {
        settings()
        assertTrue("${read()}", "$ROW, Off" in read())
    }

    @Test
    fun theRowsStateIsReadAgainWhenTheBoppinAppComesBackToTheFront() {
        settings()
        for ((now, state) in listOf(
            setOf("tidal.com") to "One step left",
            everyLinkHost to "On",
            emptySet<String>() to "Off"
        )) {
            added = now
            comeBackToTheFront()
            compose.onNode(hasText(ROW) and hasText(state)).assertIsDisplayed()
        }
    }

    @Test
    fun theSetupPageFollowsTheStateToo() {
        setupPage()
        compose.onNodeWithContentDescription("Done", substring = true).assertDoesNotExist()
        added = everyLinkHost
        comeBackToTheFront()
        compose.onNode(hasText("Tap Add link") and hasSaid("Done")).assertIsDisplayed()
        compose.onNode(hasText("Tidal") and hasText("Added")).performScrollTo().assertIsDisplayed()
    }

    private fun hasSaid(description: String) = SemanticsMatcher("says $description") {
        description in it.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()
    }

    @Test
    fun withNoSavedMusicAppTheSetupPageAsksForOneFirst() {
        setupPage()
        compose.onNode(hasText("opens in your music app.", substring = true)).assertIsDisplayed()
        compose.onNode(hasText("1") and hasText("Pick your music app")).assertIsDisplayed()
        compose.onNodeWithText("Open links in").performClick()
        compose.onNodeWithText("Deezer").performScrollTo().performClick()

        compose.onNode(hasText("opens in Deezer.", substring = true)).assertIsDisplayed()
        compose.onNodeWithText("Pick your music app").assertDoesNotExist()
        compose.onNode(hasText("1") and hasText("Tap Add link")).assertIsDisplayed()
    }

    @Test
    fun openByDefaultOpensAndroidsPageForBoppinsLinks() {
        setupPage()
        compose.onNodeWithText("Open by default").performClick()
        val opened = checkNotNull(shadowOf(compose.activity).nextStartedActivity)
        assertEquals(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, opened.action)
        assertEquals("package:${compose.activity.packageName}", opened.dataString)
    }

    @Test
    fun theStepsAreReadInOrderEachWithItsButton() {
        setupPage()
        val steps = read().filter { it.first().isDigit() || it == "Open links in" || it == "Open by default" }
        assertEquals(
            listOf(
                "1, Pick your music app, Songs you're sent open in it.",
                "Open links in",
                "2, Tap Add link, You'll find it on the page this button opens.",
                "Open by default",
                "3, Tick every address, then Add, " +
                    "Grey ones belong to a music app on this phone, which keeps its links."
            ),
            steps
        )
    }

    @Test
    fun eachMusicAppIsListedAsAddedOrNot() {
        added = setOf("deezer.com", "www.deezer.com", "music.apple.com")
        setupPage()
        val listed = read().filter { it.endsWith("dded") }
        assertEquals(MusicAppLinkHosts.BY_MUSIC_APP.size, listed.size)
        assertTrue("$listed", "Deezer, Added" in listed)
        assertTrue("$listed", "Apple Music, Not added" in listed)
    }

    @Test
    fun aMusicAppWhoseLinksThisBoppinCantCatchIsNotListed() {
        val newer = MusicApps(5, listOf(MusicApp("tidal", "Tidal"), MusicApp("napster", "Napster")))
        setupPage(listed = MusicAppsOutcome.Listed(newer))
        compose.onNodeWithText("Tidal").assertExists()
        compose.onNodeWithText("Napster").assertDoesNotExist()
    }

    @Test
    fun withoutTheListTheStepsAreStillThere() {
        setupPage(listed = MusicAppsOutcome.Refused(Refusal.noConnection))
        compose.onNodeWithText("Open by default").assertIsDisplayed()
        compose.onNodeWithText("Try again").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun atTheLargestTextTheRowGrowsAndThePageScrollsToItsEnd() {
        settings(fontScale = 2f)
        val row = compose.onNode(hasText(ROW)).performScrollTo().fetchSemanticsNode()
        val density = compose.activity.resources.displayMetrics.density
        assertTrue("the row is ${row.size.height / density} dp high", row.size.height > 56 * density)
        compose.onNodeWithText(ROW).performClick()
        compose.onNode(hasScrollAction() and hasAnyDescendant(hasText("Tap Add link"))).assertExists()
        val last = read().last()
        compose.onNode(hasText(last.substringBefore(","))).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun backLeadsToSettings() {
        setupPage()
        compose.onNodeWithContentDescription("Back").performClick()
        compose.onNodeWithText("Source code").performScrollTo().assertIsDisplayed()
    }
}

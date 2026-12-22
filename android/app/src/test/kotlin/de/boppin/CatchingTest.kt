package de.boppin

import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.lifecycle.Lifecycle
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val CARD = "Allow it in Android's settings"
private const val ADD_ALL = "Tap Add link, tick every address, then tap Add."
private const val MISSING = "Add the missing addresses"

@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port")
class CatchingTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val app = RuntimeEnvironment.getApplication()
    private val saved = SavedMusicApp(app)
    private var added: Set<String> = emptySet()
    private var linkHandlingAllowed = true

    private fun settings(savedMusicApp: MusicApp? = MusicApp("deezer", "Deezer"), fontScale: Float = 1f) {
        savedMusicApp?.let(saved::save)
        val musicApps = MusicAppsList(CoroutineScope(Dispatchers.Unconfined), saved) { Answers.musicApps() }
        compose.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.FontScale(fontScale)) {
                BoppinTheme {
                    SettingsScreen(
                        saved,
                        musicApps,
                        onBack = {},
                        readOpenByDefault = { openByDefault(added, linkHandlingAllowed = linkHandlingAllowed) }
                    )
                }
            }
        }
    }

    private fun switch(): SemanticsNodeInteraction =
        compose.onNode(hasText("Links from other music apps") and isToggleable())

    private fun comeBackToTheFrontWith(nowAdded: Set<String>) {
        added = nowAdded
        compose.activityRule.scenario.moveToState(Lifecycle.State.CREATED)
        compose.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)
        compose.waitForIdle()
    }

    @Test
    fun itCanBeSwitchedOnOnlyOnceAMusicAppIsPicked() {
        added = everyLinkHost
        settings(savedMusicApp = null)
        switch().assertIsNotEnabled().assertIsOff()
        compose.onNodeWithText("Pick a music app under “Open links in” first.").assertExists()

        compose.onNodeWithText("Open links in").performClick()
        compose.onNodeWithText("Deezer").performScrollTo().performClick()
        switch().assertIsEnabled().assertIsOn()
        compose.onNode(hasText("opens in Deezer.", substring = true)).assertIsDisplayed()
    }

    @Test
    fun switchingItOnSaysWhatToDoAndOpensAndroidsPageForBoppinsLinks() {
        settings()
        switch().assertIsOff().performClick()
        switch().assertIsOff()
        compose.onNodeWithText(CARD).assertIsDisplayed()
        compose.onNodeWithText(ADD_ALL).assertIsDisplayed()

        compose.onNodeWithText("Open Settings").performClick()
        val opened = checkNotNull(shadowOf(compose.activity).nextStartedActivity)
        assertEquals(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, opened.action)
        assertEquals("package:${compose.activity.packageName}", opened.dataString)
    }

    @Test
    fun itIsReadAgainWhenTheBoppinAppComesBackToTheFront() {
        settings()
        switch().performClick()
        comeBackToTheFrontWith(emptySet())
        switch().assertIsOff()
        compose.onNodeWithText(CARD).assertIsDisplayed()

        comeBackToTheFrontWith(everyLinkHost)
        switch().assertIsOn()
        compose.onNodeWithText(CARD).assertDoesNotExist()
        compose.onNodeWithText(MISSING).assertDoesNotExist()

        comeBackToTheFrontWith(emptySet())
        switch().assertIsOff()
        compose.onNodeWithText(CARD).assertDoesNotExist()
    }

    @Test
    fun switchedOffBeforeItIsStillOffInSettingsOpenedLater() {
        added = everyLinkHost
        CatchingSwitch(app).off = true
        settings()
        switch().assertIsOff()
    }

    @Test
    fun withSomeAddressesMissingItIsOnAndOffersToAddThem() {
        settings()
        switch().performClick()
        comeBackToTheFrontWith(setOf("tidal.com"))
        switch().assertIsOn()
        compose.onNodeWithText(CARD).assertDoesNotExist()

        compose.onNodeWithText(MISSING).performClick()
        compose.onNodeWithText(CARD).assertIsDisplayed()
        compose.onNodeWithText("Not now").performClick()
        compose.onNodeWithText(CARD).assertDoesNotExist()
        compose.onNodeWithText(MISSING).assertIsDisplayed()
    }

    @Test
    fun switchedOffItStaysOffAndSwitchedOnAgainNeedsNothingInAndroidsSettings() {
        added = everyLinkHost
        settings()
        switch().assertIsOn().performClick()
        switch().assertIsOff()
        assertTrue(CatchingSwitch(app).off)
        comeBackToTheFrontWith(everyLinkHost)
        switch().assertIsOff().performClick()
        switch().assertIsOn()
        assertFalse(CatchingSwitch(app).off)
        compose.onNodeWithText(CARD).assertDoesNotExist()
        assertNull(shadowOf(compose.activity).nextStartedActivity)
    }

    @Test
    fun whereAndroidLetsBoppinOpenNoLinksTheCardSaysToAllowThatFirst() {
        added = everyLinkHost
        linkHandlingAllowed = false
        settings()
        switch().assertIsOff().performClick()
        compose
            .onNodeWithText("Let boppin open links there. Then tap Add link, tick every address, and tap Add.")
            .assertIsDisplayed()
    }

    @Test
    fun atTheLargestTextTheCardsLastButtonIsReached() {
        settings(fontScale = 2f)
        switch().performScrollTo().performClick()
        compose.onNodeWithText("Not now").performScrollTo().assertIsDisplayed()
    }
}

package de.boppin

import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import org.junit.After
import org.junit.Assert.assertNotNull
import org.junit.Assume.assumeFalse
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class CatchingSetupScreensTest {
    @get:Rule(order = 0)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 1)
    val language = TheTestsLanguage()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<MainActivity>()

    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val boppin = instrumentation.targetContext.packageName

    @Before
    fun reachTheStandIn() = letTheAppReachTheStandIn()

    /** The one music app that comes with the emulator. */
    @Before
    fun youTubeMusicKeepsItsLinks() {
        approveClaim(YOUTUBE_MUSIC, "music.youtube.com")
    }

    @After
    fun takeTheAddressesBack() {
        for (host in everyLinkHost) removeAddress(boppin, host)
    }

    @Test
    @LargestText
    fun withNoSavedMusicApp() {
        compose.openSettings()
        openTheSetupPage()
        capturesTheSetupPage("none-saved")
    }

    @Test
    @LargestText
    @InGerman
    fun withNoSavedMusicAppInGerman() {
        compose.openSettings()
        openTheSetupPage()
        capturesTheSetupPage("none-saved")
    }

    @Test
    @LargestText
    @DeezerSaved
    fun off() = capturesTheRowAndTheSetupPage("off", R.string.catchingOff)

    @Test
    @LargestText
    @DeezerSaved
    @InGerman
    fun offInGerman() = capturesTheRowAndTheSetupPage("off", R.string.catchingOff)

    @Test
    @LargestText
    @DeezerSaved
    fun oneStepLeft() {
        addTwoMusicApps()
        capturesTheRowAndTheSetupPage("one-step-left", R.string.catchingOneStepLeft)
    }

    @Test
    @LargestText
    @DeezerSaved
    @InGerman
    fun oneStepLeftInGerman() {
        addTwoMusicApps()
        capturesTheRowAndTheSetupPage("one-step-left", R.string.catchingOneStepLeft)
    }

    @Test
    @LargestText
    @DeezerSaved
    fun on() {
        addEveryAddressButYouTubeMusics()
        capturesTheRowAndTheSetupPage("on", R.string.catchingOn)
    }

    @Test
    @LargestText
    @DeezerSaved
    @InGerman
    fun onInGerman() {
        addEveryAddressButYouTubeMusics()
        capturesTheRowAndTheSetupPage("on", R.string.catchingOn)
    }

    @Test
    fun openByDefaultOpensAndroidsPageAndTheRowIsReadAgainOnTheWayBack() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        val device = UiDevice.getInstance(instrumentation)
        compose.openSettings()
        openTheSetupPage()
        compose.onNodeWithText("Open by default").performClick()
        assertNotNull("Android's page didn't open", device.wait(Until.findObject(By.text("Add link")), 30_000))
        lookAt("open-by-default")
        addTwoMusicApps()
        device.pressBack()
        compose.waitUntilAtLeastOneExists(hasText("One step left"), ANSWER_TIMEOUT_MILLIS)
        compose.onNode(hasText("Apple Music") and hasText("Added")).performScrollTo().assertIsDisplayed()
        compose.onNode(hasText("Tidal") and hasText("Not added")).performScrollTo().assertIsDisplayed()
        compose.onNodeWithContentDescription("Back").performClick()
        compose.onNode(hasText("Links from other music apps") and hasText("One step left")).assertIsDisplayed()
    }

    @Test
    fun aMusicAppSwitchedOffInAndroidsSettingsKeepsNoAddress() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        addEveryAddressButYouTubeMusics()
        shell("pm disable-user --user 0 $YOUTUBE_MUSIC")
        try {
            compose.openSettings()
            compose.onNode(hasText("Links from other music apps") and hasText("One step left")).assertIsDisplayed()
        } finally {
            shell("pm enable --user 0 $YOUTUBE_MUSIC")
        }
    }

    private fun addTwoMusicApps() {
        for (id in listOf("apple", "amazon")) {
            for (host in MusicAppLinkHosts.BY_MUSIC_APP.getValue(id)) addAddress(boppin, host)
        }
    }

    private fun addEveryAddressButYouTubeMusics() {
        for (host in everyLinkHost - "music.youtube.com") addAddress(boppin, host)
    }

    private fun capturesTheRowAndTheSetupPage(name: String, state: Int) {
        compose.openSettings()
        compose.onNode(hasText(text(R.string.catchingTitle)) and hasText(text(state))).assertIsDisplayed()
        compose.capture("settings-links-$name-${language.language}")
        openTheSetupPage()
        capturesTheSetupPage(name)
    }

    private fun capturesTheSetupPage(name: String) {
        checkShownIn(language.language, compose.activity)
        compose.waitUntilAtLeastOneExists(hasText("Tidal"), ANSWER_TIMEOUT_MILLIS)
        compose.capture("links-setup-$name-${language.language}")
        compose.onNodeWithText("QQ Music").performScrollTo().assertIsDisplayed()
    }

    private fun openTheSetupPage() {
        compose.onNodeWithText(text(R.string.catchingTitle)).performClick()
        compose.waitUntilAtLeastOneExists(hasText(text(R.string.catchingTitle)) and isHeading(), 5_000)
    }

    private fun text(id: Int): String = compose.activity.getString(id)
}

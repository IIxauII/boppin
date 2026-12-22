package de.boppin

import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isOff
import androidx.compose.ui.test.isOn
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.createAndroidComposeRule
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
class CatchingScreensTest {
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
        CatchingSwitch(instrumentation.targetContext).off = false
    }

    @Test
    @LargestText
    @DeezerSaved
    fun switchingItOn() = capturesTheCard()

    @Test
    @LargestText
    @DeezerSaved
    @InGerman
    fun switchingItOnInGerman() = capturesTheCard()

    @Test
    @LargestText
    @DeezerSaved
    fun someMissing() = capturesSomeMissing()

    @Test
    @LargestText
    @DeezerSaved
    @InGerman
    fun someMissingInGerman() = capturesSomeMissing()

    @Test
    @LargestText
    @DeezerSaved
    fun on() = capturesItOn()

    @Test
    @LargestText
    @DeezerSaved
    @InGerman
    fun onInGerman() = capturesItOn()

    @Test
    @LargestText
    @InGerman
    fun withNoSavedMusicAppInGerman() {
        openSettings()
        switch().assertIsNotEnabled()
        captures("none-saved")
    }

    @Test
    @DeezerSaved
    fun itGoesOnOnTheWayBackFromAndroidsPageAndOffInBoppin() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        val device = UiDevice.getInstance(instrumentation)
        openSettings()
        switch().performClick()
        compose.onNodeWithText("Open Settings").performScrollTo().performClick()
        assertNotNull("Android's page didn't open", device.wait(Until.findObject(By.text("Add link")), 30_000))
        lookAt("open-by-default")
        addEveryAddressButYouTubeMusics()
        device.pressBack()
        compose.waitUntilAtLeastOneExists(isToggleable() and isOn(), ANSWER_TIMEOUT_MILLIS)
        compose.onNodeWithText("Open Settings").assertDoesNotExist()
        compose.onNodeWithText("Add the missing addresses").assertDoesNotExist()
        switch().performClick()
        compose.waitUntilAtLeastOneExists(isToggleable() and isOff(), 5_000)
    }

    @Test
    @DeezerSaved
    fun aMusicAppSwitchedOffInAndroidsSettingsKeepsNoAddress() {
        assumeFalse("a dark pass takes pictures alone", picturesOnly)
        addEveryAddressButYouTubeMusics()
        shell("pm disable-user --user 0 $YOUTUBE_MUSIC")
        try {
            openSettings()
            compose.onNodeWithText("Add the missing addresses").assertIsDisplayed()
        } finally {
            shell("pm enable --user 0 $YOUTUBE_MUSIC")
        }
    }

    private fun capturesTheCard() {
        openSettings()
        switch().performClick()
        compose.waitUntilAtLeastOneExists(hasText(text(R.string.catchingAddAll)), 5_000)
        captures("allow")
        compose.onNodeWithText(text(R.string.notNow)).performScrollTo().assertIsDisplayed()
    }

    private fun capturesSomeMissing() {
        for (host in MusicAppLinkHosts.BY_MUSIC_APP.getValue("apple")) addAddress(boppin, host)
        openSettings()
        compose.onNodeWithText(text(R.string.catchingAddMissing)).performScrollTo().assertIsDisplayed()
        captures("some-missing")
    }

    private fun capturesItOn() {
        addEveryAddressButYouTubeMusics()
        openSettings()
        compose.onNode(isToggleable() and isOn()).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.catchingAddMissing)).assertDoesNotExist()
        captures("on")
    }

    private fun addEveryAddressButYouTubeMusics() {
        for (host in everyLinkHost - "music.youtube.com") addAddress(boppin, host)
    }

    private fun openSettings() {
        compose.openSettings()
        checkShownIn(language.language, compose.activity)
    }

    private fun captures(name: String) = compose.capture("settings-links-$name-${language.language}")

    private fun switch() = compose.onNode(hasText(text(R.string.catchingTitle)) and isToggleable())

    private fun text(id: Int): String = compose.activity.getString(id)
}

package de.boppin

import android.provider.Settings
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

private const val NEW_SONG = "bop/answers/saved/v1/bops/new-song.json"
private const val UNKNOWN_MUSIC_APP = "bop/answers/by-hand/v1/bops/unknown-music-app.json"
private const val LINK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"

/** The boppin app in a window of any size, as on a tablet, a foldable or a desktop window (#210). */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w1280dp-h800dp")
class LargeWindowsTest {
    @get:Rule
    val compose = createComposeRule()

    private var width by mutableStateOf(400.dp)

    // The record turns for as long as it is on screen, so Compose would never be idle: here it stands still, as for a
    // person who turned animations off.
    @Before
    fun animationsOff() {
        Settings.Global.putFloat(RuntimeEnvironment.getApplication().contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
    }

    private fun inWindow(content: @Composable () -> Unit): @Composable () -> Unit =
        { BoppinTheme { Box(Modifier.size(width, 800.dp)) { content() } } }

    private fun bopPageAt(width: Dp) {
        this.width = width
        val bop = Answers.bop(NEW_SONG)
        compose.setContent(inWindow { BopPage(bop, maker = true) })
    }

    private val cover get() = compose.onNodeWithContentDescription("Cover of Whenever You Need Somebody").getUnclippedBoundsInRoot()
    private val title get() = compose.onNodeWithText("Never Gonna Give You Up").getUnclippedBoundsInRoot()

    @Test
    fun from880dpWideTheTitleStandsBesideTheCover() {
        bopPageAt(880.dp)
        assertTrue("title at ${title.left}, cover ending at ${cover.right}", title.left >= cover.right)
        assertTrue("title at ${title.top}, cover ending at ${cover.bottom}", title.top < cover.bottom)
    }

    @Test
    fun narrowerTheTitleIsUnderTheCover() {
        bopPageAt(879.dp)
        assertTrue("title at ${title.top}, cover ending at ${cover.bottom}", title.top >= cover.bottom)
    }

    @Test
    fun moreAppsStaysOpenWhenTheWindowWidensIntoTwoColumns() {
        val restoration = StateRestorationTester(compose)
        val bop = Answers.bop(UNKNOWN_MUSIC_APP)
        restoration.setContent(inWindow { BopPage(bop, maker = true) })
        compose.onNodeWithText("More apps").performScrollTo().performClick()
        compose.onNode(hasContentDescription("Open in Deezer")).performScrollTo().assertIsDisplayed()

        width = 1000.dp
        restoration.emulateSavedInstanceStateRestore()

        compose.onNode(hasContentDescription("Open in Deezer")).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun whatWasTypedStaysWhenTheWindowTurns() {
        val restoration = StateRestorationTester(compose)
        val box = PasteBox(CoroutineScope(Dispatchers.Unconfined)) { error("words make no bop") }
        restoration.setContent(inWindow { PasteScreen(box) })
        compose.onNodeWithTag("paste-box").performTextInput("never gonna give")

        width = 1000.dp
        restoration.emulateSavedInstanceStateRestore()

        compose.onNodeWithTag("paste-box").assert(hasText("never gonna give"))
    }

    @Test
    fun theBopPageStaysWhenTheWindowTurns() {
        val restoration = StateRestorationTester(compose)
        val bop = Answers.bop(NEW_SONG)
        val box = PasteBox(CoroutineScope(Dispatchers.Unconfined)) { PasteOutcome.Made(bop, looking = false) }
        restoration.setContent(inWindow { PasteScreen(box) })
        compose.onNodeWithTag("paste-box").performTextInput(LINK)
        compose.onNodeWithText("Never Gonna Give You Up").assertIsDisplayed()

        width = 1000.dp
        restoration.emulateSavedInstanceStateRestore()

        compose.onNodeWithText("Never Gonna Give You Up").assertIsDisplayed()
    }
}

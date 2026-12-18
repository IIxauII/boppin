package de.boppin

import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.size
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** What the look states and only the drawn screen shows, by its pixels. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port-xxhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class DrawnLookTest {
    @get:Rule(order = 0)
    val animationsOff = AnimationsOff()

    @get:Rule(order = 1)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 2)
    val compose = createAndroidComposeRule<MainActivity>()

    private fun assertGrain(left: Dp, top: Dp, right: Dp, bottom: Dp) {
        val pixels = compose.onRoot().captureToImage().toPixelMap()
        val shades =
            with(compose.density) {
                (left.roundToPx() until right.roundToPx()).flatMap { x ->
                    (top.roundToPx() until bottom.roundToPx()).map { y -> pixels[x, y] }
                }
            }.toSet()
        assertTrue("${shades.size} shades", shades.size > 3)
        assertTrue("none of the page's own colour", Look.Colours.light.bg in shades)
    }

    @Test
    fun thePaperGrainLiesBehindTheFirstScreen() = assertGrain(0.dp, 200.dp, 12.dp, 300.dp)

    @Test
    fun theNextTimeCardHasThePaperGrain() {
        val app = RuntimeEnvironment.getApplication()
        val firstOpen = FirstOpen(app, SavedMusicApp(app))
        firstOpen.opened(MusicApp("deezer", "Deezer"))
        firstOpen.wentAway()
        firstOpen.cameBack()
        compose.runOnUiThread { compose.activity.setContent { BoppinTheme { NextTimeCard(firstOpen) } } }
        val question = compose.onNodeWithText("Go straight to Deezer next time?").getUnclippedBoundsInRoot()
        assertGrain(question.left - 12.dp, question.top, question.left - 2.dp, question.bottom)
    }

    @Test
    fun theDrawnRecordIsTheLooksShareOfItsSleeve() {
        compose.runOnUiThread {
            compose.activity.setContent {
                BoppinTheme { Sleeve(cover = null, Modifier.size(200.dp).testTag("sleeve")) }
            }
        }
        val pixels = compose.onNodeWithTag("sleeve").captureToImage().toPixelMap()
        val middle = List(pixels.width / 2) { pixels[it, pixels.height / 2].red < 0.5f }
        val edges = middle.indices.drop(1).filter { middle[it] != middle[it - 1] }
        val shares = edges.map { 1f - 2f * it / pixels.width }
        assertEquals(3, shares.size)
        listOf(Look.EmptySleeve.record, Look.EmptySleeve.label, Look.EmptySleeve.spindle).zip(shares) {
                expected,
                drawn
            ->
            assertEquals(expected, drawn, 0.01f)
        }
    }
}

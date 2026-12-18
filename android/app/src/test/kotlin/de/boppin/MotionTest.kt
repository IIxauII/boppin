package de.boppin

import android.provider.Settings
import android.view.ViewGroup
import androidx.activity.ComponentActivity
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.Easing
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.compose.ui.util.lerp
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.emptyFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private const val FRAME_MILLIS = 16

/** How the first screen and the Bop page move and fade, frame by frame on the test's clock, against the look's times and curve. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w411dp-h914dp-port-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class MotionTest {
    @get:Rule(order = 0)
    val pastTheSlides = PastTheSlides()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val box =
        PasteBox(
            CoroutineScope(Dispatchers.Unconfined),
            makeBop = { Answers.paste("paste/answers/saved/v1/bops/not-a-source-music-app.json") },
            liveBop = { _, _ -> emptyFlow() }
        )

    private fun showPasteScreen() {
        compose.mainClock.autoAdvance = false
        compose.setContent { BoppinTheme { PasteScreen(box, SettingsModel(RuntimeEnvironment.getApplication())) } }
        compose.mainClock.advanceTimeBy(1_000)
    }

    private fun frames(value: () -> Float): List<Float> = List(40) {
        compose.mainClock.advanceTimeByFrame()
        value()
    }

    private fun assertRuns(values: List<Float>, millis: Int, easing: Easing, tolerance: Float) {
        val start = values.indexOfFirst { it != values.first() } - 1
        assertTrue("it was there from the first frame, or never moved", start >= 0)
        values.drop(start).forEachIndexed { frame, value ->
            val played = (frame * FRAME_MILLIS).coerceAtMost(millis)
            assertEquals(
                "after $played ms",
                lerp(values.first(), values.last(), easing.transform(played / millis.toFloat())),
                value,
                tolerance
            )
        }
    }

    @Test
    fun theWordmarkMovesInTheLooksTimeAndCurve() {
        showPasteScreen()
        val wordmark = { compose.onNodeWithTag("wordmark").getUnclippedBoundsInRoot() }
        val rest = wordmark()
        compose.runOnUiThread {
            val content = compose.activity.findViewById<ViewGroup>(android.R.id.content).getChildAt(0)
            val keyboard =
                WindowInsetsCompat
                    .Builder()
                    .setInsets(WindowInsetsCompat.Type.ime(), Insets.of(0, 0, 0, 600))
                    .setVisible(WindowInsetsCompat.Type.ime(), true)
                    .build()
            ViewCompat.dispatchApplyWindowInsets(content, keyboard)
        }
        val widths = frames { wordmark().let { it.right - it.left }.value }
        assertEquals(Look.Measures.wordmarkAtRest.value, (rest.right - rest.left).value, 1f)
        assertEquals(Look.Measures.wordmarkInTopRow.value, widths.last(), 1f)
        assertRuns(widths, Look.Times.wordmarkMove, Look.Curves.move, tolerance = 1f)
    }

    /** How much of the note is there, by its edge left of the record, on a white page. */
    private fun noteShown(): Float {
        val left = Look.Measures.columnPadding
        val pixels = compose.onRoot().captureToImage().toPixelMap()
        return with(compose.density) {
            val y =
                compose.onNodeWithTag("refusal").getUnclippedBoundsInRoot().let { (it.top + it.bottom) / 2 }.roundToPx()
            1f - (left.roundToPx() until (left + 2.dp).roundToPx()).minOf { pixels[it, y].red }
        }
    }

    private fun assertTheNoteFadesIn() {
        showPasteScreen()
        compose.runOnUiThread { box.changed("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC") }
        compose.mainClock.advanceTimeByFrame()
        val shown = frames(::noteShown)
        assertEquals(1f, shown.last(), 0.01f)
        assertRuns(shown, Look.Times.noteFadeIn, EaseOut, tolerance = 0.1f)
    }

    @Test
    fun aRefusalsNoteFadesIn() = assertTheNoteFadesIn()

    @Test
    fun aRefusalsNoteFadesInWithAnimationsOff() {
        Settings.Global.putFloat(
            RuntimeEnvironment.getApplication().contentResolver,
            Settings.Global.ANIMATOR_DURATION_SCALE,
            0f
        )
        assertTheNoteFadesIn()
    }

    /** Its end alone, as the mark grows while it fades: the last frame that changes the row comes as the look's time ends. */
    @Test
    fun aRealLinksMarkFadesInInTheLooksTime() {
        val found = Answers.bop("bop/answers/saved/v1/bops/new-song.json")
        var bop by mutableStateOf(found.copy(musicApps = found.musicApps.map { it.copy(real = false) }))
        compose.mainClock.autoAdvance = false
        compose.setContent {
            BoppinTheme { BopPage(bop, maker = true, saved = null, openHowToShare = {}, opened = {}, bottom = {}) }
        }
        compose.mainClock.advanceTimeBy(1_000)
        val row = {
            compose.onNode(hasContentDescription("Spotify", substring = true)).captureToImage().asAndroidBitmap()
        }
        compose.runOnUiThread { bop = found }
        val pictures = List(40) {
            compose.mainClock.advanceTimeByFrame()
            row()
        }
        val changes = pictures.indices.drop(1).filter { !pictures[it].sameAs(pictures[it - 1]) }
        val millis = (changes.last() - changes.first() + 1) * FRAME_MILLIS
        assertTrue(
            "changed for $millis ms",
            millis in Look.Times.realLinkFade * 3 / 4..Look.Times.realLinkFade + FRAME_MILLIS
        )
    }
}

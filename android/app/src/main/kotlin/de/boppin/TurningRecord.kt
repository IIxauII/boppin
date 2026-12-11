package de.boppin

import android.content.Context
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.testTag
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * boppin.de's record (`.disc` in ../website/src/styles.ts): black vinyl with its grooves, the label, and dust that
 * glints under a still sheen as it turns. It turns slowly, faster while `playing` or after a tap, which sets it turning
 * or back, and fastest while a paste's wait runs (`waiting`). It stands still in a Screens run, so its pictures
 * compare, and when the person has turned animations off. On a Bop page its `label` is the cover, and the cover's own
 * tap turns it, not the record's (`tappable`).
 *
 * On the first screen it carries the wait's words for a screen reader (`tellsTheWait`, #297), since Android 16
 * deprecates words spoken with no element on the screen: it is a polite live region all along, and only its
 * description, [says], comes and goes, which TalkBack speaks. While it says something it must not move, resize or
 * change its graphics layer: a live region that does is sent a change every 100 ms. Turning is drawing, which sends
 * nothing. Elsewhere it is hidden from a screen reader.
 *
 * Two records that are one to the eye, such as the first screen's flying into the Bop page's sleeve, share a
 * `turntable`, so the one that takes over starts at the angle and the speed the other had. Only one of them `turns`.
 */
@Composable
fun TurningRecord(
    modifier: Modifier = Modifier,
    waiting: Boolean = false,
    playing: Boolean = false,
    tellsTheWait: Boolean = false,
    says: String? = null,
    label: Painter? = null,
    tappable: Boolean = true,
    turntable: Turntable = remember { Turntable() },
    turns: Boolean = true,
) {
    val context = LocalContext.current
    var still by remember { mutableStateOf(BuildConfig.SCREENS_RUN || animationsOff(context)) }
    var tapped by remember { mutableStateOf(false) }
    var degrees by remember { mutableFloatStateOf(turntable.degrees.toFloat()) }
    val goal by rememberUpdatedState(Turntable.turnsPerMinute(waiting = waiting, tapped = playing || tapped))
    if (!still && turns) {
        LaunchedEffect(turntable) {
            var lastAsked = 0L
            while (true) {
                withFrameNanos { now ->
                    degrees = turntable.angle(now / 1e9, goal).toFloat()
                    // Animations switched off are Reduce Motion, and Compose ends only its own: this loop stops itself,
                    // also when they are switched off while boppin stays open.
                    if (now - lastAsked > 1_000_000_000L) {
                        lastAsked = now
                        if (animationsOff(context)) still = true
                    }
                }
            }
        }
    }
    val dark = isSystemInDarkTheme()
    Spacer(
        modifier
            // Before the tap, so it clears the tap's semantics too: the tap that sets the record turning is play, and
            // hidden, as on iOS. No image role either: the image contrast check would measure the black record.
            .clearAndSetSemantics {
                testTag = "record"
                if (tellsTheWait) {
                    liveRegion = LiveRegionMode.Polite
                    if (says != null) contentDescription = says
                } else {
                    hideFromAccessibility()
                }
            }
            .clip(CircleShape)
            .then(if (tappable) Modifier.clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { tapped = !tapped } else Modifier)
            // The sheen dodges the vinyl it is drawn over, not the screen behind the record.
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithCache {
                val diameter = min(size.width, size.height)
                val r = diameter / 2
                val middle = Offset(size.width / 2, size.height / 2)
                val dp = density
                val groove = Color.White.copy(alpha = if (dark) 0.08f else 0.07f)
                val grooves = generateSequence(0f) { it + 3 * dp }.takeWhile { it < r }.filter { radius -> grooveBands.any { (radius / r).toDouble() in it } }.toList()
                // The dust lies as boppin.de places it on a record of this size in CSS pixels, which are dp here.
                val dust = Dust(diameter / dp.toDouble())
                val scratch =
                    Path().apply {
                        for (step in 0..8) {
                            val a = dust.scratch.start + dust.scratch.length * step / 8
                            val x = (dust.scratch.radius * cos(a)).toFloat() * dp
                            val y = (dust.scratch.radius * sin(a)).toFloat() * dp
                            if (step == 0) moveTo(x, y) else lineTo(x, y)
                        }
                    }
                val ring =
                    Path().apply {
                        fillType = PathFillType.EvenOdd
                        addOval(Rect(middle, r * 0.955f))
                        addOval(Rect(middle, r * 0.38f))
                    }
                val sheenBrush = Brush.sweepGradient(*sheen, center = middle)
                // The label, drawn in its own 200-unit square as boppin.de's SVG is.
                val unit = diameter * 0.36f / 200
                val labelEdge = Path().apply { addOval(Rect(Offset.Zero, 100 * unit)) }
                // Filling the label, cropped as the sleeve crops the cover, never squashed.
                val cover =
                    label?.let {
                        val intrinsic = it.intrinsicSize
                        val known = intrinsic.isSpecified && intrinsic.width > 0 && intrinsic.height > 0
                        val scale = if (known) 200 * unit / min(intrinsic.width, intrinsic.height) else 1f
                        if (known) Size(intrinsic.width * scale, intrinsic.height * scale) else Size(200 * unit, 200 * unit)
                    }
                onDrawBehind {
                    drawCircle(BoppinColors.vinyl, r, center)
                    for (radius in grooves) drawCircle(groove, radius + dp / 2, center, style = Stroke(dp))
                    translate(center.x, center.y) {
                        rotate(degrees, pivot = Offset.Zero) {
                            drawPath(scratch, Color.White.copy(alpha = 0.12f), style = Stroke(0.5f * dp))
                            for (speck in dust.specks) {
                                drawCircle(Color.White.copy(alpha = speck.opacity.toFloat()), speck.radius.toFloat() * dp, Offset(speck.x.toFloat() * dp, speck.y.toFloat() * dp))
                            }
                            drawCircle(Color.White, 100 * unit, Offset.Zero)
                            if (label != null && cover != null) {
                                clipPath(labelEdge) {
                                    translate(-cover.width / 2, -cover.height / 2) { with(label) { draw(cover) } }
                                }
                            } else {
                                drawCircle(BoppinColors.vinyl.copy(alpha = 0.25f), 84 * unit, Offset.Zero, style = Stroke(unit))
                                drawLine(BoppinColors.vinyl, Offset(0f, -70 * unit), Offset(0f, -36 * unit), strokeWidth = 2 * unit, cap = StrokeCap.Round)
                            }
                        }
                    }
                    // Colour dodge needs Android 10; drawn plainly before it, the sheen would be grey bands.
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        // CSS's conic gradient starts at the top; Compose's sweep at the right.
                        rotate(-35f - 90f, pivot = center) { drawPath(ring, sheenBrush, blendMode = BlendMode.ColorDodge) }
                    }
                    drawCircle(BoppinColors.vinyl, diameter * 0.014f, center)
                    if (dark) drawCircle(Color.White.copy(alpha = 0.2f), r - dp / 2, center, style = Stroke(dp))
                }
            },
    )
}

/** Animations switched off in the system's settings, which the boppin app takes as Reduce Motion (#305). */
internal fun animationsOff(context: Context): Boolean =
    Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

/** Where the grooves show, as fractions of the radius; the vinyl between them is plain. */
private val grooveBands = listOf(0.424..0.61, 0.627..0.79, 0.804..0.955)

private val sheen =
    arrayOf(
        0.02f to Color.Transparent,
        0.08f to Color(0xFFAAAAAA),
        0.15f to Color.Transparent,
        0.49f to Color.Transparent,
        0.58f to Color(0xFF969696),
        0.66f to Color.Transparent,
    )

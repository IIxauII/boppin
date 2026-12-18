package de.boppin

import android.content.Context
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
 * While [says] is set, the record must not move, resize or change its graphics layer, so its turning is drawn: a live
 * region that does any of these is sent a change every 100 ms.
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
    turns: Boolean = true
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
                    // Compose ends only its own animations when the person switches them off, so this loop asks.
                    if (now - lastAsked > 1_000_000_000L) {
                        lastAsked = now
                        if (animationsOff(context)) still = true
                    }
                }
            }
        }
    }
    val colours = Look.Colours.current
    Spacer(
        modifier
            // Before the tap, so it clears the tap's semantics too, and with no image role, as the image contrast check
            // would measure the black record.
            .clearAndSetSemantics {
                testTag = "record"
                if (tellsTheWait) {
                    // Android 16 deprecates words spoken with no element on the screen, so the record carries them.
                    liveRegion = LiveRegionMode.Polite
                    if (says != null) contentDescription = says
                } else {
                    hideFromAccessibility()
                }
            }
            .clip(CircleShape)
            .then(
                if (tappable) {
                    Modifier.clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null
                    ) { tapped = !tapped }
                } else {
                    Modifier
                }
            )
            // The sheen dodges the vinyl it is drawn over, not the screen behind the record.
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithCache {
                val diameter = min(size.width, size.height)
                val r = diameter / 2
                val middle = Offset(size.width / 2, size.height / 2)
                val dp = density
                val groove = colours.groove
                val grooveEvery = Look.Record.grooveEvery.toPx()
                val grooves =
                    generateSequence(0f) { it + grooveEvery }
                        .takeWhile { it < r }
                        .filter { radius -> Look.Record.grooveBands.any { radius / r in it.from..it.to } }
                        .toList()
                // In boppin.de's CSS pixels, which are dp here.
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
                        addOval(Rect(middle, r * Look.Record.sheenRing.to))
                        addOval(Rect(middle, r * Look.Record.sheenRing.from))
                    }
                val sheenBrush =
                    Brush.sweepGradient(
                        *Look.Record.sheenStops.map { it.at to it.color }.toTypedArray(),
                        center = middle
                    )
                val labelSide = Look.Record.labelUnits.toFloat()
                val unit = diameter * Look.Record.label / labelSide
                val labelEdge = Path().apply { addOval(Rect(Offset.Zero, labelSide / 2 * unit)) }
                val cover =
                    label?.let {
                        val intrinsic = it.intrinsicSize
                        val known = intrinsic.isSpecified && intrinsic.width > 0 && intrinsic.height > 0
                        val scale = if (known) labelSide * unit / min(intrinsic.width, intrinsic.height) else 1f
                        if (known) {
                            Size(intrinsic.width * scale, intrinsic.height * scale)
                        } else {
                            Size(
                                labelSide * unit,
                                labelSide * unit
                            )
                        }
                    }
                onDrawBehind {
                    drawCircle(colours.vinyl, r, center)
                    val grooveWidth = Look.Record.grooveWidth.toPx()
                    for (radius in grooves) {
                        drawCircle(
                            groove,
                            radius + grooveWidth / 2,
                            center,
                            style = Stroke(grooveWidth)
                        )
                    }
                    translate(center.x, center.y) {
                        rotate(degrees, pivot = Offset.Zero) {
                            drawPath(
                                scratch,
                                colours.dust.copy(alpha = Look.Record.scratchOpacity.toFloat()),
                                style = Stroke(Look.Record.scratchWidth.toPx())
                            )
                            for (speck in dust.specks) {
                                drawCircle(
                                    colours.dust.copy(alpha = speck.opacity.toFloat()),
                                    speck.radius.toFloat() * dp,
                                    Offset(speck.x.toFloat() * dp, speck.y.toFloat() * dp)
                                )
                            }
                            drawCircle(colours.label, labelSide / 2 * unit, Offset.Zero)
                            if (label != null && cover != null) {
                                clipPath(labelEdge) {
                                    translate(-cover.width / 2, -cover.height / 2) { with(label) { draw(cover) } }
                                }
                            } else {
                                drawCircle(
                                    colours.labelInk.copy(alpha = Look.Record.labelRingOpacity.toFloat()),
                                    Look.Record.labelRing.toFloat() * unit,
                                    Offset.Zero,
                                    style = Stroke(Look.Record.labelRingStroke.toFloat() * unit)
                                )
                                drawLine(
                                    colours.labelInk,
                                    Offset(0f, -Look.Record.labelLineFrom.toFloat() * unit),
                                    Offset(0f, -Look.Record.labelLineTo.toFloat() * unit),
                                    strokeWidth = Look.Record.labelLineStroke.toFloat() * unit,
                                    cap = StrokeCap.Round
                                )
                            }
                        }
                    }
                    // Colour dodge needs Android 10; drawn plainly before it, the sheen would be grey bands.
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        // CSS's conic gradient starts at the top; Compose's sweep at the right.
                        rotate(Look.Record.sheenStart - 90f, pivot = center) {
                            drawPath(ring, sheenBrush, blendMode = BlendMode.ColorDodge)
                        }
                    }
                    drawCircle(colours.vinyl, diameter * Look.Record.spindle / 2, center)
                    val rim = Look.Record.rim.toPx()
                    drawCircle(colours.rim, r - rim / 2, center, style = Stroke(rim))
                }
            }
    )
}

internal fun animationsOff(context: Context): Boolean =
    Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f

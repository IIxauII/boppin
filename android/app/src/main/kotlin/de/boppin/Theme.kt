package de.boppin

import android.graphics.Matrix
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ImageShader
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DrawModifierNode
import androidx.compose.ui.node.invalidateDraw
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.Role
import kotlinx.coroutines.launch

/** Material's colours from boppin's look (`Look`), for what Material draws itself: buttons, the page under the screens. */
@Composable
fun BoppinTheme(content: @Composable () -> Unit) {
    val look = Look.Colours.current
    val colors =
        if (isSystemInDarkTheme()) {
            darkColorScheme(background = look.bg, onBackground = look.fg, surface = look.bg, onSurface = look.fg)
        } else {
            lightColorScheme(background = look.bg, onBackground = look.fg, surface = look.bg, onSurface = look.fg)
        }
    MaterialTheme(colorScheme = colors, content = content)
}

/** The colours the screens used before `Look` held them, by their old names. New code reads `Look.Colours.current`. */
object BoppinColors {
    /** The record's black, the same in light and dark, so it is read outside a composition too. */
    val vinyl: Color get() = Look.Colours.light.vinyl

    val muted: Color
        @Composable get() = Look.Colours.current.muted

    val line: Color
        @Composable get() = Look.Colours.current.line

    val fill: Color
        @Composable get() = Look.Colours.current.fill

    val sleeve: Color
        @Composable get() = Look.Colours.current.sleeve

    val lineStrong: Color
        @Composable get() = Look.Colours.current.lineStrong
}

/**
 * boppin.de's paper grain: [ground], then `Look.Grain.drawable` repeated at `Look.Grain.tile` over it, both within
 * [shape]. The tile is drawn in light and dark (`drawable-night`).
 */
@Composable
fun Modifier.paperGrain(ground: Color = Look.Colours.current.bg, shape: Shape = RectangleShape): Modifier {
    val tile = ImageBitmap.imageResource(Look.Grain.drawable)
    return background(ground, shape).drawWithCache {
        val shader = ImageShader(tile, TileMode.Repeated, TileMode.Repeated)
        val scale = Look.Grain.tile.toPx() / tile.width
        shader.setLocalMatrix(Matrix().apply { setScale(scale, scale) })
        val grain = ShaderBrush(shader)
        val outline = shape.createOutline(size, layoutDirection, this)
        onDrawBehind { drawOutline(outline, grain) }
    }
}

/**
 * A row a tap picks: a Suggestion, a music app, a row in Settings. It shows the same grey while pressed as boppin.de
 * and the iOS boppin app (`pressedRow`), in place of Android's ripple; buttons keep the ripple.
 */
@Composable
fun Modifier.tappableRow(shape: Shape, role: Role? = Role.Button, onClickLabel: String? = null, onClick: () -> Unit): Modifier {
    val grey = Look.Colours.current.pressedRow
    val indication = remember(grey) { PressedRow(grey) }
    return clip(shape).clickable(interactionSource = null, indication = indication, onClickLabel = onClickLabel, role = role, onClick = onClick)
}

private class PressedRow(private val grey: Color) : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode = PressedRowNode(interactionSource, grey)

    override fun equals(other: Any?): Boolean = other is PressedRow && other.grey == grey

    override fun hashCode(): Int = grey.hashCode()
}

private class PressedRowNode(private val interactionSource: InteractionSource, private val grey: Color) : Modifier.Node(), DrawModifierNode {
    private var pressed = false

    override fun onAttach() {
        coroutineScope.launch {
            val presses = mutableListOf<PressInteraction.Press>()
            interactionSource.interactions.collect { interaction ->
                when (interaction) {
                    is PressInteraction.Press -> presses += interaction
                    is PressInteraction.Release -> presses -= interaction.press
                    is PressInteraction.Cancel -> presses -= interaction.press
                }
                if (presses.isNotEmpty() != pressed) {
                    pressed = presses.isNotEmpty()
                    invalidateDraw()
                }
            }
        }
    }

    override fun ContentDrawScope.draw() {
        if (pressed) drawRect(grey)
        drawContent()
    }
}

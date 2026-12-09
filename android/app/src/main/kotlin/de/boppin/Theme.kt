package de.boppin

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// boppin.de's --bg and --fg, light and dark.
@Composable
fun BoppinTheme(content: @Composable () -> Unit) {
    val colors =
        if (isSystemInDarkTheme()) {
            darkColorScheme(background = Color.Black, onBackground = Color.White, surface = Color.Black, onSurface = Color.White)
        } else {
            lightColorScheme(background = Color.White, onBackground = Color.Black, surface = Color.White, onSurface = Color.Black)
        }
    MaterialTheme(colorScheme = colors, content = content)
}

/** boppin.de's colours beside --bg and --fg (`../website/src/styles.ts`). */
object BoppinColors {
    /** `--vinyl`, the record's black in light and dark. */
    val vinyl = Color(0xFF0B0B0B)

    /** `--muted`, for text that steps back: the album, "bopping". */
    val muted: Color
        @Composable
        get() = if (isSystemInDarkTheme()) Color(0xFF9A9A9A) else Color(0xFF6E6E6E)

    /** `--line`, the Paste box's edge. */
    val line: Color
        @Composable
        get() = if (isSystemInDarkTheme()) Color.White.copy(alpha = 0.14f) else Color.Black.copy(alpha = 0.12f)

    /** `--fill`, over the background: the Paste box. */
    val fill: Color
        @Composable
        get() = if (isSystemInDarkTheme()) Color.White.copy(alpha = 0.06f) else Color.Black.copy(alpha = 0.04f)

    /** `--line-strong`, a round button's ring. */
    val lineStrong: Color
        @Composable
        get() = if (isSystemInDarkTheme()) Color.White.copy(alpha = 0.32f) else Color.Black.copy(alpha = 0.28f)
}

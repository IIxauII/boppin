package de.boppin

import android.os.Build
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

/** A bop's page, as boppin.de's: the title across, the artist and the album beside Copy and Share. */
@Composable
fun BopPage(bop: Bop, maker: Boolean) {
    val passOn = remember(bop) { PassOn(bop) }
    Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 468.dp).fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 28.dp)) {
            Text(
                bop.title,
                fontSize = 34.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = (-1.2).sp,
                lineHeight = 38.sp,
                modifier = Modifier.semantics { heading() },
            )
            Row(
                modifier = Modifier.padding(top = 8.dp, bottom = 20.dp),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    if (bop.artist.isNotEmpty()) Text(bop.artist, fontSize = 19.sp)
                    bop.album?.let { Text(it, fontSize = 15.sp, color = BoppinColors.muted) }
                }
                PassOnButtons(passOn, copyFilled = maker)
            }
        }
    }
}

/** Copy puts the short link on the clipboard; Share hands the system share sheet the short link alone. Copy is filled for the Maker, who came to copy the link. */
@Composable
private fun PassOnButtons(passOn: PassOn, copyFilled: Boolean) {
    val context = LocalContext.current
    var copies by remember { mutableIntStateOf(0) }
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box {
            RoundButton(R.drawable.ic_copy, stringResource(R.string.copyLink), filled = copyFilled) {
                passOn.copy(context)
                copies++
            }
            CopiedBubble(copies, Modifier.align(Alignment.TopCenter))
        }
        RoundButton(R.drawable.ic_share, stringResource(R.string.share), filled = false) {
            context.startActivity(passOn.shareIntent())
        }
    }
}

/**
 * "Copied" for a moment after each copy, as boppin.de says it. From Android 13 the system shows what was copied
 * itself, and an app's own word beside it says it twice, so there the bubble stays away.
 */
@Composable
private fun CopiedBubble(copies: Int, modifier: Modifier) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return
    var shown by remember { mutableStateOf(false) }
    LaunchedEffect(copies) {
        if (copies == 0) return@LaunchedEffect
        shown = true
        delay(1600)
        shown = false
    }
    AnimatedVisibility(
        visible = shown,
        enter = fadeIn(),
        exit = fadeOut(),
        modifier = modifier.offset(y = (-40).dp).wrapContentSize(unbounded = true),
    ) {
        Text(
            stringResource(R.string.copied),
            color = MaterialTheme.colorScheme.background,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            modifier =
                Modifier
                    .background(MaterialTheme.colorScheme.onBackground, CircleShape)
                    .padding(horizontal = 14.dp, vertical = 7.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
        )
    }
}

/** boppin.de's `.round` button, and `.round.filled`. */
@Composable
private fun RoundButton(icon: Int, label: String, filled: Boolean, onClick: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    IconButton(
        onClick = onClick,
        modifier =
            Modifier
                .size(48.dp)
                .background(if (filled) ink else MaterialTheme.colorScheme.background, CircleShape)
                .border(BorderStroke(1.dp, if (filled) ink else BoppinColors.lineStrong), CircleShape),
    ) {
        Icon(painterResource(icon), contentDescription = label, tint = if (filled) MaterialTheme.colorScheme.background else ink, modifier = Modifier.size(20.dp))
    }
}

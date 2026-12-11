package de.boppin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * The Share card: boppin's own small card at the bottom of the screen, over the music app dimmed behind it, while the
 * Share entry makes the bop or to say why it can't, as iOS's is (`../ios/BoppinKit/Sources/BoppinKit/ShareCardView.swift`).
 * While it waits it shows the record turning at the wait's speed and Close, and no words (#305): the record tells a
 * screen reader. A tap on the dimmed music app closes it too, as on iOS.
 */
@Composable
fun ShareCard(state: ShareEntry.State, tryAgain: () -> Unit, close: () -> Unit) {
    Box(Modifier.fillMaxSize()) {
        Box(
            Modifier
                .fillMaxSize()
                .background(Color.Black.copy(alpha = 0.25f))
                // Before the tap, so it clears the tap's semantics too: Close and Back say the same to a screen reader.
                .clearAndSetSemantics {}
                .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = close),
        )
        val shape = RoundedCornerShape(CORNER)
        Box(
            Modifier
                .align(Alignment.BottomCenter)
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(10.dp)
                .widthIn(max = 520.dp)
                .fillMaxWidth()
                .shadow(20.dp, shape)
                // In dark, the grey of boppin.de's sleeve, so the card stands off the dimmed music app.
                .background(if (isSystemInDarkTheme()) BoppinColors.sleeve else MaterialTheme.colorScheme.background, shape)
                // Scrolls at the largest text sizes, where a long reason and its buttons outgrow the screen.
                .verticalScroll(rememberScrollState()),
        ) {
            when (state) {
                is ShareEntry.State.Waiting -> Waiting(says = stringResource(state.says), close = close)
                // Until the Second share sheet covers it. The wait has ended, so the record's words go (#297).
                is ShareEntry.State.HandOver -> Waiting(says = null, close = close)
                is ShareEntry.State.Refused -> Refused(state.refusal, tryAgain, close)
            }
        }
    }
}

private val CORNER = 28.dp

@Composable
private fun Waiting(says: String?, close: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(start = 22.dp, top = 20.dp, end = 16.dp, bottom = 20.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TurningRecord(Modifier.size(56.dp), waiting = true, tellsTheWait = true, says = says, tappable = false)
        Spacer(Modifier.weight(1f))
        IconButton(
            onClick = close,
            modifier = Modifier.size(48.dp).background(MaterialTheme.colorScheme.onBackground.copy(alpha = 0.08f), CircleShape),
        ) {
            Icon(painterResource(R.drawable.ic_close), contentDescription = stringResource(R.string.close), tint = MaterialTheme.colorScheme.onBackground)
        }
    }
}

/** TalkBack reads the reason as it shows (#305), then Try again where it can help, and Close. */
@Composable
private fun Refused(refusal: Refusal, tryAgain: () -> Unit, close: () -> Unit) {
    val ink = MaterialTheme.colorScheme.onBackground
    val buttonShape = RoundedCornerShape(12.dp)
    Column(Modifier.fillMaxWidth().padding(start = 22.dp, top = 26.dp, end = 22.dp, bottom = 22.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Text(
            Texts.says(refusal, LocalResources.current, withHint = false),
            color = ink,
            fontSize = 17.sp,
            modifier = Modifier.testTag("refusal").semantics { liveRegion = LiveRegionMode.Polite },
        )
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (refusal.canRetry) {
                Button(
                    onClick = tryAgain,
                    shape = buttonShape,
                    colors = ButtonDefaults.buttonColors(containerColor = ink, contentColor = MaterialTheme.colorScheme.background),
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp),
                ) {
                    Text(stringResource(R.string.tryAgain), fontSize = 15.sp, fontWeight = FontWeight.Medium)
                }
            }
            OutlinedButton(
                onClick = close,
                shape = buttonShape,
                border = BorderStroke(1.dp, BoppinColors.lineStrong),
                contentPadding = PaddingValues(horizontal = 12.dp),
                modifier = Modifier.weight(1f).heightIn(min = 48.dp),
            ) {
                Text(stringResource(R.string.close), color = ink, fontSize = 15.sp, fontWeight = FontWeight.Medium)
            }
        }
    }
}

package de.boppin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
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

@Composable
fun ShareCard(
    state: ShareEntry.State,
    tryAgain: () -> Unit,
    close: () -> Unit,
    turntable: Turntable = remember(state is ShareEntry.State.Waiting) { Turntable() }
) {
    ShareCard(
        says = (state as? ShareEntry.State.Waiting)?.let { stringResource(it.says) },
        refusal = (state as? ShareEntry.State.Refused)?.refusal,
        tryAgain = tryAgain,
        close = close,
        turntable = turntable
    )
}

@Composable
fun ShareCard(state: SendingOn.State, tryAgain: () -> Unit, close: () -> Unit) {
    ShareCard(
        says = (state as? SendingOn.State.Waiting)?.said(LocalResources.current),
        refusal = (state as? SendingOn.State.Refused)?.refusal,
        tryAgain = tryAgain,
        close = close,
        turntable = remember(state is SendingOn.State.Waiting) { Turntable() }
    )
}

/** With neither, the wait has ended and the screen may still be there for what follows it. */
@Composable
private fun ShareCard(says: String?, refusal: Refusal?, tryAgain: () -> Unit, close: () -> Unit, turntable: Turntable) {
    if (says == null && refusal == null) return
    val colours = Look.Colours.current
    Box(Modifier.fillMaxSize()) {
        Box(
            Modifier
                .fillMaxSize()
                .background(colours.scrim)
                // Before `clickable`, to clear its semantics too: Close and Back say the same to a screen reader.
                .clearAndSetSemantics {}
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = close
                )
        )
        val shape = RoundedCornerShape(Look.Measures.shareCardCorner)
        Box(
            Modifier
                .align(Alignment.BottomCenter)
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(Look.Measures.shareCardMargin)
                .widthIn(max = Look.Measures.shareCardMost)
                .fillMaxWidth()
                .shadow(Look.Measures.shareCardShadow, shape)
                .paperGrain(ground = colours.shareCardGround, shape = shape)
                // At the largest text sizes a long reason and its buttons outgrow the screen.
                .verticalScroll(rememberScrollState())
        ) {
            if (says != null) Waiting(says, close, turntable)
            if (refusal != null) Refused(refusal, tryAgain, close)
        }
    }
}

@Composable
private fun Waiting(says: String, close: () -> Unit, turntable: Turntable) {
    val colours = Look.Colours.current
    Row(
        Modifier.fillMaxWidth().padding(
            start = Look.Measures.shareCardPaddingLeading,
            top = Look.Measures.shareCardPaddingTop,
            end = Look.Measures.shareCardPaddingTrailing,
            bottom = Look.Measures.shareCardPaddingBottom
        ),
        verticalAlignment = Alignment.CenterVertically
    ) {
        TurningRecord(
            Modifier.size(Look.Measures.shareCardRecord),
            waiting = true,
            tellsTheWait = true,
            says = says,
            tappable = false,
            turntable = turntable
        )
        Spacer(Modifier.weight(1f))
        IconButton(
            onClick = close,
            modifier = Modifier.size(Look.Measures.shareCardClose).background(colours.shareCardClose, CircleShape)
        ) {
            Icon(
                painterResource(R.drawable.ic_close),
                contentDescription = stringResource(R.string.close),
                tint = colours.fg,
                modifier = Modifier.size(Look.Measures.shareCardCloseGlyph)
            )
        }
    }
}

@Composable
private fun Refused(refusal: Refusal, tryAgain: () -> Unit, close: () -> Unit) {
    val colours = Look.Colours.current
    val ink = colours.fg
    val buttonShape = RoundedCornerShape(Look.Measures.buttonRadius)
    Column(
        Modifier.fillMaxWidth().padding(
            start = Look.Measures.shareCardRefusedPadding,
            top = Look.Measures.shareCardRefusedPaddingTop,
            end = Look.Measures.shareCardRefusedPadding,
            bottom = Look.Measures.shareCardRefusedPadding
        ),
        verticalArrangement = Arrangement.spacedBy(Look.Measures.shareCardRefusedGap)
    ) {
        if (!refusal.isNoAnswer) {
            Text(
                Texts.says(refusal, LocalResources.current, withHint = false),
                color = ink,
                fontSize = Look.Measures.shareCardText,
                modifier = Modifier.testTag("refusal").semantics { liveRegion = LiveRegionMode.Polite }
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Look.Measures.shareCardButtonsGap)) {
            if (refusal.canRetry) {
                Button(
                    onClick = tryAgain,
                    shape = buttonShape,
                    colors = ButtonDefaults.buttonColors(containerColor = ink, contentColor = colours.bg),
                    contentPadding = PaddingValues(horizontal = 12.dp),
                    modifier =
                        Modifier
                            .weight(1f)
                            .heightIn(min = Look.Measures.tryAgain)
                            .then(
                                if (refusal.isNoAnswer) {
                                    Modifier.semantics { liveRegion = LiveRegionMode.Polite }
                                } else {
                                    Modifier
                                }
                            )
                ) {
                    Text(
                        stringResource(R.string.tryAgain),
                        fontSize = Look.Measures.shareCardButtonText,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
            OutlinedButton(
                onClick = close,
                shape = buttonShape,
                border = BorderStroke(1.dp, colours.shareCardCloseEdge),
                contentPadding = PaddingValues(horizontal = 12.dp),
                modifier = Modifier.weight(1f).heightIn(min = Look.Measures.tryAgain)
            ) {
                Text(
                    stringResource(R.string.close),
                    color = ink,
                    fontSize = Look.Measures.shareCardButtonText,
                    fontWeight = FontWeight.Medium
                )
            }
        }
    }
}

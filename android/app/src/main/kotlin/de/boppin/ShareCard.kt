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

/**
 * The Share card: boppin's own small card at the bottom of the screen, over the music app dimmed behind it, while the
 * Share entry makes the bop or to say why it can't, as iOS's is (`../ios/BoppinKit/Sources/BoppinKit/ShareCardView.swift`).
 * While it waits it shows the record turning at the wait's speed and Close, and no words (#305): the record tells a
 * screen reader. A tap on the dimmed music app closes it too, as on iOS. It goes at once when the bop is made, though the
 * Second share sheet may still wait for its cover: the wait has ended. A test gives the record its `turntable`, to read
 * how it turns; without one, the wait after a Try again starts on a new one, from rest.
 */
@Composable
fun ShareCard(
    state: ShareEntry.State,
    tryAgain: () -> Unit,
    close: () -> Unit,
    turntable: Turntable = remember(state is ShareEntry.State.Waiting) { Turntable() }
) {
    if (state is ShareEntry.State.HandOver) return
    val colours = Look.Colours.current
    Box(Modifier.fillMaxSize()) {
        Box(
            Modifier
                .fillMaxSize()
                .background(colours.scrim)
                // Before the tap, so it clears the tap's semantics too: Close and Back say the same to a screen reader.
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
                // In dark, the grey of boppin.de's sleeve, so the card stands off the dimmed music app.
                .paperGrain(ground = colours.shareCardGround, shape = shape)
                // Scrolls at the largest text sizes, where a long reason and its buttons outgrow the screen.
                .verticalScroll(rememberScrollState())
        ) {
            when (state) {
                is ShareEntry.State.Waiting -> Waiting(
                    says = stringResource(state.says),
                    close = close,
                    turntable = turntable
                )

                is ShareEntry.State.Refused -> Refused(state.refusal, tryAgain, close)
            }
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

/**
 * TalkBack reads the reason as it shows (#305), then Try again where it can help, and Close. With no answer there is no
 * reason: Try again and Close show alone, and a screen reader is told Try again as it shows.
 */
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
